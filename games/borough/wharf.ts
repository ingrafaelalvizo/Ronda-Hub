export const districts = ['Coral Row', 'Foundry', 'Seabank', 'Lantern Hill', 'Sunward', 'Old Port']
export const paints = ['#d9524d', '#7a5cc7', '#12867f', '#c86a14', '#4f8427', '#2c74b8']
export const pennants = ['#d63d52', '#2a78d6', '#8f4fd0', '#2f9a55', '#e08a1e', '#12909c']
export const tokens = ['tugboat', 'crab', 'keeper', 'octopus', 'pelican', 'turtle'] as const
export const places = [
  'Wharf',
  'Pearl',
  'Drift',
  'Beacon',
  'Ferry',
  'Forge',
  'Mill',
  'Depot',
  'Festival',
  'Cove',
  'Pier',
  'Reef',
  'Shipyard',
  'Loft',
  'Arch',
  'Tower',
  'Ferry',
  'Dune',
  'Oasis',
  'Shore',
  'Festival',
  'Yard',
  'Slip',
  'Quay',
]
export const loanSize = 100
export const loanCost = 120
export const upgradeCost = 55
export const lapPay = 120
export const fare = 15
export const stake = 15
export const callPrize = 20
export const emotes = ['👏', '😂', '😱', '🔥', '🦀', '💸']
export const price = (i: number) => (i % 4 ? 65 + 12 * Math.floor(i / 4) + 10 * (i % 4) : 0)
export const district = (i: number) => Math.floor(i / 4)
export type Plot = { owner: string; level: number }
export type Call = '' | 'short' | 'long' | '?'
export type Sailor = {
  id: string
  name: string
  cash: number
  pos: number
  away: boolean // a steward plays the seat until the player returns
  bot: boolean
  loans: number
  coupon: boolean // next upgrade is free
  call: Call
  goals: string[] // secret, other players receive an empty list
  done: string[]
  laps: number
  rents: number
  hammers: number
  rides: number
  calls: number
  builds: number
}
export type Deal = {
  index: number
  buyer: string
  seller: string
  amount: number
  swap: number // lot that the buyer adds, or -1
  to: string // who has to answer
  round: number
  until: number
}
export type Auction = { index: number; high: number; leader: string; until: number; limit: number }
export type News = { id: number; icon: string; text: string; who: string }
export type Award = { title: string; text: string; who: string }
export type Harbor = {
  lots: Plot[]
  sailors: Sailor[]
  dice: number[]
  roll: number // increases with every throw
  who: string
  round: number
  max: number
  action: 'move' | 'buy' | 'settle'
  permit: boolean
  haggle: boolean
  ferry: boolean
  fest: number // district with a festival, or -1
  next: number // announced festival
  fog: number // last round with half rents
  history: News[]
  deal?: Deal
  auction?: Auction
  graph: number[][]
  until: number
  over?: { until: number; awards: Award[]; ready: string[] }
}
export type Beat =
  | { k: 'sail'; who: string; from: number; steps: number }
  | { k: 'ferry'; who: string; from: number; to: number }
  | { k: 'pay'; from: string; to: string; n: number }
  | { k: 'buy' | 'build' | 'sold'; who: string; i: number; n: number }
  | { k: 'auction'; i: number }
  | { k: 'card' | 'goal'; who: string; id: string }
  | { k: 'call'; who: string; ok: boolean }
  | { k: 'round'; n: number; fest: number }
  | { k: 'say'; who: string; text: string }
export const owned = (s: Harbor, id: string) =>
  s.lots.map((l, i) => (l.owner === id ? i : -1)).filter((i) => i >= 0)
export const inSet = (s: Harbor, id: string, d: number) =>
  id ? [1, 2, 3].filter((k) => s.lots[d * 4 + k].owner === id).length : 0
export function rentFor(s: Harbor, i: number, level: number, size: number) {
  const mood = (s.fest === district(i) ? 1.5 : 1) * (s.fog >= s.round ? 0.5 : 1)
  return Math.round(price(i) * (0.25 + 0.24 * level) * (size === 3 ? 2.2 : size === 2 ? 1.4 : 1) * mood)
}
export const rent = (s: Harbor, i: number) =>
  rentFor(s, i, s.lots[i].level, inSet(s, s.lots[i].owner, district(i)))
export const worth = (s: Harbor, p: Sailor) =>
  p.cash - p.loans * loanCost + owned(s, p.id).reduce((v, i) => v + price(i) + s.lots[i].level * 36, 0)
