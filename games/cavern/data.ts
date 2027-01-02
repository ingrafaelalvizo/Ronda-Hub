// Names, prices and limits shared by the server and the client.
export type Biome = 'rock' | 'mine' | 'ice'
export const biomes: Record<Biome, { name: string; line: string }> = {
  rock: { name: 'Limestone', line: 'Wet stone, slow water' },
  mine: { name: 'The old mine', line: 'Nobody signed out of the last shift' },
  ice: { name: 'The ice', line: 'Cold air falling from below' },
}

export type Mineral = 'quartz' | 'copper' | 'silver' | 'amethyst' | 'gold' | 'emerald' | 'diamond' | 'star'
export const minerals: Record<
  Mineral,
  {
    name: string
    value: number
    weight: number
    hits: number
    color: number
    glow: number
    from: number
    odds: number
  }
> = {
  quartz: { name: 'Quartz', value: 8, weight: 0.8, hits: 2, color: 0xe9eef5, glow: 0.05, from: 0, odds: 10 },
  copper: { name: 'Copper', value: 15, weight: 1.4, hits: 3, color: 0xd07a45, glow: 0.05, from: 0, odds: 9 },
  silver: { name: 'Silver', value: 35, weight: 1.4, hits: 3, color: 0xcfd9e6, glow: 0.08, from: 25, odds: 7 },
  amethyst: {
    name: 'Amethyst',
    value: 60,
    weight: 1,
    hits: 3,
    color: 0xa35cf0,
    glow: 0.7,
    from: 35,
    odds: 6,
  },
  gold: { name: 'Gold', value: 110, weight: 2, hits: 4, color: 0xffc54a, glow: 0.16, from: 55, odds: 5 },
  emerald: { name: 'Emerald', value: 180, weight: 1, hits: 4, color: 0x2fe08a, glow: 0.8, from: 90, odds: 4 },
  diamond: {
    name: 'Glowing diamond',
    value: 400,
    weight: 1,
    hits: 5,
    color: 0x7fe9ff,
    glow: 2.6,
    from: 60,
    odds: 2.4,
  },
  star: {
    name: 'Star diamond',
    value: 1200,
    weight: 1.4,
    hits: 7,
    color: 0xffb3f4,
    glow: 3.4,
    from: 190,
    odds: 0.9,
  },
}
export const mineralIds = Object.keys(minerals) as Mineral[]

export type Item =
  | 'pick'
  | 'knife'
  | 'rope'
  | 'flare'
  | 'glow'
  | 'medkit'
  | 'battery'
  | 'mask'
  | 'filter'
  | 'tank'
  | 'ration'
  | 'dynamite'
// `gear` can arrive broken. A test finds out and repairs it.
export const items: Record<
  Item,
  { name: string; use: string; weight: number; gear?: string; held?: boolean; stack: number }
> = {
  pick: {
    name: 'Pickaxe',
    use: 'Hold left click to mine or break ice',
    weight: 2,
    gear: 'The head came off',
    held: true,
    stack: 1,
  },
  knife: { name: 'Knife', use: 'Drives large animals away', weight: 0.4, held: true, stack: 1 },
  rope: {
    name: 'Rope',
    use: 'Fix it at the edge of a shaft',
    weight: 2.2,
    gear: 'The knot is slipping',
    held: true,
    stack: 5,
  },
  flare: {
    name: 'Flare',
    use: 'Throw it. Animals hate the light',
    weight: 0.5,
    gear: 'It is a dud',
    held: true,
    stack: 6,
  },
  glow: { name: 'Glowstick', use: 'Leaves a light that lasts', weight: 0.1, held: true, stack: 12 },
  medkit: { name: 'First aid kit', use: 'Heals you, or a friend faster', weight: 0.9, held: true, stack: 4 },
  battery: { name: 'Lamp battery', use: 'Press R when your lamp breaks', weight: 0.3, stack: 6 },
  mask: {
    name: 'Breathing mask',
    use: 'Wear it when the air turns bad',
    weight: 1.1,
    gear: 'The seal is leaking',
    stack: 1,
  },
  filter: { name: 'Mask filter', use: 'Five minutes of clean air', weight: 0.3, stack: 6 },
  tank: {
    name: 'Air bottle',
    use: 'Refills your breath under water',
    weight: 1.5,
    gear: 'The valve is stuck',
    stack: 3,
  },
  ration: { name: 'Chocolate', use: 'Brings back health and energy', weight: 0.2, stack: 8 },
  dynamite: {
    name: 'Dynamite',
    use: 'Opens rock. Stand far away',
    weight: 0.6,
    gear: 'The fuse is far too short',
    held: true,
    stack: 5,
  },
}
export const itemIds = Object.keys(items) as Item[]
export type Hand = 'hands' | Item

