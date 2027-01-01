// Shared rules and tuning. Read by the server, the browser and the tests.
export const kinds = [
  'fish',
  'turtle',
  'crab',
  'octopus',
  'ray',
  'penguin',
  'seal',
  'dolphin',
  'shark',
  'orca',
  'whale',
  'gull',
  'tang',
  'tuna',
  'lionfish',
  'whaleShark',
  'monkSeal',
  'human',
] as const
export type Kind = (typeof kinds)[number]
export const zones = ['antarctica', 'tropics', 'open', 'fishing', 'sanctuary'] as const
export type Zone = (typeof zones)[number]
export const zoneInfo: Record<Zone, { name: string; risk: string; note: string; color: string }> = {
  antarctica: {
    name: 'Antarctica',
    risk: 'High risk',
    note: 'Ice, krill, seals and orcas',
    color: '#bfe6ff',
  },
  tropics: {
    name: 'Tropical reef',
    risk: 'Low risk',
    note: 'Beaches, coral, seagrass and monk seals',
    color: '#5fe3c0',
  },
  open: { name: 'Open sea', risk: 'Medium risk', note: 'Deep, wide, few places to hide', color: '#4d9bff' },
  fishing: {
    name: 'Fishing zone',
    risk: 'Very high risk',
    note: 'Lots of food, nets and harpoons',
    color: '#ff9a5a',
  },
  sanctuary: { name: 'Sanctuary', risk: 'Safe', note: 'No attacks. Closed at 50% growth', color: '#ffe27a' },
}
export const foods = [
  'algae',
  'grass',
  'polyp',
  'shrimp',
  'urchin',
  'meat',
  'krill',
  'sardine',
  'squid',
] as const
export type Food = (typeof foods)[number]
// `grow` is the growth in percent and `fill` the hunger points that one bite gives to an average animal.
export const foodInfo: Record<Food, { name: string; grow: number; fill: number }> = {
  algae: { name: 'algae', grow: 1.1, fill: 13 },
  grass: { name: 'seagrass', grow: 1.35, fill: 15 },
  polyp: { name: 'coral microbes', grow: 1.0, fill: 12 },
  shrimp: { name: 'shrimp', grow: 1.35, fill: 15 },
  urchin: { name: 'sea urchin', grow: 1.7, fill: 18 },
  meat: { name: 'meat', grow: 1.7, fill: 19 },
  krill: { name: 'krill', grow: 0.42, fill: 5 },
  sardine: { name: 'small fish', grow: 1.35, fill: 14 },
  squid: { name: 'squid', grow: 1.9, fill: 20 },
}
export type Ability =
  | 'dart'
  | 'shell'
  | 'pinch'
  | 'camo'
  | 'sting'
  | 'torpedo'
  | 'lunge'
  | 'evade'
  | 'frenzy'
  | 'grab'
  | 'slam'
  | 'snatch'
  | 'camera'
