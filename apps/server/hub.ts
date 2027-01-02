import { randomInt, randomUUID } from 'node:crypto'
import type { GameServer, GameContext, GameOptions, Player, Manifest, Score } from '../../packages/game-sdk'
import {
  quickMessages,
  type HubState,
  type HubAction,
  type Friend,
  type Member,
  type Invitation,
  type Privacy,
  type Phase,
  type Vote,
  type ServerMessage,
} from '../../packages/contracts'
import { getGame } from '../../packages/contracts/catalog'
import { supportsSolo } from '../../packages/contracts/hosting'
import { careerPart, isCareerSave, isPlayerSave, withCareer } from '../../packages/contracts/progress'
import { check, player, user, type Profile, type Store, Rejection } from './store'
import type { CloudProfiles } from './cloud'

type Channel = {
  id: string
  leader: string
  members: string[]
  code: string
  expires: number
  banned: Set<string>
}
type Group = Channel & { vote?: Vote }
type Session = {
  matchId: string
  startedAt: number
  api: GameServer
  dirty: boolean
  participants: Set<string>
}
type Lobby = Channel & {
  owner: string
  peerHost?: string
  game: string
  options: GameOptions
  max: number
  privacy: Privacy
  phase: Phase
  ready: Set<string>
  waiting: Set<string>
  requests: Map<string, number>
  current?: Session
  results?: Score[]
}
type Factory = (ctx: GameContext) => GameServer
// Peer rooms use the usual membership, round and reconnect lifecycle. The host
// observes membership through the room state and owns the only simulation.
function browserOnly(): never {
  throw new Rejection('This game is running in the host’s browser.')
}
const peerSession: GameServer = {
  join() {},
  leave() {},
  dispose() {},
  view: browserOnly,
  action: browserOnly,
}
const expired = 'Code expired or revoked. Ask for a new invite.'
const denied = 'You do not have permission to join.'
const leaveFirst = 'Leave your current room first.'
const busy = 'Recording in progress. Wait for it to finish.'
const full = 'The room is full. Try again later.'
const unique = (arr: string[], id: string) => (arr.includes(id) ? arr : [...arr, id])
const minus = (arr: string[], id: string) => arr.filter((i) => i !== id)
const contains = (c: Channel, id: string) => c.members.includes(id)
const activity = (r: Lobby) => r.phase === 'playing' && !!r.current
const roomTTL = 30 * 60_000
const codeChars = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
function label(text: string, max: number) {
  check(typeof text === 'string')
  const normal = text.normalize('NFC').trim().replace(/\s+/gu, ' ')
  check(
    normal.length > 0 && normal.length <= max && !/[\p{Cc}\p{Cf}]/u.test(normal),
    `Use 1 to ${max} visible characters.`,
  )
  return normal
}
export function identity(name: string, avatar: number) {
  check(Number.isInteger(avatar) && avatar >= 0 && avatar <= 7, 'Choose an avatar.')
  return { name: label(name, 24), avatar }
}
function rules(id: string, opts?: GameOptions, max?: number, privacy: Privacy = 'private') {
  const game = getGame(id)
  check(game?.published && game.integration === 'native', 'Game unavailable.')
  check(
    !opts ||
      (typeof opts === 'object' &&
        !Array.isArray(opts) &&
        Object.keys(opts).every((key) => Object.hasOwn(game.defaults, key))),
  )
  const options = { ...game.defaults, ...opts }
  check(game.validate(options), 'Invalid room options.')
  const [min, limit] = game.limits(options)
  check(
    max === undefined || (Number.isInteger(max) && max <= limit && max >= min),
    `Choose ${min} to ${limit} seats.`,
  )
  check(['private', 'friends', 'public'].includes(privacy))
  return { options, max: max ?? limit, privacy, game: id }
}