// First sightings. Every one pays the whole team once per trip.
export const finds = {
  daylight: ['The last daylight', 'Nobody sees the sun below this point', 10],
  lake: ['A lake with no sky', 'Still water, and something dripped into it for a million years', 40],
  hall: ['The great hall', 'Your lamp does not reach the other side', 50],
  chasm: ['The void', 'Drop a stone. Count. Keep counting', 60],
  crystal: ['The glowing chamber', 'The walls light up on their own', 90],
  falls: ['Underground falls', 'A river with nowhere to go but down', 50],
  sump: ['A flooded passage', 'You came out on the other side', 60],
  icehall: ['The frozen cathedral', 'Ice older than any person', 60],
  mine: ['The abandoned workings', 'Lanterns, still warm', 50],
  camp: ['A lost camp', 'They left everything behind', 60],
  bones: ['Someone was here first', 'They almost made it out', 30],
  swarm: ['The crawling tunnel', 'Do not stop moving', 30],
  spider: ['A cave spider', 'Bigger than you', 120],
  matriarch: ['The matriarch', 'She has been listening since you came in', 260],
  centipede: ['A giant centipede', 'It took a long time to walk past', 140],
  cricket: ['Blind crickets', 'Harmless. Probably', 20],
  bats: ['A bat colony', 'Thousands of them, all at once', 25],
  olm: ['A pale olm', 'It has never seen anything', 45],
  nest: ['A nest', 'The webs are fresh', 70],
  mushrooms: ['Glowing mushrooms', 'The only garden down here', 30],
  relic: ['A relic', 'Worth more than the trip', 150],
  diary: ['A torn page', 'Somebody wanted this to be read', 40],
  // Fossils and paintings
  ammonite: ['An ammonite', 'It died in a warm sea. The sea died too', 60],
  trilobite: ['A trilobite', 'Older than the first tree', 70],
  fishbed: ['A fish in the stone', 'Every scale is still there', 80],
  fern: ['A fern print', 'This rock was once a forest floor', 40],
  tooth: ['A giant tooth', 'Something had forty more of these', 90],
  tracks: ['Three toed tracks', 'It walked here in the mud. It was running', 110],
  raptor: ["A hunter's skull", 'The jaw is still open', 220],
  ribs: ['A giant in the wall', 'You are standing inside its chest', 320],
  eggs: ['A fossil nest', 'Five eggs. One of them opened', 190],
  amber: ['A mosquito in amber', 'Its last meal was eighty million years ago', 160],
  tusk: ['A mammoth tusk', 'The ice kept it perfect', 210],
  iceman: ['Somebody in the ice', 'His eyes are open', 260],
  hands: ['Painted hands', 'One of them has six fingers', 130],
  hunt: ['A painted hunt', 'The hunters are running away', 170],
  pearls: ['Cave pearls', 'Ten thousand years of dripping each', 75],
  // Small animals
  whip: ['A whip spider', 'Its front legs are as long as your arm', 65],
  beetle: ['A cave beetle', 'No eyes. It knew you were here anyway', 35],
  moths: ['Sleeping moths', 'Covered in dew. They have not moved for months', 45],
  isopod: ['White isopods', 'They eat what the water brings', 30],
  harvest: ['A bundle of harvestmen', 'Hundreds of legs, one heartbeat', 50],
  lantern: ['A glowing millipede', 'The light means do not touch', 85],
  snail: ['A glass snail', 'You can see its heart through the shell', 40],
} as const satisfies Record<string, readonly [string, string, number]>
export type Find = keyof typeof finds
export const findIds = Object.keys(finds) as Find[]

