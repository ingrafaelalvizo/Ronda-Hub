// Shared rules and tuning. The server, the client and the tests all read this file.
export type Faction = 'republic' | 'separatist' | 'hunter'
export type Side = Faction | 'free' | 'pirate' // who an actor, a town or a ship answers to
export type Role = 'trooper' | 'seer' | 'cyborg' | 'dread' | 'hunter'
export type PlanetId = 'solace' | 'kharat' | 'veyra' | 'nerith' | 'morrow' | 'hyoth'
export type StationId = 'concord' | 'lantern' | 'synod'
export type V3 = [number, number, number]

export const factions: Record<
  Faction,
  { name: string; color: number; ink: string; motto: string; goal: string; roles: Role[]; home: StationId }
> = {
  republic: {
    name: 'Republic',
    color: 0x5aa9ff,
    ink: '#7fbdff',
    motto: 'Keep the lanes open and the people safe.',
    goal: 'Help towns, check suspicious ships and free occupied settlements.',
    roles: ['trooper', 'seer'],
    home: 'concord',
  },
  separatist: {
    name: 'Separatists',
    color: 0xff4a3d,
    ink: '#ff8276',
    motto: 'One banner on every world.',
    goal: 'Invade settlements, take hostages and leave bots to hold the ground.',
    roles: ['cyborg', 'dread'],
    home: 'synod',
  },
  hunter: {
    name: 'Bounty Hunters',
    color: 0xf2b441,
    ink: '#f7c96b',
    motto: 'The contract comes first.',
    goal: 'Take contracts: hunt, rob, smuggle and kidnap. Get paid.',
    roles: ['hunter'],
    home: 'lantern',
  },
}

export type Tool = 'rifle' | 'pistols' | 'repeater' | 'sniper' | 'scatter' | 'saber'
export type Power =
  | 'push'
  | 'freeze'
  | 'lightning'
  | 'choke' // the Force
  | 'stim'
  | 'shield'
  | 'grenade'
  | 'scan' // trooper perks
  | 'nanites'
  | 'overcharge'
  | 'sentry'
  | 'emp' // cyborg perks
  | 'rocket'
  | 'flame'
  | 'whip'
  | 'decoy' // hunter gear
export const powers: Record<
  Power,
  { name: string; text: string; cost: number; cool: number; range: number; hold?: boolean }
> = {
  push: { name: 'Force push', text: 'Throws everyone in front of you', cost: 24, cool: 2.2, range: 13 },
  freeze: {
    name: 'Stasis',
    text: 'Holds one enemy or its shots still for 4 seconds',
    cost: 34,
    cool: 7,
    range: 26,
  },
  lightning: {
    name: 'Lightning',
    text: 'Hold to burn targets in front of you',
    cost: 26,
    cool: 0.4,
    range: 17,
    hold: true,
  },
  choke: {
    name: 'Choke',
    text: 'Hold to lift a target and crush it',
    cost: 20,
    cool: 1.5,
    range: 20,
    hold: true,
  },
  stim: { name: 'Stim', text: 'Heals you and friends nearby', cost: 0, cool: 16, range: 7 },
  shield: {
    name: 'Bubble shield',
    text: 'A dome that stops shots for 9 seconds',
    cost: 0,
    cool: 26,
    range: 5,
  },
  grenade: { name: 'Thermal grenade', text: 'Bounces, then blows up', cost: 0, cool: 8, range: 32 },
  scan: { name: 'Recon pulse', text: 'Marks everyone within 70 m', cost: 0, cool: 15, range: 70 },
  nanites: { name: 'Nanites', text: 'Rebuilds your plating over 6 seconds', cost: 0, cool: 18, range: 0 },
  overcharge: {
    name: 'Overcharge',
    text: 'Faster, stronger shots for 6 seconds',
    cost: 0,
    cool: 20,
    range: 0,
  },
  sentry: { name: 'Guard bot', text: 'Drops a bot that holds this spot', cost: 0, cool: 30, range: 4 },
  emp: { name: 'EMP burst', text: 'Stuns bots and strips shields nearby', cost: 0, cool: 17, range: 11 },
  rocket: { name: 'Wrist rocket', text: 'A homing rocket', cost: 0, cool: 9, range: 70 },
  flame: { name: 'Flamethrower', text: 'Hold to spray fire', cost: 14, cool: 0.3, range: 8, hold: true },
  whip: { name: 'Whipcord', text: 'Ties up a target and pulls it to you', cost: 0, cool: 9, range: 24 },
  decoy: { name: 'Decoy', text: 'A hologram that draws fire', cost: 0, cool: 20, range: 3 },
}
export const roles: Record<
  Role,
  {
    name: string
    faction: Faction
    text: string
    hp: number
    walk: number
    run: number
    jump: number
    tools: Tool[]
    powers: Power[] // pick two
    energy: number // Force or fuel
  }
