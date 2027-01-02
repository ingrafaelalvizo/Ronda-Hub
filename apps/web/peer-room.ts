import type { ClientMessage, HubState, Room } from '../../packages/contracts'
import { peerInput, supportsSolo } from '../../packages/contracts/hosting'
import {
  cleanSave,
  isCareerSave,
  isPlayerSave,
  trustHost,
  type Json,
} from '../../packages/contracts/progress'
import type { Player, Score } from '../../packages/game-sdk'
import type { HostReply, HostRequest } from './host-protocol'
import { PeerLink } from './peer-link'
import { openSlot, readWorld, worldKey, type Slot } from './saves'
import { stream } from '../../games/common/predict'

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
  run?: string
  lastSeen: number
  since: number
  messages: number
  nextRefresh?: number
  // Host side: a guest enters the simulation once their own progress arrived, or after a short wait.
  ready: boolean
  progress?: Json
  nextProgress?: number
}
type Callbacks = {
  send: (message: ClientMessage) => void
  view: (matchId: string, state: unknown, eyes?: string) => void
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
  private slot: Promise<Slot>
  private baseline?: Json // a guest's progress before this host touched it
  private lastMatch = ''
  private parted?: () => void
  private hostDetached = false
  private run = Math.random().toString(36).slice(2)
  private room: Room
  private hostId: string
  readonly host: boolean
  detached = false

  constructor(
    room: Room,
    readonly me: string,
    private callbacks: Callbacks,
    restoring = false,
    cloud = false,
  ) {
    this.hostId = room.peerHost!
    this.host = this.hostId === me
    this.room = room
    this.timer = window.setInterval(() => this.heartbeat(), 2000)
    this.slot = openSlot(me, room.game, cloud, callbacks.notify)
    if (!this.host && isPlayerSave(room.game))
      void this.slot.then((slot) => {
        this.baseline = slot.data
        this.bring()
      })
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
      .filter((p) => !p.waiting && (p.id === this.me || this.links.get(p.id)?.ready))
      .map(({ id, name, avatar, handle }) => ({ id, name, avatar, handle }))
  }
  sync(room: Room, initial = false) {
    const old = this.room
    const restored = this.disconnected
    this.disconnected = false
    this.room = room
    const members = room.members.filter((p) => p.id !== this.me && (this.host || p.id === this.hostId))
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
          ready: !this.host || !isPlayerSave(room.game),
        })
      if (
        !this.host &&
        (fresh || restored || (old.members.find((q) => q.id === p.id)?.online === false && p.online))
      ) {
        if (!this.links.get(p.id)?.direct) this.negotiate()
        this.ping()
      }
    }

    if (old.matchId) this.lastMatch = old.matchId
    if (initial || old.matchId !== room.matchId) {
      void this.stopWorker()
      if (!room.matchId) void this.slot.then((slot) => slot.flush())
      this.ended = undefined
      this.seq = 0
      for (const ch of this.links.values()) ch.lastFrame = ch.lastView = ch.lastInput = 0
      if (room.matchId) {
        if (this.host) this.startWorker(room)
        else {
          this.bring()
          this.transmit(this.hostId, { kind: 'refresh', matchId: room.matchId })
        }
      }
    } else if (room.matchId) {
      if (this.host && this.ended && restored) this.finish(this.ended)
      else if (
        this.host &&
        JSON.stringify([old.members, old.watching]) !== JSON.stringify([room.members, room.watching])
      )
        this.seat()
      else if (!this.host && restored) this.bring()
      if (!this.host && restored) this.transmit(this.hostId, { kind: 'refresh', matchId: room.matchId })
    }
    if (this.host && room.matchId)
      for (const ch of this.links.values()) if (!ch.ready) window.setTimeout(() => this.admit(ch), 2500)
    this.publish()
  }

  private post(request: HostRequest) {
    this.worker?.postMessage(request)
  }
  // A guest hands the host their own progress. Nobody else in the room sees it.
  private bring() {
    if (isPlayerSave(this.room.game))
      void this.slot.then((slot) => this.transmit(this.hostId, { kind: 'progress', body: slot.data ?? null }))
  }
  private saves() {
    return Object.fromEntries([...this.links].flatMap(([id, ch]) => (ch.progress ? [[id, ch.progress]] : [])))
  }
  private seat(saves?: Record<string, unknown>) {
    this.post({ type: 'players', players: this.roster(), saves, watching: this.room.watching })
  }
  private admit(ch: Channel) {
    if (ch.ready) return
    ch.ready = true
    this.seat(this.saves())
  }
  private async keep(id: string, data: unknown, matchId: string) {
    if (id === this.me) return (await this.slot).save(data)
    const ch = this.links.get(id)
    const progress = cleanSave(this.room.game, data)
    if (!ch || !progress) return
    ch.progress = progress
    this.transmit(id, { kind: 'save', matchId, body: progress })
  }
  private startWorker(room: Room) {
    if (!supportsSolo(room.game) || !room.matchId) return
    const { matchId, game, options } = room,
      career = isCareerSave(game)
    this.saveKey = worldKey(this.me, game, true)

    const fail = () => {
      void this.stopWorker()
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
                    ',"at":' +
                    Date.now() +
                    (m.eyes ? ',"eyes":' + JSON.stringify(m.eyes) : '') +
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
          case 'progress':
            void this.keep(m.id, m.data, matchId)
            break
          case 'save':
            if (career) {
              void this.keep(this.me, m.data, matchId)
              break
            }
            try {
              localStorage.setItem(this.saveKey, JSON.stringify(m.data))
            } catch {
              this.callbacks.notify('Cannot save hosted progress in this browser.')
            }
            break
          case 'finish':
            void this.stopWorker()
            this.finish(m.scores)
            break
          case 'error':
            fail()
        }
      }
      void this.slot.then((slot) => {
        if (this.worker !== worker) return
        const players = this.roster(),
          player = players.find((p) => p.id === this.me)!
        const own = !career && slot.data ? { [this.me]: slot.data } : {}
        this.post({
          type: 'start',
          game,
          options,
          player,
          players,
          matchId,
          save: career ? slot.data : readWorld(this.saveKey),
          saves: { ...this.saves(), ...own },
          watching: this.room.watching,
        })
      })
    } catch {
      fail()
    }
  }
  private stopWorker() {
    const worker = this.worker
    if (!worker) return Promise.resolve()
    this.worker = undefined
    // Let games flush their last checkpoint on leave. The worker closes itself afterwards.
    const key = this.saveKey,
      matchId = this.matchId || this.lastMatch,
      career = isCareerSave(this.room.game)
    let done = () => {}
    const stopped = new Promise<void>((resolve) => (done = resolve))
    const timeout = window.setTimeout(() => {
      worker.terminate()
      done()
    }, 1500)
    worker.onerror = () => {
      worker.terminate()
      done()
    }
    worker.onmessage = ({ data }: MessageEvent<HostReply>) => {
      if (data.type === 'progress') void this.keep(data.id, data.data, matchId)
      if (data.type === 'save' && career) void this.keep(this.me, data.data, matchId)
      else if (data.type === 'save') {
        try {
          localStorage.setItem(key, JSON.stringify(data.data))
        } catch {
          this.callbacks.notify('Could not save the last checkpoint.')
        }
      }
      if (data.type === 'closed' || data.type === 'finish' || data.type === 'error') {
        window.clearTimeout(timeout)
        done()
      }
    }
    worker.postMessage({ type: 'leave' } satisfies HostRequest)
    return stopped
  }
  // Called before telling the lobby that this player leaves, while the others can still be reached.
  async settle() {
    if (!this.matchId || !isPlayerSave(this.room.game) || this.disconnected) return
    const limit = new Promise<void>((resolve) => window.setTimeout(resolve, 700))
    if (this.host) await Promise.race([this.stopWorker(), limit])
    else {
      const saved = new Promise<void>((resolve) => (this.parted = resolve))
      this.transmit(this.hostId, { kind: 'part', matchId: this.matchId })
      await Promise.race([saved, limit])
    }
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
    this.relay(this.hostId, JSON.stringify({ kind: 'hello', direct, run: this.run }))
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
    // The site connection keeps inputs for a moment and delivers them when it is back.
    if (this.disconnected && !peerInput(data)) return
    if (!this.detached && data.length <= 128 * 1024)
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
    // A steady rate, with room for everything that a short network stall held back.
    ch.messages = Math.max(0, ch.messages - (now - ch.since) * 0.2) + 1
    ch.since = now
    if (ch.messages > 1600) return
    let m
    try {
      m = JSON.parse(json)
    } catch {
      return
    }
    if (!m || typeof m.kind !== 'string') return
    if (!rtc && m.kind === 'hello' && this.host) {
      if (typeof m.direct !== 'boolean') return
      // A reloaded page counts from one again. After a mere reconnect, repeated inputs must stay repeated.
      if (!m.run || m.run !== ch.run) ch.lastInput = 0
      ch.run = m.run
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
    if (m.kind === 'progress' && this.host && isPlayerSave(this.room.game)) {
      if (ch.nextProgress && ch.nextProgress > now) return
      ch.nextProgress = now + 400
      // The simulation already has this player. What they bring only counts on arrival.
      if (!ch.ready || !this.matchId) ch.progress = cleanSave(this.room.game, m.body) ?? ch.progress
      this.admit(ch)
      return
    }
    if (m.kind === 'save' && !this.host && m.matchId && [this.matchId, this.lastMatch].includes(m.matchId)) {
      void this.accept(m.body)
      return
    }
    if (!this.matchId || m.matchId !== this.matchId) return
    if (m.kind === 'part' && this.host && isPlayerSave(this.room.game)) {
      ch.ready = false
      this.seat()
      return
    }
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
      else {
        stream.note(Number.isFinite(m.at) ? m.at : undefined, this.matchId)
        this.callbacks.view(this.matchId, m.body, typeof m.eyes === 'string' ? m.eyes : undefined)
      }
    }
  }
  private async accept(body: unknown) {
    const { game } = this.room
    let data = isPlayerSave(game) ? cleanSave(game, body) : undefined
    if (data && game === 'ocean') {
      const { creatureSchema } = await import('../../games/ocean/save')
      data = creatureSchema.safeParse(data).data
    }
    if (data && trustHost(game, this.baseline, data)) (await this.slot).save(data)
    this.parted?.()
  }
  private ping() {
    this.transmit(this.hostId, { kind: 'ping', at: Date.now() })
  }
  private drop(id: string) {
    const ch = this.links.get(id)
    this.links.delete(id)
    ch?.link?.close()
    this.seat()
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
    void this.stopWorker().then(async () => (await this.slot).close())
    for (const ch of this.links.values()) {
      if (ch.direct) ch.link?.send(JSON.stringify({ kind: 'bye', matchId: this.matchId }))
      ch.link?.close()
    }
    this.links.clear()
  }
}
