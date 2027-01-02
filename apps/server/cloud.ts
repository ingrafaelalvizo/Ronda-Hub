import { z } from 'zod'
import { creatureSchema } from '../../games/ocean/save'
import type { Stats } from '../../packages/contracts'
import {
  cleanSave,
  isSaved,
  progressOf,
  type Json,
  type Saved,
  type SavedCopy,
  type SyncStatus,
} from '../../packages/contracts/progress'
import { check, digest, type Profile, type Store } from './store'

const nickname = z
  .string()
  .trim()
  .min(1)
  .max(24)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u)
const avatarIndex = z.int().min(0).max(7)
const gameId = /^(?!constructor$)[a-z][a-z0-9-]{1,39}$/
const maxList = 64
export const maxStats = 16_000

// The exact fields of one Firestore document. Lists and records travel as short strings, so the rules can
// bound every value and Firestore has almost nothing to index.
export type CloudDoc = {
  version: 2
  rev: number
  updated: number
  name: string
  avatar: number
  favorites: string
  recent: string
  stats: string
  saves: Record<string, string>
}
export type CloudData = {
  name: string
  avatar: number
  favorites: string[]
  recent: string[]
  stats: Record<string, Stats>
  saves: Partial<Record<Saved, SavedCopy>>
}
type Loaded = { data: CloudData; rev: number; kept: Record<string, string> }

export type CloudFault = 'denied' | 'token' | 'conflict' | 'offline'
export class CloudError extends Error {
  constructor(
    readonly kind: CloudFault,
    message = kind as string,
  ) {
    super(message)
  }
}
export type Identity = { uid: string; expires: number; verified: boolean }
export type Remote = { data: unknown; stamp: unknown }
export interface ProfileBackend {
  apiKey: string
  test?: string // address of the fake Firebase used by the automated tests
  ownerMode?: boolean // requests carry the player's own ID token instead of Admin credentials
  verify: (token: string) => Promise<Identity>
  read: (uid: string, token: string) => Promise<Remote | undefined>
  // Fails with 'conflict' unless the stored document still has this stamp. No stamp means it must not exist.
  write: (uid: string, doc: CloudDoc, stamp: unknown, token: string) => Promise<unknown>
}

const statsSchema = z.object({
  played: z.int().min(0),
  best: z.number(),
  last: z.number(),
  detail: z.string().max(160).default(''),
  achievements: z.array(z.string().max(60)).max(40).default([]),
})
const docSchema = z.object({
  version: z.literal(2),
  rev: z.int().min(0),
  name: nickname,
  avatar: avatarIndex,
  favorites: z.string().max(3000),
  recent: z.string().max(1000),
  stats: z.string().max(maxStats),
  saves: z.record(z.string(), z.string()),
})
const oldSchema = z.object({
  version: z.literal(1),
  name: nickname,
  avatar: avatarIndex,
  ocean: creatureSchema.optional(),
})
const list = (text: string, max: number) =>
  [...new Set(text.split(','))].filter((id) => gameId.test(id)).slice(0, max)

