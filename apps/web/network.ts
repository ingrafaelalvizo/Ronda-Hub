import { useCallback, useEffect, useRef, useState } from 'react'
import type { HubState, ClientMessage, ServerMessage, SessionResponse } from '../../packages/contracts'
import { quickMessages } from '../../packages/contracts'
import { peerInput, replaceableFrame } from '../../packages/contracts/hosting'
import { useSolo } from './solo'
import { PeerRoom, type PeerStatus } from './peer-room'
import { freshToken, remember, remembered, session } from './account'
import { syncLocal, syncRecords } from './saves'
import { enterAccount } from './signin'
import { keep, keepOnly, kept } from './together'
import { stream } from '../../games/common/predict'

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
  const away = useRef(false) // between two connections, or the host is
  const unsent = useRef<{ at: number; data: ClientMessage }[]>([]),
    recent = useRef<{ at: number; data: ClientMessage }[]>([])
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
      const playing = data.type === 'game' || data.type === 'peer'
      if (playing && away.current) {
        // What somebody presses during a short drop still counts once the connection is back.
        const { current: kept } = unsent
        if (data.type === 'peer' && replaceableFrame(data.data)) return
        kept.push({ at: performance.now(), data })
        if (kept.length > 400) kept.shift()
      } else if (ws?.readyState === WebSocket.OPEN) {
        if (data.type === 'peer' && peerInput(data.data)) {
          recent.current.push({ at: performance.now(), data })
          if (recent.current.length > 100) recent.current.shift()
        }
        if (data.type === 'peer' && ws.bufferedAmount > 256 * 1024 && replaceableFrame(data.data)) return
        ws.send(JSON.stringify(data))
      } else if (!playing) notify('Waiting for connection…')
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
      delay = 300,
      next = 0,
      slow = 0,
      renewal = 0,
      refused = 0,
      home = '', // the server process that has our party
      born = 0, // when the current connection opened
      moving: (() => void) | undefined, // gives up on a replacement connection
      tries = 0, // replacements that ended up on the wrong server in a row
      hunt = 0,
      astray = false // came back where our friends are not
    const timer = window.setInterval(() => line?.measure(), 4000)
    let line: { measure: () => void; probe: () => void; retire: () => void } | undefined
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
        // After a drop the cookie is still good. Asking for the session first only costs time.
        if (!latest.current || refused > 0) await enter()
        if (closed) return
        refused++
        connect()
      } catch {
        reconnect()
      }
    }
    // Another instance answered. Ask again soon, since each new connection can land on any of them.
    function replace(seek: boolean, wait: number) {
      if (hunt) return
      hunt = window.setTimeout(() => {
        hunt = 0
        if (!closed && line && !moving) connect({ seek })
      }, wait)
    }
    // `spare` is a second connection, opened while the current one still works. It takes over without a gap.
    // Until then nothing it says counts.
    function connect(spare?: { seek: boolean }) {
      const ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws')
      let inUse = false,
        asked = 0,
        heard = performance.now(),
        visiting = false, // on another server, looking for our friends
        held = false, // the server is still bringing our party back
        strayed = false,
        early: ServerMessage | undefined
      const say = (m: ClientMessage) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m))
      const limit = window.setTimeout(lost, 9000)
      let patience = 0
      const own = {
        measure() {
          const t = performance.now()
          // A hidden tab runs its timers rarely. Only an unanswered question means the line is dead.
          if (asked > heard && t - asked > 9000) return lost()
          if (asked <= heard) asked = t
          say({ type: 'ping', time: performance.timeOrigin + t })
        },
        // Back from sleep or another network. Find out now instead of at the next beat.
        probe() {
          const t = performance.now()
          own.measure()
          window.setTimeout(() => line === own && heard < t && lost(), 3500)
        },
        retire() {
          window.clearTimeout(limit)
          window.clearTimeout(patience)
          ws.onopen = ws.onmessage = ws.onclose = null
          ws.close()
        },
      }
      if (spare) moving = drop
      else use()
      function drop() {
        moving = undefined
        own.retire()
      }
      function use() {
        if (line !== own) line?.retire()
        inUse = true
        line = own
        socket.current = ws
        moving = undefined
        tries = 0
        born = Date.now()
      }
      function resume() {
        const copies = Object.values(kept())
        if (copies.length) {
          held = true
          patience = window.setTimeout(() => ready(true), 4000)
        }
        if (inUse) away.current = held
        say({ type: 'resume', tickets: copies.slice(0, 4) })
      }
      // What arrived before `resumed` shows us without our party. A fresh state always follows it.
      function ready(late = false) {
        window.clearTimeout(patience)
        if (!held) return
        held = false
        const m = early
        early = undefined
        if (m && late && inUse) receive(m)
      }
      function lost(code = 0) {
        own.retire()
        if (closed) return
        if (!inUse) {
          moving = undefined
          if (!line) reconnect()
          return
        }
        line = undefined
        away.current = true
        // The last ones may have died with the connection. The host skips those it already has.
        const since = performance.now() - 1500
        unsent.current.unshift(...recent.current.splice(0).filter((q) => q.at > since))
        // The replacement took over on the server before we heard from it.
        if (code === 4001 && moving) return
        if (code === 4001) {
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
      function miss() {
        drop()
        onward()
      }
      function onward() {
        if (++tries % 6) replace(spare!.seek, 400 + Math.random() * (spare!.seek ? 500 : 1200))
      }
      // Whether a spare connection should take over from here on.
      function judge(server: string) {
        // Looking for friends, and back where they are not. This line replaced the old one there all the same.
        if (server === home && spare!.seek) {
          const before = tries
          use()
          tries = before
          return onward()
        }
        if (server === home || !line || Date.now() - born > 275_000) {
          const elsewhere = server !== home
          home = server
          use()
          if (elsewhere) resume()
        } else if (spare!.seek) {
          visiting = true
          resume()
        } else miss() // Another instance, and ours is still fine.
      }
      const company = (s?: HubState) =>
        [...(s?.party?.members ?? []), ...(s?.room?.members ?? [])].filter((p) => p.online && p.id !== s!.me.id)
          .length
      ws.onopen = () => {
        window.clearTimeout(limit)
        heard = performance.now()
        if (!inUse) return
        born = Date.now()
        delay = 300
        own.measure()
        for (let i = 1; i <= 4; i++) window.setTimeout(() => line === own && own.measure(), 350 * i)
      }
      ws.onclose = (e) => lost(e.code)
      ws.onmessage = (e) => {
        if (closed) return
        heard = performance.now()
        const m: ServerMessage = JSON.parse(e.data)
        if (m.type === 'hello') {
          if (!inUse) return judge(m.server)
          // Our own party is still there after a short drop. Anybody else needs the copy.
          strayed = !!home && home !== m.server
          home = m.server
          return resume()
        }
        if (m.type === 'token') {
          void freshToken()
            .catch(() => undefined)
            .then((idToken) => idToken && say({ type: 'token', idToken }))
          return
        }
        if (m.type === 'resumed') return ready()
        if (visiting && m.type === 'state' && !held) {
          // Stay only where more of our friends are.
          if (company(m.state) <= company(latest.current)) return miss()
          visiting = false
          use()
        }
        if (held && m.type === 'state') early = m
        else if (inUse) receive(m)
      }
      function receive(m: ServerMessage) {
        if ('n' in m && m.n) say({ type: 'seen', n: m.n })
        if (m.type === 'renew') {
          // Apart from a real deadline, spread these out so that two friends do not swap places.
          const seek = !!m.seek
          // Whoever strayed does the searching. The others only join in if that takes long.
          if (!moving) replace(seek, seek ? (astray ? 0 : 4000) + Math.random() * 2000 : 0)
        }
        if (m.type === 'keep') keep(m.id, m.ticket)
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
          // We came back on another server and everybody is missing. They are still on the old one.
          if (company(m.state)) astray = false
          else if (strayed && company(latest.current)) {
            astray = true
            replace(true, 100 + Math.random() * 300)
          }
          strayed = false
          latest.current = m.state
          window.clearTimeout(slow)
          slow = 0
          setStatus('')
          const room = m.state.room
          keepOnly([m.state.party?.id, room?.id])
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
          // Nobody would receive it while the host is still on the way back.
          const host = room?.peerHost
          const alone = !!host && host !== m.state.me.id && !room.members.some((p) => p.id === host && p.online)
          const back = away.current && !alone
          away.current = alone
          if (back) {
            const now = performance.now()
            for (const { at, data } of unsent.current.splice(0)) if (room?.matchId && now - at < 3000) say(data)
          }
        }
        if (m.type === 'peer' && m.roomId === peer.current?.id) peer.current.receive(m.from, m.data)
        if (m.type === 'view') {
          stream.note(m.at, m.matchId)
          setSnapshot({ matchId: m.matchId, state: m.state, eyes: m.eyes })
        }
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
    }
    async function token() {
      const idToken = await freshToken().catch(() => undefined)
      const ws = socket.current
      if (idToken && ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'token', idToken }))
    }
    function reconnect() {
      if (closed) return
      // Most drops are over before anybody notices. Only pause the game when one lasts.
      if (!latest.current) setStatus('Reconnecting…')
      else slow ||= window.setTimeout(() => setStatus('Reconnecting…'), 1500)
      window.clearTimeout(next)
      next = window.setTimeout(again, delay * (0.8 + Math.random() * 0.4))
      delay = Math.min(delay * 1.8, 4000)
    }
    function again() {
      next = 0
      void start()
    }
    function wake() {
      if (document.hidden) return
      if (line) line.probe()
      else if (next) {
        window.clearTimeout(next)
        delay = 300
        again()
      }
    }
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', wake)
    void start()
    return () => {
      closed = true
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
      window.clearTimeout(next)
      window.clearTimeout(slow)
      window.clearTimeout(hunt)
      window.clearInterval(timer)
      window.clearInterval(renewal)
      moving?.()
      line?.retire()
    }
  }, [attempt, notify, wire, exitPeer])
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
