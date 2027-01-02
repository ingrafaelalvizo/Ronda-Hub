// What a character looks like. Plain data, so saves, packets and the wardrobe share one shape.
import type { Faction, Role } from './data'

export const species = [
  'human',
  'cyborg',
  'tendril',
  'horned',
  'elder',
  'amphibian',
  'insectoid',
  'droid',
] as const
export const hairs = [
  'none',
  'short',
  'swept',
  'long',
  'bun',
  'curls',
  'mohawk',
  'braids',
  'crop',
  'topknot',
] as const
export const beards = ['none', 'stubble', 'short', 'full', 'moustache', 'goatee'] as const
export const faces = ['calm', 'stern', 'young', 'old', 'scarred', 'sharp'] as const
export const helmets = [
  'none',
  'hood',
  'trooper',
  'commander',
  'clan',
  'tyrant',
  'scout',
  'pilot',
  'hunter',
  'visor',
  'mask',
  'crown',
  'hat',
  'goggles',
  'general',
] as const
export const torsos = [
  'tunic',
  'robe',
  'jacket',
  'trooper',
  'clan',
  'tyrant',
  'cyborg',
  'plated',
  'vest',
  'flight',
  'wraps',
  'royal',
] as const
export const arms = ['sleeves', 'wide', 'bare', 'trooper', 'clan', 'gauntlets', 'machine', 'bracers'] as const
export const legs = ['trousers', 'trooper', 'clan', 'robe', 'striped', 'machine', 'plated', 'wraps'] as const
export const capes = ['none', 'cloak', 'cape', 'half', 'poncho', 'tattered', 'kama'] as const
export const packs = ['none', 'jetpack', 'rucksack', 'antenna', 'tanks', 'quiver'] as const
export const belts = ['none', 'utility', 'holster', 'sash', 'bandolier', 'plates'] as const
export const marks = ['none', 'stripe', 'chevron', 'skull', 'sun', 'wing', 'eye', 'claw', 'split'] as const
export const hilts = ['classic', 'claw', 'crossguard', 'curved', 'staff', 'twin'] as const // staff has two blades, twin is one in each hand
export const colorSlots = [
  'skin',
  'hair',
  'eyes',
  'primary',
  'secondary',
  'accent',
  'trim',
  'metal',
  'cape',
  'visor',
] as const
export type ColorSlot = (typeof colorSlots)[number]

