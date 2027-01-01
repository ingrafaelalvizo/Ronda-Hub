// Who the crowds are. Pure data without three, so the server can name and arm the same people the client draws.
import type { Kind, Side, Tool } from './data'
import * as L from './look'
import type { ColorSlot, Look } from './look'

const random = (seed: number) => {
  let a = (Math.imul(seed | 0, 0x9e3779b1) ^ 0x5bd1e995) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
type Roll = () => number
const pick = <V>(r: Roll, list: readonly V[]) => list[Math.floor(r() * list.length) % list.length]
const preset = (id: string): Look => structuredClone(L.presets.find((p) => p.id === id)!.look)
const dress = (
  base: Look,
  o: Partial<Omit<Look, 'colors'>>,
  colors: Partial<Record<ColorSlot, number>> = {},
): Look => ({ ...base, ...o, colors: { ...base.colors, ...colors } })

const skins = [0xf0c9a8, 0xd9a07c, 0xc68a62, 0xa66b46, 0x7d4c31, 0x573422]
const hairs = [0x15110e, 0x2b1c13, 0x4a3120, 0x7a4d28, 0xa9773f, 0x8a8680, 0xc9c3b6]
const alien: Partial<Record<Look['species'], number[]>> = {
  tendril: [0xd97a3c, 0x5b8fd0, 0x6fae6a, 0xc65a8a, 0xe0c060],
  horned: [0xb3221d, 0xc98a3a, 0x8a6a4a, 0x5a4a7a],
  amphibian: [0x6f8f5a, 0x4f8a86, 0xb07a4a, 0x8a6f9a],
  insectoid: [0x5b7f86, 0x4a7a4f, 0x8a6a3a],
  elder: [0x8fa866, 0x9ab07a],
}
const given = [
  'Ansel',
  'Bree',
  'Corin',
  'Dax',
  'Edda',
  'Fenn',
  'Garo',
  'Hesk',
  'Ilya',
  'Jorun',
  'Kesh',
  'Lio',
  'Marek',
  'Nera',
  'Orrin',
  'Pella',
  'Quill',
  'Rusk',
  'Sable',
  'Tavi',
  'Ulla',
  'Venn',
  'Wick',
  'Yara',
  'Zeb',
]
const family = [
  'Arden',
  'Bastro',
  'Calloway',
  'Dray',
  'Ellory',
  'Farrow',
  'Grusk',
  'Harrowmont',
  'Ishtan',
  'Jask',
  'Korrin',
  'Lund',
  'Marsh',
  'Nabek',
  'Oriel',
  'Pryce',
  'Quarrel',
  'Rennick',
  'Stroud',
  'Tarn',
  'Umber',
  'Vance',
  'Wexley',
  'Yost',
]
const callsigns = [
  'Brick',
  'Comet',
  'Dusty',
  'Echo',
  'Fuse',
  'Gravel',
  'Halo',
  'Kettle',
  'Lucky',
  'Moss',
  'Nickel',
  'Rook',
  'Spark',
  'Tully',
  'Whistle',
]
const titles = ['the Quiet', 'the Ashen', 'the Patient', 'the Hollow', 'the Unbent', 'the Pale']
const nicks = [
  'Two-Shot',
  'Rust',
  'The Ledger',
  'Nine Lives',
  'Cold Coin',
  'Longshadow',
  'Old Debt',
  'Half Moon',
]

// Hair, face and skin of an ordinary person.
function person(
  r: Roll,
  species: Look['species'] = 'human',
): { o: Partial<Look>; colors: Partial<Record<ColorSlot, number>> } {
  const human = species === 'human' || species === 'cyborg'
  return {
    o: {
      species,
      face: pick(r, L.faces),
      hair: human ? pick(r, L.hairs) : 'none',
      beard: human && r() < 0.45 ? pick(r, L.beards) : 'none',
      height: 0.92 + r() * 0.16,
      build: 0.15 + r() * 0.65,
      wear: 0.15 + r() * 0.5,
    },
    colors: {
      skin: pick(r, alien[species] ?? skins),
      hair: pick(r, hairs),
      eyes: pick(r, [0x4a7fa5, 0x5a3d22, 0x4f7a4a, 0x2e2a26]),
    },
  }
}
const uniforms: Record<Side, Partial<Record<ColorSlot, number>>> = {
  republic: { primary: 0xeef1f4, secondary: 0x1c2026, accent: 0x2e6fd0, trim: 0x3a4048, visor: 0x0b0e13 },
  separatist: { primary: 0x5b6268, secondary: 0x26292e, accent: 0xd8382c, trim: 0x3b3430, visor: 0xff3a22 },
  hunter: { primary: 0x8d8468, secondary: 0x3b352d, accent: 0xe0a33a, trim: 0x2b2723, visor: 0x14110c },
  free: { primary: 0x8a8f78, secondary: 0x3a3d36, accent: 0xd8d2b4, trim: 0x33302a, visor: 0x11140f },
  pirate: { primary: 0x6e4a3c, secondary: 0x241f20, accent: 0xd06a2a, trim: 0x2a211c, visor: 0x1a0d08 },
}
const cloths = [
  { primary: 0xc9b48a, secondary: 0x6b5238, accent: 0xa5532f, trim: 0x3a2a1e, cape: 0x8b6b45 },
  { primary: 0x7d8f93, secondary: 0x3b4a50, accent: 0xd1a24a, trim: 0x2a2f31, cape: 0x56666b },
  { primary: 0x9a5a44, secondary: 0x4a2c26, accent: 0xe0c07a, trim: 0x2b1d18, cape: 0x6a3a30 },
  { primary: 0x6f7d52, secondary: 0x3a4230, accent: 0xd9d0aa, trim: 0x2c2a20, cape: 0x4e5a3c },
  { primary: 0xd9d2c4, secondary: 0x8a8274, accent: 0x3f7f8a, trim: 0x4a443a, cape: 0xa89f8c },
  { primary: 0x5a4a6e, secondary: 0x2e2838, accent: 0xd18a5a, trim: 0x221e28, cape: 0x443a54 },
]
export function npcLook(
  kind: Kind,
  seed: number,
  side: Side,
): { look: Look; tool: Tool | null; name: string } {
  const r = random(seed * 31 + kind.length * 977 + kind.charCodeAt(0)),
    color = uniforms[side],
    full = () => `${pick(r, given)} ${pick(r, family)}`,
    number = () => 1000 + Math.floor(r() * 9000)
  // Crowds reuse a few outfits, so many people share the same geometry.
  const v = Math.floor(r() * 4)
  switch (kind) {
    case 'trooper': {
      const p = person(r),
        base = preset('legion')
      return {
        look: dress(
          base,
          {
            height: p.o.height!,
            build: 0.35 + r() * 0.2,
            wear: p.o.wear!,
            pack: v === 3 ? 'antenna' : 'none',
            mark: pick(r, ['stripe', 'stripe', 'none'] as const),
          },
          { ...p.colors, ...color },
        ),
        tool: pick(r, ['rifle', 'rifle', 'rifle', 'repeater', 'scatter'] as const),
        name: `${pick(r, callsigns)}-${number() % 100}`,
      }
    }
    case 'cyborg':
      return {
        look: dress(
          preset('legate'),
          {
            helmet: pick(r, ['none', 'visor'] as const),
            torso: pick(r, ['cyborg', 'plated'] as const),
            height: 0.98 + r() * 0.1,
            wear: 0.3 + r() * 0.6,
            belt: 'utility',
          },
          { ...color, skin: pick(r, [0xb59a8a, 0x9a8578, 0x7a6558]), trim: 0x6a4a34 },
        ),
        tool: pick(r, ['rifle', 'rifle', 'scatter', 'repeater'] as const),
        name: `Conscript ${number()}`,
      }
    case 'bot':
      return {
        look: dress(
          preset('unit'),
          {
            pack: v === 0 ? 'antenna' : 'none',
            belt: 'none',
            build: 0.1,
            height: 0.97 + r() * 0.06,
            wear: 0.3 + r() * 0.5,
          },
          side === 'separatist' ? { visor: 0xff4020 } : { ...color, visor: 0x4ad0ff },
        ),
        tool: pick(r, ['rifle', 'rifle', 'repeater'] as const),
        name: `Unit ${number()}`,
      }
    case 'sentry':
      return {
        look: dress(
          preset('unit'),
          { helmet: 'visor', torso: 'plated', pack: 'tanks', belt: 'plates', build: 1, height: 1.15 },
          { ...color, visor: side === 'separatist' ? 0xff4020 : 0x4ad0ff },
        ),
        tool: 'repeater',
        name: `Sentry ${number()}`,
      }
    case 'thug': {
      const p = person(r, pick(r, ['human', 'human', 'horned', 'amphibian', 'insectoid'] as const)),
        o = [
          { torso: 'jacket', arms: 'bracers', legs: 'trousers', belt: 'holster', helmet: 'goggles' },
          { torso: 'vest', arms: 'bare', legs: 'wraps', belt: 'bandolier', helmet: 'mask' },
          { torso: 'wraps', arms: 'gauntlets', legs: 'trousers', belt: 'bandolier', helmet: 'none' },
          { torso: 'flight', arms: 'gauntlets', legs: 'plated', belt: 'holster', helmet: 'hunter' },
        ][v] as Partial<Look>
      return {
        look: dress(
          preset('smuggler'),
          { ...p.o, ...o, cape: pick(r, ['none', 'none', 'tattered'] as const), wear: 0.5 + r() * 0.5 },
          { ...pick(r, cloths), ...p.colors },
        ),
        tool: pick(r, ['rifle', 'pistols', 'scatter'] as const),
        name: `${pick(r, given)} "${pick(r, nicks)}"`,
      }
    }
    case 'citizen': {
      const p = person(
          r,
          pick(r, ['human', 'human', 'human', 'tendril', 'horned', 'amphibian', 'insectoid'] as const),
        ),
        o = [
          { torso: 'tunic', arms: 'sleeves', legs: 'trousers', belt: 'sash', cape: 'none' },
          { torso: 'robe', arms: 'wide', legs: 'robe', belt: 'sash', cape: 'none', helmet: 'hood' },
          { torso: 'jacket', arms: 'sleeves', legs: 'trousers', belt: 'utility', cape: 'none' },
          { torso: 'vest', arms: 'sleeves', legs: 'wraps', belt: 'utility', cape: 'poncho', helmet: 'hat' },
        ][v] as Partial<Look>
      return {
        look: dress(preset('hermit'), { helmet: 'none', ...p.o, ...o }, { ...pick(r, cloths), ...p.colors }),
        tool: null,
        name: full(),
      }
    }
    case 'captain': {
      const p = person(r)
      if (side === 'separatist')
        return {
          look: dress(
            preset('legate'),
            { cape: 'cape', belt: 'plates', height: 1.1, build: 0.8, mark: 'eye' },
            { ...color, cape: 0x3a1512 },
          ),
          tool: 'repeater',
          name: `Legate ${pick(r, family)}`,
        }
      if (side === 'republic')
        return {
          look: dress(
            preset('commander'),
            { height: 1.04, build: 0.5 },
            { ...p.colors, ...color, accent: 0xe08a25, cape: 0x3a3f47 },
          ),
          tool: pick(r, ['pistols', 'rifle'] as const),
          name: `Captain ${pick(r, callsigns)}`,
        }
      return {
        look: dress(
          preset('veteran'),
          {
            ...p.o,
            helmet: pick(r, ['hunter', 'goggles', 'hat'] as const),
            torso: 'jacket',
            arms: 'bracers',
            cape: 'half',
            pack: 'none',
            height: 1.05,
          },
          { ...p.colors, ...color, cape: 0x3a2420 },
        ),
        tool: pick(r, ['pistols', 'scatter'] as const),
        name: `Captain ${full()}`,
      }
    }
    case 'seer': {
      const p = person(r, pick(r, ['human', 'human', 'tendril', 'amphibian'] as const)),
        cloth = pick(r, [
          { primary: 0xe6d8b8, secondary: 0xb59a6c, cape: 0x6a4a31 },
          { primary: 0xcfd4cf, secondary: 0x6c7a74, cape: 0x3a4843 },
          { primary: 0x8a6a4a, secondary: 0x4a3526, cape: 0x33241a },
        ])
      return {
        look: dress(
          preset(pick(r, ['hermit', 'prodigy'] as const)),
          {
            ...p.o,
            hilt: pick(r, ['classic', 'claw', 'curved'] as const),
            blade: pick(r, L.blades.republic).color,
          },
          { ...cloth, ...p.colors },
        ),
        tool: 'saber',
        name: `Keeper ${full()}`,
      }
    }
    case 'dread': {
      const v2 = pick(r, ['tyrant', 'zealot', 'general'] as const)
      return {
        look: dress(preset(v2), {
          hilt: pick(r, ['classic', 'crossguard', 'staff', 'curved'] as const),
          blade: pick(r, L.blades.separatist).color,
          height: 1.05 + r() * 0.08,
        }),
        tool: 'saber',
        name: `${pick(r, ['Morvane', 'Sarrik', 'Ulveth', 'Dravos', 'Kessura', 'Ordain'])} ${pick(r, titles)}`,
      }
    }
    case 'hunter': {
      const p = person(r),
        base = preset(pick(r, ['clan', 'veteran', 'duster'] as const))
      return {
        look: dress(
          base,
          { height: p.o.height!, build: p.o.build! },
          r() < 0.6
            ? {
                primary: pick(r, [0xb9c0c6, 0x4c6a52, 0x7a3a30, 0x3f5670, 0xb08a3a]),
                accent: pick(r, [0x8f6a46, 0xa23b2a, 0xe0b23a, 0x2b3a4a]),
              }
            : {},
        ),
        tool: pick(r, ['rifle', 'sniper', 'pistols', 'scatter'] as const),
        name: pick(r, nicks),
      }
    }
    case 'keeper': {
      const p = person(r, pick(r, ['human', 'tendril', 'amphibian', 'insectoid', 'elder'] as const))
      return {
        look: dress(
          preset('smuggler'),
          {
            ...p.o,
            helmet: pick(r, ['none', 'goggles', 'visor'] as const),
            torso: pick(r, ['vest', 'flight'] as const),
            arms: 'bracers',
            legs: 'trousers',
            belt: 'utility',
          },
          { ...pick(r, cloths), ...p.colors },
        ),
        tool: null,
        name: full(),
      }
    }
    default:
      return { look: preset('hermit'), tool: null, name: full() }
  }
}