> = {
  trooper: {
    name: 'Trooper',
    faction: 'republic',
    text: 'Armor, blasters and two perks of your choice.',
    hp: 120,
    walk: 4.4,
    run: 7.6,
    jump: 6.4,
    tools: ['rifle', 'repeater', 'sniper', 'scatter', 'pistols'],
    powers: ['stim', 'shield', 'grenade', 'scan'],
    energy: 100,
  },
  seer: {
    name: 'Force wielder',
    faction: 'republic',
    text: 'A saber, very high jumps, push and stasis.',
    hp: 130,
    walk: 4.8,
    run: 8.8,
    jump: 16,
    tools: ['saber'],
    powers: ['push', 'freeze'],
    energy: 100,
  },
  cyborg: {
    name: 'Cyborg',
    faction: 'separatist',
    text: 'Half machine. Heavy plating and field tech.',
    hp: 145,
    walk: 4.1,
    run: 7,
    jump: 6,
    tools: ['rifle', 'repeater', 'scatter', 'sniper', 'pistols'],
    powers: ['nanites', 'overcharge', 'sentry', 'emp'],
    energy: 100,
  },
  dread: {
    name: 'Force wielder',
    faction: 'separatist',
    text: 'A saber, very high jumps, lightning and choke.',
    hp: 140,
    walk: 4.7,
    run: 8.5,
    jump: 16,
    tools: ['saber'],
    powers: ['lightning', 'choke'],
    energy: 100,
  },
  hunter: {
    name: 'Bounty hunter',
    faction: 'hunter',
    text: 'A jetpack, strong armor and a belt full of tricks.',
    hp: 125,
    walk: 4.6,
    run: 8,
    jump: 6.6,
    tools: ['pistols', 'rifle', 'sniper', 'scatter', 'repeater'],
    powers: ['rocket', 'flame', 'whip', 'decoy'],
    energy: 100,
  },
}
export const isForce = (r: Role) => r === 'seer' || r === 'dread'
export type Gun = {
  name: string
  damage: number
  rate: number // shots per second
  heat: number // one shot, 1 overheats the gun
  cool: number // heat lost per second at rest
  vent: number // seconds to cool an overheated gun
  speed: number
  spread: number
  pellets: number
  range: number
  zoom: number
  heavy: number // recoil
}
export const guns: Record<Exclude<Tool, 'saber'>, Gun> = {
  rifle: {
    name: 'Blaster rifle',
    damage: 17,
    rate: 6.5,
    heat: 0.0294,
    cool: 0.62,
    vent: 1.9,
    speed: 130,
    spread: 0.014,
    pellets: 1,
    range: 130,
    zoom: 1.6,
    heavy: 0.35,
  },
  pistols: {
    name: 'Twin pistols',
    damage: 15,
    rate: 7,
    heat: 0.0333,
    cool: 0.7,
    vent: 1.6,
    speed: 115,
    spread: 0.02,
    pellets: 1,
    range: 85,
    zoom: 1.3,
    heavy: 0.28,
  },
  repeater: {
    name: 'Heavy repeater',
    damage: 12,
    rate: 12,
    heat: 0.0105,
    cool: 0.42,
    vent: 2.9,
    speed: 120,
    spread: 0.04,
    pellets: 1,
    range: 95,
    zoom: 1.3,
    heavy: 0.3,
  },
  sniper: {
    name: 'Long rifle',
    damage: 82,
    rate: 1.05,
    heat: 0.1667,
    cool: 0.3,
    vent: 2.3,
    speed: 260,
    spread: 0.001,
    pellets: 1,
    range: 320,
    zoom: 4.2,
    heavy: 1,
  },
  scatter: {
    name: 'Scatter blaster',
    damage: 12,
    rate: 1.5,
    heat: 0.125,
    cool: 0.36,
    vent: 2.1,
    speed: 95,
    spread: 0.075,
    pellets: 8,
    range: 32,
    zoom: 1.2,
    heavy: 0.9,
  },
}
export const saber = { damage: 42, rate: 2.6, reach: 2.9, arc: 1.1, throwDamage: 55 }