export class Hub {
  rooms = new Map<string, Lobby>()
  parties = new Map<string, Group>()
  online = new Map<string, (m: ServerMessage) => void>()
  private away = new Set<string>()
  private reservations = new Map<string, number>()
  private invitations = new Map<string, Invitation[]>()
  private members = new Map<string, Lobby>()
  private groups = new Map<string, Group>()
  private dirty = false
  private tickSamples: number[] = []
  tickTiming() {
    const values = [...this.tickSamples].sort((a, b) => a - b)
    return {
      p50: values[Math.floor(values.length * 0.5)] || 0,
      p95: values[Math.floor(values.length * 0.95)] || 0,
      n: values.length,
    }
  }
  metrics = {
    joins: 0,
    starts: 0,
    rematches: 0,
    switches: 0,
    reconnects: 0,
    results: 0,
    gameErrors: 0,
    ticks: 0,
    tickMs: 0,
    maxTickMs: 0,
  }
  constructor(
    readonly store: Store,
    private modules: Map<string, Factory>,
    private cloud?: CloudProfiles,
    private temporary = false,
  ) {
    store.onError = (ids) => ids.forEach((id) => this.error(id, 'Could not save to disk. Keep a local copy.'))
  }
  private profile = (id: string) => this.store.users.get(id)!
  private public = (id: string) => player(this.profile(id))
  private privatePair = (a: string, b: string) =>
    this.profile(a).blocked.includes(b) || this.profile(b).blocked.includes(a)
  private send(id: string, msg: ServerMessage) {
    this.online.get(id)?.(msg)
  }
  private notice(id: string, message: string) {
    this.send(id, { type: 'notice', message })
  }
  // Tells whether the player was here to see it.
  tell(id: string, message: string) {
    this.notice(id, message)
    return this.online.has(id)
  }
  error(id: string, message: string) {
    this.send(id, { type: 'error', message })
  }
  private fault(err: unknown, room?: Lobby) {
    this.metrics.gameErrors++
    console.error('game_error', room?.id, err instanceof Error ? err.name : 'unknown')
    room?.members.forEach((id) =>
      this.error(id, 'The game encountered an error. You can return to your party.'),
    )
  }
  private channel(leader: string): Channel {
    return { id: randomUUID(), leader, members: [leader], ...this.fresh(), banned: new Set() }
  }
  private fresh() {
    let code: string
    do {
      code = Array.from({ length: 6 }, () => codeChars[randomInt(codeChars.length)]).join('')
    } while (this.lookup(this.rooms, code) || this.lookup(this.parties, code))
    return { code, expires: Date.now() + roomTTL }
  }
  private lookup<T extends Channel>(all: Map<string, T>, code: string) {
    return [...all.values()].find((c) => c.code === code)
  }
  private allowed(c: Channel, id: string) {
    return (
      !c.banned.has(id) &&
      !c.members.some((m) => this.privatePair(id, m)) &&
      !('owner' in c && typeof c.owner === 'string' && this.privatePair(id, c.owner))
    )
  }
  private describe(p: Profile, id: string): Friend {
    const r = this.members.get(id),
      f: Friend = { ...this.public(id), presence: 'offline' }
    if (!this.online.has(id)) return f
    f.presence = this.away.has(id)
      ? 'away'
      : r
        ? activity(r)
          ? 'playing'
          : 'lobby'
        : this.groups.has(id)
          ? 'party'
          : 'online'
    if (r && this.allowed(r, p.id) && !contains(r, p.id)) {
      const ask = r.privacy === 'private' || (r.privacy === 'friends' && !p.friends.includes(r.leader))
      if (!ask) f.game = r.game
      f.action =
        r.members.length >= r.max
          ? 'full'
          : ask
            ? 'ask'
            : activity(r) && !getGame(r.game)?.lateJoin
              ? 'wait'
              : 'join'
    }
    return f
  }
  private validInvitation(id: string, item: Invitation) {
    const c = item.game ? this.lookup(this.rooms, item.code) : this.lookup(this.parties, item.code)
    return c && c.expires > Date.now() && contains(c, item.from.id) && this.allowed(c, id) && !contains(c, id)
  }
  snapshot(id: string): HubState {
    const p = this.profile(id),
      g = this.groups.get(id),
      r = this.members.get(id)
    const visible = (other: string) => !this.privatePair(id, other)
    const member = (uid: string, room?: Lobby): Member => ({
      ...this.public(uid),
      online: this.online.has(uid),
      ready: !!room?.ready.has(uid),
      waiting: !!room?.waiting.has(uid),
    })
    const summary = (c: Channel) => ({ id: c.id, code: c.code, expires: c.expires, leader: c.leader })
    const invitations = (this.invitations.get(id) || []).filter((inv) => this.validInvitation(id, inv))
    this.invitations.set(id, invitations)
    return {
      me: user(p),
      googleSignIn: !!this.cloud,
      sync: this.cloud?.status(id),
      temporary: this.temporary,
      friends: p.friends.filter(visible).map((fid) => this.describe(p, fid)),
      incoming: p.incoming.filter(visible).map(this.public),
      outgoing: [...this.store.users.values()]
        .filter((o) => o.incoming.includes(id) && visible(o.id))
        .map(player),
      blocked: p.blocked.map(this.public),
      muted: p.muted,
      invitations,
      rooms: [...this.rooms.values()]
        .filter((c) => c.privacy === 'public' && this.allowed(c, id))
        .map((c) => ({
          id: c.id,
          game: c.game,
          max: c.max,
          phase: c.phase,
          count: c.members.length,
          host: this.public(c.leader),
        })),
      party: g && { ...summary(g), members: g.members.map((uid) => member(uid)), vote: g.vote },
      room: r && {
        ...summary(r),
        peerHost: r.peerHost,
        game: r.game,
        options: r.options,
        max: r.max,
        privacy: r.privacy,
        phase: r.phase,
        members: r.members.map((uid) => member(uid, r)),
        requests: r.leader === id ? [...r.requests.keys()].filter(visible).map(this.public) : [],
        matchId: r.current?.matchId,
        startedAt: r.current?.startedAt,
        results: r.results,
      },
    }
  }
  private view(r: Lobby, id: string) {
    const m = r.current
    if (m && !r.peerHost && !r.waiting.has(id) && this.online.has(id))
      this.send(id, { type: 'view', matchId: m.matchId, state: m.api.view(id) })
  }
  refresh() {
    this.dirty = true
  }
  flush() {
    if (this.dirty) {
      this.dirty = false
      for (const id of this.online.keys()) this.send(id, { type: 'state', state: this.snapshot(id) })
    }
    for (const r of this.rooms.values())
      if (r.current?.dirty) {
        r.current.dirty = false
        try {
          for (const id of r.members) this.view(r, id)
        } catch (e) {
          this.fault(e, r)
        }
      }
  }
  connect(id: string, send: (m: ServerMessage) => void) {
    this.online.set(id, send)
    if (this.reservations.delete(id)) this.metrics.reconnects++
    this.away.delete(id)
    this.cloud?.attend(id, true)
    const r = this.members.get(id)
    if (r?.current && !r.waiting.has(id)) r.current.api.join(this.public(id))
    this.refresh()
    this.flush()
    if (r) this.view(r, id)
  }
  disconnect(id: string, now = Date.now()) {
    this.online.delete(id)
    this.away.delete(id)
    this.cancelRequests(id)
    const active = this.members.get(id)?.current
    if (active) active.dirty = true
    void this.cloud?.flush(id)
    this.reservations.set(id, now + 30_000)
    this.refresh()
  }
  private sync(p: Profile, q: Profile, action: 'accept' | 'remove' | 'reject' | 'request') {
    if (action === 'request') {
      if (p.friends.includes(q.id)) return
      if (p.incoming.includes(q.id)) {
        this.sync(p, q, 'accept')
        return
      }
      check(q.incoming.length < 100, 'Could not send request.')
      q.incoming = unique(q.incoming, p.id)
      this.notice(p.id, 'Friend request sent.')
    } else {
      if (action === 'accept') {
        check(p.incoming.includes(q.id), 'Request unavailable.')
        p.friends = unique(p.friends, q.id)
        q.friends = unique(q.friends, p.id)
      }
      if (action === 'remove') {
        p.friends = minus(p.friends, q.id)
        q.friends = minus(q.friends, p.id)
      }
      p.incoming = minus(p.incoming, q.id)
      q.incoming = minus(q.incoming, p.id)
    }
    this.store.update(p, q)
  }
  private social(p: Profile, a: Extract<HubAction, { type: 'social' }>) {
    const q = this.profile(a.id)
    check(q && p !== q)
    const id = p.id,
      other = q.id
    switch (a.action) {
      case 'report':
        this.store.report(id, other, label(a.reason || 'No details', 300))
        this.notice(id, 'Report sent for private review.')
        return
      case 'mute':
        p.muted = unique(p.muted, other)
        break
      case 'unmute':
        p.muted = minus(p.muted, other)
        break
      case 'unblock':
        p.blocked = minus(p.blocked, other)
        break
      case 'block': {
        p.blocked = unique(p.blocked, other)
        const own = this.members.get(other)
        if (own?.owner === id) this.leaveRoom(other)
        if (this.members.get(id)?.owner === other) this.leaveRoom(id)
        for (const c of [this.members.get(id), this.groups.get(id)])
          if (c && contains(c, other)) {
            const leaving = c.leader === id ? other : id
            if ('phase' in c) this.leaveRoom(leaving)
            else this.leaveGroup(leaving)
          }
        this.sync(p, q, 'remove')
        return
      }
      case 'accept':
      case 'reject':
      case 'remove':
        check(!this.privatePair(id, other))
        this.sync(p, q, a.action)
        return
      default:
        throw new Rejection('Invalid action.')
    }
    const active = this.members.get(id)?.current
    if (active) active.dirty = true
    this.store.update(p)
  }
  private newGroup(id: string) {
    check(!this.groups.has(id), 'You already have a party.')
    const g: Group = this.channel(id)
    this.parties.set(g.id, g)
    this.groups.set(id, g)
    return g
  }
  private remove(c: Channel, id: string) {
    c.members = minus(c.members, id)
    if (c.leader === id && c.members.length)
      c.leader = c.members.find((uid) => this.online.has(uid)) ?? c.members[0]
  }
  leaveGroup(id: string) {
    const g = this.groups.get(id)
    if (!g) return
    this.groups.delete(id)
    this.remove(g, id)
    if (!g.members.length) this.parties.delete(g.id)
    else if (g.vote) {
      g.vote = undefined
      g.members.forEach((uid) => this.notice(uid, 'The party changed. Suggest the game again.'))
    }
    this.refresh()
  }
  leaveRoom(id: string, switching: string[] = []) {
    const r = this.members.get(id)
    if (!r) return
    if (r.peerHost === id) {
      // A new leader cannot recover the original worker's private state.
      this.closeMatch(r)
      this.rooms.delete(r.id)
      for (const uid of r.members) {
        this.members.delete(uid)
        if (uid !== id && !switching.includes(uid)) this.notice(uid, 'The host left and closed the room.')
      }
      this.refresh()
      return
    }
    const active = !r.waiting.has(id)
    this.members.delete(id)
    this.remove(r, id)
    r.ready.delete(id)
    r.waiting.delete(id)
    if (active && r.current) {
      if (getGame(r.game)?.capabilities.includes('casino')) r.current.participants.delete(id)
      try {
        r.current.api.leave(id)
      } catch (e) {
        this.fault(e, r)
      }
    }
    if (!r.members.length) {
      this.closeMatch(r)
      this.rooms.delete(r.id)
    } else if (r.current && r.waiting.size === r.members.length) this.finish(r, [])
    else if (r.current) r.current.dirty = true
    void this.cloud?.flush(id)
    this.refresh()
  }
  private canJoin(id: string, r: Lobby) {
    check(!this.members.has(id), leaveFirst)
    check(this.allowed(r, id), denied)
    check(r.members.length < r.max, full)
  }
  private cancelRequests(id: string) {
    for (const room of this.rooms.values()) room.requests.delete(id)
  }
  private add(id: string, r: Lobby) {
    this.cancelRequests(id)
    this.members.set(id, r)
    r.members.push(id)
    this.metrics.joins++
    if (r.current) {
      if (!getGame(r.game)?.lateJoin) {
        r.waiting.add(id)
        return
      }
      r.current.participants.add(id)
      r.current.api.join(this.public(id))
      r.current.dirty = true
      this.recent(id, r.game)
    }
  }
  private byCode(id: string, code: string, withParty = false) {
    code = label(code, 12).toUpperCase()
    const room = this.lookup(this.rooms, code)
    let g = this.lookup(this.parties, code)
    const invitation = room || g
    check(invitation && invitation.expires > Date.now(), expired)
    check(this.allowed(invitation, id), denied)
    if (room && room.privacy === 'friends')
      check(this.profile(id).friends.includes(room.leader), 'Only the host’s friends can join.')
    if (room && withParty) g = this.groups.get(room.leader)
    if (room && g)
      check(
        g.leader === room.leader && this.members.get(g.leader) === room,
        'Ask the leader for the party code.',
      )
    if (g || withParty) {
      check(!this.groups.has(id), 'Leave your current party first.')
      if (g) {
        check(this.allowed(g, id), denied)
        check(g.members.length < 12, 'Party full.')
        check(!g.vote, 'Vote in progress. Try again when it ends.')
      }
    }
    // A party link is only a room invitation if the same person hosts both.
    const current = g && this.members.get(g.leader)
    const target = room || (current?.leader === g?.leader ? current : undefined)
    if (target && !contains(target, id)) {
      if (target.privacy === 'friends')
        check(this.profile(id).friends.includes(target.leader), 'Only the host’s friends can join.')
      this.canJoin(id, target)
    }
    if (room && withParty && !g) g = this.newGroup(room.leader)
    if (g) {
      g.members.push(id)
      this.groups.set(id, g)
    }
    if (target && !contains(target, id)) this.add(id, target)
  }
  private recent(id: string, game: string) {
    const p = this.profile(id)
    if (p.recent[0] === game) return
    p.recent = [game, ...minus(p.recent, game)].slice(0, 12)
    this.store.update(p)
    this.cloud?.profile(p)
  }
  private create(id: string, a: Extract<HubAction, { type: 'create' }>, switching = false) {
    const g = this.groups.get(id)
    check(!g || g.leader === id, 'Ask the leader to create the room or suggest a game.')
    const members = g ? [...g.members] : [id]
    const r: Lobby = {
      ...this.channel(id),
      ...rules(a.game, a.options, a.max, a.privacy),
      phase: 'lobby',
      owner: id,
      members,
      ready: new Set([id]),
      waiting: new Set(),
      requests: new Map(),
    }
    const game = getGame(r.game)!
    check(a.peerHosted === undefined || typeof a.peerHosted === 'boolean')
    if (a.peerHosted) {
      check(r.privacy === 'private', 'Browser hosting requires an invite-only room.')
      check(supportsSolo(r.game), 'This game needs a server-hosted room.')
      r.peerHost = id
    }
    check(members.length <= r.max, 'Your party is too large. Adjust the mode or capacity.')
    check(this.modules.has(r.game), 'Game unavailable.')
    check(!this.store.isRestoring(id, r.game), 'Wait until the project is restored.')
    for (const uid of members) {
      const prev = this.members.get(uid)
      check(!prev || switching, leaveFirst)
      check(!prev?.current?.api.busy?.(), busy)
    }
    check(
      ![...this.rooms.values()].some(
        (c) =>
          c.owner === id &&
          c.game === r.game &&
          (!switching || c.members.some((uid) => !members.includes(uid))),
      ),
      'Your room is active. Use its code to return.',
    )
    // Reserve all seats in one synchronous step. Visitors stay in their original room.
    if (switching) for (const uid of members) this.leaveRoom(uid, members)
    this.rooms.set(r.id, r)
    for (const uid of members) {
      this.cancelRequests(uid)
      this.members.set(uid, r)
    }
    if (a.direct === true && members.length >= game.limits(r.options)[0]) this.start(r, game)
  }
  private start(r: Lobby, game: Manifest) {
    check(!r.current, 'The game already started.')
    const [min] = game.limits(r.options)
    check(r.members.length >= min, `Requires at least ${min} players.`)
    const matchId = randomUUID()
    if (r.peerHost) return this.beginRound(r, matchId)
    const key = r.owner + '/' + r.game
    const loaded = new Set<string>()
    const ctx: GameContext = {
      matchId,
      ownerId: r.owner,
      options: { ...r.options },
      now: Date.now,
      players: () => r.members.filter((uid) => !r.waiting.has(uid)).map(this.public),
      load: () => {
        const local = structuredClone(this.store.projects.get(key))
        return isCareerSave(r.game) ? withCareer(local, this.cloud?.load(r.owner, r.game)?.data) : local
      },
      loadCreature: (uid) => {
        if (!isPlayerSave(r.game) || !r.members.includes(uid) || !this.profile(uid).registered) return
        loaded.add(uid)
        return this.cloud?.has(uid)
          ? this.cloud.load(uid, r.game)?.data
          : structuredClone(this.store.progress(uid, r.game))
      },
      saveCreature: (uid, data) => {
        // The lobby removes the departing member before invoking game.leave().
        if (!loaded.has(uid)) return
        if (this.cloud?.has(uid)) this.cloud.save(uid, r.game, data)
        else if (!this.profile(uid).cloud) this.store.saveProgress(uid, r.game, data)
      },
      // Only expose part indices from a driver's own project to an eligible race.
      workshopCar: (uid) => {
        if (r.game !== 'costa' || !r.members.includes(uid) || r.options.garage !== 'open') return
        const data = this.store.projects.get(uid + '/pista') as
          { plans?: Record<string, { design?: { parts?: number[] } }> } | undefined
        const parts = (data?.plans?.all ?? data?.plans?.[uid])?.design?.parts
        if (
          !Array.isArray(parts) ||
          parts.length < 6 ||
          parts.some((v) => !Number.isInteger(v) || v < 0 || v > 2)
        )
          return
        return parts.slice(0, 7)
      },
      save: (project) => {
        this.store.save(r.owner, r.game, project)
        const career = careerPart(r.game, project)
        if (career) this.cloud?.save(r.owner, r.game, career)
      },
      ownsAudio: (id: string, audioId: string) => this.store.clips.get(key + '/' + audioId)?.author === id,
      hasAudio: (audioId: string) => this.store.clips.has(key + '/' + audioId),
      canHear: (listenerId: string, senderId: string) =>
        r.current?.matchId === matchId &&
        r.privacy !== 'public' &&
        [listenerId, senderId].every(
          (uid) => this.online.has(uid) && contains(r, uid) && !r.waiting.has(uid),
        ) &&
        !this.privatePair(listenerId, senderId) &&
        !this.profile(listenerId).muted.includes(senderId),
      emit: (data, to) => {
        if (r.current?.matchId !== matchId) return
        for (const id of r.members)
          if ((!to || to === id) && !r.waiting.has(id)) this.send(id, { type: 'game', matchId, data })
      },
      changed: () => {
        if (r.current?.matchId === matchId) r.current.dirty = true
      },
      finish: (scores) => {
        if (r.current?.matchId === matchId) this.finish(r, scores)
      },
    }
    this.beginRound(r, matchId, ctx)
  }
  private beginRound(r: Lobby, matchId: string, ctx?: GameContext) {
    if (r.phase === 'finished') this.metrics.rematches++
    this.metrics.starts++
    r.waiting.clear()
    r.ready.clear()
    r.results = undefined
    const api = ctx ? this.modules.get(r.game)!(ctx) : peerSession
    r.current = { matchId, api, startedAt: Date.now(), dirty: true, participants: new Set(r.members) }
    r.phase = 'playing'
    for (const uid of r.members) {
      api.join(this.public(uid))
      this.recent(uid, r.game)
    }
  }
  private closeMatch(r: Lobby) {
    const m = r.current
    r.current = undefined
    try {
      m?.api.dispose()
    } catch (e) {
      this.fault(e, r)
    }
  }
  private finish(r: Lobby, scores: Score[]) {
    const m = r.current
    if (!m) return
    const seen = new Set<string>()
    r.results = scores
      .filter((s) => {
        if (!m.participants.has(s.id) || seen.has(s.id) || !Number.isFinite(s.points)) return false
        seen.add(s.id)
        return true
      })
      .map(({ id, points, detail }) => ({ id, points: Math.trunc(points), detail: detail.slice(0, 160) }))
    for (const id of r.members)
      if (!seen.has(id) && m.participants.has(id)) r.results.push({ id, points: 0, detail: 'Round complete' })
    // Browser-reported results are only for this room's end screen.
    if (!r.peerHost) {
      this.store.result(m.matchId, r.game, r.results)
      this.metrics.results += r.results.length
      for (const { id } of r.results) this.cloud?.profile(this.profile(id))
    }
    this.closeMatch(r)
    r.phase = 'finished'
    r.waiting.clear()
    this.refresh()
  }
  private resolveVote(g: Group, now = Date.now()) {
    const v = g.vote
    if (!v) return
    const votes = Object.values(v.votes)
    const pass = votes.filter(Boolean).length > g.members.length / 2
    if (!pass && votes.length < g.members.length && v.until > now) return
    g.vote = undefined
    if (pass) {
      try {
        const peerHosted = this.isPeerHost(g.leader) && supportsSolo(v.game)
        this.create(
          g.leader,
          { type: 'create', game: v.game, options: v.options, direct: true, peerHosted },
          true,
        )
        this.metrics.switches++
      } catch (err) {
        if (!(err instanceof Rejection)) this.fault(err)
        g.members.forEach((id) =>
          this.error(
            id,
            err instanceof Rejection ? err.message : 'Could not load. Your party is still here.',
          ),
        )
      }
    } else g.members.forEach((id) => this.notice(id, 'No majority. Staying here.'))
    this.refresh()
  }
  action(id: string, a: HubAction) {
    const p = this.profile(id),
      r = this.members.get(id),
      g = this.groups.get(id)
    this.refresh()
    switch (a.type) {
      case 'profile':
        Object.assign(p, identity(a.name, a.avatar))
        this.store.update(p)
        this.cloud?.profile(p)
        return
      case 'favorite':
        check(getGame(a.game)?.published && typeof a.value === 'boolean')
        p.favorites = a.value ? unique(p.favorites, a.game) : minus(p.favorites, a.game)
        this.store.update(p)
        this.cloud?.profile(p)
        return
      case 'away':
        check(typeof a.value === 'boolean')
        if (a.value) this.away.add(id)
        else this.away.delete(id)
        return
      case 'friend': {
        const q = this.store.byHandle(label(a.handle, 32))
        check(q && q !== p && !this.privatePair(id, q.id), 'Profile not found.')
        this.sync(p, q, 'request')
        return
      }
      case 'social':
        return this.social(p, a)
      case 'party':
        this.newGroup(id)
        return
      case 'leaveParty':
        return this.leaveGroup(id)
      case 'leave':
        return this.leaveRoom(id)
      case 'create':
        return this.create(id, a)
      case 'join':
        return this.byCode(id, a.code, a.withParty === true)
      case 'public': {
        const target = this.rooms.get(a.room)
        check(target?.privacy === 'public', 'Room unavailable.')
        this.canJoin(id, target)
        this.add(id, target)
        return
      }
      case 'access': {
        const target = this.members.get(a.id)
        check(target && p.friends.includes(a.id) && this.online.has(a.id), 'Your friend left the room.')
        this.canJoin(id, target)
        if (
          target.privacy === 'public' ||
          (target.privacy === 'friends' && p.friends.includes(target.leader))
        )
          return this.add(id, target)
        this.cancelRequests(id)
        target.requests.set(id, Date.now() + 60_000)
        this.notice(target.leader, 'Someone wants to join your room.')
        this.notice(id, 'Request sent. It expires in one minute.')
        return
      }
      case 'approve': {
        check(
          r?.leader === id && (r.requests.get(a.id) || 0) > Date.now() && typeof a.allow === 'boolean',
          'Request expired.',
        )
        r.requests.delete(a.id)
        if (a.allow) {
          this.canJoin(a.id, r)
          this.add(a.id, r)
        } else this.notice(a.id, 'Access request declined.')
        return
      }
      case 'invite':
      case 'renew':
      case 'kick':
      case 'transfer': {
        check(a.target === 'party' || a.target === 'room')
        const channel = a.target === 'party' ? g : r
        check(channel, 'Create a party or room first.')
        if (a.type === 'invite') {
          check(
            p.friends.includes(a.id) &&
              !contains(channel, a.id) &&
              this.allowed(channel, a.id) &&
              this.online.has(a.id),
            denied,
          )
          check(channel.expires > Date.now(), expired)
          const list = (this.invitations.get(a.id) || []).filter((i) => i.code !== channel.code)
          list.unshift({
            from: player(p),
            code: channel.code,
            expires: channel.expires,
            game: a.target === 'room' ? r!.game : undefined,
          })
          this.invitations.set(a.id, list.slice(0, 12))
          this.notice(id, 'Invite sent.')
          return
        }
        check(channel.leader === id, 'Only the leader can do this.')
        if (a.type === 'renew') {
          Object.assign(channel, this.fresh())
          this.notice(id, 'Previous code revoked.')
          return
        }
        check(contains(channel, a.id) && a.id !== id)
        if (a.type === 'transfer') {
          check(a.target !== 'room' || !r?.peerHost, 'Browser hosting cannot be transferred.')
          check(this.online.has(a.id), 'That player disconnected.')
          channel.leader = a.id
        } else {
          const reason = label(a.reason, 120)
          channel.banned.add(a.id)
          this.error(a.id, 'You were removed. ' + reason)
          if (channel === g) this.leaveGroup(a.id)
          else this.leaveRoom(a.id)
        }
        return
      }
      case 'decline':
        this.invitations.set(
          id,
          (this.invitations.get(id) || []).filter((i) => i.code !== a.code),
        )
        return
      case 'ready':
        check(r && !activity(r) && typeof a.value === 'boolean')
        if (a.value) r.ready.add(id)
        else r.ready.delete(id)
        return
      case 'options': {
        check(r?.leader === id && !activity(r))
        const updated = rules(
          r.game,
          a.options ? { ...r.options, ...a.options } : r.options,
          a.max ?? (a.options ? undefined : r.max),
          a.privacy ?? r.privacy,
        )
        check(updated.max >= r.members.length, 'More players than seats.')
        check(!r.peerHost || updated.privacy === 'private', 'Browser hosting requires an invite-only room.')
        Object.assign(r, updated)
        r.ready = new Set([id])
        return
      }
      case 'start':
        check(r?.leader === id, 'Only the host can start the game.')
        return this.start(r, getGame(r.game)!)
      case 'end':
        check(r?.leader === id && r.current)
        check(!getGame(r.game)?.capabilities.includes('casino'), 'Leave the table or switch games instead.')
        check(!r.current.api.busy?.(), busy)
        return this.finish(r, r.current.api.scores?.() ?? [])
      case 'propose': {
        check(g && !g.vote, 'You need a party with no vote in progress.')
        const proposed = rules(a.game, a.options)
        check(g.members.length <= proposed.max, 'The party does not fit in this room.')
        check(
          g.members.every((uid) => !this.members.get(uid)?.current?.api.busy?.()),
          busy,
        )
        g.vote = {
          id: randomUUID(),
          proposer: id,
          game: a.game,
          options: proposed.options,
          until: Date.now() + 25_000,
          votes: { [id]: true },
        }
        return this.resolveVote(g)
      }
      case 'vote':
        check(
          g?.vote && g.vote.id === a.voteId && g.vote.until > Date.now() && typeof a.yes === 'boolean',
          'Voting has ended.',
        )
        check(!Object.hasOwn(g.vote.votes, id), 'Your vote was already counted.')
        g.vote.votes[id] = a.yes
        return this.resolveVote(g)
      case 'quick': {
        check(r || g, 'Join a party or room.')
        check(Number.isInteger(a.index) && quickMessages[a.index])
        for (const uid of (r || g)!.members)
          if (!this.profile(uid).muted.includes(id) && !this.privatePair(id, uid))
            this.send(uid, { type: 'quick', from: player(p), index: a.index })
        return
      }
      default:
        throw new Rejection('Unknown action.')
    }
  }
  private match(id: string, matchId: string) {
    const r = this.members.get(id)
    check(r && !r.waiting.has(id) && r.current && r.current.matchId === matchId, 'This match has ended.')
    return r
  }
  isPeerHost(id: string) {
    return this.members.get(id)?.peerHost === id
  }
  peer(id: string, roomId: string, to: string, data: string) {
    const r = this.members.get(id)
    check(
      r?.peerHost &&
        r.id === roomId &&
        id !== to &&
        (r.peerHost === id || r.peerHost === to) &&
        this.members.get(to) === r &&
        !r.waiting.has(id) &&
        !r.waiting.has(to),
      denied,
    )
    check(typeof data === 'string' && data.length > 0 && Buffer.byteLength(data) <= 128 * 1024)
    // Identity comes exclusively from the authenticated connection.
    // send() drops frames while the recipient is temporarily disconnected.
    this.send(to, { type: 'peer', roomId, from: id, data })
  }
  peerFinish(id: string, matchId: string, scores: Score[]) {
    const r = this.match(id, matchId)
    check(r.peerHost === id, 'Only the browser host can finish this match.')
    check(
      Array.isArray(scores) &&
        scores.length <= 64 &&
        scores.every(
          (s) =>
            s &&
            typeof s.id === 'string' &&
            Number.isFinite(s.points) &&
            Math.abs(s.points) <= Number.MAX_SAFE_INTEGER &&
            typeof s.detail === 'string' &&
            s.detail.length <= 1024 &&
            !/[\p{Cc}\p{Cf}]/u.test(s.detail),
        ),
      'Invalid match results.',
    )
    this.finish(r, scores)
  }
  async restore(id: string, game: string, revision: string) {
    check(
      ![...this.rooms.values()].some((r) => r.owner === id && r.game === game),
      'Everyone must leave the room before you can restore this project.',
    )
    await this.store.restore(id, game, revision)
  }
  audioProject(id: string, matchId: string, upload = false) {
    const r = this.match(id, matchId)
    check(getGame(r.game)?.permissions.includes('microphone'), 'Audio is unavailable.')
    if (upload) check(r.current!.api.canUpload?.(id), 'You cannot upload this take.')
    return r.owner + '/' + r.game
  }
  play(id: string, matchId: string, data: unknown) {
    const r = this.match(id, matchId)
    check(data && typeof data === 'object' && !Array.isArray(data))
    r.current!.api.action(id, data)
  }
  tick() {
    const t = performance.now()
    for (const r of this.rooms.values()) {
      try {
        r.current?.api.tick?.(1 / 60)
      } catch (e) {
        this.fault(e, r)
        this.finish(r, [])
      }
    }
    const dt = performance.now() - t
    this.tickSamples[this.metrics.ticks % 4096] = dt
    this.metrics.ticks++
    this.metrics.tickMs += dt
    this.metrics.maxTickMs = Math.max(dt, this.metrics.maxTickMs)
  }
  expire(now = Date.now()) {
    for (const [id, until] of this.reservations) {
      if (now < until) continue
      this.reservations.delete(id)
      this.leaveRoom(id)
      this.leaveGroup(id)
      this.invitations.delete(id)
    }
    for (const r of this.rooms.values())
      for (const [id, until] of r.requests)
        if (until <= now) {
          r.requests.delete(id)
          this.refresh()
        }
    for (const g of this.parties.values()) if (g.vote && g.vote.until <= now) this.resolveVote(g, now)
  }
  shutdown() {
    for (const r of this.rooms.values()) this.closeMatch(r)
  }
}
