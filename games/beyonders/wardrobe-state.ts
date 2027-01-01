// What the wardrobe knows without drawing anything: names, palettes, random outfits and saved outfits.
import { powers as powerInfo, roles, type Faction, type Power, type Role, type Tool } from './data'
import {
  blades,
  cleanLook,
  colorSlots,
  partKeys,
  partOptions,
  presetsFor,
  type ColorSlot,
  type Look,
  type PartKey,
} from './look'
import type { Act } from './motion'

export type Kitted = { look: Look; tool: Tool; powers: [Power, Power] }

const names: Record<string, string> = {
  elder: 'Small elder',
  none: 'None',
  crop: 'Cropped',
  swept: 'Swept back',
  bun: 'Back bun',
  topknot: 'Top knot',
  curls: 'Curls',
  clan: 'Clan',
  tyrant: 'Tyrant',
  general: 'Bone mask',
  hat: 'Wide hat',
  visor: 'Visor band',
  crown: 'Crown',
  wide: 'Wide sleeves',
  sleeves: 'Sleeves',
  bare: 'Bare arms',
  wraps: 'Wraps',
  half: 'Half cape',
  kama: 'Waist cape',
  tanks: 'Air tanks',
  quiver: 'Quiver',
  plates: 'Hip plates',
  claw: 'Claw',
  split: 'Two tones',
  twin: 'Twin sabers',
  staff: 'Double blade',
  curved: 'Curved',
  crossguard: 'Crossguard',
  flight: 'Flight suit',
  royal: 'Royal coat',
  plated: 'Plated',
  machine: 'Machine',
  utility: 'Utility belt',
  holster: 'Holster belt',
}
export const label = (v: string) => names[v] ?? v[0].toUpperCase() + v.slice(1)
export const partNames: Record<PartKey, string> = {
  species: 'Species',
  face: 'Face',
  hair: 'Hair',
  beard: 'Beard',
  helmet: 'Headgear',
  torso: 'Torso',
  arms: 'Arms',
  legs: 'Legs',
  cape: 'Cape',
  pack: 'Back',
  belt: 'Belt',
  mark: 'Mark',
  hilt: 'Hilt',
}
export const slotNames: Record<ColorSlot, [name: string, where: string]> = {
  skin: ['Skin', 'Face and bare hands'],
  hair: ['Hair', 'Hair, brows and beard'],
  eyes: ['Eyes', 'Eyes and sensor eyes'],
  primary: ['Main', 'Armor plates and top layer'],
  secondary: ['Under', 'Under suit and trousers'],
  accent: ['Accent', 'Stripes, marks and trims'],
  trim: ['Leather', 'Belts, boots and gloves'],
  metal: ['Metal', 'Buckles, joints and weapons'],
  cape: ['Cape', 'Capes, hoods and ponchos'],
  visor: ['Visor', 'Glass and lenses'],
}
const cloth = [
  0xf2f0ea, 0xd8c6a2, 0xb08d5f, 0x7a4f2c, 0x4a3120, 0x2b2622, 0x9aa3ab, 0x565d66, 0x2c3138, 0x111318,
  0xb5232a, 0xe0622c, 0xe6a830, 0x8d9a45, 0x4c6a52, 0x1f5b4c, 0x2f8f9b, 0x2e6fd0, 0x243a75, 0x5d3f8f,
  0x8c2f63, 0xc78a8a,
]
const glow = [
  0xff3b2b, 0xff8a1f, 0xffd23c, 0x9dff4a, 0x3cffc2, 0x4ac8ff, 0x4a6dff, 0xb05cff, 0xffffff, 0x10151c,
  0x1a0608,
]
export const swatches: Record<ColorSlot, number[]> = {
  skin: [
    0xf3cfb4, 0xe3b08c, 0xd9a07c, 0xb97d56, 0x8f5b3b, 0x5f3a26, 0x3d2519, 0xd97a3c, 0xb3221d, 0x8fa866,
    0x4f9a5b, 0x5b7f86, 0x4a79b8, 0x8a6bb0, 0xd7d3c9, 0xe8c34a,
  ],
  hair: [
    0x15110f, 0x2c1d14, 0x4a3120, 0x6d4a2a, 0xa9744a, 0xd2a45c, 0xe9d39a, 0x8f2f1d, 0x8c8f93, 0xe6e2d6,
    0x2f6f8f, 0x6a3c8c, 0xb43a5c, 0x3c7a4a,
  ],
  eyes: [0x4a7fa5, 0x5a7d4a, 0x6b4a2c, 0x2a1d14, 0x8a8f96, ...glow.slice(0, 8)],
  primary: cloth,
  secondary: cloth,
  accent: cloth,
  trim: cloth,
  cape: cloth,
  metal: [0xc9d0d6, 0x9aa3ab, 0x565d66, 0x2c3138, 0xc7a441, 0xa8865a, 0x8a5b36, 0x9c5a4a, 0x6f8294, 0xddd6c4],
  visor: [0x0b0e13, ...glow],
}
type Scheme = { name: string; colors: Partial<Record<ColorSlot, number>> }
const scheme = (
  name: string,
  primary: number,
  secondary: number,
  accent: number,
  trim: number,
  metal: number,
  cape: number,
): Scheme => ({ name, colors: { primary, secondary, accent, trim, metal, cape } })
export const schemes: Scheme[] = [
  scheme('Desert', 0xe6d8b8, 0xc9b48a, 0x7a4f2c, 0x54371f, 0x9a8a6c, 0x6a4a31),
  scheme('Night', 0x1a1c22, 0x0d0e12, 0x6d7785, 0x24272d, 0x565d66, 0x0a0a0d),
  scheme('Blue guard', 0xeef1f4, 0x1c2026, 0x2e6fd0, 0x3a4048, 0x9aa3ab, 0x27406f),
  scheme('Ember', 0x24262b, 0x15161a, 0xd6452f, 0x3a2622, 0x7b7f86, 0x4b1512),
  scheme('Forest', 0x4c6a52, 0x2b3329, 0xd8b04a, 0x3f3626, 0x8c8a74, 0x39452f),
  scheme('Sunset', 0xe08a25, 0x3c2a2a, 0xf2e3c2, 0x4a2c20, 0xb08d5f, 0x8a3a24),
  scheme('Ice', 0xcfdde6, 0x52677a, 0x4ac8e8, 0x32404d, 0xc9d0d6, 0x7d93a6),
  scheme('Royal', 0x3a2a5f, 0x1b1630, 0xd9b44a, 0x2a2233, 0xc7a441, 0x5d2f5f),
  scheme('Rust', 0x8a5b36, 0x3b3a38, 0xc9a24b, 0x2b2622, 0x8c7350, 0x5b4434),
  scheme('Bone', 0xddd6c4, 0x3b3a38, 0x8a1f1a, 0x2c2a27, 0xa39c8b, 0x77716a),
]
export const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
export const fromHex = (s: string) => {
  const t = s.trim().replace(/^#/, '')
  const full = /^[0-9a-f]{3}$/i.test(t) ? [...t].map((c) => c + c).join('') : t
  return /^[0-9a-f]{6}$/i.test(full) ? parseInt(full, 16) : null
}
// Hue, saturation and value, each 0..1.
export function toHsv(n: number): [number, number, number] {
  const r = (n >> 16) / 255,
    g = ((n >> 8) & 255) / 255,
    b = (n & 255) / 255,
    hi = Math.max(r, g, b),
    d = hi - Math.min(r, g, b),
    h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h / 6, hi ? d / hi : 0, hi]
}
export function fromHsv(h: number, s: number, v: number) {
  const f = (n: number) => {
    const k = (n + h * 6) % 6
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255)
  }
  return (f(5) << 16) | (f(3) << 8) | f(1)
}
// What the preview performs for a power.
export const showcase: Record<Power, Act> = {
  push: 'push',
  freeze: 'freeze',
  lightning: 'lightning',
  choke: 'choke',
  stim: 'stim',
  shield: 'interact',
  grenade: 'throw',
  scan: 'beam',
  nanites: 'stim',
  overcharge: 'cheer',
  sentry: 'interact',
  emp: 'push',
  rocket: 'rocket',
  flame: 'flame',
  whip: 'whip',
  decoy: 'wave',
}