// Money that is not promised to a running auction.
export const free = (s: Harbor, p: Sailor) => p.cash - (s.auction?.leader === p.id ? s.auction.high : 0)
export const openBid = (i: number) => Math.round(price(i) / 10) * 5
export const minBid = (a: Auction) => (a.leader ? a.high + 5 : a.high)
export type Goal = {
  title: string
  text: string
  pay: number
  need: number
  have: (s: Harbor, p: Sailor) => number
}
export const goals: Record<string, Goal> = {
  spread: {
    title: 'Grand tour',
    text: 'Own a lot in 4 districts',
    pay: 110,
    need: 4,
    have: (s, p) => districts.filter((_, d) => inSet(s, p.id, d)).length,
  },
  set: {
    title: 'Neighborhood',
    text: 'Own all 3 lots of a district',
    pay: 150,
    need: 3,
    have: (s, p) => Math.max(...districts.map((_, d) => inSet(s, p.id, d))),
  },
  tall: {
    title: 'Skyline',
    text: 'Raise one lot to tier 3',
    pay: 110,
    need: 3,
    have: (s, p) => Math.max(0, ...owned(s, p.id).map((i) => s.lots[i].level + 1)),
  },
  many: { title: 'Collector', text: 'Own 6 lots', pay: 130, need: 6, have: (s, p) => owned(s, p.id).length },
  rents: { title: 'Landlord', text: 'Collect ¤150 in rent', pay: 100, need: 150, have: (_, p) => p.rents },
  laps: { title: 'Old salt', text: 'Complete 3 laps', pay: 90, need: 3, have: (_, p) => p.laps },
  hammer: { title: 'Under the hammer', text: 'Win 2 auctions', pay: 110, need: 2, have: (_, p) => p.hammers },
  rides: { title: 'Ferry friend', text: 'Ride the ferry twice', pay: 90, need: 2, have: (_, p) => p.rides },
  calls: { title: 'Mind reader', text: 'Call 3 sails correctly', pay: 80, need: 3, have: (_, p) => p.calls },
  builds: { title: 'Master builder', text: 'Build 4 upgrades', pay: 110, need: 4, have: (_, p) => p.builds },
}
export const cards: Record<string, { title: string; text: string; good: boolean }> = {
  grant: { title: 'Festival grant', text: 'The town thanks you. Collect ¤85.', good: true },
  repairs: { title: 'Storm repairs', text: 'Patch the sea wall. Pay ¤32.', good: false },
  tailwind: { title: 'Tailwind', text: 'Throw the dice and sail again.', good: true },
  crew: { title: 'Volunteer crew', text: 'Your next upgrade is free.', good: true },
  fog: { title: 'Harbor fog', text: 'All rents are halved until the next tide ends.', good: false },
  regatta: { title: 'Regatta day', text: 'You collect ¤70. Everyone else collects ¤20.', good: true },
  tax: { title: 'Lighthouse fund', text: 'The richest captain gives ¤60 to the poorest.', good: true },
  drift: { title: 'Strong current', text: 'Drift ahead to the next vacant lot.', good: true },
  chest: { title: 'Sunken chest', text: 'Collect ¤40, plus ¤20 for each lap you sailed.', good: true },
  party: { title: 'Birthday at sea', text: 'Every other captain gives you ¤15.', good: true },
}
// What happens to `id` on arrival. Drives the previews and the bots.
export function forecast(s: Harbor, id: string, steps: number) {
  const p = s.sailors.find((q) => q.id === id)!,
    i = (p.pos + steps) % 24,
    lap = p.pos + steps >= 24 ? lapPay : 0,
    lot = s.lots[i]
  if (i === 0 || i === 12) return { i, lap, gain: 65, text: 'Supplies +¤65' }
  if (i === 4 || i === 16) {
    const gain = 25 + 12 * owned(s, id).length
    return { i, lap, gain, text: 'Dividend +¤' + gain }
  }
  if (i % 4 === 0) return { i, lap, gain: 30, text: 'Draw an event card' }
  if (lot.owner === id) return { i, lap, gain: 30, text: 'Your lot +¤30' }
  if (lot.owner) return { i, lap, gain: -rent(s, i), text: 'Pay ¤' + rent(s, i) + ' rent' }
  if (s.auction?.index === i) return { i, lap, gain: 0, text: 'Under auction' }
  return { i, lap, gain: 0, text: 'For sale ¤' + price(i) }
}
