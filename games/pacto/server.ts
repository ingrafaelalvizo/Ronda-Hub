import { z } from 'zod'
import type { GameContext, GameServer } from '../../packages/game-sdk'
import { rng } from '../common/net'
import { agreeable, think } from './bots'
import { tale, tales, type Outcome } from './events'
import {
  banners,
  bonus,
  bridgeCost,
  brief,
  canPay,
  cap,
  combat,
  count,
  firstBuilds,
  gathering,
  idle,
  jobs,
  labels,
  land,
  levelCost,
  lot,
  mission,
  money,
  output,
  plots,
  power,
  priceFor,
  producers,
  quote,
  repairCost,
  resources,
  scoutCost,
  season,
  stances,
  storage,
  styles,
  targets,
  titles,
  trainCost,
  works,
  type Banner,
  type Battle,
  type Bridge,
  type City,
  type Clause,
  type Goal,
  type Goods,
  type MapCity,
  type Moment,
  type Offer,
  type Quest,
  type Raid,
  type Stance,
  type Stratum,
  type Tile,
  type TownView,
} from './shared'

type Council = { town: number; name: string }
type State = {
  seconds: number
  reveal: number
  cities: City[]
  council: Record<string, Council>
  bridges: Bridge[]
  deals: Offer[]
  serial: number
  result: string
  battles: Battle[]
  prices: TownView['prices']
  quest?: Quest
  history: number[][]
  moments: Moment[]
}
type Save = {
  version: 1
  mode: string
  goal: Goal
  limit: number
  state: State
  title: string
  legacy?: unknown
}
const none = (): Goods => ({ wood: 0, rock: 0, food: 0, coin: 0 })
const base = { wood: 1.2, rock: 1.5, food: 1 }
const fresh = (id: number, ai = false): City => ({
  id,
  crown: id,
  hearts: 3,
  founded: [],
  gatherAt: 0,
  extraStorage: 0,
  tier: 1,
  training: [],
  levels: Array(plots).fill(0),
  crew: Array(plots).fill(0),
  shieldUntil: 0,
  raidsWon: 0,
  ai,
  people: 0,
  mood: 60,
  stock: none(),
  militia: 0,
  plots: Array(plots).fill(''),
  logs: [],
  territory: 0,
  discovered: {},
  trades: 0,
  fame: 0,
  off: false,
  net: none(),
  rally: { lane: -1, stance: 'spears', ready: 0 },
  bannerAt: 40,
  valor: 0,
  oath: 0,
  fires: [],
  broken: [],
})
const blank = (): State => ({
  seconds: 0,
  reveal: 0,
  cities: [],
  council: {},
  bridges: [],
  deals: [],
  serial: 0,
  result: '',
  battles: [],
  prices: { ...base },
  history: [],
  moments: [],
})
// Cities saved before the land grew have 20 plots and no crews.
function restore(old: State): State {
  const s = { ...blank(), ...structuredClone(old) }
  s.cities = s.cities.map((c) => {
    const n = { ...fresh(c.id), ...c },
      had = Array.isArray(c.crew)
    n.plots = Array.from({ length: plots }, (_, i) => n.plots[i] ?? '')
    n.levels = Array.from({ length: plots }, (_, i) => n.levels[i] ?? 0)
    n.crew = Array.from({ length: plots }, (_, i) => (had ? (n.crew[i] ?? 0) : 0))
    if (!Array.isArray(c.founded) && n.plots.includes('hall')) n.founded = [...firstBuilds]
    if (n.attack) n.attack.depart ??= n.attack.arrive - styles[n.attack.style].travel
    if (!had) employ(n)
    return n
  })
  for (const c of s.cities) c.stock = s.cities[c.crown].stock
  return s
}
function employ(c: City) {
  for (const job of ['field', 'mine', 'woodmill', 'market'] as const)
    for (let i = 0; i < plots; i++) while (c.plots[i] === job && c.crew[i] < 2 && idle(c) > 0) c.crew[i]++
}
function dismiss(c: City) {
  for (let i = plots - 1; i >= 0; i--)
    while (c.crew[i] > 0 && c.crew.reduce((a, b) => a + b, 0) > c.people) c.crew[i]--
}
const to = z.int().min(0).max(7)
const unit = z.int().min(0).max(25)
const index = z
  .int()
  .min(0)
  .max(plots - 1)