// Where they turn up. Stone is brushed clean, everything else gets its picture taken.
export type Sight =
  | 'ammonite'
  | 'trilobite'
  | 'fishbed'
  | 'fern'
  | 'tooth'
  | 'tracks'
  | 'raptor'
  | 'ribs'
  | 'eggs'
  | 'amber'
  | 'tusk'
  | 'iceman'
  | 'hands'
  | 'hunt'
  | 'pearls'
  | 'whip'
  | 'beetle'
  | 'moths'
  | 'isopod'
  | 'harvest'
  | 'lantern'
  | 'snail'
export const sights: Record<
  Sight,
  {
    on: 'wall' | 'floor' | 'roof'
    odds: number
    from: number
    room?: number
    in?: Biome[]
    alive?: boolean
    photo?: boolean
  }
> = {
  ammonite: { on: 'wall', odds: 5, from: 0, in: ['rock', 'mine'] },
  trilobite: { on: 'floor', odds: 4, from: 0, in: ['rock', 'mine'] },
  fishbed: { on: 'wall', odds: 4, from: 15, in: ['rock', 'mine'] },
  fern: { on: 'wall', odds: 4, from: 0, in: ['rock', 'mine'] },
  tooth: { on: 'floor', odds: 3, from: 20 },
  tracks: { on: 'floor', odds: 3, from: 10, room: 6, in: ['rock'] },
  raptor: { on: 'wall', odds: 2.4, from: 30, room: 5.5, in: ['rock', 'mine'] },
  ribs: { on: 'wall', odds: 2, from: 45, room: 8, in: ['rock', 'mine'] },
  eggs: { on: 'floor', odds: 2, from: 35, room: 5, in: ['rock'] },
  amber: { on: 'wall', odds: 2, from: 25, in: ['rock', 'mine'] },
  tusk: { on: 'wall', odds: 5, from: 0, room: 5.5, in: ['ice'] },
  iceman: { on: 'wall', odds: 3.4, from: 0, room: 5, in: ['ice'] },
  hands: { on: 'wall', odds: 2.4, from: 0, in: ['rock'], photo: true },
  hunt: { on: 'wall', odds: 2, from: 20, room: 5.5, in: ['rock'], photo: true },
  pearls: { on: 'floor', odds: 3, from: 10, in: ['rock'], photo: true },
  whip: { on: 'wall', odds: 4, from: 15, in: ['rock', 'mine'], alive: true, photo: true },
  beetle: { on: 'floor', odds: 5, from: 0, alive: true, photo: true },
  moths: { on: 'wall', odds: 3, from: 0, in: ['rock', 'mine'], alive: true, photo: true },
  isopod: { on: 'floor', odds: 4, from: 5, alive: true, photo: true },
  harvest: { on: 'wall', odds: 3, from: 0, in: ['rock', 'mine'], alive: true, photo: true },
  lantern: { on: 'wall', odds: 2.2, from: 40, alive: true, photo: true },
  snail: { on: 'wall', odds: 3, from: 10, alive: true, photo: true },
}
export const pages = [
  'Day 2. The echo answers a little later every time.',
  'Day 4. Tomas says he counted five of us. There are four.',
  'We tested every rope but one. It is always the one.',
  'Day 6. Batteries: 1. If you read this, take them. We will not need them.',
  'The water is moving up. Or the cave is moving down.',
  'Do not run on the bridge. Ana ran on the bridge.',
  'Day 9. Something large walks on the ceiling when we turn off the lamps.',
  'I could still hear them for an hour. Then only the dripping.',
  'If the ground shakes, get low and hold on. Look up, not down.',
  'Day 11. There is no bottom. We threw everything we had and heard nothing.',
]

export const limits = {
  health: 100,
  carry: 32, // kilograms before you slow down
  downed: 60, // seconds
  breath: 32,
  filter: 300,
  ropes: 34, // metres of rope in one coil
  reach: 2.6,
  slots: 5, // tools on the belt, the rest waits in the pack
}
// Share of oxygen in the air. Masks start to matter at about 130 metres.
export const airAt = (depth: number) => Math.max(0.15, Math.min(1, 1 - (depth - 90) / 260))
export const metres = (y: number) => Math.max(0, Math.round(-y))

export type Opts = { danger: 'normal' | 'calm' | 'hard'; death: 'gone' | 'camp'; kit: 'full' | 'light' }

// Movement buttons
export const B = { jump: 1, run: 2, low: 4, use: 8, hit: 16, test: 32 } as const
