import {
  cleanSave,
  isCareerSave,
  isPlayerSave,
  ownPart,
  progressOf,
  recordSaves,
  saveLimits,
  type Json,
  type ProgressReply,
  type Saved,
  type SavedCopy,
} from '../../packages/contracts/progress'
import { pendingCarry, resume } from './account'

// Progress in solo and browser-hosted games. The browser always keeps its own copy, and a signed-in player's
// copy also travels to their account. seen is the account copy that this one grew from.
type Local = { data: Json; seen?: number; sent: boolean }
const key = (id: string, game: string) => 'ronda-progress/' + id + '/' + game
const read = (name: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(name) ?? 'null') ?? undefined
  } catch {
    return
  }
}
// Worlds and documents that are not one player's progress stay where they always were.
export const synced = (game: string) => isPlayerSave(game) || isCareerSave(game)
export const worldKey = (id: string, game: string, hosted: boolean) =>
  (hosted ? 'ronda-host/' : 'ronda-solo/') + id + '/' + game
export const readWorld = (name: string) => read(name)

// Before accounts, ocean and the career games used the solo and host slots.
function older(id: string, game: Saved) {
  return [worldKey(id, game, false), worldKey(id, game, true)]
    .map((name) => read(name))
    .map((doc) => {
      const world = doc as { players?: Record<string, unknown> } | undefined
      return game === 'beyonders' && world?.players && Object.hasOwn(world.players, id)
        ? world.players[id]
        : doc
    })
    .map((doc) =>
      game === 'beyonders' && !(doc as Json | undefined)?.faction ? undefined : ownPart(game, doc),
    )
    .filter((doc) => !!doc)
    .sort((a, b) => progressOf(game, b) - progressOf(game, a))[0]
}
function local(id: string, game: Saved): Local | undefined {
  const own = read(key(id, game)) as Local | undefined
  const data = own && cleanSave(game, own.data)
  if (data)
    return { data, seen: Number.isSafeInteger(own.seen) ? own.seen : undefined, sent: own.sent === true }
  const old = older(id, game)
  return old && { data: old, sent: false }
}
function store(id: string, game: Saved, value: Local) {
  localStorage.setItem(key(id, game), JSON.stringify(value))
}

type Answer = ProgressReply & { invalid?: boolean }
async function call(path: string, body?: object, keepalive = false): Promise<Answer> {
  const go = () =>
    fetch('/api/progress' + path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body && JSON.stringify(body),
      keepalive,
      signal: keepalive ? undefined : AbortSignal.timeout(6000),
    })
  let r = await go()
  // Another server instance, or a restarted one, does not know this session yet.
  if (r.status === 401 && !keepalive && (await resume())) r = await go()
  const reply: ProgressReply = await r.json()
  if (r.status === 422) return { invalid: true }
  if (!r.ok) throw Error(reply.error || 'Could not sync.')
  return reply
}

export type Slot = {
  readonly data: Json | undefined
  save: (data: unknown) => void
  flush: () => void // the round ended, do not wait for the next turn
  close: () => void
}
const gap = 20_000
// The player's current progress in one game. Chooses between this browser and the account once, at the start.
export async function openSlot(
  id: string,
  game: string,
  cloud: boolean,
  notify: (message: string) => void,
): Promise<Slot> {
  if (!synced(game)) return { data: undefined, save() {}, flush() {}, close() {} }
  const slot = game as Saved
  let mine = local(id, slot)
  if (cloud) {
    try {
      const remote = (await call('/' + game)).saves?.[slot]
      const data = remote && cleanSave(game, remote.data)
      if (remote && data && remote.at !== mine?.seen) {
        const ahead = mine && !mine.sent && progressOf(game, mine.data) > progressOf(game, data)
        if (mine && !mine.sent)
          notify(
            ahead
              ? 'This device has more progress than your account, so it will be used.'
              : 'Your account has more progress than this device, so it will be used.',
          )
        mine = ahead ? { ...mine!, seen: remote.at } : { data, seen: remote.at, sent: true }
        store(id, slot, mine)
      }
    } catch {
      // Offline, or the server is busy. Play with the copy on this device and try again later.
    }
  }
  let timer: number | undefined,
    next = 0,
    busy = false,
    warned = false
  async function push(last = false) {
    clearTimeout(timer)
    timer = undefined
    if (!cloud || !mine || mine.sent || (busy && !last)) return
    const sending = mine
    busy = true
    next = Date.now() + gap
    try {
      const { at, newer, invalid } = await call('/' + game, { data: sending.data, seen: sending.seen }, last)
      // The game could not open it either. Without this copy the account's own one is used next time.
      if (invalid && mine === sending) {
        mine = undefined
        localStorage.removeItem(key(id, slot))
      }
      if (newer && !warned) {
        warned = true
        notify('Another device has more progress in this game. Your account keeps that one.')
      }
      if (at && mine) {
        mine = { data: mine.data, seen: at, sent: mine.data === sending.data }
        store(id, slot, mine)
      }
    } catch {
      /* Still on this device. The next save or the next game sends it. */
    }
    busy = false
    if (!last) schedule()
  }
  function schedule() {
    if (cloud && mine && !mine.sent && timer === undefined)
      timer = window.setTimeout(() => void push(), Math.max(2500, next - Date.now()))
  }
  const hide = () => {
    if (document.visibilityState === 'hidden') void push(true)
  }
  document.addEventListener('visibilitychange', hide)
  schedule()
  return {
    get data() {
      return mine?.data
    },
    flush: () => void push(true),
    save(value) {
      const data = ownPart(game, value)
      if (!data || JSON.stringify(data) === JSON.stringify(mine?.data)) return
      mine = { data, seen: mine?.seen, sent: false }
      try {
        store(id, slot, mine)
      } catch {
        notify('Could not save progress on this device.')
      }
      schedule()
    },
    close() {
      document.removeEventListener('visibilitychange', hide)
      void push(true)
    },
  }
}

