// Shared rules and tuning. Everything here is read by the server, the client and the tests.
export type HeroId = 'tech' | 'medic' | 'scout' | 'quill' | 'gamory' | 'daxer' | 'rocky' | 'root'
export type WeaponId =
  'bat' | 'stick' | 'blasters' | 'sword' | 'knife' | 'zapper' | 'none' | 'scatter' | 'arc' | 'axe'
export type Hero = {
  id: HeroId
  name: string
  role: string
  line: string
  perks: string[]
  hp: number
  walk: number
  run: number
  jump: number // take-off speed
  height: number
  radius: number
  slots: number
  stamina: number // seconds of sprint
  skill: string
  skillNote: string
  cool: number
  color: number
}
export const labIds: HeroId[] = ['tech', 'medic', 'scout']
export const isLab = (id: HeroId) => labIds.includes(id)
export const emotes = ['wave', 'salute', 'stretch', 'dance'] as const
const standardSuit = {
  walk: 4.1,
  run: 6.65,
  jump: 7.15,
  height: 1.8,
  radius: 0.36,
  slots: 4,
  stamina: 7,
  hp: 88,
}
export const heroes: Record<HeroId, Hero> = {
  tech: {
    ...standardSuit,
    id: 'tech',
    name: 'Technician',
    role: 'Equipment specialist',
    line: 'Keep the crew supplied.',
    perks: ['Refills nearby weapon cells', 'Five bag slots', 'Can pilot as crew lead'],
    slots: 5,
    skill: 'Power link',
    skillNote: 'Refill weapon packs within 5 m',
    cool: 32,
    color: 0x69b8ce,
  },
  medic: {
    ...standardSuit,
    id: 'medic',
    name: 'Medic',
    role: 'First responder',
    line: 'Get everyone home.',
    perks: ['Restore 24 health within 4 m', 'Treats you and nearby crew', 'Extra suit protection'],
    hp: 98,
    skill: 'First aid',
    skillNote: 'Heal your team within 4 m',
    cool: 45,
    color: 0xef836e,
  },
  scout: {
    ...standardSuit,
    id: 'scout',
    name: 'Scout',
    role: 'Field surveyor',
    line: 'Map a way out before you need it.',
    perks: ['Second wind restores stamina', 'Faster sprint', 'Lighter suit'],
    run: 7.4,
    hp: 80,
    stamina: 9,
    skill: 'Second wind',
    skillNote: 'Restore sprint stamina',
    cool: 26,
    color: 0x95ca74,
  },
  quill: {
    id: 'quill',
    name: 'CaptainQuiller',
    role: 'Captain and pilot',
    line: 'Picks the course and flies the ship.',
    perks: [
      'Overcharges any equipped weapon',
      'Hold jump to boost in your movement direction',
      'Sets the course and hands over the helm',
    ],
    hp: 90,
    walk: 4.3,
    run: 6.7,
    jump: 7.4,
    height: 1.8,
    radius: 0.36,
    slots: 4,
    stamina: 7,
    skill: 'Overcharge',
    skillNote: 'Press Q to fire a piercing blast with an equipped weapon',
    cool: 7,
    color: 0xd8433b,
  },
  gamory: {
    id: 'gamory',
    name: 'Gamory',
    role: 'Blade',
    line: 'Green, fast and very sharp.',
    perks: ['Lunge through enemies with an equipped weapon', 'Fastest runner', 'Very high jump'],
    hp: 85,
    walk: 4.8,
    run: 9.4,
    jump: 11.4,
    height: 1.76,
    radius: 0.34,
    slots: 4,
    stamina: 11,
    skill: 'Lunge',
    skillNote: 'Dash forward and cut everything on the way',
    cool: 4,
    color: 0x4fc26b,
  },
  daxer: {
    id: 'daxer',
    name: 'Daxer',
    role: 'Tank',
    line: 'Stands in front so nobody else has to.',
    perks: ['Heavy armor', 'Draws enemies away from teammates', 'Slow on his feet'],
    hp: 185,
    walk: 3.7,
    run: 5.4,
    jump: 6.6,
    height: 1.98,
    radius: 0.46,
    slots: 4,
    stamina: 7,
    skill: 'Taunt',
    skillNote: 'Every creature nearby attacks you, and you take 60% less damage for 5 s',
    cool: 13,
    color: 0x6d8f9b,
  },
  rocky: {
    id: 'rocky',
    name: 'Rocky',
    role: 'Engineer',
    line: 'Small paws, big weapons.',
    perks: [
      'Builds tools and upgrades weapons for the crew',
      'Fits in vents and opens locks fast',
      'Runs comms from anywhere',
    ],
    hp: 65,
    walk: 4.8,
    run: 8.4,
    jump: 8.4,
    height: 0.95,
    radius: 0.27,
    slots: 3,
    stamina: 10,
    skill: 'Shock mine',
    skillNote: 'Deploy a shock mine with an equipped weapon',
    cool: 9,
    color: 0xb8753a,
  },
  root: {
    id: 'root',
    name: 'Root',
    role: 'Tracker',
    line: 'I am Root.',
    perks: ['Sees every creature through walls', 'Six bag slots', 'Shares the crew armory'],
    hp: 115,
    walk: 4.2,
    run: 6.2,
    jump: 7.4,
    height: 2.12,
    radius: 0.42,
    slots: 6,
    stamina: 9,
    skill: 'Deep sense',
    skillNote: 'Shows creatures through walls to the whole crew for 7 s',
    cool: 16,
    color: 0x8a6a3c,
  },
}
export const heroIds = Object.keys(heroes) as HeroId[]
export const isHero = (v: unknown): v is HeroId => typeof v === 'string' && heroIds.includes(v as HeroId)