// ---- Ships ----
export type HullId =
  | 'talon'
  | 'warden'
  | 'aurora' // Republic
  | 'stiletto'
  | 'scarab'
  | 'harrow' // Separatists
  | 'jackal'
  | 'nomad'
  | 'corsair' // Bounty Hunters
  | 'hauler'
  | 'shuttle'
  | 'raider'
  | 'liner' // traffic
  | 'citadel'
  | 'leviathan' // capital ships
export type DeckId = 'warden' | 'aurora' | 'scarab' | 'harrow' | 'nomad' | 'corsair' | 'hauler' | StationId
export type Hull = {
  name: string
  kind: string
  text: string
  side: Side
  length: number // metres, nose to tail
  radius: number // hit sphere
  hp: number
  shield: number
  speed: number // m/s at full throttle
  boost: number
  turn: number // radians per second
  fuel: number // seconds of boost
  guns: number // pilot gun barrels
  turrets: number // seats for gunners
  missiles: number
  deck?: DeckId // ships with a walkable interior
  price: number // 0 starts unlocked for its faction
  flyable: boolean
}
const hull = (h: Hull) => h
export const hulls: Record<HullId, Hull> = {
  talon: hull({
    name: 'Talon',
    kind: 'Interceptor',
    text: 'Split wings that open in combat. Fast and sharp.',
    side: 'republic',
    length: 14,
    radius: 7,
    hp: 420,
    shield: 260,
    speed: 250,
    boost: 620,
    turn: 1.9,
    fuel: 9,
    guns: 4,
    turrets: 0,
    missiles: 6,
    price: 0,
    flyable: true,
  }),
  warden: hull({
    name: 'Warden',
    kind: 'Patrol gunship',
    text: 'Boarding clamps, a brig and room for four.',
    side: 'republic',
    length: 32,
    radius: 15,
    hp: 950,
    shield: 520,
    speed: 200,
    boost: 500,
    turn: 1.25,
    fuel: 12,
    guns: 2,
    turrets: 2,
    missiles: 8,
    deck: 'warden',
    price: 0,
    flyable: true,
  }),
  aurora: hull({
    name: 'Aurora',
    kind: 'Blockade corvette',
    text: 'A long white corvette with a real bridge.',
    side: 'republic',
    length: 74,
    radius: 30,
    hp: 2300,
    shield: 1250,
    speed: 165,
    boost: 430,
    turn: 0.72,
    fuel: 16,
    guns: 4,
    turrets: 4,
    missiles: 14,
    deck: 'aurora',
    price: 9000,
    flyable: true,
  }),
  stiletto: hull({
    name: 'Stiletto',
    kind: 'Interceptor',
    text: 'Blade wings around a single red eye.',
    side: 'separatist',
    length: 13,
    radius: 7,
    hp: 390,
    shield: 240,
    speed: 262,
    boost: 650,
    turn: 2.0,
    fuel: 8,
    guns: 2,
    turrets: 0,
    missiles: 6,
    price: 0,
    flyable: true,
  }),
  scarab: hull({
    name: 'Scarab',
    kind: 'Assault lander',
    text: 'A plated beetle full of bots.',
    side: 'separatist',
    length: 34,
    radius: 16,
    hp: 1050,
    shield: 450,
    speed: 192,
    boost: 480,
    turn: 1.15,
    fuel: 12,
    guns: 2,
    turrets: 2,
    missiles: 10,
    deck: 'scarab',
    price: 0,
    flyable: true,
  }),
  harrow: hull({
    name: 'Harrow',
    kind: 'War frigate',
    text: 'A black spine with a split prow.',
    side: 'separatist',
    length: 82,
    radius: 33,
    hp: 2600,
    shield: 1050,
    speed: 158,
    boost: 410,
    turn: 0.66,
    fuel: 16,
    guns: 4,
    turrets: 4,
    missiles: 16,
    deck: 'harrow',
    price: 9000,
    flyable: true,
  }),
  jackal: hull({
    name: 'Jackal',
    kind: 'Pursuit craft',
    text: 'Stands on its tail to land and never lets go.',
    side: 'hunter',
    length: 18,
    radius: 9,
    hp: 520,
    shield: 230,
    speed: 240,
    boost: 610,
    turn: 1.75,
    fuel: 10,
    guns: 2,
    turrets: 0,
    missiles: 10,
    price: 0,
    flyable: true,
  }),
  nomad: hull({
    name: 'Nomad',
    kind: 'Hunter gunship',
    text: 'Twin engines, bare metal, a cold cell for bounties.',
    side: 'hunter',
    length: 30,
    radius: 14,
    hp: 880,
    shield: 420,
    speed: 212,
    boost: 540,
    turn: 1.3,
    fuel: 13,
    guns: 2,
    turrets: 1,
    missiles: 8,
    deck: 'nomad',
    price: 0,
    flyable: true,
  }),
  corsair: hull({
    name: "Corsair's Luck",
    kind: 'Modified freighter',
    text: 'A battered saucer that outruns things it should not.',
    side: 'hunter',
    length: 36,
    radius: 17,
    hp: 1300,
    shield: 760,
    speed: 228,
    boost: 690,
    turn: 1.2,
    fuel: 18,
    guns: 2,
    turrets: 2,
    missiles: 10,
    deck: 'corsair',
    price: 7500,
    flyable: true,
  }),
  hauler: hull({
    name: 'Mule',
    kind: 'Freighter',
    text: '',
    side: 'free',
    length: 58,
    radius: 24,
    hp: 900,
    shield: 200,
    speed: 95,
    boost: 150,
    turn: 0.35,
    fuel: 5,
    guns: 0,
    turrets: 0,
    missiles: 0,
    deck: 'hauler',
    price: 0,
    flyable: false,
  }),
  shuttle: hull({
    name: 'Wren',
    kind: 'Shuttle',
    text: '',
    side: 'free',
    length: 20,
    radius: 10,
    hp: 380,
    shield: 120,
    speed: 130,
    boost: 210,
    turn: 0.7,
    fuel: 5,
    guns: 0,
    turrets: 0,
    missiles: 0,
    deck: 'hauler',
    price: 0,
    flyable: false,
  }),
  raider: hull({
    name: 'Ripper',
    kind: 'Pirate raider',
    text: '',
    side: 'pirate',
    length: 16,
    radius: 8,
    hp: 330,
    shield: 120,
    speed: 215,
    boost: 420,
    turn: 1.45,
    fuel: 5,
    guns: 2,
    turrets: 0,
    missiles: 0,
    price: 0,
    flyable: false,
  }),
  liner: hull({
    name: 'Lumen',
    kind: 'Star liner',
    text: '',
    side: 'free',
    length: 190,
    radius: 62,
    hp: 5000,
    shield: 1500,
    speed: 60,
    boost: 60,
    turn: 0.12,
    fuel: 0,
    guns: 0,
    turrets: 0,
    missiles: 0,
    price: 0,
    flyable: false,
  }),
  citadel: hull({
    name: 'Citadel',
    kind: 'Republic cruiser',
    text: '',
    side: 'republic',
    length: 620,
    radius: 170,
    hp: 26000,
    shield: 9000,
    speed: 30,
    boost: 30,
    turn: 0.04,
    fuel: 0,
    guns: 0,
    turrets: 8,
    missiles: 0,
    price: 0,
    flyable: false,
  }),
  leviathan: hull({
    name: 'Leviathan',
    kind: 'Separatist dreadnought',
    text: '',
    side: 'separatist',
    length: 700,
    radius: 190,
    hp: 30000,
    shield: 8000,
    speed: 28,
    boost: 28,
    turn: 0.04,
    fuel: 0,
    guns: 0,
    turrets: 8,
    missiles: 0,
    price: 0,
    flyable: false,
  }),
}
export const hullIds = Object.keys(hulls) as HullId[]
export const fleet = (f: Faction) => hullIds.filter((h) => hulls[h].flyable && hulls[h].side === f)