// ---- Signing in ----
const places = ['ronda-progress/', 'ronda-solo/', 'ronda-host/', 'ronda:medals:']
const keysOf = (id: string) =>
  Object.keys(localStorage).filter((k) =>
    places.some((p) => k.startsWith(p + id + (p.endsWith(':') ? ':' : '/'))),
  )
export function hasLocal(id: string) {
  return keysOf(id).some((k) => !k.startsWith('ronda:medals:'))
}
// The guest's games on this device now belong to the account. Nothing the account already has here is lost.
export function moveLocal(from: string, to: string) {
  if (from === to) return
  try {
    for (const game of Object.keys(saveLimits) as Saved[]) {
      if (!synced(game)) continue
      const guest = local(from, game),
        own = local(to, game)
      // A fresh start for syncing: the account decides again which copy has more progress.
      if (guest && (!own || progressOf(game, guest.data) > progressOf(game, own.data)))
        store(to, game, { data: guest.data, sent: false })
    }
    for (const name of keysOf(from)) {
      const target = name.replace(from, to)
      let value = read(name) as any
      if (name.startsWith('ronda-progress/')) {
        localStorage.removeItem(name)
        continue
      }
      if (value === undefined) continue
      if (name.startsWith('ronda:medals:')) value = union(read(target), value)
      else if (localStorage.getItem(target) !== null) continue
      // Worlds list their players by id.
      else if (value?.players && Object.hasOwn(value.players, from)) {
        const { [from]: own, ...rest } = value.players
        value = { ...value, players: { ...rest, [to]: own } }
      }
      localStorage.setItem(target, JSON.stringify(value))
      localStorage.removeItem(name)
    }
  } catch {
    /* Storage is full. What did not move is still under the guest. */
  }
}
// Games played before signing in, or while the account was out of reach.
export async function syncLocal(id: string, notify: (message: string) => void) {
  if (pendingCarry()) return
  const played = new Set(keysOf(id).map((name) => name.split('/')[2]))
  for (const game of Object.keys(saveLimits) as Saved[])
    if (played.has(game) && synced(game) && local(id, game)?.sent === false)
      (await openSlot(id, game, true, notify)).close()
}

// ---- Cosmetic records: medals in Galaxy Keepers and the goal titles of every game ----
const strings = (v: unknown) =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s.length <= 80) : []
const union = (a: unknown, b: unknown) => [...new Set([...strings(a), ...strings(b)])].slice(0, 60)
const galaxy = 'gk.medals'
const goalsKey = (id: string) => 'ronda:medals:' + id + ':'
function readRecord(id: string, game: string): Json {
  if (game === 'galaxykeepers') return (read(galaxy) as Json | undefined) ?? {}
  const prefix = goalsKey(id)
  return Object.fromEntries(
    Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix))
      .map((k) => [k.slice(prefix.length), strings(read(k))]),
  )
}
function mergeRecord(game: string, a: Json, b: Json): Json {
  if (game !== 'galaxykeepers') {
    const names = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()
    return Object.fromEntries(names.map((n) => [n, union(a[n], b[n]).sort()]))
  }
  const best: Record<string, number> = {}
  for (const from of [a.best, b.best])
    for (const [medal, n] of Object.entries((from ?? {}) as Json))
      if (typeof n === 'number' && Number.isFinite(n)) best[medal] = Math.max(best[medal] ?? 0, n)
  const names = Object.keys(best).sort()
  return {
    best: Object.fromEntries(names.map((n) => [n, best[n]])),
    worlds: union(a.worlds, b.worlds).sort(),
  }
}
const sent = new Map<string, string>()
export async function syncRecords(id: string) {
  // A guest's badges wait until their owner says where they belong.
  if (pendingCarry()) return
  try {
    const fresh = recordSaves.some((game) => !sent.has(id + game))
    const saves: Partial<Record<Saved, SavedCopy>> = fresh ? ((await call('')).saves ?? {}) : {}
    for (const game of recordSaves) {
      const remote = saves[game]
      const known = cleanSave(game, remote?.data) ?? JSON.parse(sent.get(id + game) ?? '{}')
      const data = mergeRecord(game, readRecord(id, game), known)
      const json = JSON.stringify(data)
      if (remote) {
        if (game === 'galaxykeepers') localStorage.setItem(galaxy, json)
        else
          for (const [name, titles] of Object.entries(data))
            if (/^[a-z][a-z0-9-]*$/.test(name))
              localStorage.setItem(goalsKey(id) + name, JSON.stringify(titles))
      }
      const before = sent.get(id + game) ?? (remote && JSON.stringify(mergeRecord(game, remote.data, {})))
      const empty = progressOf(game, data) <= 0
      if (!empty && json !== before) await call('/' + game, { data, seen: remote?.at })
      sent.set(id + game, json)
    }
  } catch {
    /* These are only badges. They are still in this browser. */
  }
}
// Galaxy Keepers keeps one list per browser. The next player on this computer starts with their own.
export function clearRecords() {
  localStorage.removeItem(galaxy)
}
