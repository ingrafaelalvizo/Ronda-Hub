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
  type Choice,
  type Party,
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
  rev: number // grows with every change worth keeping
  saved: string
  banned: Set<string>
  privacy: Privacy
  ready: Set<string>
  requests: Map<string, number>
}
type Group = Channel & { pick?: Choice; ideas: Map<string, string>; last?: Party['last'] }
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
  phase: Phase
  waiting: Set<string>
  watching: Map<string, string>
  current?: Session
  results?: Score[]
}
// What survives the server itself: who is together, under which code, and a match that runs in a browser.
type Together = Pick<Channel, 'id' | 'leader' | 'members' | 'code' | 'rev' | 'privacy'> & {
  players: Player[]
  banned: string[]
}
export type Kept =
  | (Together & { kind: 'party'; pick?: Choice; last?: Party['last'] })
  | (Together & {
      kind: 'room'
      owner: string
      peerHost?: string
      game: string
      options: GameOptions
      max: number
      phase: Phase
      waiting: string[]
      results?: Score[]
      match?: { id: string; startedAt: number; participants: string[] }
    })
export type Keeper = {
  save: (doc: Kept) => void
  drop: (id: string) => void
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
const partyMax = 12
const privacies: Privacy[] = ['private', 'friends', 'public']
const expired = 'This code was revoked or its party has ended. Ask for a new invite.'
const denied = 'You do not have permission to join.'
const leaveFirst = 'Leave your current room first.'
const busy = 'Recording in progress. Wait for it to finish.'
const full = 'The room is full. Try again later.'
const unique = (arr: string[], id: string) => (arr.includes(id) ? arr : [...arr, id])
const minus = (arr: string[], id: string) => arr.filter((i) => i !== id)
const contains = (c: Channel, id: string) => c.members.includes(id)
const activity = (r: Lobby) => r.phase === 'playing' && !!r.current
// How long a player who lost the connection keeps what they had.
const handoff = 45_000 // after this the party gets another owner, so it is never stuck
const seatTTL = 2 * 60_000 // the seat in a running game
const partyTTL = 30 * 60_000 // the place in the party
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
  check(privacies.includes(privacy))
  return { options, max: max ?? limit, privacy, game: id }
}