export type ShipGun = 'twin' | 'rapid' | 'heavy' | 'ion'
export const shipGuns: Record<
  ShipGun,
  { name: string; text: string; damage: number; rate: number; speed: number; ion: number; price: number }
> = {
  twin: { name: 'Twin lasers', text: 'Balanced', damage: 26, rate: 6, speed: 1500, ion: 1, price: 0 },
  rapid: {
    name: 'Rapid pulse',
    text: 'Fast, light shots',
    damage: 13,
    rate: 13,
    speed: 1650,
    ion: 1,
    price: 900,
  },
  heavy: {
    name: 'Heavy cannon',
    text: 'Slow, hard hits on the hull',
    damage: 88,
    rate: 1.8,
    speed: 1250,
    ion: 0.7,
    price: 1500,
  },
  ion: {
    name: 'Ion cannon',
    text: 'Strips shields and disables without killing',
    damage: 16,
    rate: 5,
    speed: 1400,
    ion: 4,
    price: 1800,
  },
}
export type Pattern = 'plain' | 'stripes' | 'split' | 'chevron' | 'camo' | 'checker'
export const patterns: Pattern[] = ['plain', 'stripes', 'split', 'chevron', 'camo', 'checker']
export type Paint = {
  base: number
  second: number
  accent: number
  glow: number // engines and lights
  pattern: Pattern
  wear: number // 0..1
  decal: number // 0 none, 1..8 emblems
}
export type Upgrade = 'engine' | 'tank' | 'shield' | 'armor' | 'power'
export const upgrades: Record<Upgrade, { name: string; text: string; step: number; price: number }> = {
  engine: { name: 'Engines', text: '+7% speed and turning', step: 0.07, price: 450 },
  tank: { name: 'Fuel tanks', text: '+25% boost time', step: 0.25, price: 300 },
  shield: { name: 'Shields', text: '+20% shields', step: 0.2, price: 500 },
  armor: { name: 'Armor', text: '+18% hull', step: 0.18, price: 500 },
  power: { name: 'Reactor', text: '+10% gun damage', step: 0.1, price: 600 },
}
export const maxLevel = 4
export const upgradeIds = Object.keys(upgrades) as Upgrade[]
export const upgradePrice = (u: Upgrade, level: number) => upgrades[u].price * (level + 1)
export type Fit = { hull: HullId; name: string; paint: Paint; gun: ShipGun; levels: Record<Upgrade, number> }

