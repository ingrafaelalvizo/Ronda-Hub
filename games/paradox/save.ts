// One saved document per room owner. Unknown or older documents survive under `legacy`.
import { sanitize, type Chamber } from './format'
import { chambers } from './levels'
import type { Best } from './wire'

export const slotCount = 6
export type Save = { done: Record<string, Best>; slots: (Chamber | null)[]; legacy?: unknown }
const digits = '0123456789abcdef'
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
export function read(raw: unknown): Save {
  const save: Save = { done: {}, slots: Array.from({ length: slotCount }, () => null) }
  if (raw === undefined || raw === null) return save
  if (!plain(raw) || raw.version !== 2) return { ...save, legacy: raw }
  if (raw.legacy !== undefined) save.legacy = raw.legacy
  if (plain(raw.done))
    for (const { id } of chambers) {
      const b = raw.done[id]
      if (!plain(b) || typeof b.t !== 'number' || !(b.t >= 0) || !Number.isInteger(b.stars)) continue
      save.done[id] = { t: b.t, stars: (b.stars as number) & 7, duck: b.duck === true }
    }
  if (Array.isArray(raw.slots))
    raw.slots.slice(0, slotCount).forEach((s, i) => {
      if (!plain(s)) return
      const tiles = typeof s.tiles === 'string' ? [...s.tiles].map((c) => digits.indexOf(c)) : s.tiles
      save.slots[i] = sanitize({ ...s, tiles }) ?? null
    })
  return save
}
export const write = ({ done, slots, legacy }: Save) => ({
  version: 2,
  done,
  slots: slots.map(
    (c) =>
      c && {
        name: c.name,
        w: c.w,
        h: c.h,
        hue: c.hue,
        tiles: c.tiles.map((t) => digits[t]).join(''),
        parts: c.parts,
      },
  ),
  ...(legacy === undefined ? {} : { legacy }),
})
