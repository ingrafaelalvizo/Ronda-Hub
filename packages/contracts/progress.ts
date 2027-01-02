// Progress that belongs to one player. Everything else (studio projects, audio, worlds, rooms) stays put.

// One save per player, whoever hosts the room. Games use ctx.loadCreature and ctx.saveCreature.
export const playerSaves = ['ocean', 'beyonders'] as const
// The game saves one document with ctx.save and it describes the room owner's own career.
export const careerSaves = ['hospital', 'mechanic', 'vuelo', 'cielo', 'paradox'] as const
// Cosmetic records that the website itself keeps in the browser.
export const recordSaves = ['galaxykeepers', 'goals'] as const
export type PlayerSave = (typeof playerSaves)[number]
export type CareerSave = (typeof careerSaves)[number]
export type RecordSave = (typeof recordSaves)[number]
export type Saved = PlayerSave | CareerSave | RecordSave

// Bytes of JSON. infra/firestore.rules repeats this list, so publish the rules after changing it.
export const saveLimits: Record<Saved, number> = {
  ocean: 1_000,
  beyonders: 24_000,
  hospital: 3_000,
  mechanic: 3_000,
  vuelo: 3_000,
  cielo: 3_000,
  paradox: 6_000,
  galaxykeepers: 2_000,
  goals: 6_000,
}
const has = (list: readonly string[], game: string) => list.includes(game)
export const isPlayerSave = (game: string): game is PlayerSave => has(playerSaves, game)
export const isCareerSave = (game: string): game is CareerSave => has(careerSaves, game)
export const isRecordSave = (game: string): game is RecordSave => has(recordSaves, game)
export const isSaved = (game: string): game is Saved => Object.hasOwn(saveLimits, game)

export type Json = { [key: string]: unknown }
const banned = new Set(['__proto__', 'constructor', 'prototype'])
const plain = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v)
function tidy(v: unknown, depth: number): boolean {
  if (v === null || typeof v === 'boolean') return true
  if (typeof v === 'number') return Number.isFinite(v)
  if (typeof v === 'string') return v.length <= 2000
  if (typeof v !== 'object' || depth < 1) return false
  if (Array.isArray(v)) return v.length <= 2000 && v.every((x) => tidy(x, depth - 1))
  return Object.keys(v).every((k) => k.length <= 80 && !banned.has(k) && tidy((v as Json)[k], depth - 1))
}
// Returns a detached copy with JSON types only, or undefined when it does not look like a save.
export function cleanSave(game: string, value: unknown): Json | undefined {
  if (!isSaved(game) || !plain(value)) return
  try {
    const json = JSON.stringify(value)
    if (new TextEncoder().encode(json).length > saveLimits[game]) return
    const copy = JSON.parse(json)
    return plain(copy) && Object.keys(copy).length > 0 && tidy(copy, 12) ? copy : undefined
  } catch {
    return
  }
}

// Level designs and documents from older versions stay with the local project.
const localOnly = ['slots', 'legacy']
export function careerPart(game: string, doc: unknown): Json | undefined {
  if (!isCareerSave(game) || !plain(doc) || typeof doc.version !== 'number') return
  return cleanSave(game, Object.fromEntries(Object.entries(doc).filter(([k]) => !localOnly.includes(k))))
}
export function withCareer(local: unknown, career: Json | undefined): unknown {
  if (!career) return local
  if (plain(local) && local.version === career.version) return { ...local, ...career }
  return local === undefined || local === null ? career : { ...career, legacy: local }
}

// The part of a save that follows the player, whatever kind of game it is.
export const ownPart = (game: string, doc: unknown) =>
  isCareerSave(game) ? careerPart(game, doc) : cleanSave(game, doc)

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const sum = (v: unknown) => (plain(v) ? Object.values(v).reduce<number>((n, x) => n + num(x), 0) : 0)
const size = (v: unknown) => (Array.isArray(v) ? v.length : plain(v) ? Object.keys(v).length : 0)
function career(v: unknown): number {
  if (!plain(v)) return 0
  return num(v.xp) + num(v.credits) / 20 + 50 * (size(v.relics) + size(v.eggs) + size(v.fits))
}
// Only compared between two saves of the same game, when two devices moved on separately.
export function progressOf(game: string, value: unknown): number {
  if (!plain(value)) return -1
  switch (game) {
    case 'ocean':
      return num(value.growth) + (value.prime === true ? 5000 : 0) + num(value.meals) / 100
    case 'beyonders':
      return (
        career(value) +
        (plain(value.sides) ? Object.values(value.sides).reduce<number>((n, s) => n + career(s), 0) : 0)
      )
    case 'hospital':
      return sum(value.best) * 1000 + num(value.fund)
    case 'vuelo':
      return num(value.landings) * 1000 + num(value.best)
    case 'paradox':
      return size(value.done)
    case 'galaxykeepers':
      return sum(value.best) + size(value.worlds)
    case 'goals':
      return Object.values(value).reduce<number>((n, list) => n + size(list), 0)
    default:
      return sum(value.best)
  }
}

// Another player's browser hosts the room and reports what a guest earned there. It may add progress but
// never take it away. Money comes and goes in Beyonders, so that game gets some room.
export function trustHost(game: string, before: unknown, after: unknown) {
  return progressOf(game, after) >= progressOf(game, before) * (game === 'beyonders' ? 0.7 : 1)
}

export type SavedCopy = { at: number; data: Json }
// saved: in the account. saving: on its way. device: kept on this device or server for now.
export type SyncState = 'saved' | 'saving' | 'device'
export type SyncStatus = { state: SyncState; message?: string; verify?: boolean }
export type ProgressReply = {
  saves?: Partial<Record<Saved, SavedCopy>>
  at?: number
  newer?: SavedCopy
  error?: string
}