// ---- Worlds ----
export type Biome = 'meadow' | 'desert' | 'forest' | 'ocean' | 'lava' | 'ice'
export type Planet = {
  id: PlanetId
  name: string
  biome: Biome
  line: string
  side: Side // who holds it when the war starts
  station?: StationId
  map: [number, number] // galaxy map, 0..100
  sky: {
    top: number
    horizon: number
    ground: number
    sun: number
    fog: number
    clouds: number
    stars: number
  }
  light: { color: number; power: number; dir: V3; hemi: number; ground: number }
  seed: number
  towns: string[]
  hazard: string
}
export const planets: Record<PlanetId, Planet> = {
  solace: {
    id: 'solace',
    name: 'Solace',
    biome: 'meadow',
    line: 'Green hills, white cities, old monuments',
    side: 'republic',
    station: 'concord',
    map: [34, 42],
    sky: {
      top: 0x2f6fc4,
      horizon: 0xc9e2f2,
      ground: 0x6f8a6a,
      sun: 0xfff0cf,
      fog: 1500,
      clouds: 0.5,
      stars: 0,
    },
    light: { color: 0xfff1d8, power: 3.3, dir: [-0.5, 0.72, 0.4], hemi: 0xcfe4ff, ground: 0x6d7d55 },
    seed: 1101,
    towns: ['Amaro Terrace', 'Highmere', 'Port Sellin'],
    hazard: 'Grazing herds stampede when shot at',
  },
  kharat: {
    id: 'kharat',
    name: 'Kharat',
    biome: 'desert',
    line: 'Twin suns, scrap towns, something under the sand',
    side: 'free',
    station: 'lantern',
    map: [70, 30],
    sky: {
      top: 0x4d86b8,
      horizon: 0xf3d3a0,
      ground: 0xb88a55,
      sun: 0xffe2a8,
      fog: 1350,
      clouds: 0.12,
      stars: 0,
    },
    light: { color: 0xffe3b5, power: 3.8, dir: [0.55, 0.6, 0.35], hemi: 0xf5dcb5, ground: 0xb98b58 },
    seed: 2207,
    towns: ['Dusthollow', 'Mok Barra', 'Old Cistern'],
    hazard: 'Sand worms hunt what moves on open dunes',
  },
  veyra: {
    id: 'veyra',
    name: 'Veyra',
    biome: 'forest',
    line: 'Trees as tall as towers and lights between them',
    side: 'free',
    map: [22, 74],
    sky: {
      top: 0x3f7a8f,
      horizon: 0xb9d3b9,
      ground: 0x2f4a33,
      sun: 0xffe9b8,
      fog: 620,
      clouds: 0.6,
      stars: 0,
    },
    light: { color: 0xffe6b3, power: 2.9, dir: [0.35, 0.8, -0.45], hemi: 0xbfe0c4, ground: 0x3a4f31 },
    seed: 3313,
    towns: ['Canopy Rest', 'Rootmarket', 'Lanternfall'],
    hazard: 'Prowlers hunt in pairs under the trees',
  },
  nerith: {
    id: 'nerith',
    name: 'Nerith',
    biome: 'ocean',
    line: 'Endless rain, platform cities, leviathan songs',
    side: 'republic',
    map: [50, 66],
    sky: {
      top: 0x3b4f63,
      horizon: 0x9fb4bd,
      ground: 0x23414f,
      sun: 0xdfe9f2,
      fog: 1000,
      clouds: 0.95,
      stars: 0,
    },
    light: { color: 0xcfe0ee, power: 2.1, dir: [-0.3, 0.85, -0.3], hemi: 0xb2c8d6, ground: 0x2f5161 },
    seed: 4421,
    towns: ['Tidewatch', 'Pale Anchorage', 'The Nursery'],
    hazard: 'Deep water drains your suit. Use a skimmer',
  },
  morrow: {
    id: 'morrow',
    name: 'Morrow',
    biome: 'lava',
    line: 'Black glass, rivers of fire, war foundries',
    side: 'separatist',
    station: 'synod',
    map: [82, 72],
    sky: {
      top: 0x1b1014,
      horizon: 0x9c3a1c,
      ground: 0x2a0f0a,
      sun: 0xff9a5a,
      fog: 1000,
      clouds: 0.75,
      stars: 0,
    },
    light: { color: 0xffa873, power: 2.3, dir: [0.4, 0.5, -0.6], hemi: 0xb5573a, ground: 0x4a1a10 },
    seed: 5519,
    towns: ['Forge Nine', 'Cinderhold', 'The Anvil'],
    hazard: 'Lava kills. Ash storms hide patrols',
  },
  hyoth: {
    id: 'hyoth',
    name: 'Hyoth',
    biome: 'ice',
    line: 'Blue glaciers, a long night, buried machines',
    side: 'free',
    map: [46, 14],
    sky: {
      top: 0x101b3a,
      horizon: 0x8fb7d6,
      ground: 0xa9c3d4,
      sun: 0xe8f4ff,
      fog: 1100,
      clouds: 0.35,
      stars: 0.9,
    },
    light: { color: 0xdcecff, power: 2.5, dir: [-0.65, 0.42, 0.3], hemi: 0xa9c8ea, ground: 0x90aabd },
    seed: 6607,
    towns: ['Frostgate', 'Camp Ember', 'Deep Relay'],
    hazard: 'Blizzards roll in. Warm up near a town',
  },
}
export const planetIds = Object.keys(planets) as PlanetId[]
export const stations: Record<
  StationId,
  { name: string; planet: PlanetId; side: Side; line: string; at: V3 }
