import type { ClientMessage, HubState, Room } from '../../packages/contracts'
import { supportsSolo } from '../../packages/contracts/hosting'
import type { Player, Score } from '../../packages/game-sdk'
import type { HostReply, HostRequest } from './host-protocol'
import { PeerLink } from './peer-link'

export type PeerStatus = {
  direct: string[]
  route: 'host' | 'relay' | 'connecting' | 'direct'
  choice?: boolean
  ping?: number
  detached: boolean
}

type Channel = {
  link?: PeerLink
  direct: boolean
  lastView: number
  lastFrame: number
  lastInput: number
  lastSeen: number
  since: number
  messages: number
  nextRefresh?: number
}
type Callbacks = {
  send: (message: ClientMessage) => void
  view: (matchId: string, state: unknown) => void
  event: (data: unknown) => void
  status: (status: PeerStatus) => void
  notify: (message: string) => void
  exit: (message: string) => void
}

// The browser that created the room is the only authority for this unranked match.
// The hub authenticates the roster and pairs each guest with exactly that browser.
export class PeerRoom {
  private links = new Map<string, Channel>()
  private worker?: Worker
  private timer: number
  private seq = 0
  private directChoice?: boolean
  private attempted = 0
  private latency?: number
  private samples: { rtt: number; offset: number }[] = []
  private offset = 0
  private saveKey = ''
  private ended?: Score[]
  private disconnected = false
  private closing = false
  private hostDetached = false
  private room: Room
  private hostId: string
  readonly host: boolean
  detached = false

  constructor(
    room: Room,
    readonly me: string,
    private callbacks: Callbacks,
    restoring = false,
  ) {
    this.hostId = room.peerHost!
    this.host = this.hostId === me
    this.room = room
    this.timer = window.setInterval(() => this.heartbeat(), 2000)
    if (restoring && this.host && room.matchId) {
      // Reloading the host tab destroys its worker. Never silently restart a round in progress.
      this.callbacks.send({ type: 'end' })
      this.callbacks.notify('The host tab reloaded. Start a rematch to play again.')
    } else this.sync(room, true)
    this.publish()
  }

  get id() {
    return this.room.id
  }
  get matchId() {
    return this.room.matchId
  }
  get playingDirect() {
    return !!this.matchId && [...this.links.values()].some((c) => c.direct)
  }
  now = () => Date.now() + this.offset
  private publish() {
    const direct = [...this.links].filter(([, c]) => c.direct).map(([id]) => id)
    this.callbacks.status({
      direct,
      choice: this.directChoice,
      route: this.host
        ? 'host'
        : direct.length
          ? 'direct'
          : this.directChoice && Date.now() - this.attempted < 9000
            ? 'connecting'
            : 'relay',
      ping: this.latency,
      detached: this.detached || this.hostDetached,
    })
  }

  private roster(): Player[] {
    return this.room.members
      .filter((p) => !p.waiting && (p.id === this.me || this.links.has(p.id)))
      .map(({ id, name, avatar, handle }) => ({ id, name, avatar, handle }))
  }
  sync(room: Room, initial = false) {
    const old = this.room
    const restored = this.disconnected
    this.disconnected = false
    this.room = room
    const waiting = room.members.some((p) => p.id === this.me && p.waiting)
    const members = room.members.filter(
      (p) => !waiting && !p.waiting && p.id !== this.me && (this.host || p.id === this.hostId),
    )
    for (const [id, ch] of this.links) {
      if (!members.some((p) => p.id === id)) {
        this.links.delete(id)
        ch.link?.close()
      }
    }
    for (const p of members) {
      const fresh = !this.links.has(p.id)
      if (fresh)
        this.links.set(p.id, {
          direct: false,
          lastView: 0,
          lastFrame: 0,
          lastInput: 0,
          lastSeen: Date.now(),
          since: 0,
          messages: 0,
        })
      if (
        !this.host &&
        (fresh || restored || (old.members.find((q) => q.id === p.id)?.online === false && p.online))
      ) {
        if (!this.links.get(p.id)?.direct) this.negotiate()
        this.ping()
      }
    }

    if (initial || old.matchId !== room.matchId) {
      this.stopWorker()
      this.ended = undefined
      this.seq = 0
      for (const ch of this.links.values()) ch.lastFrame = ch.lastView = ch.lastInput = 0
      if (room.matchId && !waiting) {
        if (this.host) this.startWorker(room)
        else this.transmit(this.hostId, { kind: 'refresh', matchId: room.matchId })
      }
    } else if (room.matchId) {
      if (this.host && this.ended && restored) this.finish(this.ended)
      else if (this.host && JSON.stringify(old.members) !== JSON.stringify(room.members))
        this.post({ type: 'players', players: this.roster() })
      else if (!this.host && restored) this.transmit(this.hostId, { kind: 'refresh', matchId: room.matchId })
    }
    this.publish()
  }