export class Hub {
  rooms = new Map<string, Lobby>()
  parties = new Map<string, Group>()
  online = new Map<string, (m: ServerMessage) => void>()
  private away = new Set<string>()
  private gone = new Map<string, number>() // when a player lost the connection
  private ended = new Set<string>() // parties and rooms that everybody left. They must not come back
  keeper?: Keeper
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
    return {
      id: randomUUID(),
      leader,
      members: [leader],
      rev: 0,
      saved: '',
      code: this.freshCode(),
      banned: new Set(),
      privacy: 'private',
      ready: new Set(),
      requests: new Map(),
    }
  }
  private freshCode() {
    let code: string
    do {
      code = Array.from({ length: 6 }, () => codeChars[randomInt(codeChars.length)]).join('')
    } while (this.lookup(this.rooms, code) || this.lookup(this.parties, code))
    return code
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
    // A party is the door to whatever it is playing.
    const g = this.groups.get(id)
    const door = g ?? r
    if (door && this.allowed(door, p.id) && !contains(door, p.id)) {
      const ask = this.mustAsk(p.id, door)
      const live = g ? this.live(g) : r
      if (!ask) f.game = live?.game ?? g?.pick?.game
      f.action =
        door.members.length >= (g ? partyMax : r!.max)
          ? 'full'
          : ask
            ? 'ask'
            : live && activity(live) && !getGame(live.game)?.lateJoin
              ? 'wait'
              : 'join'
    }
    return f
  }
  private mustAsk(id: string, c: Channel) {
    return (
      c.privacy === 'private' || (c.privacy === 'friends' && !this.profile(id).friends.includes(c.leader))
    )
  }
  // The room where a party is playing. Someone may have stepped out of it, even the leader.
  private live(g: Group) {
    for (const uid of [g.leader, ...g.members]) {
      const r = this.members.get(uid)
      if (r && contains(g, r.leader)) return r
    }
  }
  // Whoever leads the party also leads its game.
  private align(g: Group) {
    const r = this.members.get(g.leader)
    if (r && !r.peerHost && contains(g, r.leader)) r.leader = g.leader
  }
  private watched(r: Lobby, id: string) {
    const plays = (uid: string | undefined) => !!uid && contains(r, uid) && !r.waiting.has(uid)
    const choice = r.watching.get(id)
    return plays(choice) ? choice : plays(r.leader) ? r.leader : r.members.find(plays)
  }
  private validInvitation(id: string, item: Invitation) {
    const c = item.game ? this.lookup(this.rooms, item.code) : this.lookup(this.parties, item.code)
    return c && contains(c, item.from.id) && this.allowed(c, id) && !contains(c, id)
  }
  snapshot(id: string): HubState {
    const p = this.profile(id),
      g = this.groups.get(id),
      r = this.members.get(id)
    const visible = (other: string) => !this.privatePair(id, other)
    const member = (uid: string, c: Channel, room?: Lobby): Member => ({
      ...this.public(uid),
      online: this.online.has(uid),
      ready: c.ready.has(uid),
      waiting: !!room?.waiting.has(uid),
    })
    const summary = (c: Channel) => ({
      id: c.id,
      code: c.code,
      leader: c.leader,
      privacy: c.privacy,
      requests: c.leader === id ? [...c.requests.keys()].filter(visible).map(this.public) : [],
    })
    const open = (c: Channel) => c.privacy === 'public' && this.allowed(c, id)
    const live = g && this.live(g)
    const invitations = (this.invitations.get(id) || []).filter((inv) => this.validInvitation(id, inv))
    this.invitations.set(id, invitations)
    return {
      me: user(p),
      googleSignIn: !!this.cloud,
      sync: this.cloud?.status(id),
      temporary: this.temporary,
      browserGames: this.temporary || process.env.RONDA_BROWSER_GAMES === '1',
      friends: p.friends.filter(visible).map((fid) => this.describe(p, fid)),
      incoming: p.incoming.filter(visible).map(this.public),
      outgoing: [...this.store.users.values()]
        .filter((o) => o.incoming.includes(id) && visible(o.id))
        .map(player),
      blocked: p.blocked.map(this.public),
      muted: p.muted,
      invitations,
      rooms: [
        ...[...this.parties.values()].filter(open).map((c) => {
          const at = this.live(c)
          return {
            id: c.id,
            game: at?.game ?? c.pick?.game,
            max: partyMax,
            phase: at?.phase ?? ('lobby' as const),
            count: c.members.length,
            host: this.public(c.leader),
          }
        }),
        ...[...this.rooms.values()]
          .filter((c) => open(c) && !this.groups.has(c.leader))
          .map((c) => ({
            id: c.id,
            game: c.game,
            max: c.max,
            phase: c.phase,
            count: c.members.length,
            host: this.public(c.leader),
          })),
      ],
      party: g && {
        ...summary(g),
        members: g.members.map((uid) => member(uid, g)),
        pick: g.pick,
        ideas: Object.fromEntries(g.ideas),
        last: g.last,
        live: live && {
          game: live.game,
          phase: live.phase,
          count: live.members.length,
          spectate: activity(live) && !getGame(live.game)?.lateJoin,
        },
      },
      room: r && {
        ...summary(r),
        peerHost: r.peerHost,
        game: r.game,
        options: r.options,
        max: r.max,
        phase: r.phase,
        members: r.members.map((uid) => member(uid, r, r)),
        watching: Object.fromEntries([...r.waiting].map((uid) => [uid, this.watched(r, uid) ?? ''])),
        matchId: r.current?.matchId,
        startedAt: r.current?.startedAt,
        results: r.results,
      },
    }
  }
  private view(r: Lobby, id: string) {
    const m = r.current
    if (!m || r.peerHost || !this.online.has(id)) return
    const at = Date.now()
    if (!r.waiting.has(id))
      return this.send(id, { type: 'view', matchId: m.matchId, at, state: m.api.view(id) })
    const target = this.watched(r, id)
    if (target)
      this.send(id, {
        type: 'view',
        matchId: m.matchId,
        at,
        state: (m.api.watch ?? m.api.view)(target),
        eyes: target,
      })
  }
  refresh() {
    this.dirty = true
  }
  flush() {
    if (this.dirty) {
      this.dirty = false
      for (const id of this.online.keys()) this.send(id, { type: 'state', state: this.snapshot(id) })
      // A copy without anybody in it must not overtake the one that is in use elsewhere.
      if (this.keeper)
        for (const c of [...this.parties.values(), ...this.rooms.values()])
          if (c.members.some((uid) => this.online.has(uid))) this.keep(c)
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
  private doc(c: Group | Lobby): Kept {
    const { id, leader, members, code, rev, privacy } = c
    const common = { id, leader, members, code, rev, privacy, banned: [...c.banned] }
    if (!('phase' in c)) {
      const named = [...members, ...(c.last?.results.map((s) => s.id) ?? [])]
      return { ...common, kind: 'party', pick: c.pick, last: c.last, players: this.named(named) }
    }
    // A simulation on this server ends with it. Its players find their room open for the next round.
    const match = c.peerHost ? c.current : undefined
    return {
      ...common,
      kind: 'room',
      owner: c.owner,
      peerHost: c.peerHost,
      game: c.game,
      options: c.options,
      max: c.max,
      phase: c.current && !match ? 'lobby' : c.phase,
      waiting: match ? [...c.waiting] : [],
      results: c.results,
      match: match && {
        id: match.matchId,
        startedAt: match.startedAt,
        participants: [...match.participants],
      },
      players: this.named([...members, c.owner]),
    }
  }
  private named(ids: string[]) {
    return [...new Set(ids)].filter((uid) => this.store.users.has(uid)).map(this.public)
  }
  private keep(c: Group | Lobby) {
    const now = JSON.stringify({ ...this.doc(c), rev: 0 })
    if (now === c.saved) return
    c.saved = now
    c.rev++
    this.keeper!.save(this.doc(c))
  }
  // Hand everything out again, so that what players carry never gets old.
  keepAll() {
    for (const c of [...this.parties.values(), ...this.rooms.values()]) if (c.rev) this.keeper?.save(this.doc(c))
  }
  private forget(c: Channel, timedOut: boolean) {
    // After a timeout here it can still be alive on another instance.
    if (!timedOut) this.ended.add(c.id)
    if (this.ended.size > 5000) this.ended.delete(this.ended.values().next().value!)
    this.keeper?.drop(c.id)
  }
  // Bring back a party or a room after the server changed underneath it. `bearer` brought the copy along.
  revive(doc: Kept, bearer?: string, now = Date.now()) {
    const party = doc.kind === 'party'
    const index: Map<string, Group | Lobby> = party ? this.groups : this.members
    const here: Group | Lobby | undefined = (party ? this.parties : this.rooms).get(doc.id)
    if (this.ended.has(doc.id) || (bearer && !doc.members.includes(bearer))) return false
    if (here && here.rev > doc.rev) return false
    if (here && here.rev === doc.rev && (!bearer || contains(here, bearer))) return false
    if (!party && (!getGame(doc.game)?.published || !this.modules.has(doc.game))) return false
    for (const p of doc.players) this.store.recall(p)
    const members = doc.members.filter((uid) => {
      const at = index.get(uid)
      return this.store.users.has(uid) && (!at || at === here)
    })
    if (!members.length || (bearer && !members.includes(bearer))) return false
    const taken = this.lookup(this.rooms, doc.code) ?? this.lookup(this.parties, doc.code)
    const common = {
      id: doc.id,
      members,
      leader: members.includes(doc.leader) ? doc.leader : members[0],
      code: taken && taken !== here ? this.freshCode() : doc.code,
      rev: doc.rev,
      saved: '',
      privacy: doc.privacy,
      banned: new Set(doc.banned),
      ready: new Set<string>(),
      requests: new Map<string, number>(),
    }
    let c: Group | Lobby
    if (doc.kind === 'party') {
      const pick = doc.pick && getGame(doc.pick.game)?.published ? doc.pick : undefined
      const g: Group = { ...common, pick, last: doc.last, ideas: new Map() }
      this.parties.set(g.id, (c = here ? Object.assign(here as Group, g) : g))
    } else {
      // Nobody can go on with a match whose host is not part of it.
      if (doc.peerHost && !members.includes(doc.peerHost)) return false
      const m = doc.match
      const r: Lobby = {
        ...common,
        owner: doc.owner,
        peerHost: doc.peerHost,
        game: doc.game,
        options: doc.options,
        max: doc.max,
        phase: doc.phase,
        results: doc.results,
        waiting: new Set(doc.waiting),
        watching: new Map(),
        current: m && {
          matchId: m.id,
          startedAt: m.startedAt,
          api: peerSession,
          dirty: false,
          participants: new Set(m.participants),
        },
      }
      this.rooms.set(r.id, (c = here ? Object.assign(here as Lobby, r) : r))
    }
    for (const [uid, at] of index) if (at === c && !members.includes(uid)) index.delete(uid)
    for (const uid of members) {
      index.set(uid, c)
      if (!this.online.has(uid) && !this.gone.has(uid)) this.gone.set(uid, now)
    }
    this.refresh()
    return true
  }
  connect(id: string, send: (m: ServerMessage) => void) {
    this.online.set(id, send)
    if (this.gone.delete(id)) this.metrics.reconnects++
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
    this.gone.set(id, now)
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
    const g: Group = { ...this.channel(id), ideas: new Map() }
    this.parties.set(g.id, g)
    this.groups.set(id, g)
    return g
  }
  private remove(c: Channel, id: string) {
    c.members = minus(c.members, id)
    c.ready.delete(id)
    if (c.leader === id && c.members.length)
      c.leader = c.members.find((uid) => this.online.has(uid)) ?? c.members[0]
  }
  leaveGroup(id: string, timedOut = false) {
    const g = this.groups.get(id)
    if (!g) return
    this.groups.delete(id)
    this.remove(g, id)
    if (!g.members.length) {
      this.parties.delete(g.id)
      this.forget(g, timedOut)
    } else {
      g.ideas.delete(id)
      this.align(g)
    }
    this.refresh()
  }
  leaveRoom(id: string, switching: string[] = [], timedOut = false) {
    const r = this.members.get(id)
    if (!r) return
    if (r.peerHost === id) {
      // A new leader cannot recover the original worker's private state.
      this.closeMatch(r)
      this.rooms.delete(r.id)
      this.forget(r, timedOut)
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
    r.waiting.delete(id)
    r.watching.delete(id)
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
      this.forget(r, timedOut)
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
    for (const c of [...this.rooms.values(), ...this.parties.values()]) c.requests.delete(id)
  }
  private add(id: string, r: Lobby) {
    this.cancelRequests(id)
    this.members.set(id, r)
    r.members.push(id)
    this.metrics.joins++
    const g = this.groups.get(id)
    if (g) this.align(g)
    if (!r.current) return
    if (getGame(r.game)?.lateJoin || r.current.api.open?.()) this.seat(id, r, r.current)
    else r.waiting.add(id)
    r.current.dirty = true
  }
  private seat(id: string, r: Lobby, m: Session) {
    r.waiting.delete(id)
    r.watching.delete(id)
    m.participants.add(id)
    m.api.join(this.public(id))
    m.dirty = true
    this.recent(id, r.game)
  }
  private enter(id: string, g: Group) {
    check(!this.groups.has(id), 'Leave your current party first.')
    check(this.allowed(g, id), denied)
    check(g.members.length < partyMax, 'Party full.')
    this.cancelRequests(id)
    g.members.push(id)
    this.groups.set(id, g)
  }
  // Join a party and, if there is a seat, the game it is playing.
  private walkIn(id: string, g: Group) {
    const room = this.live(g),
      here = this.members.get(id)
    check(!here || here === room, leaveFirst)
    this.enter(id, g)
    if (!room || here) return
    if (room.members.length < room.max && this.allowed(room, id)) this.add(id, room)
    else this.notice(id, 'This game is full. You can join the next one.')
  }
  private byCode(id: string, code: string, withParty = false) {
    code = label(code, 12).toUpperCase()
    const room = this.lookup(this.rooms, code)
    let g = this.lookup(this.parties, code)
    const invitation = room || g
    check(invitation, expired)
    check(this.allowed(invitation, id), denied)
    if (room && room.privacy === 'friends')
      check(this.profile(id).friends.includes(room.leader), 'Only the host’s friends can join.')
    if (room && withParty) g = this.groups.get(room.leader)
    if (!room) return this.walkIn(id, g!)
    if (g || withParty) {
      check(!this.groups.has(id), 'Leave your current party first.')
      if (g) check(this.allowed(g, id) && g.members.length < partyMax, denied)
    }
    this.canJoin(id, room)
    if (withParty) this.enter(id, g ?? this.newGroup(room.leader))
    this.add(id, room)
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
    check(!g || g.leader === id, 'The party leader picks the game.')
    const members = g ? g.members.filter(this.here) : [id]
    const r: Lobby = {
      ...this.channel(id),
      ...rules(a.game, a.options, a.max, a.privacy),
      phase: 'lobby',
      owner: id,
      members,
      ready: new Set([id]),
      waiting: new Set(),
      watching: new Map(),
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
          if (!to || to === (r.waiting.has(id) ? this.watched(r, id) : id))
            this.send(id, { type: 'game', matchId, data })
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
    r.watching.clear()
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
    r.watching.clear()
    const g = this.groups.get(r.leader)
    if (g)
      g.last = {
        game: r.game,
        options: r.options,
        results: r.results.map((s) => ({ ...s, name: this.profile(s.id).name })),
      }
    this.refresh()
  }
  // Connected, or back any second now. Somebody who left their computer does not hold up the others.
  private here = (id: string) => this.online.has(id) || Date.now() - (this.gone.get(id) ?? 0) < handoff
  private choose(g: Group, game: string, options?: GameOptions, browser = false) {
    check(typeof browser === 'boolean')
    const { options: full, max } = rules(game, options)
    check(!browser || supportsSolo(game), 'This game needs a server-hosted room.')
    check(g.members.filter(this.here).length <= max, 'Your party is too large for this mode.')
    g.pick = { game, options: full, browser }
    g.ready = new Set()
  }
  private launch(g: Group) {
    const { leader: id, pick } = g,
      r = this.members.get(id)
    check(pick, 'Pick a game first.')
    check(!r?.current, 'Finish this round first.')
    const game = getGame(pick.game)!
    const [min, max] = game.limits(pick.options)
    const members = g.members.filter(this.here)
    check(members.length >= min, `Requires at least ${min} players.`)
    check(members.length <= max, 'Your party is too large for this mode.')
    const played = !!g.last || !!r
    // Browser hosting only exists for invited players.
    const privacy = pick.browser ? 'private' : g.privacy
    if (r && r.leader === id && r.game === pick.game && !!r.peerHost === pick.browser) {
      check(new Set([...r.members, ...members]).size <= max, full)
      for (const uid of members)
        if (!contains(r, uid)) {
          this.leaveRoom(uid)
          this.add(uid, r)
        }
      Object.assign(r, rules(pick.game, pick.options, undefined, privacy))
      this.start(r, game)
    } else
      this.create(
        id,
        {
          type: 'create',
          game: pick.game,
          options: pick.options,
          privacy,
          direct: true,
          peerHosted: pick.browser,
        },
        true,
      )
    g.ready = new Set()
    if (played) this.metrics.switches++
  }
  private gather(g: Group) {
    const r = this.live(g)
    check(r && r.leader === g.leader, 'The party is not in a game.')
    check(!r.current?.api.busy?.(), busy)
    if (r.current) this.finish(r, r.current.api.scores?.() ?? [])
    const party = [...g.members]
    // The leader goes last, so that the room keeps its leader until the party is out.
    for (const uid of [...minus(party, g.leader), g.leader])
      if (this.members.get(uid) === r) this.leaveRoom(uid, party)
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
      case 'party': {
        check(!a.privacy || privacies.includes(a.privacy))
        check(!r || r.leader === id, 'Ask the host to create a party.')
        // Settle the choice first. A rejected one must not leave an empty party behind.
        if (a.game) rules(a.game, a.options)
        const made = this.newGroup(id)
        made.privacy = a.privacy ?? r?.privacy ?? 'private'
        if (a.game) this.choose(made, a.game, a.options, a.peerHosted)
        else if (r) this.choose(made, r.game, r.options, !!r.peerHost)
        return
      }
      case 'open':
        check(g?.leader === id, 'Only the leader can do this.')
        check(privacies.includes(a.privacy))
        g.privacy = a.privacy
        if (r?.leader === id && !r.peerHost) r.privacy = a.privacy
        return
      case 'pick':
        check(g?.leader === id, 'The party leader picks the game.')
        return this.choose(g, a.game, a.options, a.peerHosted)
      case 'suggest':
        check(g, 'You need a party first.')
        check(getGame(a.game), 'Game unavailable.')
        if (g.ideas.get(id) === a.game) g.ideas.delete(id)
        else {
          g.ideas.set(id, a.game)
          if (g.leader !== id) this.notice(g.leader, p.name + ' suggests ' + getGame(a.game)!.name + '.')
        }
        return
      case 'launch':
        check(g?.leader === id, 'Only the leader can start the game.')
        return this.launch(g)
      case 'gather':
        check(g?.leader === id, 'Only the leader can do this.')
        return this.gather(g)
      case 'rejoin': {
        const target = g && this.live(g)
        check(target, 'The party is not in a game.')
        this.canJoin(id, target)
        return this.add(id, target)
      }
      case 'watch':
        check(r?.current && r.waiting.has(id) && contains(r, a.id) && !r.waiting.has(a.id))
        r.watching.set(id, a.id)
        r.current.dirty = true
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
        const party = this.parties.get(a.room)
        if (party?.privacy === 'public') return this.walkIn(id, party)
        const target = this.rooms.get(a.room)
        check(target?.privacy === 'public', 'Room unavailable.')
        this.canJoin(id, target)
        this.add(id, target)
        return
      }
      case 'access': {
        const party = this.groups.get(a.id)
        const target = party ?? this.members.get(a.id)
        check(target && p.friends.includes(a.id) && this.online.has(a.id), 'Your friend left the room.')
        if (party) {
          check(!r, leaveFirst)
          check(!g, 'Leave your current party first.')
          check(this.allowed(party, id), denied)
          check(party.members.length < partyMax, 'Party full.')
        } else this.canJoin(id, target as Lobby)
        if (!this.mustAsk(id, target)) return party ? this.walkIn(id, party) : this.add(id, target as Lobby)
        this.cancelRequests(id)
        target.requests.set(id, Date.now() + 60_000)
        this.notice(target.leader, p.name + ' wants to join you.')
        this.notice(id, 'Request sent. It expires in one minute.')
        return
      }
      case 'approve': {
        const waits = (c?: Channel) => c?.leader === id && (c.requests.get(a.id) || 0) > Date.now()
        check((waits(g) || waits(r)) && typeof a.allow === 'boolean', 'Request expired.')
        const party = waits(g)
        ;(party ? g : r)!.requests.delete(a.id)
        if (!a.allow) this.notice(a.id, 'Access request declined.')
        else if (party) this.walkIn(a.id, g!)
        else {
          this.canJoin(a.id, r!)
          this.add(a.id, r!)
        }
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
          const list = (this.invitations.get(a.id) || []).filter((i) => i.code !== channel.code)
          list.unshift({
            from: player(p),
            code: channel.code,
            game: a.target === 'room' ? r!.game : undefined,
          })
          this.invitations.set(a.id, list.slice(0, 12))
          this.notice(id, 'Invite sent.')
          return
        }
        check(channel.leader === id, 'Only the leader can do this.')
        if (a.type === 'renew') {
          channel.code = this.freshCode()
          this.notice(id, 'Previous code revoked.')
          return
        }
        check(contains(channel, a.id) && a.id !== id)
        if (a.type === 'transfer') {
          check(a.target !== 'room' || !r?.peerHost, 'Browser hosting cannot be transferred.')
          check(this.online.has(a.id), 'That player disconnected.')
          channel.leader = a.id
          if (channel === g) this.align(g)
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
      case 'ready': {
        const c = r ?? g
        check(c && !(r && activity(r)) && typeof a.value === 'boolean')
        if (a.value) c.ready.add(id)
        else c.ready.delete(id)
        return
      }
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
  playing(id: string, matchId: string) {
    const r = this.members.get(id)
    return !!r && !r.waiting.has(id) && r.current?.matchId === matchId
  }
  private match(id: string, matchId: string) {
    check(this.playing(id, matchId), 'This match has ended.')
    return this.members.get(id)!
  }
  together(a: string, b: string, roomId: string) {
    const r = this.members.get(a)
    return r?.id === roomId && this.members.get(b) === r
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
        this.members.get(to) === r,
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
        if (r.waiting.size && r.current?.api.open?.()) {
          for (const id of [...r.waiting]) this.seat(id, r, r.current)
          this.refresh()
        }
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
    for (const [id, since] of this.gone) {
      const away = now - since
      if (away < handoff) continue
      const g = this.groups.get(id)
      if (g) this.succeed(g, id)
      const r = this.members.get(id)
      if (r && !r.peerHost) this.succeed(r, id)
      if (away >= seatTTL) this.leaveRoom(id, [], true)
      if (away < partyTTL) continue
      this.gone.delete(id)
      this.leaveGroup(id, true)
      this.invitations.delete(id)
    }
    for (const c of [...this.rooms.values(), ...this.parties.values()])
      for (const [id, until] of c.requests)
        if (until <= now) {
          c.requests.delete(id)
          this.refresh()
        }
  }
  // Players whose friends vanished a moment ago. On a host with several instances they may just be elsewhere.
  parted(now = Date.now()) {
    const ids = new Set<string>()
    for (const c of [...this.parties.values(), ...this.rooms.values()]) {
      const recent = c.members.some((uid) => {
        const away = now - (this.gone.get(uid) ?? 0)
        return away > 3000 && away < handoff
      })
      if (!recent) continue
      for (const uid of c.members) {
        const r = this.members.get(uid)
        // A match on this server cannot move, so its players stay.
        if (this.online.has(uid) && (!r?.current || r.peerHost)) ids.add(uid)
      }
    }
    return ids
  }
  // Somebody who is here takes over from an owner who dropped out. The owner keeps their place.
  private succeed(c: Group | Lobby, id: string) {
    const next = c.leader === id && c.members.find((uid) => this.online.has(uid))
    if (!next) return
    c.leader = next
    if (!('phase' in c)) this.align(c)
    this.notice(next, 'The owner lost the connection. You lead for now.')
    this.refresh()
  }
  shutdown() {
    for (const r of this.rooms.values()) this.closeMatch(r)
  }
}
