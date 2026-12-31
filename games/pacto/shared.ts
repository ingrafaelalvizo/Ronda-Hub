export const resources = ['wood', 'rock', 'food', 'coin'] as const
export type Good = (typeof resources)[number]
export type Goods = Record<Good, number>
export const labels: Record<Good, string> = { wood: 'Wood', rock: 'Stone', food: 'Grain', coin: 'Gold' }
export const titles = [
  'South Bloom',
  'High Peak',
  'Sun Cove',
  'Green Hill',
  'Three Pines',
  'Royal Ford',
  'Moon Rock',
  'Blue Vale',
]
export const rulers = ['Marigold', 'Osric', 'Violetta', 'Bramble', 'Scarlet', 'Godwin', 'Sunniva', 'Rosalind']
export const colors = [0xf88a32, 0x36abc6, 0x9474ca, 0x49976a, 0xdc5349, 0x314f88, 0xe1b230, 0xd375b6]
export const columns = 5
export const plots = 30
export const works = {
  home: { title: 'House', hint: 'Room for 4 families', price: { wood: 6, rock: 2 } },
  field: { title: 'Farm', hint: 'Grows grain', price: { wood: 4, coin: 2 } },
  woodmill: { title: 'Sawmill', hint: 'Cuts wood', price: { coin: 4, rock: 3 } },
  mine: { title: 'Quarry', hint: 'Digs stone', price: { wood: 6, coin: 3 } },
  market: { title: 'Workshop', hint: '2 wood into 5 gold, opens the market', price: { wood: 5, rock: 4 } },
  road: { title: 'Plaza', hint: 'Speeds up neighbors by 25%', price: { rock: 3 } },
  barracks: { title: 'Barracks', hint: 'Trains guards for raids', price: { wood: 8, rock: 6, coin: 3 } },
  tower: { title: 'Watchtower', hint: 'Archers cover 3 lanes', price: { wood: 6, rock: 6, coin: 3 } },
  wall: { title: 'Palisade', hint: 'Blocks its lane', price: { wood: 4, rock: 2 } },
  wonder: { title: 'Monument', hint: 'Pride of the city', price: { wood: 12, rock: 12, coin: 7 } },
}
export type Build = keyof typeof works
export type Tile = Build | 'hall' | ''
export const jobs = Object.keys(works) as Build[]
export const producers: Partial<Record<Tile, { good: Good; base: number }>> = {
  field: { good: 'food', base: 6 },
  woodmill: { good: 'wood', base: 4 },
  mine: { good: 'rock', base: 4 },
  market: { good: 'coin', base: 5 },
}
// Extra yield for each neighbor of that kind.
export const friends: Partial<Record<Tile, [near: Build, amount: number]>> = {
  field: ['field', 1],
  woodmill: ['market', 2],
  mine: ['wonder', 2],
  market: ['home', 2],
}
export const agreement = { trade: 'Trade', pass: 'Free passage', shield: 'Mutual defense', union: 'Alliance' }
export type Clause = keyof typeof agreement
export const mission = {
  prosper: 'Prosperity',
  standing: 'Last kingdom standing',
  guard: 'River control',
  wonder: 'Great wonder',
}
export type Goal = keyof typeof mission
export const targets = { prosper: 340, standing: 8, guard: 90, wonder: 6 }
export const firstBuilds: Build[] = ['home', 'field', 'woodmill']
export const gathering = { wood: 4, rock: 4, food: 4, coin: 3 }
export const priceFor = (c: City, plan: Build): Partial<Goods> =>
  firstBuilds.includes(plan) && !c.founded.includes(plan) ? {} : works[plan].price
export type AttackStyle = 'rush' | 'siege' | 'flank'
export const stances = {
  spears: { name: 'Spears', beats: 'rush' },
  swords: { name: 'Swords', beats: 'siege' },
  archers: { name: 'Archers', beats: 'flank' },
} as const satisfies Record<string, { name: string; beats: AttackStyle }>
export type Stance = keyof typeof stances
export const banners = {
  harvest: { name: 'Harvest call', tip: 'Every workplace delivers at once' },
  valor: { name: 'War banner', tip: '+3 attack and defense for 20 s' },
  feast: { name: 'Great feast', tip: '+30 happiness' },
} as const
export type Banner = keyof typeof banners
export const cheers = ['👋', '😂', '👑', '🤝', '⚔️', '🐔']
export const seasons = ['Spring', 'Summer', 'Autumn', 'Winter'] as const
const harvests = [1, 1.2, 1.35, 0.7]
export const season = (seconds: number, limit: number) =>
  Math.min(3, Math.max(0, Math.floor((seconds / limit) * 4)))