  private post(request: HostRequest) {
    this.worker?.postMessage(request)
  }
  private startWorker(room: Room) {
    if (!supportsSolo(room.game) || !room.matchId) return
    const players = this.roster(),
      player = players.find((p) => p.id === this.me)!
    this.saveKey = 'ronda-host/' + this.me + '/' + room.game
    let save: unknown
    try {
      save = JSON.parse(localStorage.getItem(this.saveKey) ?? 'null') ?? undefined
    } catch {
      this.callbacks.notify('Could not load this browser’s hosted game save.')
    }

    const fail = () => {
      this.stopWorker()
      this.callbacks.notify('The host simulation stopped. Try a rematch or a server room.')
      this.finish([])
    }
    try {
      const worker = new Worker(new URL('./host.worker.ts', import.meta.url), { type: 'module' })
      this.worker = worker
      worker.onerror = () => {
        if (this.worker === worker) fail()
      }
      worker.onmessage = ({ data: m }: MessageEvent<HostReply>) => {
        if (this.worker !== worker || !this.matchId) return
        switch (m.type) {
          case 'view':
          case 'event': {
            const view = m.type === 'view'
            if (m.id === this.me) {
              if (view) this.callbacks.view(this.matchId, JSON.parse(m.json))
              else this.callbacks.event(m.data)
            } else if (this.links.has(m.id)) {
              if (view) {
                // The worker already serialized this player's private view.
                this.sendWire(
                  m.id,
                  '{"kind":"view","matchId":' +
                    JSON.stringify(this.matchId) +
                    ',"seq":' +
                    ++this.seq +
                    ',"body":' +
                    m.json +
                    '}',
                  true,
                )
              } else {
                const frame = (m.data as { type?: string } | null)?.type === 'frame'
                this.sendWire(
                  m.id,
                  JSON.stringify({
                    kind: frame ? 'frame' : 'event',
                    matchId: this.matchId,
                    seq: ++this.seq,
                    body: m.data,
                  }),
                  frame,
                )
              }
            }
            if (view) this.post({ type: 'received', id: m.id })
            break
          }
          case 'save':
            try {
              localStorage.setItem(this.saveKey, JSON.stringify(m.data))
            } catch {
              this.callbacks.notify('Cannot save hosted progress in this browser.')
            }
            break
          case 'finish':
            this.stopWorker()
            this.finish(m.scores)
            break
          case 'error':
            fail()
        }
      }
      this.post({
        type: 'start',
        game: room.game,
        options: room.options,
        player,
        players,
        matchId: room.matchId,
        save,
      })
    } catch {
      fail()
    }
  }
  private stopWorker() {
    const worker = this.worker
    if (!worker) return
    this.worker = undefined
    // Let games flush their last checkpoint on leave. The worker closes itself afterwards.
    const key = this.saveKey
    const timeout = window.setTimeout(() => worker.terminate(), 1500)
    worker.onerror = () => worker.terminate()
    worker.onmessage = ({ data }: MessageEvent<HostReply>) => {
      if (data.type === 'save') {
        try {
          localStorage.setItem(key, JSON.stringify(data.data))
        } catch {
          this.callbacks.notify('Could not save the last checkpoint.')
        }
      }
      if (data.type === 'closed') window.clearTimeout(timeout)
    }
    worker.postMessage({ type: 'leave' } satisfies HostRequest)
  }
  private finish(scores: Score[]) {
    this.ended = scores
    if (this.detached) return this.callbacks.exit('The hosted round ended. Create a new room to play again.')
    if (this.matchId && !this.disconnected)
      this.callbacks.send({ type: 'peerFinish', matchId: this.matchId, scores })
  }