export type Weapon = {
  name: string
  melee: boolean
  pack?: { cells: number; seconds: number }
  damage: number
  delay: number
  range: number
  arc: number // melee: minimum cosine to the aim direction. Ranged: spread in radians
  pellets: number
  noise: number // metres a Listener can hear it
  note: string
}
export const improvised = (id: string): id is 'bat' | 'stick' => id === 'bat' || id === 'stick'
export const resistsClubs = (kind: MobId) =>
  kind === 'brute' || kind === 'shade' || kind === 'bearer' || kind === 'maw'
export const weapons: Record<WeaponId, Weapon> = {
  stick: {
    name: 'Timber stick',
    melee: true,
    damage: 7,
    delay: 0.72,
    range: 2.25,
    arc: 0.46,
    pellets: 1,
    noise: 7,
    note: 'Weak against heavy creatures',
  },
  bat: {
    name: 'Salvaged bat',
    melee: true,
    damage: 12,
    delay: 0.64,
    range: 2.5,
    arc: 0.38,
    pellets: 1,
    noise: 12,
    note: 'Cannot break heavy armor',
  },
  blasters: {
    name: 'Twin blasters',
    melee: false,
    pack: { cells: 14, seconds: 1.6 },
    damage: 8,
    delay: 0.15,
    range: 46,
    arc: 0.012,
    pellets: 1,
    noise: 26,
    note: 'Fast and accurate',
  },
  sword: {
    name: 'Godless blade',
    melee: true,
    damage: 26,
    delay: 0.4,
    range: 3,
    arc: 0.35,
    pellets: 1,
    noise: 9,
    note: 'Hits every target in front',
  },
  knife: {
    name: 'Twin knives',
    melee: true,
    damage: 20,
    delay: 0.34,
    range: 2.5,
    arc: 0.5,
    pellets: 1,
    noise: 7,
    note: 'Quiet and quick',
  },
  zapper: {
    name: 'Pocket zapper',
    melee: false,
    pack: { cells: 10, seconds: 1.3 },
    damage: 7,
    delay: 0.27,
    range: 28,
    arc: 0.02,
    pellets: 1,
    noise: 18,
    note: 'Slows what it hits',
  },
  none: {
    name: 'Unarmed',
    melee: true,
    damage: 0,
    delay: 0.6,
    range: 2,
    arc: 0.6,
    pellets: 1,
    noise: 4,
    note: 'Buy equipment at the ship’s weapon bench',
  },
  scatter: {
    name: 'Scatter cannon',
    melee: false,
    pack: { cells: 4, seconds: 2.1 },
    damage: 6,
    delay: 0.85,
    range: 18,
    arc: 0.1,
    pellets: 9,
    noise: 34,
    note: 'Huge damage up close',
  },
  arc: {
    name: 'Arc rifle',
    melee: false,
    pack: { cells: 6, seconds: 1.85 },
    damage: 18,
    delay: 0.42,
    range: 34,
    arc: 0.01,
    pellets: 1,
    noise: 22,
    note: 'Lightning jumps to two more creatures',
  },
  axe: {
    name: 'Plasma axe',
    melee: true,
    damage: 54,
    delay: 0.8,
    range: 3.3,
    arc: 0.3,
    pellets: 1,
    noise: 12,
    note: 'Slow and brutal',
  },
}
export const maxLevel = 4
export const power = (level: number) => 1 + (level - 1) * 0.3
export type Cost = { alloy: number; crystal: number }
export const upgradeCost = (level: number): Cost =>
  [
    { alloy: 4, crystal: 0 },
    { alloy: 6, crystal: 2 },
    { alloy: 9, crystal: 5 },
  ][level - 1] ?? { alloy: 0, crystal: 0 }