export type Species = {
  name: string
  title: string
  line: string
  size: number // adult length in metres
  girth: number // body radius as a share of the length
  hp: number
  bite: number // damage of an adult bite
  pace: number // cruising speed, m/s
  sprint: number // sprint multiplier
  stamina: number // seconds of sprint
  turn: number // radians per second
  gape: number // swallows prey shorter than this share of its own length
  eats: Food[] // growth diet. Other food still satisfies hunger.
  hunts: Kind[]
  spawns: Zone[]
  land?: number // walking speed out of the water
  crawls?: boolean // lives on the sea floor
  flies?: boolean
  hides?: boolean // fits inside bottles, crates and shells
  hunter?: boolean
  ability: Ability
  power: string
  note: string
  cool: number // seconds
  hard: number // 1 to 5 shown on the card
}
const reefFish: Kind[] = ['fish', 'tang', 'lionfish']
const prey: Kind[] = [...reefFish, 'tuna', 'crab', 'octopus', 'turtle', 'penguin', 'gull', 'ray']
export const isSchoolFish = (k: Kind) => reefFish.includes(k) || k === 'tuna'
export const filterFeeder = (k: Kind) => k === 'whale' || k === 'whaleShark'
export const species: Record<Kind, Species> = {
  fish: {
    name: 'Clownfish',
    title: 'Small and everywhere',
    line: 'Grows fast, turns on a coin and vanishes inside a school.',
    size: 1.1,
    girth: 0.17,
    hp: 46,
    bite: 6,
    pace: 7.4,
    sprint: 1.65,
    stamina: 7,
    turn: 7,
    gape: 0,
    eats: ['algae', 'shrimp', 'krill', 'polyp', 'meat'],
    hunts: [],
    spawns: ['tropics', 'open', 'antarctica'],
    ability: 'dart',
    power: 'Dart',
    note: 'Sudden burst. Swim inside a school and hunters lose you',
    cool: 3.2,
    hard: 3,
  },
  tang: {
    name: 'Blue tang',
    title: 'Reef grazer',
    line: 'Slip into a school or graze on sea grass in shallow water.',
    size: 0.78,
    girth: 0.22,
    hp: 52,
    bite: 5,
    pace: 6.6,
    sprint: 1.8,
    stamina: 8,
    turn: 8.4,
    gape: 0,
    eats: ['algae', 'grass', 'polyp'],
    hunts: [],
    spawns: ['tropics'],
    ability: 'dart',
    power: 'Reef dash',
    note: 'Make a short, sharp burst to reach cover',
    cool: 2.3,
    hard: 2,
  },
  tuna: {
    name: 'Yellowfin tuna',
    title: 'Open-water racer',
    line: 'Cross the deep sea at speed. Chase small fish and squid between migration zones.',
    size: 2.3,
    girth: 0.13,
    hp: 126,
    bite: 16,
    pace: 9.1,
    sprint: 1.7,
    stamina: 11,
    turn: 3.8,
    gape: 0.26,
    eats: ['sardine', 'squid', 'shrimp', 'krill'],
    hunts: [],
    spawns: ['open', 'tropics'],
    ability: 'dart',
    power: 'Surge',
    note: 'Accelerate in a straight line to break away',
    cool: 4.2,
    hard: 3,
  },
  lionfish: {
    name: 'Lionfish',
    title: 'Venomous fins',
    line: 'Patrol the reef for shrimp. Fan your spines when a predator comes close.',
    size: 0.92,
    girth: 0.17,
    hp: 72,
    bite: 10,
    pace: 5.5,
    sprint: 1.6,
    stamina: 7,
    turn: 5.8,
    gape: 0,
    eats: ['shrimp', 'sardine', 'meat'],
    hunts: [],
    spawns: ['tropics'],
    ability: 'sting',
    power: 'Spine flare',
    note: 'Sting the nearest threat with your spines',
    cool: 6.5,
    hard: 3,
  },
  turtle: {
    name: 'Turtle',
    title: 'Armoured grazer',
    line: 'Hatches on the sand. Mind the gulls on the way to the water.',
    size: 1.7,
    girth: 0.27,
    hp: 190,
    bite: 12,
    pace: 5.6,
    sprint: 1.5,
    stamina: 9,
    turn: 3.2,
    gape: 0,
    eats: ['grass'],
    hunts: [],
    spawns: ['tropics'],
    land: 1.9,
    ability: 'shell',
    power: 'Shell',
    note: 'Hold to tuck in and take 85% less damage',
    cool: 0.6,
    hard: 2,
  },
  crab: {
    name: 'Crab',
    title: 'The cleanup crew',
    line: 'Eats absolutely anything, hides in bottles and walks on land.',
    size: 0.9,
    girth: 0.3,
    hp: 105,
    bite: 15,
    pace: 5,
    sprint: 1.5,
    stamina: 8,
    turn: 8,
    gape: 0,
    eats: ['algae', 'grass', 'polyp', 'shrimp', 'urchin', 'meat', 'sardine', 'squid'],
    hunts: [],
    spawns: ['tropics'],
    land: 4.2,
    crawls: true,
    hides: true,
    ability: 'pinch',
    power: 'Pinch',
    note: 'Lunge with your claws. Pin smaller animals or nip larger ones',
    cool: 6,
    hard: 2,
  },
  octopus: {
    name: 'Octopus',
    title: 'Master of disguise',
    line: 'Invisible for as long as it likes. Sprinting leaves a cloud of ink.',
    size: 1.6,
    girth: 0.2,
    hp: 95,
    bite: 17,
    pace: 5.8,
    sprint: 1.8,
    stamina: 5.5,
    turn: 6,
    gape: 0.42,
    eats: ['shrimp', 'urchin', 'meat', 'sardine'],
    hunts: ['crab', ...reefFish],
    spawns: ['tropics'],
    hides: true,
    ability: 'camo',
    power: 'Camouflage',
    note: 'Turn invisible. Sprinting and eating reveal you',
    cool: 0.8,
    hard: 2,
  },
  ray: {
    name: 'Ray',
    title: 'Gliding venom',
    line: 'Lies buried in the sand, then leaves you poisoned and half blind.',
    size: 2.2,
    girth: 0.12,
    hp: 130,
    bite: 13,
    pace: 6.8,
    sprint: 1.55,
    stamina: 9,
    turn: 3.6,
    gape: 0.34,
    eats: ['shrimp', 'urchin', 'sardine'],
    hunts: ['crab', ...reefFish],
    spawns: ['tropics', 'open'],
    ability: 'sting',
    power: 'Sting',
    note: 'Whip the tail. Poisons and partly blinds for 9 s',
    cool: 7,
    hard: 2,
  },
  penguin: {
    name: 'Penguin',
    title: 'Pocket torpedo',
    line: 'The fastest sprinter, the shortest breath. Belly slides on snow.',
    size: 1.0,
    girth: 0.21,
    hp: 78,
    bite: 9,
    pace: 6.6,
    sprint: 2.3,
    stamina: 4.2,
    turn: 5.5,
    gape: 0,
    eats: ['sardine', 'krill', 'squid'],
    hunts: [],
    spawns: ['antarctica'],
    land: 2.6,
    ability: 'torpedo',
    power: 'Torpedo',
    note: 'Rocket forward. Aim up to leap onto the ice',
    cool: 4.5,
    hard: 4,
  },
  seal: {
    name: 'Leopard seal',
    title: 'Ambush under the ice',
    line: 'Fast, tireless and territorial. Wild seals hunt even other seals.',
    size: 3.3,
    girth: 0.16,
    hp: 250,
    bite: 34,
    pace: 7,
    sprint: 1.8,
    stamina: 10,
    turn: 3.6,
    gape: 0.4,
    eats: ['sardine', 'krill', 'squid', 'meat'],
    hunts: ['penguin', ...reefFish, 'tuna', 'gull', 'octopus'],
    spawns: ['antarctica'],
    land: 2.2,
    hunter: true,
    ability: 'lunge',
    power: 'Lunge',
    note: 'Leap at prey with a bite that keeps bleeding',
    cool: 5,
    hard: 3,
  },
  monkSeal: {
    name: 'Monk seal',
    title: 'Reef and shore',
    line: 'Rest on tropical sand, then slip back into the reef to chase fish. Watch for sharks.',
    size: 2.35,
    girth: 0.17,
    hp: 182,
    bite: 18,
    pace: 6.9,
    sprint: 1.75,
    stamina: 9.5,
    turn: 4.3,
    gape: 0.29,
    eats: ['sardine', 'squid', 'shrimp'],
    hunts: [...reefFish],
    spawns: ['tropics'],
    land: 2.6,
    ability: 'dart',
    power: 'Slipstream',
    note: 'Burst forward to evade a shark or reach the sand',
    cool: 4,
    hard: 2,
  },
  dolphin: {
    name: 'Dolphin',
    title: 'Too quick to catch',
    line: 'Leaps, rolls and laughs at sharks. React in time and nothing hits you.',
    size: 2.7,
    girth: 0.14,
    hp: 175,
    bite: 20,
    pace: 8.4,
    sprint: 1.75,
    stamina: 11,
    turn: 4.4,
    gape: 0.34,
    eats: ['sardine', 'squid'],
    hunts: [...reefFish, 'tuna'],
    spawns: ['open'],
    ability: 'evade',
    power: 'Barrel roll',
    note: 'Roll sideways. Nothing can hit you while you spin',
    cool: 3.4,
    hard: 2,
  },
  shark: {
    name: 'Shark',
    title: 'Blood tracker',
    line: 'Smells every wounded animal nearby. Sprint up through the surface to breach.',
    size: 7,
    girth: 0.13,
    hp: 430,
    bite: 62,
    pace: 7.4,
    sprint: 1.65,
    stamina: 9,
    turn: 2.6,
    gape: 0.42,
    eats: ['sardine', 'squid', 'meat'],
    hunts: [...prey, 'seal', 'monkSeal', 'dolphin', 'human'],
    spawns: ['open'],
    hunter: true,
    ability: 'frenzy',
    power: 'Ram',
    note: 'Charge and bite for heavy damage',
    cool: 6,
    hard: 3,
  },
  orca: {
    name: 'Orca',
    title: 'Top of the food chain',
    line: 'Hunts in pods and grabs smaller animals. Even whales fear it.',
    size: 11.9,
    girth: 0.14,
    hp: 820,
    bite: 85,
    pace: 7.8,
    sprint: 1.6,
    stamina: 9,
    turn: 2.2,
    gape: 0.42,
    eats: ['sardine', 'squid', 'meat'],
    hunts: [...prey, 'seal', 'dolphin', 'shark', 'whale', 'whaleShark', 'human'],
    spawns: ['antarctica'],
    hunter: true,
    ability: 'grab',
    power: 'Grab',
    note: 'Charge and grab prey when you are at least 20% longer',
    cool: 7,
    hard: 4,
  },
  whale: {
    name: 'Whale',
    title: 'Gentle, until it is not',
    line: 'Grows on krill. One tail slam ends almost any argument.',
    size: 32,
    girth: 0.13,
    hp: 1700,
    bite: 0,
    pace: 6.8,
    sprint: 1.5,
    stamina: 13,
    turn: 1.25,
    gape: 0,
    eats: ['krill'],
    hunts: [],
    spawns: ['open'],
    ability: 'slam',
    power: 'Tail slam',
    note: 'Crush everything near you. Orcas and sharks survive it',
    cool: 8,
    hard: 5,
  },
  whaleShark: {
    name: 'Whale shark',
    title: 'Spotted giant',
    line: 'Glide through krill with your mouth open. Hunt fresh blooms as the last one thins out.',
    size: 18,
    girth: 0.115,
    hp: 1300,
    bite: 0,
    pace: 6.8,
    sprint: 1.5,
    stamina: 13,
    turn: 1.45,
    gape: 0,
    eats: ['krill'],
    hunts: [],
    spawns: ['open'],
    ability: 'slam',
    power: 'Tail slam',
    note: 'Sweep your tail to drive predators back',
    cool: 8,
    hard: 4,
  },
  gull: {
    name: 'Seagull',
    title: 'Yours, mine, mine',
    line: 'Flies across the whole map. Rest on rocks, or your wings give up.',
    size: 1.1,
    girth: 0.15,
    hp: 62,
    bite: 9,
    pace: 12,
    sprint: 1.5,
    stamina: 80,
    turn: 4,
    gape: 0,
    eats: ['sardine', 'meat', 'shrimp', 'urchin'],
    hunts: ['turtle', 'crab', ...reefFish],
    spawns: ['tropics'],
    land: 2.4,
    flies: true,
    hunter: true,
    ability: 'snatch',
    power: 'Snatch',
    note: 'Dive at a small animal and carry it off',
    cool: 4,
    hard: 3,
  },
  human: {
    name: 'Human',
    title: 'Field investigator',
    line: 'Drive your own research boat anywhere, then dive in and photograph wildlife. Predators see you first.',
    size: 1.82,
    girth: 0.17,
    hp: 94,
    bite: 0,
    pace: 1.95,
    sprint: 1.6,
    stamina: 20,
    turn: 10,
    gape: 0,
    eats: [],
    hunts: [],
    spawns: ['tropics'],
    land: 3.2,
    ability: 'camera',
    power: 'Dive camera',
    note: 'Switch to a harpoon for defense',
    cool: 2.6,
    hard: 5,
  },
}
export const isKind = (v: unknown): v is Kind =>
  typeof v === 'string' && (kinds as readonly string[]).includes(v)
