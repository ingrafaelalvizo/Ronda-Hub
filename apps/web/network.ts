import { useCallback, useEffect, useRef, useState } from 'react'
import type { HubState, ClientMessage, ServerMessage, SessionResponse } from '../../packages/contracts'
import { quickMessages } from '../../packages/contracts'
import { replaceableFrame } from '../../packages/contracts/hosting'
import { useSolo } from './solo'
import { PeerRoom, type PeerStatus } from './peer-room'

export async function session(path: string, body?: object) {
  const r = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: JSON.stringify(body),
  })
  const reply: SessionResponse = await r.json()
  if (!r.ok || reply.error) throw Error(reply.error || 'Could not start a session.')
  return reply.me
}

export function useHub() {
  const [state, setState] = useState<HubState>(),
    [status, setStatus] = useState('Connecting…')
  const [msg, setMessage] = useState(''),
    [ping, setPing] = useState(0)
  const [snapshot, setSnapshot] = useState<{ matchId: string; state: any }>()
  const [attempt, retry] = useState(0)
  const peer = useRef<PeerRoom | null>(null)
  const [route, setRoute] = useState<PeerStatus>()
  const latest = useRef<HubState | undefined>(undefined)
  const leaving = useRef('')
  const socket = useRef<WebSocket | null>(null),
    listeners = useRef(new Set<(event: unknown) => void>())
  const expires = useRef<number>(0),
    offset = useRef<number | null>(null)
  const notify = useCallback((m: string) => {
    window.clearTimeout(expires.current)
    setMessage(m)
    expires.current = window.setTimeout(() => setMessage(''), 3800)
  }, [])
  const now = useCallback(() => performance.timeOrigin + performance.now() + (offset.current || 0), [])
  const wire = useCallback(
    (data: ClientMessage) => {
      const ws = socket.current
      if (ws?.readyState === WebSocket.OPEN) {
        if (data.type === 'peer' && ws.bufferedAmount > 256 * 1024 && replaceableFrame(data.data)) return
        ws.send(JSON.stringify(data))
      } else if (data.type !== 'game' && data.type !== 'peer') notify('Waiting for connection…')
    },
    [notify],
  )
  const exitPeer = useCallback(
    (message: string) => {
      const room = peer.current
      if (!room) return
      const base = latest.current
      peer.current = null
      room.close()
      setRoute(undefined)
      if (base?.room?.id === room.id) {
        leaving.current = room.id
        if (socket.current?.readyState === WebSocket.OPEN) wire({ type: 'leave' })
        setState({ ...base, room: undefined })
      } else setState(base)
      if (message) notify(message)
    },
    [notify, wire],
  )
  const send = useCallback(
    (data: ClientMessage) => {
      if (peer.current && (data.type === 'leave' || (data.type === 'end' && peer.current.detached))) {
        exitPeer('')
        return
      }
      wire(data)
    },
    [exitPeer, wire],
  )
  useEffect(() => () => peer.current?.close(), [])
  const matchId = state?.room?.matchId
  const action = useCallback(
    (data: unknown) => {
      if (!matchId) return
      if (peer.current) {
        if (peer.current.matchId === matchId) peer.current.action(data)
      } else send({ type: 'game', matchId, data })
    },
    [matchId, send],
  )
  const subscribe = useCallback((listener: (event: any) => void) => {
    listeners.current.add(listener)
    return () => {
      listeners.current.delete(listener)
    }
  }, [])
  useEffect(() => {
    let closed = false,
      delay = 350,
      next: number,
      timer: number
    const samples: { rtt: number; skew: number }[] = []
    async function start() {
      try {
        const me = await session('me')
        if (!me && !closed) await session('guest', { name: 'Neko', avatar: 0 })
        if (closed) return
        const ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws')
        socket.current = ws
        let last = Date.now()
        function measure() {
          if (Date.now() - last > 21000) ws.close()
          if (ws.readyState === WebSocket.OPEN)
            send({ type: 'ping', time: performance.timeOrigin + performance.now() })
        }
        ws.onopen = () => {
          delay = 350
          measure()
          for (let i = 1; i <= 4; i++) window.setTimeout(measure, 350 * i)
          timer = window.setInterval(measure, 4000)
        }
        ws.onmessage = (e) => {
          if (closed) return
          last = Date.now()
          const m: ServerMessage = JSON.parse(e.data)
          if (m.type === 'state') {
            const restoring = !latest.current
            latest.current = m.state
            setStatus('')
            const room = m.state.room
            if (room && room.id === leaving.current) {
              wire({ type: 'leave' })
              return
            }
            leaving.current = ''
            const old = peer.current
            if (old?.preserve(m.state)) return
            if (old && (old.id !== room?.id || !room.peerHost || m.state.me.id !== old.me)) {
              peer.current = null
              old.close()
              setRoute(undefined)
            }
            if (room?.peerHost) {
              if (!peer.current) {
                peer.current = new PeerRoom(
                  room,
                  m.state.me.id,
                  {
                    send: wire,
                    notify,
                    status: setRoute,
                    exit: exitPeer,
                    view: (matchId, state) => setSnapshot({ matchId, state }),
                    event: (data) => listeners.current.forEach((f) => f(data)),
                  },
                  restoring,
                )
              } else peer.current.sync(room)
            }
            setState(m.state)
          }
          if (m.type === 'peer' && m.roomId === peer.current?.id) peer.current.receive(m.from, m.data)
          if (m.type === 'view') setSnapshot({ matchId: m.matchId, state: m.state })
          if (m.type === 'game' && m.matchId === active.current) listeners.current.forEach((f) => f(m.data))
          if (m.type === 'notice' || m.type === 'error') notify(m.message)
          if (m.type === 'quick') notify(m.from.name + ' · ' + quickMessages[m.index])
          if (m.type === 'pong') {
            const rtt = performance.timeOrigin + performance.now() - m.time
            samples.push({ rtt, skew: m.now - m.time - rtt / 2 })
            if (samples.length > 12) samples.shift()
            // A single fast round trip can still have asymmetric delays in each direction.
            const fastest = [...samples].sort((a, b) => a.rtt - b.rtt).slice(0, 3)
            const skew =
              fastest.length < 3 ? fastest[0].skew : fastest.sort((a, b) => a.skew - b.skew)[1].skew
            offset.current =
              offset.current === null || samples.length <= 3 || Math.abs(skew - offset.current) > 100
                ? skew
                : offset.current * 0.85 + skew * 0.15
            setPing(Math.round(rtt))
          }
        }
        ws.onclose = (e) => {
          window.clearInterval(timer)
          if (closed) return
          if (e.code === 4001) {
            peer.current?.close()
            peer.current = null
            setRoute(undefined)
            setStatus('Your session is open in another tab.')
            setState(undefined)
            return
          }
          peer.current?.interrupted()
          reconnect()
        }
      } catch {
        reconnect()
      }
    }
    function reconnect() {
      if (closed) return
      setStatus('Reconnecting…')
      next = window.setTimeout(start, delay)
      delay = Math.min(delay * 2, 5000)
    }
    void start()
    return () => {
      closed = true
      window.clearTimeout(next)
      window.clearInterval(timer)
      socket.current?.close()
    }
  }, [attempt, notify, send, wire, exitPeer])
  const active = useRef(matchId)
  active.current = matchId
  useEffect(() => {
    const visibility = () => send({ type: 'away', value: document.hidden })
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [send])
  const solo = useSolo(state, notify, listeners.current)
  const hosted = peer.current
  const waitingForHost =
    hosted && !hosted.host && state?.room?.members.some((p) => p.id === state.room?.peerHost && !p.online)
  return {
    state,
    status:
      hosted?.playingDirect || (hosted?.host && matchId)
        ? ''
        : waitingForHost
          ? 'Waiting for the host to reconnect…'
          : status,
    snapshot: matchId && snapshot?.matchId === matchId ? snapshot.state : undefined,
    ping: hosted ? (route?.ping ?? 0) : ping,
    route,
    chooseDirect: hosted?.chooseDirect,
    notify,
    msg,
    send,
    action,
    subscribe,
    now: hosted?.now ?? now,
    retry: () => retry((v) => v + 1),
    startSolo: solo.startSolo,
    local: !!solo.session,
    ...solo.session,
  }
}
export type Hub = ReturnType<typeof useHub> & { state: HubState }