> = {
  concord: {
    name: 'Concord Ring',
    planet: 'solace',
    side: 'republic',
    line: 'Republic fleet anchorage',
    at: [3200, 300, -4200],
  },
  lantern: {
    name: 'The Rusty Lantern',
    planet: 'kharat',
    side: 'free',
    line: 'Cantina, contracts and no questions',
    at: [-3600, -200, -3800],
  },
  synod: {
    name: 'Iron Synod',
    planet: 'morrow',
    side: 'separatist',
    line: 'Separatist war station',
    at: [2600, 700, -4600],
  },
}
export const stationIds = Object.keys(stations) as StationId[]
export const sectorRadius = 9000
// Every planet hangs far away in this direction. Ships reach its orbit gate, then crew hold E to beam down.
export const planetDir: V3 = [0.12, -0.16, -0.98]
export const orbitGate: V3 = [0, -600, -6400]
export const orbitRange = 900
export const dockRange = 620

// ---- Places ----
// 'space:<planet>'           flying a ship
// 'ship:<ship id>'           walking inside a ship
// 'planet:<planet>'          on the surface
// 'station:<station>'        inside a station
export type Place = string

// Interiors are flat. The walkable floor is the union of zones minus solids. Nose is -z, metres.
export type Zone = {
  x: number
  z: number
  w?: number // rectangle size
  d?: number
  r?: number // circle radius, or the outer radius of a ring
  r0?: number // inner radius of a ring
  yaw?: number
  h: number // ceiling
  kind: string // picks walls and floor in the view
  name?: string
}
// Blocks movement from y0 to y1. Feet may stand on y1. Circle with r, or a turned box with w and d.
export type Solid = {
  x: number
  z: number
  y0: number
  y1: number
  r?: number
  w?: number
  d?: number
  yaw?: number
  thin?: boolean
}
export type SpotKind =
  | 'pilot'
  | 'gunner'
  | 'engine'
  | 'exit'
  | 'wardrobe'
  | 'map'
  | 'brig'
  | 'hold'
  | 'bunk'
  | 'medbay' // ships
  | 'shipyard'
  | 'jobs'
  | 'shop'
  | 'hangar'
  | 'bar'
  | 'arcade'
  | 'stage'
  | 'egg' // stations
  | 'crate'
  | 'captain'
  | 'crew' // boarded traffic
  | 'beacon'
  | 'pad'
  | 'vault'
  | 'relay'
  | 'cage'
  | 'patient'
  | 'speeder'
  | 'relic'
  | 'buyer'
  | 'lore'
  | 'secret' // planets
