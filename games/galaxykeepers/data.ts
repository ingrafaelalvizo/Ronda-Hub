// Shared rules and tuning. Everything here is read by the server, the client and the tests.
export type HeroId = 'tech' | 'scout' | 'soldier' | 'quill' | 'gamory' | 'daxer' | 'rocky' | 'root'
export type WeaponId =
  'bat' | 'stick' | 'blasters' | 'sword' | 'knife' | 'pistol' | 'none' | 'scatter' | 'smg' | 'rifle'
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
  unlock: number // seconds to force a lock
  sight: number // flashlight reach and how far the eyes cut through fog and darkness
  color: number
}
export const labIds: HeroId[] = ['tech', 'scout', 'soldier']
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
  unlock: 6,
  sight: 1,
}
export const heroes: Record<HeroId, Hero> = {
  tech: {
    ...standardSuit,
    id: 'tech',
    name: 'Tech',
    role: 'Systems specialist',
    line: 'Every door is a suggestion.',
    perks: [
      'Opens locked doors in 1.5 s',
      'Extra commands on the computer',
      'Uses the computer from anywhere',
    ],
    unlock: 1.5,
    color: 0x69b8ce,
  },
  scout: {
    ...standardSuit,
    id: 'scout',
    name: 'Exploration',
    role: 'Field surveyor',
    line: 'First one in, last one lost.',
    perks: ['Sprints almost twice as long', 'Sees further in fog and darkness', 'Brighter flashlight'],
    run: 6.9,
    stamina: 13,
    sight: 1.5,
    color: 0x95ca74,
  },
  soldier: {
    ...standardSuit,
    id: 'soldier',
    name: 'Soldier',
    role: 'Security',
    line: 'Paid by the hour. Armored by the kilo.',
    perks: ['Half again as much health', 'Steadier aim', 'Less knockback from hits'],
    hp: 135,
    color: 0xd0784a,
  },
  quill: {
    id: 'quill',
    name: 'CaptainQuiller',
    role: 'Captain and pilot',
    line: 'Picks the course and flies the ship.',
    perks: [
      'Boot boosters for a second jump',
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
    unlock: 6,
    sight: 1,
    color: 0xd8433b,
  },
  gamory: {
    id: 'gamory',
    name: 'Gamory',
    role: 'Blade',
    line: 'Green, fast and very sharp.',
    perks: ['Fastest runner', 'Long sprint', 'Very high jump'],
    hp: 85,
    walk: 4.8,
    run: 9.4,
    jump: 11.4,
    height: 1.76,
    radius: 0.34,
    slots: 4,
    stamina: 11,
    unlock: 6,
    sight: 1,
    color: 0x4fc26b,
  },
  daxer: {
    id: 'daxer',
    name: 'Daxer',
    role: 'Tank',
    line: 'Stands in front so nobody else has to.',
    perks: ['Heavy armor', 'Highest health', 'Slow on his feet'],
    hp: 185,
    walk: 3.7,
    run: 5.4,
    jump: 6.6,
    height: 1.98,
    radius: 0.46,
    slots: 4,
    stamina: 7,
    unlock: 6,
    sight: 1,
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
    unlock: 1,
    sight: 1,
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
    unlock: 6,
    sight: 1,
    color: 0x8a6a3c,
  },
}
export const heroIds = Object.keys(heroes) as HeroId[]
export const isHero = (v: unknown): v is HeroId => typeof v === 'string' && heroIds.includes(v as HeroId)

export type Weapon = {
  name: string
  melee: boolean
  // Magazine, reload time, rounds sold with the gun, rounds in one ammo pack and its price.
  pack?: { cells: number; seconds: number; spare: number; box: number; price: number }
  damage: number
  delay: number
  range: number
  arc: number // melee: minimum cosine to the aim direction. Ranged: spread in radians
  pellets: number
  noise: number // metres a Listener can hear it
  zoom?: number // field of view divisor while aiming down the sights
  light?: number // mounted flashlight: reach multiplier. It never runs out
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
    pack: { cells: 14, seconds: 1.6, spare: 56, box: 42, price: 10 },
    damage: 8,
    delay: 0.15,
    range: 46,
    arc: 0.012,
    pellets: 1,
    noise: 26,
    zoom: 1.25,
    light: 1,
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
  pistol: {
    name: 'Service pistol',
    melee: false,
    pack: { cells: 10, seconds: 1.3, spare: 40, box: 30, price: 7 },
    damage: 12,
    delay: 0.24,
    range: 36,
    arc: 0.014,
    pellets: 1,
    noise: 24,
    zoom: 1.25,
    light: 0.9,
    note: 'Cheap, light and honest',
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
    name: 'Pump shotgun',
    melee: false,
    pack: { cells: 5, seconds: 2.1, spare: 20, box: 10, price: 12 },
    damage: 6,
    delay: 0.85,
    range: 18,
    arc: 0.1,
    pellets: 9,
    noise: 38,
    zoom: 1.15,
    light: 0.85,
    note: 'Huge damage up close',
  },
  smg: {
    name: 'Compact SMG',
    melee: false,
    pack: { cells: 28, seconds: 1.9, spare: 112, box: 84, price: 12 },
    damage: 6,
    delay: 0.085,
    range: 34,
    arc: 0.03,
    pellets: 1,
    noise: 28,
    zoom: 1.3,
    light: 0.95,
    note: 'Hold the trigger and pray',
  },
  rifle: {
    name: 'Marksman rifle',
    melee: false,
    pack: { cells: 8, seconds: 2.2, spare: 24, box: 12, price: 14 },
    damage: 42,
    delay: 0.62,
    range: 120,
    arc: 0.022,
    pellets: 1,
    noise: 46,
    zoom: 3.6,
    light: 1.3,
    note: 'Scope on right click. One shot, one problem',
  },
}
// Nobody carries more spare rounds than twice what a new gun comes with.
export const spareMax = (id: WeaponId) => (weapons[id].pack?.spare ?? 0) * 2
// Free rounds on every departure: a full magazine and one more.
export const ration = (id: WeaponId) => (weapons[id].pack?.cells ?? 0) * 2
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
  { id: 'pistol', price: 76 },
  { id: 'sword', price: 100 },
  { id: 'blasters', price: 128 },
  { id: 'smg', price: 150 },
  { id: 'scatter', price: 185 },
  { id: 'rifle', price: 240 },
] as const satisfies readonly { id: Exclude<WeaponId, 'none'>; price: number }[]
export type Recipe = Cost & { id: string; name: string; note: string }
export const recipes: Recipe[] = [
  { id: 'medkit', name: 'Medkit', note: 'Heals 70 health', alloy: 2, crystal: 0 },
  { id: 'stun', name: 'Stun bomb', note: 'Freezes creatures for 5 s', alloy: 2, crystal: 1 },
  { id: 'mine', name: 'Shock mine', note: 'Goes off under the next creature', alloy: 3, crystal: 0 },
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
  mine: { name: 'Shock mine', value: [0, 0], use: true, tint: 0xffb347 },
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

export type Biome =
  | 'jungle'
  | 'frost'
  | 'cinder'
  | 'violet'
  | 'bones'
  | 'pines'
  | 'rust'
  | 'storm'
  | 'flesh'
  | 'void'
  | 'market'
  | 'moon'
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
    note: 'Mine alloy and crystal for tools',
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
  {
    id: 'ashwood',
    name: 'Ashwood',
    kind: 'danger',
    biome: 'pines',
    tier: 1,
    note: 'A grey forest. The fog has not lifted in forty years',
    at: [250, 90, 900],
    size: 78,
    mobs: [
      ['skitter', 4],
      ['mimic', 2],
      ['lurker', 2],
      ['stalker', 1],
    ],
    hazard: 'Fog hides the treeline',
  },
  {
    id: 'rustfall',
    name: 'Rustfall',
    kind: 'danger',
    biome: 'rust',
    tier: 2,
    note: 'A scrapyard moon inside a dust storm',
    at: [1250, 40, -380],
    size: 84,
    mobs: [
      ['brute', 3],
      ['skitter', 4],
      ['mimic', 2],
      ['lurker', 2],
    ],
    hazard: 'Oil pits slow you',
  },
  {
    id: 'blacktide',
    name: 'Black Tide',
    kind: 'danger',
    biome: 'storm',
    tier: 2,
    note: 'A drowned pumping station. It never stops raining',
    at: [-1180, -60, -640],
    size: 90,
    mobs: [
      ['listener', 3],
      ['lurker', 3],
      ['skitter', 3],
      ['spitter', 2],
      ['mimic', 1],
    ],
    hazard: 'Flood water is freezing',
  },
  {
    id: 'vesper',
    name: 'Red Vesper',
    kind: 'danger',
    biome: 'flesh',
    tier: 3,
    note: 'Survey says the ground has a pulse',
    at: [420, 130, -1640],
    size: 94,
    mobs: [
      ['bearer', 3],
      ['spitter', 4],
      ['brute', 2],
      ['lurker', 3],
      ['skitter', 3],
    ],
    hazard: 'The pools digest',
  },
  {
    id: 'null',
    name: 'Eventide',
    kind: 'danger',
    biome: 'void',
    tier: 4,
    note: 'Permanent eclipse. Nobody has filed a second report',
    at: [-1180, 160, -1560],
    size: 104,
    mobs: [
      ['stalker', 4],
      ['bearer', 4],
      ['listener', 3],
      ['mimic', 2],
      ['lurker', 2],
    ],
    hazard: 'There is no daylight',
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
  quota: [220, 520, 950, 1480, 2150],
  day: 480, // seconds until the ship must leave
  dusk: 225, // giants show on the horizon
  night: 285,
  bleed: 30,
  revive: 2.6,
  tank: 100,
  landing: 5.5,
  launch: 5,
  choose: 30,
  cloneFee: 67,
  battery: 150, // seconds of continuous light
  chargeTime: 12,
  teleport: 60, // the ship teleporter moves one person, then recharges
  charge: 2.4, // seconds between pressing the button and leaving
  friendly: 0.6, // share of weapon damage that reaches a crewmate
}
export const canReviveAtStation = ({ recovery }: { recovery?: string }) =>
  recovery === 'aboard' || recovery === 'field' || recovery === 'lost'
export const quotaFor = (term: number, crew: number) => {
  const base = rules.quota[term] ?? 2150 + (term - 4) * 850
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

// The first five share one pressure cabin. The last has its own round one, see layout.ts.
export const frames = [
  { name: 'Kestrel', detail: 'Twin-engine freighter', dlc: false },
  { name: 'Merlin', detail: 'Swept-wing interceptor', dlc: false },
  { name: 'Atlas', detail: 'Armored ore hauler', dlc: false },
  { name: 'Nightjar', detail: 'Crescent-wing survey ship', dlc: true },
  { name: 'Leviathan', detail: 'Twin ring-drive carrier', dlc: true },
  { name: 'Million Falcon', detail: 'Smuggler saucer with its own round cabin', dlc: false },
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
