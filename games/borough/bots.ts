import {
  district,
  forecast,
  free,
  inSet,
  owned,
  price,
  upgradeCost,
  type Deal,
  type Harbor,
  type Sailor,
} from './wharf'

export type Mind = {
  name: string
  greed: number
  nerve: number
  build: number
  lines: Record<Mood, string[]>
}
export type Mood = 'buy' | 'rent' | 'pay' | 'win' | 'deal'
export const minds: Mind[] = [
  {
    name: 'Captain Kit',
    greed: 1,
    nerve: 0.4,
    build: 0.75,
    lines: {
      buy: ['Shipshape!', 'A fine berth.'],
      rent: ['Much obliged.', 'Mind the paint!'],
      pay: ['Fair winds, fair rent.', 'Ouch. Noted.'],
      win: ['Sold to the sailor!', 'Smooth sailing.'],
      deal: ['Let us be sensible.', 'A friendly offer.'],
    },
  },
  {
    name: 'Madame Brine',
    greed: 1.3,
    nerve: 0.25,
    build: 0.45,
    lines: {
      buy: ['Mine, darling.', 'It matches my hat.'],
      rent: ['Cash only, dear.', 'Do visit again.'],
      pay: ['Daylight robbery!', 'I will remember this.'],
      win: ['I never lose an auction.', 'Too slow, darling.'],
      deal: ['You need this more than me.', 'Do not be stingy.'],
    },
  },
  {
    name: 'Old Gull',
    greed: 0.85,
    nerve: 0.9,
    build: 0.95,
    lines: {
      buy: ['Squawk! Bought it!', 'Buy first, think never.'],
      rent: ['Chips! I mean, cash!', 'Squawk!'],
      pay: ['There go my chips.', 'Easy come, easy go.'],
      win: ['Ha! Beak beats brain!', 'Winner winner, fish dinner!'],
      deal: ['Trade you for a sardine?', 'Come on, live a little.'],
    },
  },
]
// What a lot is worth to one captain, including sets that it completes or blocks.
export function value(s: Harbor, p: Sailor, i: number) {
  const d = district(i),
    mine = inSet(s, p.id, d) - (s.lots[i].owner === p.id ? 1 : 0),
    threat = Math.max(0, ...s.sailors.filter((q) => q !== p).map((q) => inSet(s, q.id, d)))
  const left = 0.75 + 0.5 * (1 - s.round / s.max)
  return Math.round(
    price(i) * left + s.lots[i].level * 50 + [0, 30, 120][mine] + (threat > 1 && !mine ? 30 : 0),
  )
}
export function chooseDie(s: Harbor, p: Sailor, m: Mind) {
  const score = (n: number) => {
    const f = forecast(s, p.id, n),
      vacant = f.i % 4 && !s.lots[f.i].owner && s.auction?.index !== f.i && free(s, p) >= price(f.i)
    return f.gain + f.lap + (vacant ? value(s, p, f.i) * 0.6 : 0) + (f.i % 8 === 0 ? m.nerve * 30 : 0)
  }
  return s.dice.slice().sort((a, b) => score(b) - score(a))[0]
}
export const wantsLot = (s: Harbor, p: Sailor, m: Mind) =>
  value(s, p, p.pos) >= price(p.pos) * 0.78 && free(s, p) - price(p.pos) > (1 - m.nerve) * 55
export function chooseUpgrade(s: Harbor, p: Sailor, m: Mind) {
  if (!p.coupon && free(s, p) < upgradeCost + (1 - m.build) * 160) return -1
  const best = owned(s, p.id)
    .filter((i) => s.lots[i].level < 3)
    .sort(
      (a, b) => inSet(s, p.id, district(b)) * 100 + price(b) - inSet(s, p.id, district(a)) * 100 - price(a),
    )
  return best[0] ?? -1
}
// Looks for a rival lot that completes a pair or a set.
export function chooseOffer(s: Harbor, p: Sailor) {
  let best: { index: number; amount: number } | undefined,
    top = 1
  s.lots.forEach((l, i) => {
    if (!l.owner || l.owner === p.id) return
    const gain = inSet(s, p.id, district(i)),
      amount = Math.min(free(s, p) - 30, Math.round((value(s, p, i) * 1.05) / 5) * 5)
    if (gain >= top && amount >= price(i)) {
      top = gain
      best = { index: i, amount }
    }
  })
  return best
}
// true accepts, false declines, a number is a counter offer.
export function answer(s: Harbor, d: Deal, p: Sailor, m: Mind): boolean | number {
  const seller = p.id === d.seller,
    lot = value(s, p, d.index),
    swap = d.swap < 0 ? 0 : value(s, p, d.swap)
  if (seller) {
    const ask = Math.ceil((lot * 1.25 * m.greed - swap) / 5) * 5
    if (d.amount >= ask) return true
    return d.round < 3 && ask < d.amount * 2 + 60 ? Math.max(ask, 0) : false
  }
  if (d.amount <= free(s, p) && d.amount + swap <= lot * 1.2) return true
  const bid = Math.floor((lot - swap) / 5) * 5
  return d.round < 3 && bid > 0 && bid <= free(s, p) && bid >= d.amount * 0.6 ? bid : false
}