export type Spot = {
  id: string
  kind: SpotKind
  x: number
  z: number
  y?: number
  yaw?: number
  r?: number // reach
  label: string
  n?: number
  text?: string // what lore and eggs say
}
// Ships rest on their gear here. Feet pass under the hull, so a pad has no walls of its own.
export type Pad = { x: number; z: number; yaw: number; r: number; board: { x: number; z: number } }
export type Deck = {
  id: DeckId
  name: string
  zones: Zone[]
  solids: Solid[]
  spots: Spot[]
  spawn: { x: number; z: number; yaw: number }[]
  posts: { x: number; z: number; yaw: number; act?: string }[] // where crew and visitors stand
  pads?: Pad[] // landing pads in a hangar, one per pilot
  seats?: { x: number; z: number; y: number; yaw: number }[] // y is the height of the cushion
}

// ---- Actors ----
export type Kind =
  | 'player'
  | 'trooper'
  | 'cyborg'
  | 'thug'
  | 'citizen'
  | 'bot'
  | 'sentry'
  | 'captain'
  | 'seer'
  | 'dread'
  | 'hunter'
  | 'keeper'
  | 'grazer'
  | 'prowler'
  | 'worm'
  | 'crawler'
  | 'flier'
export const beasts: Partial<
  Record<Kind, { name: string; hp: number; speed: number; damage: number; radius: number; height: number }>