export const isZone = (v: unknown): v is Zone =>
  typeof v === 'string' && (zones as readonly string[]).includes(v)

export const rules = {
  prime: 1.5,
  primeTime: 120, // automatic growth from adult to Prime, in seconds
  baby: 0.1, // growth at birth
  closed: 0.5, // the sanctuary pushes out anything grown past this
  starve: 300, // seconds from full to empty
  pinTime: 2.4,
  pinRatio: 1.2, // minimum length advantage
  krillDelay: 60, // seconds of recovery after the last mouthful
  grace: 7, // seconds without damage after a spawn
  mercy: 45, // wild hunters ignore newborn players for this long
  haul: 17, // seconds until a net is pulled up
  biteWait: 0.8, // seconds between attacks, plus a little for large jaws
  eatWait: 0.5, // the same for a harmless mouthful of food
  brave: 2.6, // a wounded animal fights anything up to this many times its length
  mite: 0.12, // and ignores attackers shorter than this share of it
  rage: 9, // seconds a wounded animal keeps after its attacker
  thrash: 26, // struggle points needed to tear free
  board: 12, // seconds of results before the match closes
}
// Pause after a bite at an animal. Large jaws take longer to close and open again.
export const biteWait = (k: Kind, g: number) => rules.biteWait + Math.min(12, lengthOf(k, g)) * 0.035
const span = (a: number, b: number, f: number) => a + (b - a) * f
const old = (g: number) => Math.max(0, Math.min(1, (g - rules.baby) / (1 - rules.baby)))
// Prime length and strength track growth. Speed and endurance rise more gently.
const scale = (g: number, gain = 1) => 1 + gain * Math.max(0, Math.min(g, rules.prime) - 1)
export const lengthOf = (k: Kind, g: number) =>
  species[k].size * span(species[k].size > 4 ? 0.08 : 0.14, 1, old(g)) * scale(g)
