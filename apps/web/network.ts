import { useCallback, useEffect, useRef, useState } from 'react'
import type { HubState, ClientMessage, ServerMessage, SessionResponse } from '../../packages/contracts'
import { quickMessages } from '../../packages/contracts'
import { replaceableFrame } from '../../packages/contracts/hosting'
import { useSolo } from './solo'
import { PeerRoom, type PeerStatus } from './peer-room'
import { freshToken, remember, remembered, session } from './account'
import { syncLocal, syncRecords } from './saves'
import { enterAccount } from './signin'

// How many refused connections in a row before asking Firebase for a new session.
const refusals = 2

export function useHub() {
  const [state, setState] = useState<HubState>(),
    [status, setStatus] = useState('Connecting…')
  const [msg, setMessage] = useState(''),
    [ping, setPing] = useState(0)
  const [snapshot, setSnapshot] = useState<{ matchId: string; state: any; eyes?: string }>()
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
      const room = peer.current
      if (room && (data.type === 'leave' || (data.type === 'end' && room.detached))) {
        // Progress earned in this room reaches every player before the lobby lets go of it.
        void room.settle().then(() => peer.current === room && exitPeer(''))
        return
      }
      if (room?.host && (data.type === 'gather' || data.type === 'launch')) {
        void room.settle().then(() => wire(data))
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
      timer: number,
      renewal: number,
      refused = 0
    async function token() {
      const idToken = await freshToken().catch(() => undefined)
      const ws = socket.current
      if (idToken && ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'token', idToken }))
    }
    // An account comes back before a guest is created in its place.
    async function enter() {
      const { me } = await session('me')
      const known = remembered()
      if (known && (!me || !me.registered || (me.cloud && refused >= refusals))) {
        refused = 0
        try {
          if (await enterAccount(me && !me.registered ? me.id : undefined)) return
          notify('Please sign in again to use your account.')
        } catch {
          notify('Your account could not be reached. You are playing as a guest for now.')
        }
      }
      if (!me && !closed) await session('guest', known ?? { name: 'Neko', avatar: 0 })
    }
    const samples: { rtt: number; skew: number }[] = []
    async function start() {
      try {
        await enter()
        if (closed) return
        const ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws')
        socket.current = ws
        let last = Date.now()
        function measure() {
          if (Date.now() - last > 21000) ws.close()
          if (ws.readyState === WebSocket.OPEN)
            send({ type: 'ping', time: performance.timeOrigin + performance.now() })
        }
        refused++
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
          if (m.type === 'token') void token()
          if (m.type === 'state') {
            refused = 0
            const restoring = !latest.current
            const { me } = m.state
            if (me.cloud && latest.current?.me.id !== me.id) {
              window.clearInterval(renewal)
              renewal = window.setInterval(() => void token(), 45 * 60_000)
            }
            if (me.cloud && (latest.current?.me.name !== me.name || latest.current.me.avatar !== me.avatar))
              remember(me)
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
                    view: (matchId, state, eyes) => setSnapshot({ matchId, state, eyes }),
                    event: (data) => listeners.current.forEach((f) => f(data)),
                  },
                  restoring,
                  !!m.state.me.cloud,
                )
              } else peer.current.sync(room)
            }
            setState(m.state)
          }
          if (m.type === 'peer' && m.roomId === peer.current?.id) peer.current.receive(m.from, m.data)
          if (m.type === 'view') setSnapshot({ matchId: m.matchId, state: m.state, eyes: m.eyes })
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
      window.clearInterval(renewal)
      socket.current?.close()
    }
  }, [attempt, notify, send, wire, exitPeer])
  const active = useRef(matchId)
  active.current = matchId
  const account = state?.me.cloud ? state.me.id : undefined
  useEffect(() => {
    if (account) void syncLocal(account, notify)
  }, [account, notify])
  // Badges earned in the round that just ended.
  useEffect(() => {
    if (account && !matchId) void syncRecords(account)
  }, [account, matchId])
  useEffect(() => {
    const visibility = () => send({ type: 'away', value: document.hidden })
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [send])
  const solo = useSolo(state, notify, listeners.current)
  const hosted = peer.current
  const followed = state?.room?.watching[state.me.id] || undefined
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
    // Room news arrives before the matching view. Never draw a game with somebody else's view.
    snapshot:
      matchId && snapshot?.matchId === matchId && snapshot.eyes === followed ? snapshot.state : undefined,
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
    replay: undefined as (() => void) | undefined,
    local: !!solo.session,
    ...solo.session,
  }
}
export type Hub = ReturnType<typeof useHub> & { state: HubState }