> = {
  grazer: { name: 'Plains grazer', hp: 160, speed: 7, damage: 14, radius: 1.1, height: 2.4 },
  prowler: { name: 'Prowler', hp: 110, speed: 9.5, damage: 18, radius: 0.8, height: 1.3 },
  worm: { name: 'Dune worm', hp: 900, speed: 11, damage: 60, radius: 3, height: 9 },
  crawler: { name: 'Crawler', hp: 70, speed: 6, damage: 12, radius: 0.7, height: 0.8 },
  flier: { name: 'Sky ray', hp: 60, speed: 12, damage: 0, radius: 1.4, height: 1 },
}
export type Vehicle = 'bike' | 'speeder' | 'tank' | 'skimmer'
export const vehicles: Record<
  Vehicle,
  {
    name: string
    speed: number
    accel: number
    turn: number
    seats: number
    hp: number
    hover: number
    radius: number
    guns: number
  }
> = {
  bike: {
    name: 'Speeder bike',
    speed: 46,
    accel: 26,
    turn: 2.1,
    seats: 1,
    hp: 120,
    hover: 0.9,
    radius: 1.3,
    guns: 1,
  },
  speeder: {
    name: 'Landspeeder',
    speed: 36,
    accel: 18,
    turn: 1.6,
    seats: 4,
    hp: 260,
    hover: 0.8,
    radius: 2.2,
    guns: 0,
  },
  tank: {
    name: 'Hover tank',
    speed: 19,
    accel: 9,
    turn: 0.9,
    seats: 2,
    hp: 900,
    hover: 0.9,
    radius: 3.4,
    guns: 1,
  },
  skimmer: {
    name: 'Wave skimmer',
    speed: 38,
    accel: 17,
    turn: 1.5,
    seats: 3,
    hp: 240,
    hover: 0.7,
    radius: 2.2,
    guns: 1,
  },
}
export const reviveTime = 3
export const bleedOut = 30
export const ranks = ['Recruit', 'Scout', 'Veteran', 'Captain', 'Commander', 'Legend']
export const rankOf = (xp: number) => Math.min(ranks.length - 1, Math.floor(Math.sqrt(Math.max(0, xp) / 260)))