// Credits buy equipment per crew member for the expedition. Materials pay for tools and upgrades.
export const armory = [
  { id: 'knife', price: 54 },
  { id: 'zapper', price: 76 },
  { id: 'sword', price: 100 },
  { id: 'blasters', price: 128 },
  { id: 'axe', price: 150 },
  { id: 'scatter', price: 185 },
  { id: 'arc', price: 240 },
] as const satisfies readonly { id: Exclude<WeaponId, 'none'>; price: number }[]
export const needsWeapon = (hero: HeroId) => hero === 'quill' || hero === 'gamory' || hero === 'rocky'
export type Recipe = Cost & { id: string; name: string; note: string }
export const recipes: Recipe[] = [
  { id: 'medkit', name: 'Medkit', note: 'Heals 70 health', alloy: 2, crystal: 0 },
  { id: 'stun', name: 'Stun bomb', note: 'Freezes creatures for 5 s', alloy: 2, crystal: 1 },
  { id: 'dome', name: 'Shield dome', note: 'Keeps creatures out for 9 s', alloy: 3, crystal: 2 },
]

// Loot and tools. `big` items slow the carrier and use both hands.
export type Item = { name: string; value: [number, number]; big?: boolean; use?: boolean; tint: number }
export const items: Record<string, Item> = {
  bat: { name: weapons.bat.name, value: [0, 0], tint: 0xcc894f },
  stick: { name: weapons.stick.name, value: [0, 0], tint: 0x92523b },
  tape: { name: 'Mixtape player', value: [18, 34], tint: 0xe8643c },
  coil: { name: 'Engine coil', value: [22, 40], tint: 0xd98b3a },
  idol: { name: 'Golden idol', value: [40, 66], tint: 0xf2c14e },
  orb: { name: 'Snow globe world', value: [28, 48], tint: 0x7fd6ff },
  head: { name: 'Robot head', value: [30, 52], tint: 0xaab4c2 },
  mug: { name: 'Mug collection', value: [12, 24], tint: 0xe9e2d0 },
  gem: { name: 'Raw gemstone', value: [36, 60], tint: 0xc46bff },
  lamp: { name: 'Plasma lamp', value: [20, 38], tint: 0xff72c0 },
  egg: { name: 'Warm egg', value: [70, 100], big: true, tint: 0xa8d27a },
  core: { name: 'Reactor core', value: [80, 120], big: true, tint: 0x5cf2c8 },
  chest: { name: 'Sealed chest', value: [60, 95], big: true, tint: 0x9b6b43 },
  bounty: { name: 'Bounty', value: [130, 130], big: true, tint: 0xffd85c },
  tag: { name: 'Crew tag', value: [0, 0], tint: 0xff5d5d },
  medkit: { name: 'Medkit', value: [0, 0], use: true, tint: 0xff6d6d },
  stun: { name: 'Stun bomb', value: [0, 0], use: true, tint: 0x67d8ff },
  dome: { name: 'Shield dome', value: [0, 0], use: true, tint: 0x8d9bff },
}
export const small = ['tape', 'coil', 'idol', 'orb', 'head', 'mug', 'gem', 'lamp']
export const large = ['egg', 'core', 'chest']