export function validSave(game: string, value: unknown): Json | undefined {
  const data = cleanSave(game, value)
  return game === 'ocean' ? creatureSchema.safeParse(data).data : data
}
export function blank(name: string, avatar: number): CloudData {
  return { name, avatar, favorites: [], recent: [], stats: {}, saves: {} }
}
const played = (d: CloudData) => Object.keys(d.stats).length + Object.keys(d.saves).length > 0
const empty = (d: CloudData) => !played(d) && !d.favorites.length
function readStats(json: string) {
  const stats: Record<string, Stats> = {}
  for (const [game, value] of Object.entries(JSON.parse(json) as Json)) {
    const s = statsSchema.safeParse(value).data
    if (s && gameId.test(game)) stats[game] = s
  }
  return stats
}
// An unknown version throws: a newer release wrote it and this one must leave it alone.
export function unpack(raw: unknown): Loaded {
  if ((raw as Json | undefined)?.version === 1) {
    const { name, avatar, ocean } = oldSchema.parse(raw)
    const data = blank(name, avatar)
    if (ocean) data.saves.ocean = { at: 1, data: ocean }
    return { data, rev: 0, kept: {} }
  }
  const doc = docSchema.parse(raw)
  const data = blank(doc.name, doc.avatar)
  data.favorites = list(doc.favorites, maxList)
  data.recent = list(doc.recent, 12)
  data.stats = readStats(doc.stats)
  const kept: Record<string, string> = {}
  for (const [game, text] of Object.entries(doc.saves)) {
    if (!gameId.test(game)) continue
    try {
      const { at, data: save } = JSON.parse(text)
      const clean = validSave(game, save)
      check(clean && isSaved(game) && Number.isSafeInteger(at) && at > 0)
      data.saves[game] = { at, data: clean }
    } catch {
      // Written by another version. Carry it along untouched until this player makes a new save.
      kept[game] = text
    }
  }
  return { data, rev: doc.rev, kept }
}
export function pack(data: CloudData, rev: number, kept: Record<string, string> = {}): CloudDoc {
  const entries = Object.entries(data.stats)
  let stats = JSON.stringify(data.stats)
  // Hundreds of bytes per game at most. Drop the least played ones if it ever grows too long.
  for (
    const sorted = entries.sort((a, b) => b[1].played - a[1].played);
    Buffer.byteLength(stats) > maxStats;
  ) {
    sorted.pop()
    stats = JSON.stringify(Object.fromEntries(sorted))
  }
  const saves = { ...kept }
  for (const [game, save] of Object.entries(data.saves)) saves[game] = JSON.stringify(save)
  return {
    version: 2,
    rev,
    updated: Date.now(),
    name: data.name,
    avatar: data.avatar,
    favorites: data.favorites.slice(0, maxList).join(','),
    recent: data.recent.slice(0, 12).join(','),
    stats,
    saves,
  }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
function mergeStats(base: Stats | undefined, mine: Stats, theirs: Stats): Stats {
  return {
    played: theirs.played + Math.max(0, mine.played - (base?.played ?? 0)),
    best: Math.max(mine.best, theirs.best),
    last: mine.last,
    detail: mine.detail,
    achievements: [...new Set([...theirs.achievements, ...mine.achievements])].slice(0, 40),
  }
}
// base is what both sides started from. Lists the games where the other device had more progress.
export function merge(base: CloudData, mine: CloudData, theirs: CloudData) {
  const data: CloudData = { ...theirs, stats: { ...theirs.stats }, saves: { ...theirs.saves } }
  if (mine.name !== base.name || mine.avatar !== base.avatar) {
    data.name = mine.name
    data.avatar = mine.avatar
  }
  if (!same(mine.favorites, base.favorites)) data.favorites = mine.favorites
  if (!same(mine.recent, base.recent)) data.recent = mine.recent
  for (const [game, s] of Object.entries(mine.stats)) {
    const other = theirs.stats[game],
      old = base.stats[game]
    if (!same(s, old)) data.stats[game] = other ? mergeStats(old, s, other) : s
  }
  const older: Saved[] = []
  for (const game of Object.keys(mine.saves) as Saved[]) {
    const s = mine.saves[game]!,
      other = theirs.saves[game]
    if (same(s, base.saves[game])) continue
    if (!other || same(other, base.saves[game]) || progressOf(game, s.data) >= progressOf(game, other.data))
      data.saves[game] = { at: Math.max(s.at, (other?.at ?? 0) + 1), data: s.data }
    else if (!same(s.data, other.data)) older.push(game)
  }
  return { data, older }
}

type Entry = {
  id: string
  uid: string
  store: Store
  token: string
  expires: number // of the ID token, epoch ms
  verified: boolean
  data: CloudData
  base: CloudData // last copy known to be in Firestore
  kept: Record<string, string>
  rev: number
  stamp: unknown
  read: boolean // false until the cloud copy was seen. Nothing is written before that.
  checked: number
  locked: boolean // written by a newer version of Ronda
  fault?: CloudFault
  told: boolean
  gone: boolean // signed out
  asked: number
  next: number
  failures: number
  urgent: boolean
  timer?: NodeJS.Timeout
  saving?: Promise<void>
  offer?: { data: CloudData; until: number }
}
const wait = 3000,
  gap = 25_000,
  rare = 10 * 60_000

// One Ronda process owns the games and the latest progress of each signed-in player. The embedded database
// keeps a second copy, so a failed upload or a crash costs nothing on a server with a disk.
export class CloudProfiles {
  private entries = new Map<string, Entry>()
  private opening = new Map<string, Promise<{ entry: Entry; fresh: boolean }>>()
  private closing = false
  onChange = (_id: string) => {}
  onNotice = (_id: string, _message: string) => false // whether the player is here to read it
  onToken = (_id: string) => {}
  constructor(readonly backend: ProfileBackend) {}

  async login(
    store: Store,
    token: string,
    guest: Profile | undefined,
    fallback = { name: 'Player', avatar: 0 },
  ) {
    const who = await this.backend.verify(token)
    const key = digest(who.uid)
    let opening = this.opening.get(key)
    if (!opening) {
      opening = this.open(store, token, who, key, guest, fallback).finally(() => this.opening.delete(key))
      this.opening.set(key, opening)
    }
    const { entry, fresh } = await opening
    this.renew(entry, token, who)
    return { profile: store.users.get(entry.id)!, fresh, offer: !!entry.offer }
  }
  private async open(
    store: Store,
    token: string,
    who: Identity,
    key: string,
    guest: Profile | undefined,
    fallback: Pick<Profile, 'name' | 'avatar'>,
  ) {
    const known = await store.cloudUser(key)
    const live = known && this.entries.get(known.profile.id)
    if (live) {
      this.renew(live, token, who)
      if (Date.now() - live.checked > 30_000) await this.pull(live)
      const fresh = !played(live.data)
      if (guest) this.welcome(live, guest)
      return { entry: live, fresh }
    }
    const from = guest ?? fallback
    const start = blank(from.name, from.avatar)
    const entry: Entry = {
      id: '',
      uid: who.uid,
      store,
      token,
      expires: who.expires,
      verified: who.verified,
      data: start,
      base: start,
      kept: {},
      rev: 0,
      stamp: undefined,
      read: false,
      checked: 0,
      locked: false,
      told: false,
      gone: false,
      asked: 0,
      next: 0,
      failures: 0,
      urgent: false,
    }
    const copy = known && this.localCopy(known.copy)
    if (copy) {
      entry.data = copy.data
      entry.base = copy.base
    }
    await this.pull(entry)
    const fresh = !played(entry.data)
    // A guest who signs up simply becomes the account, so friends, projects and local saves keep their owner.
    const adopted = guest && !known && empty(entry.data) ? await store.adoptGuest(guest, key) : undefined
    const p = adopted ?? known?.profile ?? (await store.guest(entry.data.name, entry.data.avatar, key))
    entry.id = p.id
    this.entries.set(p.id, entry)
    if (guest) this.welcome(entry, guest)
    this.apply(entry)
    this.schedule(entry)
    return { entry, fresh }
  }
  private localCopy(raw: unknown) {
    try {
      const copy = raw as { data: unknown; base?: unknown; sent: boolean }
      const data = unpack(copy.data).data
      // Without a base the cloud never answered. Only the nickname counts as already shared then.
      const base = copy.sent ? data : copy.base ? unpack(copy.base).data : blank(data.name, data.avatar)
      return { data, base }
    } catch {
      return
    }
  }
  // Everything a guest earned on this server that an account can hold.
  private bundle(guest: Profile, store: Store) {
    const saves: CloudData['saves'] = {}
    for (const [game, data] of Object.entries(store.careers(guest.id))) {
      const clean = validSave(game, data)
      if (clean && isSaved(game)) saves[game] = { at: Date.now(), data: clean }
    }
    return {
      favorites: [...guest.favorites],
      recent: [...guest.recent],
      stats: structuredClone(guest.stats),
      saves,
    }
  }
  private welcome(entry: Entry, guest: Profile) {
    const data = { ...entry.data, ...this.bundle(guest, entry.store) }
    if (empty(entry.data)) {
      this.set(entry, data)
      this.apply(entry)
      this.schedule(entry)
    } else if (played(data)) entry.offer = { data, until: Date.now() + 15 * 60_000 }
  }
  carry(id: string, accept: boolean) {
    const entry = this.entries.get(id)
    const offer = entry?.offer
    if (!entry || !offer) return
    entry.offer = undefined
    if (!accept || offer.until < Date.now()) return
    const { saves, favorites, recent } = offer.data
    const stats = { ...entry.data.stats }
    for (const [game, s] of Object.entries(offer.data.stats))
      stats[game] = stats[game] ? mergeStats(undefined, s, stats[game]) : s
    this.set(entry, {
      ...entry.data,
      stats,
      favorites: [...new Set([...entry.data.favorites, ...favorites])].slice(0, maxList),
      recent: [...new Set([...recent, ...entry.data.recent])].slice(0, 12),
    })
    for (const game of Object.keys(saves) as Saved[])
      if (progressOf(game, saves[game]!.data) > progressOf(game, entry.data.saves[game]?.data))
        this.put(entry, game, saves[game]!.data)
    this.apply(entry)
    this.schedule(entry)
  }
  // Two equal copies share one object, so a pending change is a cheap comparison.
  private set(entry: Entry, data: CloudData, base = entry.base) {
    entry.base = base
    entry.data = same(data, base) ? base : data
  }
  // Show the loaded copy in the hub. The results table of this server only knows part of the history.
  private apply(entry: Entry) {
    const p = entry.store.users.get(entry.id)
    if (!p) return
    const { name, avatar, favorites, recent, stats } = entry.data
    Object.assign(p, {
      name,
      avatar,
      favorites: [...favorites],
      recent: [...recent],
      stats: structuredClone(stats),
    })
    entry.store.update(p)
    this.onChange(entry.id)
  }

  private renew(entry: Entry, token: string, who: Identity) {
    if (who.expires < entry.expires) return
    entry.token = token
    entry.expires = who.expires
    entry.verified = who.verified
    if (entry.fault === 'token') {
      entry.fault = undefined
      clearTimeout(entry.timer)
      entry.timer = undefined
    }
    this.schedule(entry)
  }
  // A running session may only ever be renewed by the same Firebase user.
  async refresh(id: string, token: string) {
    const who = await this.backend.verify(token)
    const entry = this.entries.get(id)
    check(entry && entry.uid === who.uid, 'This sign-in belongs to another account.')
    this.renew(entry, token, who)
    this.onChange(id)
  }
  key(id: string) {
    const entry = this.entries.get(id)
    return entry && digest(entry.uid)
  }
  // Called when a player connects or stays connected.
  attend(id: string, connected = false) {
    const entry = this.entries.get(id)
    if (!entry) return
    const now = Date.now()
    if (entry.expires - now < (connected ? 20 : 8) * 60_000 && now - entry.asked > 60_000) this.ask(entry)
    if (!connected) return
    if (entry.fault === 'denied' && !entry.told) {
      entry.told = this.onNotice(
        id,
        'Cloud saving is not active yet. Your progress stays on this server for now.',
      )
    }
    if (now - entry.checked > 5 * 60_000) void this.pull(entry).then(() => this.schedule(entry))
  }
  private ask(entry: Entry) {
    if (!entry.id) return
    entry.asked = Date.now()
    this.onToken(entry.id)
  }

  status(id: string): SyncStatus | undefined {
    const e = this.entries.get(id)
    if (!e) return
    const verify = !e.verified || undefined
    if (e.locked)
      return {
        state: 'device',
        verify,
        message: 'A newer version of Ronda saved this account. Reload the page.',
      }
    if (e.fault === 'denied')
      return {
        state: 'device',
        verify,
        message: 'Cloud saving is not active yet. Progress stays on this server.',
      }
    if (e.fault)
      return {
        state: 'device',
        verify,
        message: 'The cloud cannot be reached. Your progress is kept here and sent later.',
      }
    return { state: !e.read || this.pending(e) ? 'saving' : 'saved', verify }
  }
  private pending(e: Entry) {
    return !!e.saving || e.data !== e.base
  }

  profile({ id, name, avatar, favorites, recent, stats }: Profile) {
    const entry = this.entries.get(id)
    if (!entry) return
    this.set(entry, {
      ...entry.data,
      name,
      avatar,
      favorites: favorites.slice(0, maxList),
      recent: [...recent],
      stats: Object.fromEntries(
        Object.entries(stats).map(([game, s]) => [
          game,
          { ...s, detail: s.detail.slice(0, 80), achievements: [...s.achievements] },
        ]),
      ),
    })
    this.schedule(entry)
  }
  has(id: string) {
    return this.entries.has(id)
  }
  load(id: string, game: string): SavedCopy | undefined {
    const save = this.entries.get(id)?.data.saves[game as Saved]
    return save && structuredClone(save)
  }
  saves(id: string) {
    return structuredClone(this.entries.get(id)?.data.saves ?? {})
  }
  save(id: string, game: string, value: unknown) {
    const entry = this.entries.get(id)
    const data = entry && validSave(game, value)
    if (!data || !isSaved(game)) return
    const at = this.put(entry, game, data)
    this.schedule(entry)
    return at
  }
  private put(entry: Entry, game: Saved, data: Json) {
    const old = entry.data.saves[game]
    if (old && same(old.data, data)) return old.at
    const at = Math.max(Date.now(), (old?.at ?? 0) + 1)
    this.set(entry, { ...entry.data, saves: { ...entry.data.saves, [game]: { at, data } } })
    delete entry.kept[game]
    return at
  }

  private usable(entry: Entry) {
    return !this.backend.ownerMode || entry.expires - Date.now() > 20_000
  }
  private schedule(entry: Entry) {
    if (!entry.id || entry.gone) return
    const sent = entry.read && !this.pending(entry)
    if (!sent) this.keep(entry)
    if (this.closing || sent || entry.locked || entry.saving || entry.timer) return
    const retry = entry.fault
      ? entry.fault === 'denied'
        ? rare
        : Math.min(rare, gap * 2 ** entry.failures)
      : 0
    entry.timer = setTimeout(
      () => {
        entry.timer = undefined
        void this.sync(entry)
      },
      Math.max(wait, entry.next - Date.now(), retry),
    )
    entry.timer.unref()
    this.onChange(entry.id)
  }
  // The embedded database does not wait for a slow or refused cloud.
  private keep(entry: Entry) {
    if (!entry.id) return
    entry.store.keepCloud(entry.id, () => {
      const sent = entry.read && entry.data === entry.base
      return JSON.stringify({
        sent,
        data: pack(entry.data, entry.rev, entry.kept),
        base: !sent && entry.base.name ? pack(entry.base, entry.rev) : undefined,
      })
    })
  }
  private failed(entry: Entry, err: unknown) {
    entry.fault = err instanceof CloudError ? err.kind : 'offline'
    entry.failures++
    if (entry.fault === 'token') this.ask(entry)
    if (entry.fault === 'denied' && entry.id) this.attend(entry.id, true)
  }
  // Read the cloud copy and fold it in. Never throws.
  private async pull(entry: Entry) {
    if (!this.usable(entry)) return this.ask(entry)
    entry.checked = Date.now()
    try {
      const remote = await this.backend.read(entry.uid, entry.token)
      entry.fault = undefined
      if (!remote) {
        entry.read = true
        entry.stamp = undefined
        this.set(entry, entry.data, blank('', 0))
        return
      }
      let theirs: Loaded
      try {
        theirs = unpack(remote.data)
      } catch {
        entry.locked = true
        return
      }
      if (entry.read && same(remote.stamp, entry.stamp)) return
      const { data, older } = merge(entry.base, entry.data, theirs.data)
      const changed = !same(data, entry.data)
      entry.read = true
      entry.stamp = remote.stamp
      entry.rev = theirs.rev
      // Saves from another version are only dropped once this player replaced them.
      entry.kept = Object.fromEntries(Object.entries(theirs.kept).filter(([g]) => !data.saves[g as Saved]))
      this.set(entry, data, theirs.data)
      if (changed && entry.id) this.apply(entry)
      if (older.length && entry.id)
        this.onNotice(entry.id, 'Another device had more progress, so that save was kept.')
    } catch (err) {
      this.failed(entry, err)
    }
  }
  private sync(entry: Entry): Promise<void> {
    if (entry.saving) return entry.saving
    clearTimeout(entry.timer)
    entry.timer = undefined
    entry.saving = this.push(entry).finally(() => {
      entry.saving = undefined
      const again = entry.urgent
      entry.urgent = false
      if (again && !entry.fault && entry.data !== entry.base) return this.sync(entry)
      this.schedule(entry)
      this.onChange(entry.id)
    })
    return entry.saving
  }
  private async push(entry: Entry) {
    if (entry.locked) return
    this.keep(entry)
    if (!this.usable(entry)) {
      entry.fault = 'token'
      return this.ask(entry)
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      if (!entry.read) await this.pull(entry)
      if (!entry.read || entry.locked || entry.data === entry.base) break
      const sent = entry.data
      entry.next = Date.now() + gap
      try {
        entry.stamp = await this.backend.write(
          entry.uid,
          pack(sent, entry.rev + 1, entry.kept),
          entry.stamp,
          entry.token,
        )
        entry.rev++
        this.set(entry, entry.data, sent)
        entry.fault = undefined
        entry.failures = 0
        break
      } catch (err) {
        if (!(err instanceof CloudError && err.kind === 'conflict')) {
          this.failed(entry, err)
          break
        }
        // Somebody else wrote first. Look again and merge before a second try.
        entry.read = false
      }
    }
    this.keep(entry)
  }
  // Leaving a room, closing the page or signing out should not wait for the next slot.
  async flush(id: string) {
    const entry = this.entries.get(id)
    if (!entry || entry.locked) return
    if (entry.saving) {
      entry.urgent = true
      return entry.saving
    }
    if ((entry.read && entry.data === entry.base) || entry.fault === 'denied') return
    await this.sync(entry)
  }
  // Nothing left to send and nobody connected: forget the account until the next sign-in.
  async release(id: string) {
    const entry = this.entries.get(id)
    if (!entry) return
    await Promise.race([this.flush(id), new Promise((done) => setTimeout(done, 4000).unref())])
    this.forget(entry)
  }
  private forget(entry: Entry) {
    clearTimeout(entry.timer)
    entry.gone = true
    this.keep(entry)
    this.entries.delete(entry.id)
  }
  sweep(online: (id: string) => boolean) {
    for (const [id, e] of this.entries) {
      if (online(id)) this.attend(id)
      else if (!e.saving && e.expires < Date.now()) this.forget(e)
    }
  }
  async close() {
    this.closing = true
    const all = [...this.entries.values()].map(async (e) => {
      clearTimeout(e.timer)
      e.timer = undefined
      await e.saving
      if ((!e.read || e.data !== e.base) && e.fault !== 'denied') await this.push(e)
    })
    await Promise.race([Promise.all(all), new Promise((done) => setTimeout(done, 9000).unref())])
  }
}
