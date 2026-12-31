import { useCallback, useEffect, useRef, useState } from 'react'
import type { HubState, ClientMessage, ServerMessage, SessionResponse } from '../../packages/contracts'
import { quickMessages } from '../../packages/contracts'
import { useSolo } from './solo'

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
  const send = useCallback(
    (data: ClientMessage) => {
      if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(data))
      else if (data.type !== 'game') notify('Waiting for connection…')
    },
    [notify],
  )
  const matchId = state?.room?.matchId
  const action = useCallback(
    (data: unknown) => {
      if (matchId) send({ type: 'game', matchId, data })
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
            setState(m.state)
            setStatus('')
          }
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
            setStatus('Your session is open in another tab.')
            setState(undefined)
            return
          }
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
  }, [attempt, notify, send])
  const active = useRef(matchId)
  active.current = matchId
  useEffect(() => {
    const visibility = () => send({ type: 'away', value: document.hidden })
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [send])
  const solo = useSolo(state, notify, listeners.current)
  return {
    state,
    status,
    snapshot: matchId && snapshot?.matchId === matchId ? snapshot.state : undefined,
    ping,
    notify,
    msg,
    send,
    action,
    subscribe,
    now,
    retry: () => retry((v) => v + 1),
    startSolo: solo.startSolo,
    local: !!solo.session,
    ...solo.session,
  }
}
export type Hub = ReturnType<typeof useHub> & { state: HubState }
