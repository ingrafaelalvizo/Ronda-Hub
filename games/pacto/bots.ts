import {
  bonus,
  canPay,
  cap,
  combat,
  count,
  jobs,
  land,
  levelCost,
  output,
  preview,
  producers,
  resources,
  scoutCost,
  stances,
  trainCost,
  works,
  type AttackStyle,
  type Build,
  type City,
  type Goal,
  type Good,
  type Offer,
  type Stance,
} from './shared'

export type Orders = {
  seconds: number
  goal: Goal
  gentle: boolean
  year: number
  random: () => number
  cities: City[]
  score: (id: number) => number
  friendly: (a: number, b: number) => boolean
  incoming: City[]
  deals: Offer[]
  act: (c: City, action: Record<string, unknown>) => boolean
}
const temper = ['builder', 'raider', 'trader'] as const
export const nature = (id: number) => temper[(id * 2 + 1) % 3]
export const worth: Record<Good, number> = { wood: 1.2, rock: 1.5, food: 1, coin: 1 }

function choose(c: City, o: Orders): Build | undefined {
  const homes = cap(c) - c.people,
    kind = nature(c.id)
  if (homes < 2) return 'home'
  if (c.net.food < 2 && c.people > 9) return 'field'
  if (count(c, 'mine') < 1) return 'mine'
  if (o.seconds > (kind === 'raider' ? 32 : 100) && !count(c, 'barracks')) return 'barracks'
  if (o.goal === 'wonder' && o.seconds > 110) return 'wonder'
  if (c.net.wood < 3 && count(c, 'woodmill') < 3) return 'woodmill'
  if (o.seconds > 130 && count(c, 'tower') < 1) return 'tower'
  if (count(c, 'road') < 2) return 'road'
  if (kind === 'trader' && count(c, 'market') < 2) return 'market'
  if (o.seconds > 170 && count(c, 'wall') < 2) return 'wall'
  if (c.net.food < 6) return 'field'
  if (o.seconds > 200 && count(c, 'wonder') < 2) return 'wonder'
  return 'home'
}
function site(c: City, plan: Build, o: Orders) {
  let best = -1,
    top = -1
  for (let i = 0; i < land(c); i++) {
    if (c.plots[i]) continue
    const p = preview(c, i, plan, o.year)
    const front = plan === 'wall' || plan === 'tower' ? (i < 5 ? 3 : 0) : i < 5 ? 0 : 0.5
    const value = p.gain + p.housing + front + o.random() * 0.4 + 5
    if (value > top) [top, best] = [value, i]
  }
  return best
}
export function think(c: City, o: Orders) {
  const kind = nature(c.id)
  for (const [plan, index] of [
    ['home', 5],
    ['field', 1],
    ['woodmill', 3],
  ] as const) {
    if (c.founded.includes(plan)) continue
    const plot = c.plots[index] ? site(c, plan, o) : index
    if (plot >= 0) o.act(c, { type: 'build', index: plot, plan })
    return
  }
  if (o.seconds >= c.gatherAt && o.seconds < 100) o.act(c, { type: 'gather' })
  if (c.fires.length && o.random() < 0.7) o.act(c, { type: 'douse', to: c.id, index: c.fires[0].index })
  if (c.broken.length) o.act(c, { type: 'repair', index: c.broken[0] })
  if (c.event) o.act(c, { type: o.random() < 0.5 ? 'accept' : 'decline' })
  const threat = o.incoming[0]?.attack
  if (threat && c.rally.ready <= o.seconds) {
    const all = Object.keys(stances) as Stance[]
    const right = all.find((k) => stances[k].beats === threat.style)!
    o.act(c, {
      type: 'rally',
      lane: o.random() < 0.65 ? threat.lane : Math.floor(o.random() * 5),
      stance: o.random() < 0.45 ? right : all[Math.floor(o.random() * 3)],
    })
  }
  if (c.bannerAt <= o.seconds && o.seconds > 60)
    o.act(c, { type: 'banner', kind: threat ? 'valor' : c.mood < 45 ? 'feast' : 'harvest' })

  // A pace that a new player can match.
  const plan = o.random() < 0.42 ? choose(c, o) : undefined
  if (plan && canPay(c, works[plan].price)) {
    const index = site(c, plan, o)
    if (index >= 0) o.act(c, { type: 'build', index, plan })
  }
  if (o.seconds > 90 && o.random() < 0.3) {
    const hall = c.plots.indexOf('hall')
    if (c.tier < 3 && canPay(c, levelCost(c.tier + 1))) o.act(c, { type: 'upgrade', index: hall })
    else {
      const index = c.plots.findIndex(
        (p, i) => jobs.includes(p as Build) && p !== 'wonder' && c.levels[i] + 1 < c.tier,
      )
      if (index >= 0 && c.stock.wood > 12) o.act(c, { type: 'upgrade', index })
    }
  }
  const loose = c.people - c.crew.reduce((n, k) => n + k, 0)
  if (loose > 0) {
    const index = c.plots.findIndex((p, i) => producers[p] && c.crew[i] < 2 && output(c, i, o.year) >= 0)
    if (index >= 0) o.act(c, { type: 'staff', index, crew: c.crew[index] + 1 })
  }

  const want = kind === 'raider' ? 8 : 4
  if (
    count(c, 'barracks') &&
    c.militia + c.training.length < want &&
    canPay(c, trainCost) &&
    c.stock.food > 9
  )
    o.act(c, { type: 'train' })
  const start = (kind === 'raider' ? 65 : 130) + (o.gentle ? 60 : 0)
  if (
    o.seconds > start &&
    c.militia >= (kind === 'raider' ? 2 : 3) &&
    !c.attack &&
    o.random() < (kind === 'raider' ? 0.3 : 0.08)
  ) {
    const rivals = o.cities.filter((d) => d !== c && !o.friendly(c.id, d.id) && d.shieldUntil <= o.seconds)
    // Pressure goes to the leader, so nobody runs away with the match.
    const target =
      rivals.sort((a, b) => o.score(b.id) - o.score(a.id))[o.random() < 0.65 ? 0 : 1] ?? rivals[0]
    if (target && c.stock.food > 8) {
      if (!(c.discovered[target.id] > o.seconds)) {
        if (canPay(c, scoutCost)) o.act(c, { type: 'scout', to: target.id })
      } else {
        const men = Math.min(6, c.militia)
        const plans = (['rush', 'siege', 'flank'] as AttackStyle[]).flatMap((style) =>
          [0, 1, 2, 3, 4].map((lane) => {
            const f = combat(c, target, lane, men, style, o.seconds)
            return { style, lane, edge: f.attack - f.defense + o.random() * 2 }
          }),
        )
        const best = plans.sort((a, b) => b.edge - a.edge)[0]
        if (best.edge > 0) o.act(c, { type: 'raid', to: target.id, lane: best.lane, men, style: best.style })
      }
    }
  }
  if (o.seconds > 30 && o.random() < (kind === 'trader' ? 0.16 : 0.05)) {
    const partner = o.cities[Math.floor(o.random() * o.cities.length)]
    const give = [...resources].sort((a, b) => c.stock[b] - c.stock[a])[0]
    const take = [...resources].sort((a, b) => c.stock[a] - c.stock[b])[0]
    if (partner !== c && give !== take && c.stock[give] >= 14 && take !== bonus(c.id)) {
      const qty = 8,
        get = Math.max(1, Math.round((qty * worth[give]) / worth[take] - (kind === 'trader' ? 1 : 0)))
      o.act(c, { type: 'offer', to: partner.id, give, take, qty, get, clause: 'trade', duration: 120 })
    }
  }
}
// Rulers sign fair deals and refuse those who broke a promise.
export function agreeable(c: City, from: City, t: Offer, seconds: number) {
  if (from.oath > seconds) return false
  const value = t.qty * worth[t.give] - t.get * worth[t.take]
  if (t.get > c.stock[t.take]) return false
  if (t.clause === 'union') return value >= 0 || c.trades > 0
  if (t.clause === 'shield') return value >= 4 || c.militia < 3
  return value >= -1
}