  action(data: unknown) {
    if (!this.matchId) return
    if (this.host) this.post({ type: 'action', id: this.me, data })
    else this.transmit(this.hostId, { kind: 'input', matchId: this.matchId, seq: ++this.seq, body: data })
  }

  chooseDirect = (on: boolean) => {
    if (this.host || this.detached) return
    this.directChoice = on
    this.attempted = Date.now()
    this.negotiate()
    this.publish()
  }
  private negotiate() {
    const ch = this.links.get(this.hostId)
    if (!ch) return
    this.samples = []
    this.latency = undefined
    const direct = !!this.directChoice && typeof RTCPeerConnection !== 'undefined'
    if (!direct) this.attempted = 0
    this.useRtc(this.hostId, ch, direct)
    this.relay(this.hostId, JSON.stringify({ kind: 'hello', direct }))
  }
  private useRtc(id: string, ch: Channel, on: boolean) {
    const old = ch.link
    ch.link = undefined
    ch.direct = false
    old?.close()
    if (!on || typeof RTCPeerConnection === 'undefined') return
    try {
      const link: PeerLink = new PeerLink({
        host: this.host,
        iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
        signal: (signal) => {
          if (ch.link === link) this.relay(id, JSON.stringify({ kind: 'signal', signal }))
        },
        message: (json) => {
          if (ch.link === link) this.receive(id, json, true)
        },
        connected: (ready) => {
          if (this.closing || ch.link !== link || this.links.get(id) !== ch) return
          ch.direct = ready
          if (ready) ch.lastSeen = Date.now()
          if (!this.host) {
            this.samples = []
            this.latency = undefined
            if (!ready) this.attempted = 0
            this.ping()
          }
          this.publish()
        },
      })
      ch.link = link
    } catch {
      /* The website relay also works in browsers without WebRTC. */
    }
  }

  private relay(to: string, data: string) {
    if (!this.disconnected && !this.detached && data.length <= 128 * 1024)
      this.callbacks.send({ type: 'peer', roomId: this.id, to, data })
  }
  private sendWire(to: string, json: string, replaceable = false) {
    const ch = this.links.get(to)
    if (!ch) return
    if (!ch.direct || !ch.link?.send(json, replaceable)) this.relay(to, json)
  }
  private transmit(to: string, packet: object) {
    this.sendWire(to, JSON.stringify(packet))
  }