// Places to search. Most are empty, and every search makes noise.
export type CacheKind = 'locker' | 'drawer' | 'crate' | 'body' | 'vent' | 'panel' | 'wreck'
export const caches: Record<
  CacheKind,
  { label: string; hold: number; noise: number; big: boolean; fill: number }
> = {
  locker: { label: 'Search the locker', hold: 1.7, noise: 11, big: true, fill: 1 },
  drawer: { label: 'Search the drawers', hold: 1.5, noise: 9, big: false, fill: 0.9 },
  crate: { label: 'Pry the crate open', hold: 2.2, noise: 15, big: true, fill: 1.2 },
  body: { label: 'Search the body', hold: 1.6, noise: 5, big: false, fill: 1.15 },
  vent: { label: 'Reach into the vent', hold: 1.9, noise: 8, big: false, fill: 0.9 },
  panel: { label: 'Break the loose panel', hold: 2.4, noise: 20, big: false, fill: 1.5 },
  wreck: { label: 'Search the wreck', hold: 2.4, noise: 15, big: true, fill: 1.5 },
}

export type MobId =
  | 'skitter'
  | 'brute'
  | 'stalker'
  | 'spitter'
  | 'mimic'
  | 'lurker'
  | 'listener'
  | 'maw'
  | 'shade'
  | 'skinner'
  | 'moth'
  | 'hart'
  | 'widow'
  | 'bearer'