// Accepts anything and returns an outfit that fits the role. Parts that do not fit fall back to `now`.
export function fitKit(v: unknown, role: Role, faction: Faction, now?: Kitted): Kitted {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Kitted>,
    r = roles[role],
    tool = r.tools.includes(o.tool as Tool)
      ? (o.tool as Tool)
      : now && r.tools.includes(now.tool)
        ? now.tool
        : r.tools[0]
  const wanted = [...(Array.isArray(o.powers) ? o.powers : []), ...(now?.powers ?? []), ...r.powers],
    pair = [...new Set(wanted.filter((p) => r.powers.includes(p)))].slice(0, 2) as [Power, Power]
  return { look: cleanLook(o.look, role, faction), tool, powers: pair }
}
const pick = <V>(list: readonly V[], rnd: () => number) => list[Math.floor(rnd() * list.length) % list.length]
// Mostly pieces that belong to the role, sometimes anything at all, in one of the color sets.
export function randomLook(role: Role, faction: Faction, rnd: () => number = Math.random): Look {
  const pool = presetsFor(role),
    look = structuredClone(pick(pool, rnd).look)
  for (const k of partKeys) {
    const roll = rnd()
    if (roll < 0.4) (look as Record<string, unknown>)[k] = pick(pool, rnd).look[k]
    else if (roll < 0.66) (look as Record<string, unknown>)[k] = pick(partOptions(k), rnd)
  }
  if (rnd() < 0.5) Object.assign(look.colors, pick(pool, rnd).look.colors)
  else Object.assign(look.colors, pick(schemes, rnd).colors)
  const odd = look.species === 'human' || look.species === 'cyborg'
  look.colors.skin = pick(odd ? swatches.skin.slice(0, 7) : swatches.skin.slice(7), rnd)
  look.colors.hair = pick(swatches.hair, rnd)
  look.colors.eyes = pick(swatches.eyes, rnd)
  if (look.species === 'droid') look.hair = look.beard = 'none'
  look.height = Math.round((0.93 + (rnd() + rnd()) * 0.08) * 100) / 100
  look.build = Math.round((rnd() + rnd()) * 50) / 100
  look.wear = Math.round(rnd() * rnd() * 100) / 100
  if (blades[faction].length) look.blade = pick(blades[faction], rnd).color
  return cleanLook(look, role, faction)
}
export function randomColors(look: Look, rnd: () => number = Math.random): Look {
  const next = pick(schemes, rnd).colors
  return { ...look, colors: { ...look.colors, ...next } }
}
export const sameKit = (a: Kitted, b: Kitted) =>
  a.tool === b.tool &&
  a.powers[0] === b.powers[0] &&
  a.powers[1] === b.powers[1] &&
  a.look.height === b.look.height &&
  a.look.build === b.look.build &&
  a.look.wear === b.look.wear &&
  a.look.blade === b.look.blade &&
  partKeys.every((k) => a.look[k] === b.look[k]) &&
  colorSlots.every((k) => a.look.colors[k] === b.look.colors[k])

const shelf = 'beyonders-outfits'
export function readSaved(): (Kitted | null)[] {
  let list: unknown
  try {
    list = JSON.parse(localStorage.getItem(shelf) ?? '[]')
  } catch {}
  return [0, 1, 2].map((i) =>
    Array.isArray(list) && list[i] && typeof list[i] === 'object' ? (list[i] as Kitted) : null,
  )
}
export function writeSaved(list: (Kitted | null)[]) {
  try {
    localStorage.setItem(shelf, JSON.stringify(list))
    return true
  } catch {
    return false
  }
}
export const powerFacts = (p: Power): [string, string][] => {
  const i = powerInfo[p],
    out: [string, string][] = [['Recharge', i.cool + ' s']]
  if (i.cost) out.push(['Energy', i.hold ? i.cost + ' per second' : String(i.cost)])
  if (i.range) out.push(['Range', i.range + ' m'])
  return out
}