  receive(from: string, json: string, rtc = false) {
    const ch = this.links.get(from)
    if (!ch || typeof json !== 'string' || json.length > 128 * 1024) return
    const now = Date.now()
    if (now - ch.since >= 1000) {
      ch.messages = 0
      ch.since = now
    }
    if (++ch.messages > 200) return
    let m
    try {
      m = JSON.parse(json)
    } catch {
      return
    }
    if (!m || typeof m.kind !== 'string') return
    if (!rtc && m.kind === 'hello' && this.host) {
      if (typeof m.direct !== 'boolean') return
      ch.lastInput = 0
      this.useRtc(from, ch, m.direct)
      this.publish()
      return
    }
    if (!rtc && m.kind === 'signal') {
      if (m.signal && typeof m.signal.value === 'string' && typeof m.signal.key === 'string')
        ch.link?.receive(m.signal)
      return
    }
    if (rtc) ch.lastSeen = now
    if (m.kind === 'ping' && this.host && Number.isFinite(m.at)) {
      this.transmit(from, { kind: 'pong', at: m.at, now })
      return
    }
    if (m.kind === 'pong' && !this.host && Number.isFinite(m.now) && Number.isFinite(m.at)) {
      const rtt = now - m.at
      if (rtt < 0 || rtt > 10000) return
      this.samples.push({ rtt, offset: m.now - m.at - rtt / 2 })
      if (this.samples.length > 8) this.samples.shift()
      this.offset = this.samples.reduce((a, b) => (a.rtt < b.rtt ? a : b)).offset
      this.latency = rtt
      this.publish()
      return
    }
    if (!this.matchId || m.matchId !== this.matchId) return
    if (rtc && m.kind === 'detached' && !this.host) {
      this.hostDetached = true
      this.publish()
      return
    }
    if (rtc && m.kind === 'bye') {
      if (!this.host && (this.detached || this.hostDetached)) this.callbacks.exit('The host closed the room.')
      else if (this.detached) this.drop(from)
      return
    }
    if (this.host) {
      if (m.kind === 'refresh' && (!ch.nextRefresh || ch.nextRefresh <= now)) {
        ch.nextRefresh = now + 500
        this.post({ type: 'refresh', id: from })
      }
      if (
        m.kind !== 'input' ||
        !Number.isSafeInteger(m.seq) ||
        m.seq <= ch.lastInput ||
        json.length > 16384 ||
        !m.body ||
        typeof m.body !== 'object' ||
        Array.isArray(m.body)
      )
        return
      ch.lastInput = m.seq
      this.post({ type: 'action', id: from, data: m.body })
    } else if (m.kind === 'event') this.callbacks.event(m.body)
    else if (
      (m.kind === 'view' || m.kind === 'frame') &&
      Number.isSafeInteger(m.seq) &&
      m.body &&
      typeof m.body === 'object'
    ) {
      const key = m.kind === 'frame' ? 'lastFrame' : 'lastView'
      if (m.seq <= ch[key]) return
      ch[key] = m.seq
      if (m.kind === 'frame') this.callbacks.event(m.body)
      else this.callbacks.view(this.matchId, m.body)
    }
  }
  private ping() {
    this.transmit(this.hostId, { kind: 'ping', at: Date.now() })
  }
  private drop(id: string) {
    const ch = this.links.get(id)
    this.links.delete(id)
    ch?.link?.close()
    this.post({ type: 'players', players: this.roster() })
    this.publish()
  }
  private heartbeat() {
    if (!this.host) this.ping()
    for (const [id, ch] of this.links) {
      if (this.detached && Date.now() - ch.lastSeen > 15000) {
        if (!this.host) return this.callbacks.exit('Lost connection to the host.')
        this.drop(id)
      }
    }
    if (
      this.directChoice &&
      !this.links.get(this.hostId)?.direct &&
      this.attempted &&
      Date.now() - this.attempted >= 9000
    ) {
      this.attempted = 0
      this.publish()
    }
  }

  // A serverless hub can restart while the browsers still have a live direct match.
  interrupted() {
    this.disconnected = true
  }
  preserve(state: HubState) {
    if (this.closing || state.room || !this.matchId) return false
    if (this.detached) return true
    if (!this.playingDirect || (!this.disconnected && !this.hostDetached) || this.ended) return false
    this.detached = true
    for (const [id, ch] of this.links) {
      if (!ch.direct) this.drop(id)
      else if (this.host) this.transmit(id, { kind: 'detached', matchId: this.matchId })
    }
    this.publish()
    this.callbacks.notify('Lobby unavailable. Direct play continues until this round ends.')
    return true
  }

  close() {
    this.closing = true
    clearInterval(this.timer)
    this.stopWorker()
    for (const ch of this.links.values()) {
      if (ch.direct) ch.link?.send(JSON.stringify({ kind: 'bye', matchId: this.matchId }))
      ch.link?.close()
    }
    this.links.clear()
  }
}