export type Mob = {
  name: string
  tip: string
  hp: number
  speed: number
  damage: number
  range: number // attack distance
  wind: number // telegraph before the hit lands
  rest: number
  sight: number
  radius: number
  height: number
}
export const mobs: Record<MobId, Mob> = {
  skitter: {
    name: 'Skitter',
    tip: 'Weak alone, hunts in packs',
    hp: 34,
    speed: 4.2,
    damage: 9,
    range: 1.7,
    wind: 0.34,
    rest: 0.8,
    sight: 17,
    radius: 0.42,
    height: 0.8,
  },
  brute: {
    name: 'Hornback',
    tip: 'Dodge the charge. Wounded, it rages and then tires',
    hp: 260,
    speed: 3.1,
    damage: 44,
    range: 2.6,
    wind: 0.75,
    rest: 1.5,
    sight: 20,
    radius: 0.95,
    height: 2.5,
  },
  stalker: {
    name: 'Blinker',
    tip: 'Freezes while watched. Stare too long and it snaps',
    hp: 220,
    speed: 4.9,
    damage: 42,
    range: 1.8,
    wind: 0.4,
    rest: 1.4,
    sight: 30,
    radius: 0.42,
    height: 2.3,
  },
  spitter: {
    name: 'Spitbloom',
    tip: 'Rooted. Spits acid, so use cover',
    hp: 90,
    speed: 0,
    damage: 14,
    range: 19,
    wind: 0.6,
    rest: 1.5,
    sight: 19,
    radius: 0.6,
    height: 1.8,
  },
  mimic: {
    name: 'Mimic',
    tip: 'Pretends to be loot. Root can tell',
    hp: 120,
    speed: 4.3,
    damage: 24,
    range: 1.8,
    wind: 0.36,
    rest: 1,
    sight: 3,
    radius: 0.5,
    height: 1.1,
  },
  lurker: {
    name: 'Snare',
    tip: 'Hangs above doors. Sprint past its reach or break its grip',
    hp: 75,
    speed: 0,
    damage: 10,
    range: 1.7,
    wind: 0.25,
    rest: 6,
    sight: 3,
    radius: 0.4,
    height: 3.2,
  },
  listener: {
    name: 'Listener',
    tip: 'Blind. Crouch past it, never run',
    hp: 340,
    speed: 4.75,
    damage: 52,
    range: 2.1,
    wind: 0.45,
    rest: 1.3,
    sight: 0,
    radius: 0.6,
    height: 2.5,
  },
  maw: {
    name: 'Maw',
    tip: 'Digs beneath open ground at night. Leave the ring',
    hp: 200,
    speed: 5,
    damage: 58,
    range: 3,
    wind: 1.35,
    rest: 2.6,
    sight: 60,
    radius: 1.3,
    height: 3,
  },
  shade: {
    name: 'Gloam',
    tip: 'Avoid its eyes or it takes you to the lowest floor. Flash your light at it three times',
    hp: 260,
    speed: 0,
    damage: 18,
    range: 0.85,
    wind: 1.65,
    rest: 9,
    sight: 21,
    radius: 0.4,
    height: 2.7,
  },
  skinner: {
    name: 'Skinwalker',
    tip: 'Copies a crewmate. Check where the real one is before approaching',
    hp: 170,
    speed: 4.7,
    damage: 30,
    range: 1.9,
    wind: 0.5,
    rest: 1.5,
    sight: 26,
    radius: 0.45,
    height: 1.3,
  },
  moth: {
    name: 'Lampmoth',
    tip: 'Flies at night and dives at flashlights. Press F',
    hp: 60,
    speed: 11,
    damage: 24,
    range: 1.9,
    wind: 0.8,
    rest: 1.2,
    sight: 48,
    radius: 0.8,
    height: 1.2,
  },
  hart: {
    name: 'Hushhart',
    tip: 'Stands among the trees. Keep your light off and crouch to slip past',
    hp: 175,
    speed: 4.65,
    damage: 38,
    range: 2.2,
    wind: 0.82,
    rest: 1.8,
    sight: 36,
    radius: 0.65,
    height: 2.7,
  },
  widow: {
    name: 'Glass Widow',
    tip: 'Drawn to flashlight beams. Sidestep when it folds its legs',
    hp: 155,
    speed: 3.9,
    damage: 35,
    range: 1.9,
    wind: 0.95,
    rest: 2.1,
    sight: 19,
    radius: 0.66,
    height: 1.15,
  },
  bearer: {
    name: 'Pallbearer',
    tip: 'Tracks movement. Stand still and it walks on to your last position',
    hp: 235,
    speed: 4.65,
    damage: 48,
    range: 2.35,
    wind: 0.86,
    rest: 1.65,
    sight: 27,
    radius: 0.6,
    height: 2.5,
  },
}
export const mobIds = Object.keys(mobs) as MobId[]