export const hpOf = (k: Kind, g: number) => Math.round(species[k].hp * span(0.18, 1, old(g)) * scale(g))
export const biteOf = (k: Kind, g: number) => species[k].bite * span(0.12, 1, old(g)) * scale(g)
export const attackOf = (k: Kind, g: number) =>
  filterFeeder(k) ? 730 * span(0.08, 1, old(g) ** 1.4) * scale(g) : biteOf(k, g)
export const paceOf = (k: Kind, g: number) => species[k].pace * span(0.74, 1, old(g) ** 0.6) * scale(g, 0.2)
export const staminaOf = (k: Kind, g: number) =>
  species[k].stamina * span(0.68, 1, old(g)) * scale(g, 0.5) * (k === 'human' ? 1 : k === 'gull' ? 1.75 : 3.5)
// Same morsel, less of a full stomach. The length term keeps giant filter feeders dependent on shoals.
export const foodCapacity = (k: Kind, g: number) =>
  k === 'human' ? 1 : 0.68 + g * 0.43 + Math.sqrt(lengthOf(k, g)) * 0.24
export const radiusOf = (k: Kind, g: number) => lengthOf(k, g) * species[k].girth
// Water an animal needs under it. This keeps grown hunters away from the beach.
export const draftOf = (k: Kind, g: number) =>
  species[k].land ? 0.02 : 0.16 + lengthOf(k, g) * (species[k].hunter ? 0.62 : 0.3)
export const boats = 5
export const day = 480 // seconds for a full day