export type Raid = {
  from: number
  to: number
  men: number
  style?: AttackStyle
  lane: number
  arrive: number
  depart: number
}
export type Battle = {
  id: number
  at: number
  from: number
  to: number
  lane: number
  men: number
  style: AttackStyle
  attack: number
  defense: number
  won: boolean
}
export type Fire = { index: number; until: number; heat: number }
export type City = {
  id: number
  crown: number
  hearts: number
  founded: Build[]
  gatherAt: number
  extraStorage: number
  tier: number
  training: number[]
  levels: number[]
  crew: number[]
  shieldUntil: number
  raidsWon: number
  attack?: Raid & { style: AttackStyle }
  people: number
  mood: number
  stock: Goods
  militia: number
  plots: Tile[]
  logs: string[]
  territory: number
  discovered: Record<number, number>
  trades: number
  fame: number
  off: boolean
  ai: boolean
  net: Goods
  rally: { lane: number; stance: Stance; ready: number }
  bannerAt: number
  valor: number
  oath: number // seconds until which rulers remember a broken promise
  fires: Fire[]
  broken: number[]
  event?: { id: string; until: number }
}
export type Bridge = { id: number; owner: number; guards: number }
export type Offer = {
  id: number
  a: number
  b: number
  give: Good
  take: Good
  qty: number
  get: number
  clause: Clause
  duration: number
  expires: number
  live: boolean
  transit: number
  depart: number
  route: string
  signed: string[]
}
export type Stratum = { type: 'save' | 'resume'; voters: string[]; until: number }
export type Moment = {
  t: number
  city: number
  kind: 'raid' | 'held' | 'pact' | 'betray' | 'build' | 'quest'
  text: string
}
export type Quest = { good: Exclude<Good, 'coin'>; need: number; until: number }
export type MapCity = {
  id: number
  crown: number
  hearts: number
  economy: number
  population: number
  lands: number[]
  hidden: boolean
  owners: string[]
  score: number
  target: number
  team: number
  people: number
  tier: number
  ai: boolean
  oath: number
  shieldUntil: number
  look: (Tile | '?')[]
  levels: number[]
  fires: Fire[]
  city?: City
  ally: boolean
}
export type TownView = {
  phase: 'settle' | 'river' | 'results'
  reveal: number
  eliminated: boolean
  incoming: Raid[]
  raids: Raid[]
  battles: Battle[]
  mine: City
  all: MapCity[]
  goal: Goal
  seconds: number
  limit: number
  target: number
  bridges: Bridge[]
  deals: Offer[]
  ships: { id: number; a: number; b: number; depart: number; transit: number; route: string }[]
  prices: Record<Exclude<Good, 'coin'>, number>
  quest?: Quest
  result: string
  winners: number[]
  hasSave: boolean
  ballot?: Stratum
  canSave: boolean
  route: string[]
  locked: boolean
  history?: number[][]
  moments?: Moment[]
}
export const count = (c: City, t: Tile) => c.plots.filter((p) => p === t).length
const working = (c: City, i: number) => !c.broken.includes(i) && !c.fires.some((f) => f.index === i)
export const power = (c: City, job: Tile) =>
  c.plots.reduce((n, x, i) => (x === job && working(c, i) ? n + 1 + (c.levels[i] ?? 0) : n), 0)
export const near = (i: number) => {
  const x = i % columns
  return [x > 0 ? i - 1 : -1, x < columns - 1 ? i + 1 : -1, i - columns, i + columns].filter(
    (n) => n >= 0 && n < plots,
  )
}
export const land = (c: Pick<City, 'tier'>) => (3 + c.tier) * columns
export const cap = (c: City) =>
  6 +
  c.plots.reduce(
    (n, p, i) =>
      p === 'home' ? n + 4 * (1 + c.levels[i]) + near(i).filter((k) => c.plots[k] === 'road').length : n,
    0,
  )
const effort = [0, 0.6, 1, 1.35]
export const spirit = (mood: number) => (mood >= 75 ? 1.1 : mood < 35 ? 0.8 : 1)
// Yield of one workplace every six seconds.
export function output(c: City, i: number, year = 0, crew = c.crew[i] ?? 0) {
  const job = producers[c.plots[i]]
  if (!job || !working(c, i)) return 0
  const level = 1 + c.levels[i],
    around = near(i),
    friend = friends[c.plots[i]]!
  const extra = around.filter((k) => c.plots[k] === friend[0]).length * friend[1]
  const plaza = Math.min(
    0.75,
    around.reduce((n, k) => (c.plots[k] === 'road' ? n + 0.25 * (1 + c.levels[k]) : n), 0),
  )
  return Math.round(
    (job.base * level + extra) *
      effort[crew] *
      (1 + plaza) *
      spirit(c.mood) *
      (job.good === 'food' ? harvests[year] : 1),
  )
}
const total = (c: City, year: number) =>
  c.plots.reduce((n, _, i) => n + output(c, i, year, producers[c.plots[i]] ? 2 : 0), 0)