export type Biome = 'jungle' | 'frost' | 'cinder' | 'violet' | 'bones' | 'market' | 'moon'
export type Place = {
  id: string
  name: string
  kind: 'danger' | 'market' | 'mine' | 'fuel'
  biome: Biome
  tier: number
  note: string
  at: [number, number, number]
  size: number
  mobs: [MobId, number][] // weights
  hazard: string
}
export const orbitScale = 1.65
const orbits: Place[] = [
  {
    id: 'halo',
    name: 'Halo Bazaar',
    kind: 'market',
    biome: 'market',
    tier: 0,
    note: 'Sell cargo and upgrade the ship',
    at: [0, 30, -620],
    size: 60,
    mobs: [],
    hazard: 'Safe',
  },
  {
    id: 'quarry',
    name: 'Quarry Moon',
    kind: 'mine',
    biome: 'moon',
    tier: 0,
    note: 'Mine alloy and crystal for Rocky',
    at: [560, -70, -260],
    size: 46,
    mobs: [],
    hazard: 'Safe',
  },
  {
    id: 'kilo',
    name: 'Pit Stop Kilo',
    kind: 'fuel',
    biome: 'market',
    tier: 0,
    note: 'Fuel, no questions asked',
    at: [330, 20, 420],
    size: 20,
    mobs: [],
    hazard: 'Safe',
  },
  {
    id: 'zulu',
    name: 'Pit Stop Zulu',
    kind: 'fuel',
    biome: 'market',
    tier: 0,
    note: 'Fuel on the far side',
    at: [-700, 60, -900],
    size: 20,
    mobs: [],
    hazard: 'Safe',
  },
  {
    id: 'moss',
    name: 'Mossgrave',
    kind: 'danger',
    biome: 'jungle',
    tier: 1,
    note: 'A drowned temple behind towering trees',
    at: [-420, -20, -240],
    size: 74,
    mobs: [
      ['skitter', 5],
      ['spitter', 3],
      ['mimic', 1],
      ['lurker', 2],
    ],
    hazard: 'Swamp slows you',
  },
  {
    id: 'frost',
    name: 'Hollow Frost',
    kind: 'danger',
    biome: 'frost',
    tier: 2,
    note: 'A silent lab under the ice',
    at: [-860, 90, 260],
    size: 82,
    mobs: [
      ['listener', 2],
      ['stalker', 2],
      ['skitter', 3],
      ['mimic', 1],
    ],
    hazard: 'Freezing pools',
  },
  {
    id: 'cinder',
    name: 'Cinder Nine',
    kind: 'danger',
    biome: 'cinder',
    tier: 2,
    note: 'A foundry that never cooled',
    at: [760, 60, -900],
    size: 88,
    mobs: [
      ['brute', 2],
      ['skitter', 4],
      ['mimic', 2],
      ['lurker', 1],
    ],
    hazard: 'Lava burns',
  },
  {
    id: 'violet',
    name: 'Violet Deep',
    kind: 'danger',
    biome: 'violet',
    tier: 3,
    note: 'Crystals that hum back',
    at: [-300, -110, -1360],
    size: 96,
    mobs: [
      ['widow', 5],
      ['stalker', 2],
      ['lurker', 3],
      ['brute', 1],
      ['mimic', 2],
      ['skitter', 2],
    ],
    hazard: 'Acid pools',
  },
  {
    id: 'ossuary',
    name: 'The Ossuary',
    kind: 'danger',
    biome: 'bones',
    tier: 3,
    note: 'A dead titan with a vault inside',
    at: [980, -120, 320],
    size: 100,
    mobs: [
      ['bearer', 5],
      ['listener', 2],
      ['brute', 2],
      ['stalker', 1],
      ['skitter', 3],
      ['lurker', 1],
    ],
    hazard: 'Bone dust chokes',
  },
]
export const places: Place[] = orbits.map(({ at: [x, y, z], ...p }) => ({
  ...p,
  at: [x * orbitScale, y * orbitScale, z * orbitScale],
}))
export const place = (id: string) => places.find((p) => p.id === id)

export type Upgrade = { id: string; name: string; note: string; price: number[] }
export const upgrades: Upgrade[] = [
  { id: 'engine', name: 'Engine', note: '+25% speed each', price: [90, 190, 340] },
  { id: 'tank', name: 'Fuel tank', note: '+40 fuel each', price: [70, 150, 260] },
  { id: 'hull', name: 'Hull plating', note: 'Asteroids hurt half as much', price: [80, 170] },
  { id: 'med', name: 'Med bay', note: '+20% crew health per level', price: [110, 240] },
  { id: 'turret', name: 'Landing turret', note: 'Guards the ramp', price: [150, 280] },
  { id: 'lamp', name: 'Field lights', note: 'Longer, brighter flashlights', price: [60, 130] },
]
export const level = (up: number[], id: string) => up[upgrades.findIndex((u) => u.id === id)] ?? 0
export const store = [
  { id: 'medkit', name: 'Medkit', price: 30 },
  { id: 'stun', name: 'Stun bomb', price: 40 },
  { id: 'alloy', name: '3 alloy', price: 30 },
  { id: 'crystal', name: '2 crystal', price: 45 },
]
export const rules = {
  cycles: 3,
  quota: [220, 480, 850, 1300, 1900],
  day: 350, // seconds until the ship must leave
  dusk: 165, // giants show on the horizon
  night: 205,
  bleed: 30,
  revive: 2.6,
  tank: 100,
  landing: 5.5,
  launch: 5,
  choose: 30,
  cloneFee: 67,
  battery: 150, // seconds of continuous light
  chargeTime: 12,
}
export const canReviveAtStation = ({ recovery }: { recovery?: string }) =>
  recovery === 'aboard' || recovery === 'field' || recovery === 'lost'