const lane = z.int().min(0).max(4)
const action = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('raid'),
    to,
    lane,
    men: z.int().min(1).max(8),
    style: z.enum(['rush', 'siege', 'flank']),
  }),
  z.object({ type: z.literal('build'), index, plan: z.enum(jobs), town: to.optional() }),
  z.object({ type: z.enum(['upgrade', 'clear', 'repair']), index, town: to.optional() }),
  z.object({ type: z.literal('staff'), index, crew: z.int().min(0).max(3), town: to.optional() }),
  z.object({ type: z.literal('gather') }),
  z.object({ type: z.literal('douse'), to, index }),
  z.object({ type: z.literal('rally'), lane, stance: z.enum(Object.keys(stances) as [Stance, ...Stance[]]) }),
  z.object({ type: z.literal('banner'), kind: z.enum(Object.keys(banners) as [Banner, ...Banner[]]) }),
  z.object({ type: z.enum(['buy', 'sell']), good: z.enum(['wood', 'rock', 'food']) }),
  z.object({ type: z.literal('scout'), to }),
  z.object({ type: z.literal('bridge'), to, men: z.int().min(0).max(8) }),
  z.object({
    type: z.literal('offer'),
    to,
    give: z.enum(resources),
    take: z.enum(resources),
    qty: unit,
    get: unit,
    clause: z.enum(['pass', 'shield', 'union', 'trade']),
    duration: z.union([z.literal(60), z.literal(120), z.literal(300)]),
    counter: z.int().positive().optional(),
  }),
  z.object({ type: z.enum(['sign', 'shipment', 'cancel']), id: z.int().positive() }),
  z.object({ type: z.literal('cheer'), n: z.int().min(0).max(5) }),
  z.object({ type: z.enum(['save', 'resume', 'yes', 'no', 'train', 'accept', 'decline', 'deliver']) }),
])
type Action = z.infer<typeof action>
export default function server(ctx: GameContext): GameServer {
  const mode = String(ctx.options.mode),
    goal = String(ctx.options.win) as Goal,
    limit = Number(ctx.options.time),
    crowded = ctx.options.rivals === 'fill'
  const random = rng([...ctx.matchId].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 7))
  const current = new Set<string>(),
    waved = new Map<string, number>()
  let s = blank()
  s.reveal = Number(ctx.options.settle) || 120
  const settling = () => s.seconds < s.reveal
  const capital = (c: City) => c.crown === c.id
  const lands = (id: number) => s.cities.filter((c) => c.crown === id)
  const population = (id: number) => lands(id).reduce((n, c) => n + c.people, 0)
  const wealth = ({ stock }: City) => stock.coin + Math.floor((stock.wood + stock.rock + stock.food) / 3)
  const combined = (c: City, tile: Tile) => lands(c.id).reduce((n, d) => n + power(d, tile), 0)
  function granaries(c: City) {
    c.extraStorage = lands(c.id).reduce((n, d) => n + (d === c ? 0 : 40 + 40 * d.tier), 0)
  }
  let ballot: Stratum | undefined,
    clock = 0,
    delay = 0,
    winners: number[] = []
  const loaded = ctx.load() as Save | undefined
  const known = (d?: Save) =>
    d?.version === 1 && Array.isArray(d.state?.cities) && !!d.state.council && Array.isArray(d.state.bridges)
  let saved = known(loaded) ? loaded : undefined
  const legacy = loaded && !saved ? loaded : saved?.legacy
  const privateRoom = (id: string) => ctx.canHear?.(id, id) ?? false
  const resumable = () =>
    !!saved &&
    saved.limit === limit &&
    saved.mode === mode &&
    saved.goal === goal &&
    (!saved.state.reveal || saved.state.reveal === s.reveal) &&
    Object.keys(saved.state.council).length === current.size &&
    [...current].every((id) => Object.hasOwn(saved!.state.council, id))
  function note(c: City, msg: string) {
    c.logs = [s.seconds + ' s · ' + msg, ...c.logs].slice(0, 16)
  }
  function moment(city: number, kind: Moment['kind'], text: string) {
    s.moments.push({ t: s.seconds, city, kind, text })
    if (s.moments.length > 32) s.moments.shift()
  }
  const between = (t: Offer, a: number, b: number) => (t.a === a && t.b === b) || (t.b === a && t.a === b)
  const signed = (a: number, b: number, kind: Clause) =>
    s.deals.some((t) => t.live && t.clause === kind && between(t, a, b))
  const flank = (a: number) => (mode === 'teams' ? a % 2 : a)
  function team(a: number) {
    const pact = s.deals.find((t) => t.live && t.clause === 'union' && (t.a === a || t.b === a))
    return pact ? Math.min(pact.a, pact.b) : flank(a)
  }
  const allied = (a: number, b: number) => a >= 0 && b >= 0 && team(a) === team(b)
  const protectedBy = (a: number, b: number) => allied(a, b) || signed(a, b, 'shield')
  const pass = (a: number, b: number) => allied(a, b) || signed(a, b, 'pass')
  const accessible = (a: number, b: Bridge) => b.owner >= 0 && pass(a, b.owner)
  const year = () => season(s.seconds, limit)
  function route(a: number, b: number) {
    if (a % 2 === b % 2) return 'Causeway'
    const span = s.bridges.find((t) => accessible(a, t) && accessible(b, t))
    return span ? 'Bridge ' + (span.id + 1) : 'Barge'
  }
  function units(c: City) {
    return s.bridges.filter((b) => b.owner === c.id).reduce((t, b) => t + b.guards, c.militia)
  }
  function pay(c: City, cost: Partial<Goods>) {
    if (!canPay(c, cost)) return false
    for (const k of resources) c.stock[k] -= cost[k] || 0
    return true
  }
  function cheerUp(c: City, n: number) {
    c.mood = Math.min(100, Math.max(0, c.mood + n))
  }
  function add(ai = false) {
    s.cities.push(fresh(s.cities.length, ai))
    if (s.bridges.length < Math.ceil(s.cities.length / 2))
      s.bridges.push({ id: s.bridges.length, owner: -1, guards: 0 })
  }
  function launch(c: City, target: City, order: Extract<Action, { type: 'raid' }>) {
    if (
      !target ||
      !capital(target) ||
      target === c ||
      protectedBy(c.id, target.id) ||
      c.attack ||
      target.shieldUntil > s.seconds ||
      order.men > c.militia ||
      !combined(c, 'barracks') ||
      !pay(c, styles[order.style].cost)
    )
      return false
    c.militia -= order.men
    c.attack = {
      from: c.id,
      to: target.id,
      men: order.men,
      style: order.style,
      lane: order.lane,
      depart: s.seconds,
      arrive: s.seconds + styles[order.style].travel,
    }
    note(target, titles[c.id] + ' marches on lane ' + (order.lane + 1))
    note(c, 'Raiders left for ' + titles[target.id])
    ctx.emit({ type: 'horn', from: c.id, to: target.id })
    return true
  }
  // A province keeps its plots and local workers. The crown is the only
  // authority over the treasury, army, diplomatic relations and new orders.
  function annex(c: City, d: City) {
    for (const t of [...s.deals]) if (t.a === d.id || t.b === d.id) cancel(t)
    for (const town of s.cities) {
      if (town.attack?.to === d.id) {
        town.militia += town.attack.men
        town.attack = undefined
        note(town, 'Your army returned. The capital has fallen.')
      }
      delete town.discovered[d.id]
    }
    for (const b of s.bridges) if (b.owner === d.id) b.owner = c.id
    for (const k of resources) c.stock[k] += d.stock[k]
    c.territory += d.territory
    d.territory = 0
    d.ai = false
    d.attack = undefined
    d.training = []
    d.militia = 0
    d.event = undefined
    d.shieldUntil = 0
    d.valor = 0
    d.logs = []
    d.discovered = {}
    for (const province of lands(d.id)) {
      province.crown = c.id
      province.extraStorage = 0
      province.stock = c.stock
    }
    granaries(c)
    const text = titles[c.id] + ' absorbed ' + titles[d.id]
    moment(c.id, 'raid', text)
    for (const city of s.cities.filter(capital)) note(city, text)
    ctx.emit({ type: 'annex', from: c.id, to: d.id })
  }
  function resolve(c: City) {
    const raid = c.attack
    if (!raid || raid.arrive > s.seconds) return
    const d = s.cities[raid.to]
    c.attack = undefined
    if (!capital(d) || protectedBy(c.id, d.id) || d.shieldUntil > s.seconds) {
      c.militia += raid.men
      note(c, 'Raid recalled. The city is protected.')
      return
    }
    const { attack, defense } = combat(c, d, raid.lane, raid.men, raid.style, s.seconds),
      won = attack > defense
    if (won) {
      const loot: Partial<Goods> = {}
      for (const k of resources) {
        const amount = Math.min(4 + raid.men, Math.floor(d.stock[k] * 0.28))
        d.stock[k] -= amount
        c.stock[k] += amount
        loot[k] = amount
      }
      c.raidsWon++
      d.shieldUntil = s.seconds + 26
      c.militia += raid.men - Math.min(raid.men, Math.floor(defense / 4))
      d.militia = Math.max(0, d.militia - 1)
      cheerUp(c, 6)
      cheerUp(d, -10)
      const prey = d.plots.flatMap((p, i) =>
        i % 5 === raid.lane && p && p !== 'hall' && p !== 'road' && !d.broken.includes(i) ? [i] : [],
      )
      for (const i of prey.slice(0, raid.men >= 5 ? 2 : 1))
        if (!d.fires.some((f) => f.index === i)) d.fires.push({ index: i, until: s.seconds + 18, heat: 3 })
      note(c, 'Raid won · ' + money(loot))
      note(d, 'Robbed by ' + titles[c.id] + ' · ' + money(loot))
      moment(c.id, 'raid', titles[c.id] + ' robbed ' + titles[d.id])
      if (--d.hearts === 0) annex(c, d)
    } else {
      c.militia += Math.floor(raid.men / 2)
      cheerUp(d, 8)
      cheerUp(c, -5)
      note(c, 'Raid repelled · ' + attack + ' vs ' + defense)
      note(d, 'Held lane ' + (raid.lane + 1) + ' · ' + defense + ' defense')
      moment(d.id, 'held', titles[d.id] + ' held against ' + titles[c.id])
    }
    const { from, to, lane, men, style } = raid
    s.battles = [
      ...s.battles,
      { id: ++s.serial, at: s.seconds, from, to, lane, men, style, attack, defense, won },
    ].slice(-6)
  }
  function gather(c: City) {
    c.off = false
    for (let i = 0; i < plots; i++) {
      const job = producers[c.plots[i]]
      if (!job) continue
      const amount = output(c, i, year())
      if (job.good === 'coin' && amount) {
        const wood = 2 * (1 + c.levels[i])
        if (c.stock.wood < wood) {
          c.off = true
          continue
        }
        c.stock.wood -= wood
      }
      c.stock[job.good] += amount
    }
  }
  function economy(c: City) {
    if (!c.founded.length) return
    const start = { ...c.stock },
      store = c.stock
    store.wood++
    store.rock++
    store.food += 2
    store.coin += 1 + Math.floor(c.people / 5)
    store[bonus(c.id)] += 2
    gather(c)
    for (const t of s.deals)
      if (t.live && t.clause === 'trade' && (t.a === c.id || t.b === c.id))
        store.coin += route(t.a, t.b) === 'Barge' ? 1 : 2
    const upkeep = units(c)
    store.food -= Math.ceil(c.people * 0.56) + Math.ceil(upkeep / 2)
    store.coin -= upkeep
    if (store.food < 0) {
      store.food = 0
      c.people = Math.max(2, c.people - 2)
      dismiss(c)
      cheerUp(c, -12)
      note(c, 'Famine. Two people left.')
    } else {
      for (
        let n = c.mood >= 75 ? 2 : c.mood < 25 ? 0 : 1;
        n > 0 && store.food >= 8 && c.people < cap(c);
        n--
      ) {
        c.people++
        store.food -= 2
      }
      employ(c)
    }
    if (store.coin < 0) {
      store.coin = 0
      if (c.militia) c.militia--
      else {
        const b = s.bridges.find((b) => b.owner === c.id && b.guards)
        if (b) b.guards--
      }
      note(c, 'No pay. One guard deserted.')
    }
    const calm =
      54 +
      Math.min(4, power(c, 'road')) * 4 +
      Math.min(3, count(c, 'wonder')) * 6 -
      c.crew.filter((n) => n > 2).length * 6 -
      (c.fires.length + c.broken.length) * 6 -
      (store.food < 8 ? 14 : 0)
    c.mood = Math.round(c.mood + (Math.min(95, calm) - c.mood) * 0.18)
    for (const k of resources) c.net[k] = store[k] - start[k]
  }
  function harvest(c: City) {
    const start = { ...c.stock }
    for (const d of lands(c.id)) economy(d)
    for (const k of resources) {
      c.stock[k] = Math.min(c.stock[k], Math.max(start[k], storage(c)))
      c.net[k] = c.stock[k] - start[k]
    }
    if (c.founded.length) note(c, brief(c) || 'Stable balance.')
  }
  const prosperity = (c: City) => wealth(c) + population(c.id)
  function individual(c: City) {
    if (goal === 'wonder') return combined(c, 'wonder')
    if (goal === 'guard') return Math.floor(c.territory)
    if (goal === 'standing') return lands(c.id).length
    return prosperity(c)
  }
  const camp = (id: number) =>
    s.cities.filter((c) => capital(c) && (settling() ? c.id === id : allied(c.id, id)))
  const score = (id: number) => camp(id).reduce((total, c) => total + individual(c), 0)
  const target = (_id: number) => (goal === 'standing' ? s.cities.length : targets[goal])
  const progress = (id: number) => (capital(s.cities[id]) ? score(id) / target(id) : 0)
  const rank = (id: number) =>
    goal === 'standing' ? score(id) * 10000 + camp(id).reduce((n, c) => n + prosperity(c), 0) : score(id)
  const totals = () =>
    [...current].map((id) => {
      const c = s.council[id].town
      const town = s.cities[c]
      if (!capital(town)) return { id, points: 0, detail: titles[c] + ' · Annexed by ' + titles[town.crown] }
      const n = lands(c).length
      const summary =
        wealth(town) + ' economy · ' + population(c) + ' people · ' + n + (n === 1 ? ' land' : ' lands')
      const label = winners.includes(c) ? (s.result?.startsWith('Tie') ? 'Draw · ' : 'Winner · ') : ''
      return {
        id,
        points: goal === 'standing' || goal === 'prosper' ? rank(c) : Math.round(progress(c) * 1000),
        detail:
          goal === 'standing' || goal === 'prosper'
            ? label + titles[c] + ' · ' + summary
            : label + `${titles[c]} · ${score(c)}/${target(c)} ${mission[goal].toLowerCase()}`,
      }
    })
  function win() {
    if (settling()) return
    const living = s.cities.filter(capital)
    const last = s.cities.length > 1 && new Set(living.map((c) => flank(c.id))).size === 1
    const max = Math.max(...living.map((c) => rank(c.id)))
    if (!last && s.seconds < limit && (goal === 'prosper' || goal === 'standing' || max < targets[goal]))
      return
    const best = living.filter((c) => rank(c.id) === max)
    const tie = new Set(best.map((c) => team(c.id))).size > 1
    winners = best.map((c) => c.id)
    s.result =
      (tie ? 'Tie · ' : last ? 'Last standing · ' : 'Victory · ') +
      best.map((c) => titles[c.id]).join(' and ')
    s.history.push(s.cities.map((c) => Math.round(progress(c.id) * 100)))
    delay = 6
    ctx.emit({ type: 'fanfare' })
    ctx.changed()
  }
  function commence(t: Offer, signer: string) {
    if (t.transit || t.expires <= s.seconds) return false
    const a = s.cities[t.a],
      b = s.cities[t.b]
    if (a.stock[t.give] < t.qty || b.stock[t.take] < t.get) return false
    if (!t.live) {
      if (t.clause === 'union' && (mode === 'teams' || camp(t.a).length > 1 || camp(t.b).length > 1))
        return false
      t.live = true
      t.expires = s.seconds + t.duration
      t.signed.push(signer)
      if (t.clause !== 'trade')
        moment(t.a, 'pact', titles[t.a] + ' and ' + titles[t.b] + ' · ' + agreementName(t.clause))
      ctx.emit({ type: 'pact', a: t.a, b: t.b, clause: t.clause })
    }
    if (t.qty || t.get) {
      a.stock[t.give] -= t.qty
      b.stock[t.take] -= t.get
      t.route = route(t.a, t.b)
      t.depart = s.seconds
      t.transit = s.seconds + (t.route === 'Barge' ? 20 : 8)
    }
    if (t.transit) {
      note(a, t.route + ' · Sent ' + t.qty + ' ' + labels[t.give].toLowerCase())
      note(b, t.route + ' · Sent ' + t.get + ' ' + labels[t.take].toLowerCase())
    } else for (const c of [a, b]) note(c, 'Treaty signed.')
    return true
  }
  function cancel(t: Offer, who?: City) {
    const a = s.cities[t.a],
      b = s.cities[t.b]
    if (t.transit) {
      a.stock[t.give] += t.qty
      b.stock[t.take] += t.get
    }
    if (who && t.live) {
      who.stock.coin = Math.max(0, who.stock.coin - 4)
      if (t.clause === 'shield' || t.clause === 'union') {
        const other = who === a ? b : a
        who.oath = s.seconds + 90
        cheerUp(who, -15)
        moment(who.id, 'betray', titles[who.id] + ' broke its word to ' + titles[other.id])
        ctx.emit({ type: 'betray', from: who.id, to: other.id })
      }
    }
    const msg = (who ? 'Treaty cancelled' : 'Treaty expired') + (t.transit ? ' · Cargo returned.' : '.')
    for (const c of [a, b]) note(c, msg + (who === c && t.live ? ' −4 gold.' : ''))
    s.deals = s.deals.filter((x) => x !== t)
  }
  function delivery() {
    for (const t of [...s.deals]) {
      if (t.expires <= s.seconds) {
        cancel(t)
        continue
      }
      const a = s.cities[t.a],
        b = s.cities[t.b]
      if (!t.live && b.ai && t.expires - s.seconds < 42 && agreeable(b, a, t, s.seconds))
        commence(t, 'Council')
      if (t.live && t.transit && t.transit <= s.seconds) {
        a.stock[t.take] += t.get
        b.stock[t.give] += t.qty
        if (Math.min(t.qty, t.get) > 0) {
          a.trades++
          b.trades++
        }
        note(a, 'Delivery · ' + t.get + ' ' + labels[t.take])
        note(b, 'Delivery · ' + t.qty + ' ' + labels[t.give])
        t.transit = 0
        // Rulers keep a good route busy without being asked.
        if (a.ai && t.clause === 'trade' && a.stock[t.give] > t.qty + 4) commence(t, 'Council')
      }
    }
  }
  const agreementName = (c: Clause) =>
    ({ trade: 'trade', pass: 'free passage', shield: 'defense', union: 'alliance' })[c]
  function defend(c: City, b: Bridge | undefined, men: number) {
    if (!b) return ''
    if (b.owner < 0) {
      if (!lands(c.id).some((t) => Math.floor(t.id / 2) === b.id)) return 'Build only at your own ports.'
      if (!pay(c, bridgeCost)) return 'You need 8 stone and 5 wood.'
      b.owner = c.id
      note(c, 'Bridge opened ' + (b.id + 1) + ' · ' + money(bridgeCost))
      moment(c.id, 'build', titles[c.id] + ' opened a bridge')
      return
    }
    if (men <= 0 || men > c.militia) return 'Train more guards at the barracks.'
    if (c.id === b.owner) {
      c.militia -= men
      b.guards += men
      note(c, 'Garrison reinforced.')
      return
    }
    if (protectedBy(c.id, b.owner)) return 'You have a defense pact with that city.'
    if (Math.floor(c.id / 2) !== b.id && !(c.discovered[b.owner] > s.seconds))
      return 'Scout the enemy city first.'
    const defender = s.cities[b.owner]
    const shield = s.cities.some((t) => t.id !== b.owner && protectedBy(t.id, b.owner) && t.militia > 0)
      ? 1
      : 0
    const delta = men - b.guards - shield
    c.militia -= men
    if (delta > 0) {
      b.owner = c.id
      b.guards = delta
      note(c, 'Bridge captured.')
      note(defender, 'You lost a bridge.')
      moment(c.id, 'raid', titles[c.id] + ' took a bridge')
    } else {
      b.guards = Math.max(0, -delta - shield)
      note(c, 'Attack repelled.')
      note(defender, 'Garrison held.')
    }
    ctx.emit({ type: 'skirmish', bridge: b.id, won: delta > 0 })
  }
  function apply(c: City, o: Outcome) {
    if (o.cost && !pay(c, o.cost)) return false
    for (const k of resources) c.stock[k] = Math.max(0, c.stock[k] + (o.gain?.[k] ?? 0))
    c.people = Math.min(cap(c) + 2, c.people + (o.people ?? 0))
    c.militia = Math.max(0, c.militia + (o.militia ?? 0))
    cheerUp(c, o.mood ?? 0)
    c.event = undefined
    employ(c)
    return true
  }
  function agree(id: string) {
    if (!ballot || !privateRoom(id)) return
    if (!ballot.voters.includes(id)) ballot.voters.push(id)
    if ([...current].every((uid) => ballot!.voters.includes(uid))) {
      const saving = ballot.type === 'save'
      if (saving) {
        const state = structuredClone(s)
        for (const uid of Object.keys(state.council)) if (!current.has(uid)) delete state.council[uid]
        saved = { version: 1, mode, goal, limit, state, title: 'Treaty · ' + s.seconds + ' s' }
        if (legacy !== undefined) saved.legacy = legacy
        ctx.save(saved)
      } else if (resumable()) s = restore(saved!.state)
      for (const c of s.cities) note(c, saving ? 'Match saved by agreement.' : 'Match restored.')
      ballot = undefined
    }
    ctx.changed()
  }
  // Runs one order for a city. Returns a message when the order is refused, '' to ignore it.
  function order(home: City, d: Action, name: string): string | undefined {
    if (!capital(home)) return 'Your kingdom has fallen.'
    const c = 'town' in d && d.town !== undefined ? s.cities[d.town] : home
    if (!c || c.crown !== home.id) return 'That town is not yours.'
    if (
      settling() &&
      ['raid', 'scout', 'bridge', 'offer', 'sign', 'shipment', 'cancel', 'deliver', 'douse'].includes(d.type)
    )
      return 'The river opens after settlement.'
    if (!c.founded.length && !(d.type === 'build' && d.plan === 'home'))
      return 'Build your first house to settle here.'
    if (d.type === 'gather') {
      if (s.seconds < c.gatherAt) return 'Gatherers are still out.'
      c.gatherAt = s.seconds + 8
      for (const k of resources)
        c.stock[k] = Math.max(c.stock[k], Math.min(storage(c), c.stock[k] + gathering[k]))
      note(c, 'Gathered supplies · ' + money(gathering))
    } else if (d.type === 'raid') {
      if (!(c.discovered[d.to] > s.seconds)) return 'Scout the target before a raid.'
      if (!launch(c, s.cities[d.to], d)) return 'Check barracks, supplies, guards and protection.'
    } else if (d.type === 'upgrade') {
      const job = c.plots[d.index],
        level = 1 + c.levels[d.index]
      if (!job) return ''
      if (job === 'wonder' || level >= 3) return 'Already at its highest level.'
      if (job !== 'hall' && level >= c.tier) return 'Upgrade the town hall first.'
      if (!pay(c, levelCost(level))) return 'You need ' + money(levelCost(level)) + '.'
      if (job === 'hall') {
        c.tier++
        granaries(home)
        moment(c.id, 'build', titles[c.id] + ' raised its hall to level ' + c.tier)
      }
      c.levels[d.index]++
      note(c, (job === 'hall' ? 'Town hall' : works[job].title) + ' upgraded to level ' + (level + 1))
    } else if (d.type === 'build') {
      if (d.index >= land(c)) return 'Upgrade the town hall to open this land.'
      if (c.plots[d.index]) return 'Pick an empty plot.'
      const price = priceFor(c, d.plan),
        { title } = works[d.plan]
      if (!pay(c, price)) return 'You need ' + money(price) + '.'
      if (!c.founded.length) {
        c.plots[d.index === 7 ? 6 : 7] = 'hall'
        c.people = 4
      }
      if (firstBuilds.includes(d.plan) && !c.founded.includes(d.plan)) c.founded.push(d.plan)
      c.plots[d.index] = d.plan
      c.levels[d.index] = 0
      employ(c)
      note(home, title + ' · ' + (money(price) || 'Free'))
      if (d.plan === 'wonder') moment(c.id, 'build', titles[c.id] + ' built a monument')
    } else if (d.type === 'clear') {
      const job = c.plots[d.index]
      if (!job || job === 'hall') return ''
      const next = { ...c, plots: c.plots.with(d.index, '') }
      if (cap(next) < c.people && cap(next) < cap(c)) return 'Families live here.'
      c.plots = next.plots
      c.levels[d.index] = c.crew[d.index] = 0
      c.fires = c.fires.filter((f) => f.index !== d.index)
      c.broken = c.broken.filter((i) => i !== d.index)
      employ(c)
      note(c, 'Plot cleared.')
    } else if (d.type === 'repair') {
      if (!c.broken.includes(d.index)) return ''
      if (!pay(c, repairCost)) return 'Repairs need ' + money(repairCost) + '.'
      c.broken = c.broken.filter((i) => i !== d.index)
      note(c, 'Building repaired.')
    } else if (d.type === 'staff') {
      if (!producers[c.plots[d.index]]) return ''
      if (d.crew - c.crew[d.index] > idle(c)) return 'Nobody is free. Move workers from another building.'
      c.crew[d.index] = d.crew
    } else if (d.type === 'douse') {
      const town = s.cities[d.to]
      if (!town || (town.crown !== c.id && !protectedBy(c.id, town.crown))) return ''
      const fire = town.fires.find((f) => f.index === d.index)
      if (!fire) return ''
      ctx.emit({ type: 'water', town: d.to, index: d.index })
      if (--fire.heat <= 0) {
        town.fires = town.fires.filter((f) => f !== fire)
        note(town, 'Fire out. Saved by ' + (town === c ? 'the bucket line' : titles[c.id]) + '.')
        cheerUp(town, 4)
      }
    } else if (d.type === 'rally') {
      if (c.rally.ready > s.seconds) return 'The guards are still moving.'
      c.rally = { lane: d.lane, stance: d.stance, ready: s.seconds + 4 }
    } else if (d.type === 'banner') {
      if (c.bannerAt > s.seconds) return 'The banner is not ready yet.'
      c.bannerAt = s.seconds + 70
      if (d.kind === 'harvest') for (const territory of lands(c.id)) gather(territory)
      else if (d.kind === 'valor') c.valor = s.seconds + 20
      else cheerUp(c, 30)
      note(c, banners[d.kind].name)
      const banner = { type: 'banner', town: c.id, kind: d.kind }
      if (settling()) {
        for (const uid of current) if (s.council[uid].town === c.id) ctx.emit(banner, uid)
      } else ctx.emit(banner)
    } else if (d.type === 'buy' || d.type === 'sell') {
      if (!combined(c, 'market')) return 'Build a workshop to use the market.'
      const price = quote(s.prices[d.good])
      if (d.type === 'buy' ? c.stock.coin < price.buy : c.stock[d.good] < lot) return 'Not enough to trade.'
      c.stock.coin += d.type === 'buy' ? -price.buy : price.sell
      c.stock[d.good] += d.type === 'buy' ? lot : -lot
      if (!settling())
        s.prices[d.good] = Math.min(4, Math.max(0.4, s.prices[d.good] * (d.type === 'buy' ? 1.09 : 0.91)))
    } else if (d.type === 'train') {
      if (c.training.length >= 4) return 'Training queue full.'
      if (!combined(c, 'barracks')) return 'Build a barracks first.'
      if (!pay(c, trainCost)) return 'Training needs 5 grain and 4 gold.'
      c.training.push(Math.max(c.training.at(-1) ?? 0, s.seconds) + Math.max(1, 4 - combined(c, 'barracks')))
      note(c, 'Training guard · ' + money(trainCost))
    } else if (d.type === 'scout') {
      if (!s.cities[d.to] || !capital(s.cities[d.to]) || d.to === c.id || !pay(c, scoutCost))
        return 'Scouting costs 2 grain and 2 gold.'
      c.discovered[d.to] = s.seconds + 45
      note(c, 'Scouted ' + titles[d.to] + ' · ' + money(scoutCost))
    } else if (d.type === 'bridge') return defend(c, s.bridges[d.to], d.men)
    else if (d.type === 'offer') {
      if (
        !s.cities[d.to] ||
        !capital(s.cities[d.to]) ||
        d.to === c.id ||
        (!d.qty && !d.get && d.clause === 'trade') ||
        d.give === d.take
      )
        return 'Offer different goods and valid amounts.'
      if (d.clause === 'union' && (mode === 'teams' || camp(c.id).length > 1 || camp(d.to).length > 1))
        return 'One alliance per kingdom.'
      const old = s.deals.find((t) => between(t, c.id, d.to))
      if (old) {
        if (old.live || old.id !== d.counter || old.b !== c.id)
          return 'There is already an offer with this city.'
        s.deals = s.deals.filter((t) => t !== old)
      } else if (d.counter) return ''
      s.deals.push({
        id: ++s.serial,
        a: c.id,
        b: d.to,
        give: d.give,
        take: d.take,
        qty: d.qty,
        get: d.get,
        clause: d.clause,
        duration: d.duration,
        live: false,
        expires: s.seconds + 45,
        transit: 0,
        depart: 0,
        route: '',
        signed: [name],
      })
      note(c, 'Offer sent to ' + titles[d.to])
      note(s.cities[d.to], 'Offer from ' + titles[c.id])
    } else if (d.type === 'cancel' || d.type === 'sign' || d.type === 'shipment') {
      const t = s.deals.find((t) => t.id === d.id)
      if (!t || ![t.a, t.b].includes(c.id)) return ''
      if (d.type === 'cancel') cancel(t, c)
      else if (
        (d.type === 'sign' && !t.live && t.b === c.id) ||
        (d.type === 'shipment' && t.live && t.a === c.id && !t.transit && t.clause === 'trade')
      ) {
        if (!commence(t, name)) return 'Signing failed. Check both cities’ stocks and treaties.'
      } else return ''
    } else if (d.type === 'accept' || d.type === 'decline') {
      const story = c.event && tale(c.event.id)
      if (!story) return ''
      if (!apply(c, d.type === 'accept' ? story.a : story.b)) return 'You cannot afford that.'
    } else if (d.type === 'deliver') {
      const q = s.quest
      if (!q) return ''
      if (!pay(c, { [q.good]: q.need })) return `The crown wants ${q.need} ${labels[q.good].toLowerCase()}.`
      s.quest = undefined
      c.fame++
      c.stock.coin += 18
      note(c, 'Royal order filled · +18 gold')
      moment(c.id, 'quest', titles[c.id] + ' filled the royal order')
      ctx.emit({ type: 'quest', town: c.id })
    } else return ''
    return
  }
  function brains() {
    const incoming = (id: number) => s.cities.filter((c) => c.attack?.to === id)
    for (const c of s.cities)
      if (capital(c) && c.ai && (s.seconds + c.id) % 4 === 0)
        think(c, {
          seconds: s.seconds,
          goal,
          gentle: mode === 'practice',
          year: year(),
          random,
          cities: settling() ? [c] : s.cities.filter(capital),
          score,
          friendly: protectedBy,
          incoming: incoming(c.id),
          deals: s.deals,
          act: (city, raw) => order(city, raw as Action, 'Council') === undefined,
        })
    for (const c of s.cities) {
      if (settling() || !capital(c) || !c.ai || s.seconds < 60 || (s.seconds + c.id * 7) % 20) continue
      const b = s.bridges[Math.floor(c.id / 2)]
      if (b.owner === -1 && (goal === 'guard' || s.seconds > 110)) defend(c, b, 0)
      else if (goal === 'guard' && b.owner === c.id && b.guards < 3 && c.militia > 2) defend(c, b, 1)
      else if (goal === 'guard' && b.owner !== c.id && c.militia > b.guards + 1) defend(c, b, b.guards + 1)
    }
  }
  function world() {
    for (const k of ['wood', 'rock', 'food'] as const) s.prices[k] += (base[k] - s.prices[k]) * 0.02
    if (s.quest && s.quest.until <= s.seconds) s.quest = undefined
    if (!settling() && s.cities.length > 1 && s.seconds % 80 === 50 && s.seconds < limit - 30) {
      const good = (['wood', 'rock', 'food'] as const)[Math.floor(random() * 3)]
      s.quest = { good, need: 20 + Math.floor(s.seconds / 60) * 5, until: s.seconds + 40 }
      ctx.emit({ type: 'decree' })
    }
    for (const c of s.cities) {
      for (const f of c.fires.filter((f) => f.until <= s.seconds)) {
        c.broken.push(f.index)
        note(c, 'A building burned out. Repair it.')
      }
      c.fires = c.fires.filter((f) => f.until > s.seconds)
      if (!capital(c) || !c.founded.length) continue
      if (c.event && c.event.until <= s.seconds) apply(c, tale(c.event.id)?.b ?? { label: '', note: '' })
      if (!c.event && (s.seconds + c.id * 3) % 42 === 27 && s.seconds < limit - 15)
        c.event = { id: tales[Math.floor(random() * tales.length)].id, until: s.seconds + 20 }
    }
  }
  const visible: Tile[] = ['home', 'field', 'road', 'wonder', 'hall', 'market', '']
  return {
    join(p) {
      if (current.has(p.id) || current.size >= 8) return
      current.add(p.id)
      const before = s.council[p.id]
      if (before) {
        before.name = p.name
        s.cities[before.town].ai = false
        ctx.changed()
        return
      }
      const taken = new Set(Object.values(s.council).map((c) => c.town))
      let town = 0
      if (mode !== 'united')
        while (town < 8 && (taken.has(town) || (s.cities[town] && !capital(s.cities[town])))) town++
      if (town === 8) {
        current.delete(p.id)
        return
      }
      s.council[p.id] = { town, name: p.name }
      while (s.cities.length <= town) add()
      s.cities[town].ai = false
      if ((mode === 'practice' || mode === 'united') && s.cities.length === 1) add(true)
      ctx.changed()
    },
    leave(id) {
      if (current.delete(id)) {
        const town = s.council[id].town
        if (capital(s.cities[town]) && ![...current].some((uid) => s.council[uid].town === town))
          s.cities[town].ai = true
        waved.delete(id)
        ballot = undefined
        ctx.changed()
      }
    },
    action(id, raw) {
      if (s.result || !current.has(id)) return
      const data = action.safeParse(raw)
      if (!data.success) return
      const d = data.data,
        { town, name } = s.council[id],
        c = s.cities[town]
      const reject = (message: string) => ctx.emit({ type: 'error', message }, id)
      if (d.type === 'cheer') {
        if (settling() || !capital(c)) return
        if ((waved.get(id) ?? -9) > s.seconds - 2) return
        waved.set(id, s.seconds)
        return ctx.emit({ type: 'cheer', town, n: d.n })
      }
      if (d.type === 'save' || d.type === 'resume') {
        if (ballot || !privateRoom(id) || (d.type === 'resume' && !resumable()))
          return reject('Requires a private room with matching players and options.')
        ballot = { type: d.type, voters: [], until: s.seconds + 30 }
        return agree(id)
      }
      if (d.type === 'yes') return agree(id)
      if (d.type === 'no') ballot = undefined
      else {
        const refused = order(c, d, name)
        if (refused) reject(refused)
        if (refused !== undefined) return
      }
      ctx.changed()
    },
    tick(dt) {
      if (s.result) {
        if (delay > 0 && (delay -= dt) <= 0) ctx.finish(totals())
        return
      }
      clock += dt
      if (clock < 0.999999) return
      clock -= 1
      if (!s.seconds && crowded) while (s.cities.length < 4) add(true)
      s.seconds++
      if (s.seconds === s.reveal) {
        for (const c of s.cities) note(c, 'The river is open. Scout, trade or invite an ally.')
        ctx.emit({ type: 'reveal' })
      }
      if (ballot && s.seconds >= ballot.until) ballot = undefined
      if (s.seconds % 6 === 0) for (const c of s.cities) if (capital(c)) harvest(c)
      delivery()
      for (const c of s.cities) {
        if (!capital(c)) continue
        if (c.training.length && c.training[0] <= s.seconds) {
          c.training.shift()
          c.militia++
          note(c, 'New guard ready.')
        }
        resolve(c)
      }
      world()
      brains()
      for (const b of s.bridges) if (b.owner >= 0) s.cities[b.owner].territory++
      if (s.seconds % Math.max(5, Math.ceil(limit / 64)) === 0)
        s.history.push(s.cities.map((c) => Math.round(progress(c.id) * 100)))
      win()
      ctx.changed()
    },
    view(id) {
      const seat = s.council[id]
      if (!seat || !current.has(id)) return
      const own = s.cities[seat.town]
      const eliminated = !capital(own)
      const mine = eliminated ? { ...fresh(own.id), crown: own.crown, hearts: 0 } : own
      const seen = new Set(
        s.cities
          .filter(
            (c) =>
              !eliminated &&
              (c.crown === mine.id ||
                (!settling() && (allied(c.crown, mine.id) || mine.discovered[c.crown] > s.seconds))),
          )
          .map((c) => c.id),
      )
      const raids = settling()
        ? []
        : s.cities.flatMap((c): Raid[] => {
            if (!c.attack) return []
            const { style, ...open } = c.attack
            // Watchtowers, or a scout in the enemy city, reveal what is coming.
            const spotted = seen.has(c.id) || (c.attack.to === mine.id && power(mine, 'tower') > 0)
            return [spotted ? { ...open, style } : open]
          })
      const all = s.cities.map((c): MapCity => {
        if (settling() && c.id !== mine.id)
          return {
            id: c.id,
            crown: c.id,
            hearts: 0,
            hidden: true,
            economy: 0,
            population: 0,
            lands: [],
            owners: [],
            team: c.id,
            score: 0,
            target: target(c.id),
            ally: false,
            people: 0,
            tier: 1,
            ai: false,
            oath: 0,
            shieldUntil: 0,
            look: Array(plots).fill(''),
            levels: Array(plots).fill(0),
            fires: [],
          }
        const reveal = seen.has(c.id)
        const root = s.cities[c.crown]
        const owners = Object.entries(s.council)
          .filter(([k, v]) => current.has(k) && v.town === c.crown)
          .map(([, v]) => v.name)
        return {
          id: c.id,
          crown: c.crown,
          hearts: c.hearts,
          hidden: false,
          economy: wealth(root),
          population: population(root.id),
          lands: lands(root.id).map((x) => x.id),
          owners: root.ai ? ['Local council'] : owners,
          team: settling() ? c.id : team(c.crown),
          score: score(c.crown),
          target: target(c.id),
          ally: !eliminated && allied(c.crown, mine.id),
          people: c.people,
          tier: c.tier,
          ai: root.ai,
          oath: root.oath,
          shieldUntil: root.shieldUntil,
          look: reveal ? c.plots : c.plots.map((p) => (visible.includes(p) ? p : '?')),
          levels: c.levels,
          fires: c.fires,
          city: !reveal ? undefined : c === mine ? c : { ...c, logs: [], discovered: {}, event: undefined },
        }
      })
      return {
        phase: s.result ? 'results' : settling() ? 'settle' : 'river',
        reveal: s.reveal,
        eliminated,
        incoming: raids.filter((r) => r.to === mine.id),
        raids,
        battles: s.battles,
        mine,
        all,
        bridges: s.bridges,
        deals: s.deals.filter((t) => [t.a, t.b].includes(mine.id)),
        ships: s.deals
          .filter((t) => t.transit)
          .map(({ id, a, b, depart, transit, route }) => ({ id, a, b, depart, transit, route })),
        prices: s.prices,
        quest: s.quest,
        seconds: s.seconds,
        limit,
        goal,
        target: target(mine.id),
        result: s.result,
        winners,
        hasSave: resumable(),
        ballot,
        canSave: privateRoom(id),
        route: s.cities.map((c) => (settling() ? '' : route(mine.id, c.crown))),
        locked: !!s.result,
        history: s.result ? s.history : undefined,
        moments: s.result ? s.moments : undefined,
      } satisfies TownView
    },
    scores: totals,
    dispose() {
      current.clear()
    },
  }
}