// What a new building would add, neighbors included. Drives the ghost and the rival brains.
export function preview(c: City, i: number, plan: Build, year = 0) {
  const next = { ...c, plots: c.plots.slice(), levels: c.levels.slice() }
  next.plots[i] = plan
  next.levels[i] = 0
  const gain = total(next, year) - total(c, year),
    own = producers[plan] ? output(next, i, year, 2) : 0
  return { gain, own, extra: gain - (producers[plan]?.base ?? 0), housing: cap(next) - cap(c) }
}
export const staff = (c: City) => c.crew.reduce((n, k) => n + k, 0)
export const idle = (c: City) => Math.max(0, c.people - staff(c))
export const levelCost = (level: number) => ({
  coin: 3 + 5 * level ** 2,
  wood: 3 + 5 * level ** 2,
  rock: 2 + 4 * level ** 2,
})
// Granaries limit each good, so stock has to be spent, sold or shared.
export const storage = (c: Pick<City, 'tier'> & Partial<Pick<City, 'extraStorage'>>) =>
  40 + 40 * c.tier + (c.extraStorage ?? 0)
export const empirePower = (v: TownView, kind: Tile) =>
  v.all.reduce((n, x) => n + (x.crown === v.mine.id && x.city ? power(x.city, kind) : 0), 0)
export const styles: Record<
  AttackStyle,
  { name: string; tip: string; cost: Partial<Goods>; travel: number }
> = {
  rush: { name: 'Vanguard', tip: '+2 attack. Weak to spears.', cost: { food: 4 }, travel: 9 },
  siege: { name: 'Rams', tip: 'Ignore palisades. Weak to swords.', cost: { wood: 6, food: 3 }, travel: 16 },
  flank: {
    name: 'Riders',
    tip: 'Evade watchtowers. Weak to archers.',
    cost: { coin: 6, food: 3 },
    travel: 12,
  },
}
export function combat(a: City, d: City, lane: number, men: number, style: AttackStyle, now = 0) {
  let walls = 0,
    towers = 0
  for (const [i, job] of d.plots.entries()) {
    if (!working(d, i)) continue
    const diff = Math.abs((i % columns) - lane),
      level = 1 + d.levels[i]
    const paired = near(i).some((k) => d.plots[k] === (job === 'wall' ? 'tower' : 'wall')) ? 1 : 0
    if (job === 'wall' && diff === 0) walls += level * 4 + paired
    if (job === 'tower' && diff <= 1) towers += level * (diff ? 2 : 3)
  }
  const set = d.rally.lane === lane ? 2 + (stances[d.rally.stance].beats === style ? 3 : 0) : 0
  const defense =
    d.tier +
    Math.min(10, d.militia) +
    (style === 'siege' ? 0 : walls) +
    (style === 'flank' ? 0 : towers) +
    set +
    (d.valor > now ? 3 : 0)
  const attack = men * 2 + (style === 'rush' ? 2 : 0) + a.tier - 1 + (a.valor > now ? 3 : 0)
  return { attack, defense, towers, walls }
}
export const bonus = (i: number): Good => resources[[0, 1, 2, 3, 1, 0, 3, 2][i]]
export function canPay(c: City, p: Partial<Goods>) {
  return resources.every((k) => c.stock[k] >= (p[k] || 0))
}
export const lot = 5
export const quote = (price: number) => ({
  buy: Math.max(1, Math.ceil(price * lot * 1.15)),
  sell: Math.max(1, Math.floor(price * lot * 0.85)),
})
// Even towns sit north of the river, odd towns south. Row 0 faces the water.
export const side = (id: number) => (id % 2 ? 1 : -1)
export const span = 25
export const pitch = 3.42
export const location = (id: number): [number, number] => [Math.floor(id / 2) * span, side(id) * 13.6]
export const plot = (id: number, i: number): [number, number] => [
  Math.floor(id / 2) * span + ((i % columns) - 2) * pitch,
  side(id) * (8.5 + Math.floor(i / columns) * pitch),
]
export const bridgeCost: Partial<Goods> = { wood: 5, rock: 8 }
export const trainCost: Partial<Goods> = { food: 5, coin: 4 }
export const scoutCost: Partial<Goods> = { food: 2, coin: 2 }
export const repairCost: Partial<Goods> = { wood: 3, rock: 2 }
export function money(p: Partial<Goods>) {
  return resources
    .filter((k) => p[k])
    .map((k) => p[k] + ' ' + labels[k].toLowerCase())
    .join(' · ')
}
export function brief(c: City) {
  return resources
    .filter((k) => c.net[k])
    .map((k) => (c.net[k] > 0 ? '+' : '') + c.net[k] + ' ' + labels[k].toLowerCase())
    .join(' · ')
}