export const quotaFor = (term: number, crew: number) => {
  const base = rules.quota[term] ?? 1900 + (term - 4) * 750
  // Somebody who flies without any crew gets a smaller contract that also grows slower.
  const alone = [0.64, 0.48][term] ?? 0.42
  return Math.round((base * (crew < 2 ? alone : 0.72 + 0.09 * Math.min(8, crew))) / 10) * 10
}
export const tank = (up: number[]) => rules.tank + level(up, 'tank') * 40
export const maxHp = (hero: HeroId, up: number[]) =>
  Math.round(heroes[hero].hp * (1 + level(up, 'med') * 0.2))
// Walkers of the night. They cannot be killed, only avoided.
export const giant = {
  height: 24,
  stride: 9,
  step: 1.9,
  foot: 3,
  damage: 85,
  gaze: 5.5,
  spot: 0.9,
  forget: 3.4,
}

// Pirates hunt in Hardcore contracts, in open space only.
export type FoeKind = 'raider' | 'skiff' | 'corsair'
export const foes: Record<
  FoeKind,
  {
    name: string
    hp: number
    speed: number
    turn: number
    size: number
    damage: number
    every: number
    burst: number
    pay: number
  }
> = {
  raider: { name: 'Raider', hp: 80, speed: 62, turn: 1.7, size: 8, damage: 5, every: 3.4, burst: 4, pay: 14 },
  skiff: { name: 'Looter', hp: 210, speed: 56, turn: 1.4, size: 9, damage: 0, every: 9, burst: 0, pay: 22 },
  corsair: {
    name: 'Corsair',
    hp: 340,
    speed: 44,
    turn: 0.9,
    size: 14,
    damage: 7,
    every: 3,
    burst: 6,
    pay: 45,
  },
}
export const foeKinds = Object.keys(foes) as FoeKind[]
export const guns = {
  helm: { damage: 8, delay: 0.13, heat: 0.07 },
  turret: { damage: 8, delay: 0.14, heat: 0.075 },
  bolt: 460, // speed relative to the ship
  foeBolt: 185,
  cool: 0.34,
  resume: 0.25,
}
export const raids = {
  warn: 4.5,
  clear: 95,
  limit: 110,
  escape: 520,
  pull: 2.7,
  take: 4,
  clamp: 130,
  shake: 3,
  chase: 26,
  pod: 32,
}
export const posts = ['helm', 'Dorsal turret', 'Belly turret']

// All frames fit the same pressure cabin, ramp and landing gear.
export const frames = [
  { name: 'Kestrel', detail: 'Twin-engine freighter', dlc: false },
  { name: 'Merlin', detail: 'Swept-wing interceptor', dlc: false },
  { name: 'Atlas', detail: 'Armored ore hauler', dlc: false },
  { name: 'Nightjar', detail: 'Crescent-wing survey ship', dlc: true },
  { name: 'Leviathan', detail: 'Twin ring-drive carrier', dlc: true },
]
export const liveries = [
  { name: 'Foundry', body: 0xd8cfbb, stripe: 0xd9622b, trim: 0x2c3e57 },
  { name: 'Glacier', body: 0x5796b9, stripe: 0x76ffe8, trim: 0x172b46 },
  { name: 'Solar', body: 0xf6b538, stripe: 0xfff0b5, trim: 0x3e2c36 },
  { name: 'Ember', body: 0xa42e32, stripe: 0xffb253, trim: 0x271e30 },
  { name: 'Eclipse', body: 0x413657, stripe: 0xd395ff, trim: 0x19172f },
]
export const batteries = [
  { name: 'Pulse', ...guns.turret, color: 0x79ffcd },
  { name: 'Rotary', damage: 5, delay: 0.08, heat: 0.04, color: 0xffbf55 },
  { name: 'Lance', damage: 34, delay: 0.46, heat: 0.31, color: 0xe695ff },
]
export const battery = (post: number, index: number) =>
  !post && !index ? { ...batteries[0], ...guns.helm } : batteries[index]