export type Look = {
  species: (typeof species)[number]
  face: (typeof faces)[number]
  hair: (typeof hairs)[number]
  beard: (typeof beards)[number]
  helmet: (typeof helmets)[number]
  torso: (typeof torsos)[number]
  arms: (typeof arms)[number]
  legs: (typeof legs)[number]
  cape: (typeof capes)[number]
  pack: (typeof packs)[number]
  belt: (typeof belts)[number]
  mark: (typeof marks)[number]
  hilt: (typeof hilts)[number]
  blade: number // saber color
  height: number // 0.85..1.15
  build: number // 0 slim .. 1 heavy
  wear: number // 0 clean .. 1 battered
  colors: Record<ColorSlot, number>
}
const lists = {
  species,
  face: faces,
  hair: hairs,
  beard: beards,
  helmet: helmets,
  torso: torsos,
  arms,
  legs,
  cape: capes,
  pack: packs,
  belt: belts,
  mark: marks,
  hilt: hilts,
} as const
export type PartKey = keyof typeof lists
export const partKeys = Object.keys(lists) as PartKey[]
export const partOptions = (k: PartKey): readonly string[] => lists[k]
export const blades: Record<Faction, { name: string; color: number }[]> = {
  republic: [
    { name: 'Blue', color: 0x2f7bff },
    { name: 'Green', color: 0x2cff5a },
    { name: 'Purple', color: 0xa63cff },
  ],
  separatist: [
    { name: 'Red', color: 0xff1e1e },
    { name: 'Purple', color: 0x9a2bff },
  ],
  hunter: [],
}
const palette = (p: Partial<Record<ColorSlot, number>>): Record<ColorSlot, number> => ({
  skin: 0xd9a07c,
  hair: 0x4a3120,
  eyes: 0x4a7fa5,
  primary: 0xd8c6a2,
  secondary: 0x6b4a30,
  accent: 0xb5452f,
  trim: 0x2b2622,
  metal: 0x9aa3ab,
  cape: 0x5a4030,
  visor: 0x10151c,
  ...p,
})
const look = (o: Partial<Omit<Look, 'colors'>> & { colors?: Partial<Record<ColorSlot, number>> }): Look => ({
  species: 'human',
  face: 'calm',
  hair: 'short',
  beard: 'none',
  helmet: 'none',
  torso: 'tunic',
  arms: 'sleeves',
  legs: 'trousers',
  cape: 'none',
  pack: 'none',
  belt: 'utility',
  mark: 'none',
  hilt: 'classic',
  blade: 0x2f7bff,
  height: 1,
  build: 0.4,
  wear: 0.25,
  ...o,
  colors: palette(o.colors ?? {}),
})
// Starting points that echo famous silhouettes with original designs. Everything stays editable.
export const presets: { id: string; name: string; roles: Role[]; look: Look }[] = [
  {
    id: 'hermit',
    name: 'Desert hermit',
    roles: ['seer'],
    look: look({
      face: 'old',
      hair: 'swept',
      beard: 'full',
      torso: 'robe',
      arms: 'wide',
      legs: 'robe',
      cape: 'cloak',
      colors: {
        hair: 0xa9744a,
        primary: 0xe6d8b8,
        secondary: 0xc9b48a,
        cape: 0x6a4a31,
        accent: 0x7a4f2c,
        trim: 0x54371f,
      },
    }),
  },
  {
    id: 'prodigy',
    name: 'Restless prodigy',
    roles: ['seer', 'dread'],
    look: look({
      face: 'scarred',
      hair: 'long',
      torso: 'tunic',
      arms: 'gauntlets',
      legs: 'trousers',
      cape: 'cloak',
      wear: 0.15,
      colors: {
        hair: 0x6d4a2a,
        primary: 0x3a2a22,
        secondary: 0x211a18,
        accent: 0x6b4630,
        trim: 0x14100f,
        cape: 0x1c1513,
      },
    }),
  },
  {
    id: 'tyrant',
    name: 'Iron tyrant',
    roles: ['dread'],
    look: look({
      helmet: 'tyrant',
      torso: 'tyrant',
      arms: 'gauntlets',
      legs: 'plated',
      cape: 'cape',
      belt: 'plates',
      blade: 0xff1e1e,
      height: 1.12,
      build: 0.85,
      wear: 0.05,
      colors: {
        primary: 0x15171b,
        secondary: 0x0c0d10,
        accent: 0xc8202a,
        trim: 0x2e3238,
        metal: 0x565d66,
        cape: 0x08080a,
        visor: 0x1a0608,
      },
    }),
  },
  {
    id: 'exile',
    name: 'Tendril exile',
    roles: ['seer', 'hunter'],
    look: look({
      species: 'tendril',
      face: 'sharp',
      hair: 'none',
      torso: 'wraps',
      arms: 'bracers',
      legs: 'wraps',
      cape: 'half',
      hilt: 'twin',
      blade: 0x2cff5a,
      height: 0.96,
      build: 0.2,
      colors: {
        skin: 0xd97a3c,
        primary: 0x54606b,
        secondary: 0x2d343b,
        accent: 0xe9e2d2,
        trim: 0x8a9aa5,
        cape: 0x39434c,
      },
    }),
  },
  {
    id: 'zealot',
    name: 'Horned zealot',
    roles: ['dread'],
    look: look({
      species: 'horned',
      face: 'stern',
      hair: 'none',
      torso: 'robe',
      arms: 'wide',
      legs: 'robe',
      cape: 'none',
      belt: 'sash',
      hilt: 'staff',
      blade: 0xff1e1e,
      mark: 'split',
      colors: {
        skin: 0xb3221d,
        primary: 0x17171b,
        secondary: 0x0d0d10,
        accent: 0x5f1512,
        trim: 0x2c2c33,
        eyes: 0xf2c230,
      },
    }),
  },
  {
    id: 'elder',
    name: 'Small elder',
    roles: ['seer'],
    look: look({
      species: 'elder',
      face: 'old',
      hair: 'none',
      torso: 'robe',
      arms: 'wide',
      legs: 'robe',
      blade: 0x2cff5a,
      height: 0.85,
      build: 0.3,
      colors: { skin: 0x8fa866, hair: 0xe6e2d6, primary: 0xd2c19c, secondary: 0x8f7a56, trim: 0x5b4a32 },
    }),
  },
  {
    id: 'legion',
    name: 'Legion trooper',
    roles: ['trooper'],
    look: look({
      hair: 'crop',
      helmet: 'trooper',
      torso: 'trooper',
      arms: 'trooper',
      legs: 'trooper',
      belt: 'utility',
      mark: 'stripe',
      colors: { primary: 0xeef1f4, secondary: 0x1c2026, accent: 0x2e6fd0, trim: 0x3a4048, visor: 0x0b0e13 },
    }),
  },
  {
    id: 'commander',
    name: 'Legion commander',
    roles: ['trooper'],
    look: look({
      hair: 'crop',
      helmet: 'commander',
      torso: 'trooper',
      arms: 'trooper',
      legs: 'trooper',
      cape: 'kama',
      belt: 'holster',
      mark: 'chevron',
      height: 1.03,
      wear: 0.5,
      colors: { primary: 0xe9ebec, secondary: 0x20242a, accent: 0xe08a25, trim: 0x343a42, cape: 0x3a3f47 },
    }),
  },
  {
    id: 'scout',
    name: 'Ranger',
    roles: ['trooper'],
    look: look({
      helmet: 'scout',
      torso: 'trooper',
      arms: 'bracers',
      legs: 'plated',
      cape: 'poncho',
      pack: 'antenna',
      colors: { primary: 0x9da488, secondary: 0x2b2f27, accent: 0xd8d2b4, trim: 0x3f4438, cape: 0x5f6a4b },
    }),
  },
  {
    id: 'legate',
    name: 'Cyborg legate',
    roles: ['cyborg'],
    look: look({
      species: 'cyborg',
      face: 'stern',
      hair: 'none',
      torso: 'cyborg',
      arms: 'machine',
      legs: 'machine',
      belt: 'plates',
      height: 1.06,
      build: 0.7,
      wear: 0.5,
      colors: {
        skin: 0xb59a8a,
        primary: 0x565f66,
        secondary: 0x2a2f34,
        accent: 0xff3b2b,
        trim: 0x8a5b36,
        metal: 0x8f989f,
        eyes: 0xff4a2e,
        visor: 0xff2a1a,
      },
    }),
  },
  {
    id: 'general',
    name: 'Bone general',
    roles: ['cyborg', 'dread'],
    look: look({
      species: 'droid',
      helmet: 'general',
      torso: 'cyborg',
      arms: 'machine',
      legs: 'machine',
      cape: 'cape',
      hilt: 'twin',
      blade: 0x9a2bff,
      height: 1.12,
      build: 0.25,
      wear: 0.4,
      colors: {
        primary: 0xddd6c4,
        secondary: 0x3b3a38,
        accent: 0x8a1f1a,
        metal: 0xa39c8b,
        cape: 0x77716a,
        eyes: 0xf0c030,
        visor: 0xf0c030,
      },
    }),
  },
  {
    id: 'unit',
    name: 'War unit',
    roles: ['cyborg'],
    look: look({
      species: 'droid',
      helmet: 'visor',
      torso: 'plated',
      arms: 'machine',
      legs: 'machine',
      pack: 'antenna',
      colors: { primary: 0xa8865a, secondary: 0x4b3a28, accent: 0xd6452f, metal: 0x8c7350, visor: 0xff4020 },
    }),
  },
  {
    id: 'smuggler',
    name: 'Charming smuggler',
    roles: ['hunter'],
    look: look({
      face: 'sharp',
      hair: 'swept',
      torso: 'vest',
      arms: 'sleeves',
      legs: 'striped',
      belt: 'holster',
      colors: { hair: 0x4e3320, primary: 0xe9e3d2, secondary: 0x191b20, accent: 0xb23a2c, trim: 0x3a2a1e },
    }),
  },
  {
    id: 'clan',
    name: 'Clan hunter',
    roles: ['hunter'],
    look: look({
      helmet: 'clan',
      torso: 'clan',
      arms: 'clan',
      legs: 'clan',
      cape: 'half',
      pack: 'jetpack',
      belt: 'bandolier',
      wear: 0.35,
      colors: {
        primary: 0x3c4a55,
        secondary: 0x4a4038,
        accent: 0xc26a2e,
        trim: 0x2b2723,
        metal: 0xc9d0d6,
        cape: 0x2c343b,
        visor: 0x0a0c10,
      },
    }),
  },
  {
    id: 'veteran',
    name: 'Old gunslinger',
    roles: ['hunter'],
    look: look({
      helmet: 'visor',
      torso: 'clan',
      arms: 'clan',
      legs: 'plated',
      cape: 'tattered',
      pack: 'jetpack',
      belt: 'plates',
      mark: 'stripe',
      wear: 0.85,
      colors: {
        primary: 0x7a4a34,
        secondary: 0x3b3f45,
        accent: 0xd8c7a0,
        trim: 0x2a2522,
        metal: 0xa8743c,
        cape: 0x4a3a30,
        visor: 0x101411,
      },
    }),
  },
  {
    id: 'duster',
    name: 'Duster',
    roles: ['hunter'],
    look: look({
      species: 'insectoid',
      helmet: 'hat',
      hair: 'none',
      torso: 'jacket',
      arms: 'bracers',
      legs: 'trousers',
      cape: 'poncho',
      belt: 'bandolier',
      colors: {
        skin: 0x5b7f86,
        primary: 0x7b5636,
        secondary: 0x3b2a1d,
        accent: 0xc98b3a,
        cape: 0x8b6b45,
        eyes: 0xe43b2f,
      },
    }),
  },
]
export const presetsFor = (r: Role) => presets.filter((p) => p.roles.includes(r))
// Accepts anything a client or an old save sends and returns a valid look.
export function cleanLook(v: unknown, role: Role, faction: Faction): Look {
  const base = structuredClone(presetsFor(role)[0].look),
    o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  for (const k of partKeys)
    if (partOptions(k).includes(o[k] as string)) (base as Record<string, unknown>)[k] = o[k]
  const num = (k: 'height' | 'build' | 'wear', lo: number, hi: number) => {
    const n = o[k]
    if (typeof n === 'number' && Number.isFinite(n)) base[k] = Math.min(hi, Math.max(lo, n))
  }
  num('height', 0.85, 1.15)
  num('build', 0, 1)
  num('wear', 0, 1)
  const c = (o.colors && typeof o.colors === 'object' ? o.colors : {}) as Record<string, unknown>
  for (const k of colorSlots) {
    const n = c[k]
    if (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 0xffffff) base.colors[k] = n
  }
  const allowed = blades[faction]
  base.blade = allowed.some((b) => b.color === o.blade)
    ? (o.blade as number)
    : (allowed[0]?.color ?? base.blade)
  return base
}
