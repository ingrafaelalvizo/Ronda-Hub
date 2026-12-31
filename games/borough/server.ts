import { randomInt } from 'node:crypto'
import type { GameContext, GameServer } from '../../packages/game-sdk'
import { answer, chooseDie, chooseOffer, chooseUpgrade, minds, value, wantsLot, type Mood } from './bots'
import {
  callPrize,
  cards,
  districts,
  emotes,
  fare,
  free,
  goals,
  lapPay,
  loanCost,
  loanSize,
  minBid,
  openBid,
  owned,
  places,
  price,
  rent,
  stake,
  upgradeCost,
  worth,
  type Beat,
  type Harbor,
  type Sailor,
} from './wharf'

const turnTime = 30000
export default function create(ctx: GameContext): GameServer {
  const solo = ctx.options.mode === 'practice'
  const seat = (id: string, name: string, bot = false): Sailor => ({
    id,
    name,
    cash: 385,
    pos: 0,
    away: false,
    bot,
    loans: 0,
    coupon: false,
    call: '',
    goals: [],
    done: [],
    laps: 0,
    rents: 0,
    hammers: 0,
    rides: 0,
    calls: 0,
    builds: 0,
  })
  const crew = ctx.players().map((p) => seat(p.id, p.name))
  const seats = solo ? 3 : ctx.options.mode === 'crew' ? Math.max(4, crew.length) : crew.length
  for (let i = 0; crew.length < seats; i++) crew.push(seat('ai' + i, minds[i].name, true))
  const s: Harbor = {
    lots: places.map(() => ({ owner: '', level: 0 })),
    sailors: crew,
    dice: [],
    roll: 0,
    who: '',
    round: 1,
    max: Number(ctx.options.rounds) || 10,
    action: 'move',
    permit: true,
    haggle: true,
    ferry: false,
    fest: -1,
    next: randomInt(6),
    fog: 0,
    history: [],
    graph: [],
    until: 0,
  }
  let closed = false,
    idx = 0,
    news = 0,
    began = 0,
    brainAt = 0,
    sideAt = 0
  const queue: number[] = [],
    lastEmote = new Map<string, number>()
  const beat = (b: Beat) => ctx.emit({ type: 'beat', ...b })
  const note = (icon: string, text: string, who = '') => {
    s.history.unshift({ id: ++news, icon, text, who })
    s.history.length = Math.min(24, s.history.length)
  }
  const captain = () => s.sailors[idx]
  const find = (id: string) => s.sailors.find((p) => p.id === id)
  const auto = (p: Sailor) => p.bot || p.away
  const mind = (p: Sailor) =>
    minds[
      Math.max(
        0,
        minds.findIndex((m) => m.name === p.name),
      )
    ]
  const humans = () => s.sailors.filter((p) => !auto(p))
  function say(p: Sailor, mood: Mood) {
    if (!p.bot || randomInt(3)) return
    const lines = mind(p).lines[mood]
    beat({ k: 'say', who: p.id, text: lines[randomInt(lines.length)] })
  }
  const scores = () =>
    s.sailors
      .filter((p) => !auto(p))
      .map((p) => ({
        id: p.id,
        points: worth(s, p),
        detail: owned(s, p.id).length + ' lots · ' + p.cash + ' cash · ' + p.done.length + ' contracts',
      }))
  function finish() {
    if (closed) return
    closed = true
    ctx.finish(scores())
  }
  function income(p: Sailor, n: number) {
    p.cash += n
    beat({ k: 'pay', from: '', to: p.id, n })
  }
  function assign(p: Sailor) {
    const pool = Object.keys(goals).filter(
      (g) => !p.goals.includes(g) && !p.done.includes(g) && goals[g].have(s, p) < goals[g].need,
    )
    if (pool.length && p.goals.length + p.done.length < 6) p.goals.push(pool[randomInt(pool.length)])
  }
  function audit() {
    for (const p of s.sailors)
      for (const g of [...p.goals])
        if (goals[g].have(s, p) >= goals[g].need) {
          p.goals.splice(p.goals.indexOf(g), 1)
          p.done.push(g)
          beat({ k: 'goal', who: p.id, id: g })
          income(p, goals[g].pay)
          note('goal', `${p.name} fulfilled “${goals[g].title}” for ¤${goals[g].pay}.`, p.id)
          assign(p)
        }
  }
  function throwDice() {
    const p = captain()
    s.dice = [randomInt(1, 4), randomInt(4, 7)]
    // The trailing captain gets a third die to choose from.
    const table = s.sailors.map((q) => worth(s, q))
    if (s.round > 2 && worth(s, p) === Math.min(...table) && Math.max(...table) - worth(s, p) > 120) {
      const rest = [1, 2, 3, 4, 5, 6].filter((n) => !s.dice.includes(n))
      s.dice.push(rest[randomInt(rest.length)])
    }
    s.roll++
    s.action = 'move'
  }
  function start() {
    const now = ctx.now()
    s.who = captain().id
    s.permit = s.haggle = true
    s.ferry = false
    throwDice()
    s.until = now + turnTime
    began = now
    brainAt = now + 1700
    for (const p of s.sailors)
      if (auto(p) && p !== captain() && !p.call && p.cash > 60 && Math.random() < mind(p).nerve)
        p.call = randomInt(2) ? 'short' : 'long'
  }
  function next() {
    if (s.action === 'buy') hammer(captain().pos)
    s.deal = undefined
    idx = (idx + 1) % s.sailors.length
    if (!idx) {
      s.round++
      s.graph.push(s.sailors.map((p) => worth(s, p)))
      if (s.round > s.max) return finale()
      if (s.round % 2) {
        s.fest = s.next
        s.next = (s.fest + randomInt(1, 6)) % 6
        note('fest', `Lantern festival in ${districts[s.fest]}. Rents there are half again as high.`)
      }
      beat({ k: 'round', n: s.round, fest: s.round % 2 ? s.fest : -1 })
    }
    start()
  }
  function finale() {
    s.round = s.max
    s.auction = undefined
    s.dice = []
    const best = (f: (p: Sailor) => number) => s.sailors.slice().sort((a, b) => f(b) - f(a))[0]
    const awards = [
      { title: 'Landlord of the season', f: (p: Sailor) => p.rents, t: (n: number) => `¤${n} in rent` },
      {
        title: 'Master builder',
        f: (p: Sailor) => p.builds,
        t: (n: number) => (n === 1 ? '1 upgrade' : `${n} upgrades`),
      },
      {
        title: 'Mind reader',
        f: (p: Sailor) => p.calls,
        t: (n: number) => (n === 1 ? '1 sail called' : `${n} sails called`),
      },
      {
        title: 'Fastest hammer',
        f: (p: Sailor) => p.hammers,
        t: (n: number) => (n === 1 ? '1 auction won' : `${n} auctions won`),
      },
      {
        title: 'Ferry regular',
        f: (p: Sailor) => p.rides,
        t: (n: number) => (n === 1 ? '1 crossing' : `${n} crossings`),
      },
    ]
      .map((a) => ({ title: a.title, who: best(a.f).id, n: a.f(best(a.f)), t: a.t }))
      .filter((a) => a.n > 0)
      .slice(0, 4)
      .map((a) => ({ title: a.title, who: a.who, text: a.t(a.n) }))
    s.over = { until: ctx.now() + 16000, awards, ready: [] }
  }
  // Nobody is eliminated: loans first, then cheap lots, and the harbor master covers the rest.
  function pay(p: Sailor, n: number, to?: Sailor) {
    while (free(s, p) < n && p.loans < 2) {
      p.loans++
      p.cash += loanSize
      note('loan', `${p.name} borrowed ¤${loanSize} to pay a bill.`, p.id)
    }
    for (const i of owned(s, p.id).sort((a, b) => price(a) - price(b))) {
      if (free(s, p) >= n) break
      p.cash += Math.ceil(price(i) * 0.75) + s.lots[i].level * 25
      s.lots[i] = { owner: '', level: 0 }
      note('sell', `${p.name} sold ${places[i]} to cover a debt.`, p.id)
    }
    const paid = Math.min(n, free(s, p))
    p.cash -= paid
    if (to) to.cash += paid
    if (paid) beat({ k: 'pay', from: p.id, to: to?.id ?? '', n: paid })
    if (paid < n) note('sell', `The harbor master covered the rest for ${p.name}.`, p.id)
    return paid
  }
  function travel(p: Sailor, steps: number) {
    beat({ k: 'sail', who: p.id, from: p.pos, steps })
    if (p.pos + steps >= 24) {
      p.laps++
      const last = s.sailors.every((q) => worth(s, q) >= worth(s, p)) && s.round > 2
      income(p, lapPay + (last ? 40 : 0))
      note('lap', `${p.name} completed a lap: ¤${lapPay}${last ? ' and ¤40 harbor relief' : ''}.`, p.id)
    }
    p.pos = (p.pos + steps) % 24
  }
  function sail(steps: number) {
    const p = captain()
    for (const q of s.sailors) {
      if (q === p || !q.call) continue
      const ok = (q.call === 'long') === steps > 3
      if (ok) {
        q.calls++
        income(q, callPrize)
      } else pay(q, Math.min(stake, Math.max(0, free(s, q))), p)
      beat({ k: 'call', who: q.id, ok })
      note(
        'call',
        ok ? `${q.name} read ${p.name} right: ¤${callPrize}.` : `${p.name} fooled ${q.name}: ¤${stake}.`,
        q.id,
      )
      q.call = ''
    }
    travel(p, steps)
    s.until = Math.max(s.until, ctx.now() + 20000)
    arrive()
  }
  function arrive() {
    const p = captain(),
      i = p.pos,
      owner = find(s.lots[i].owner)
    s.action = 'settle'
    if (i === 0 || i === 12) {
      income(p, 65)
      note('ship', `${p.name} loaded supplies at the ${places[i]}: ¤65.`, p.id)
    } else if (i === 4 || i === 16) {
      const n = 25 + 12 * owned(s, p.id).length
      income(p, n)
      s.ferry = true
      note('ferry', `${p.name} collected a ferry dividend: ¤${n}.`, p.id)
    } else if (i % 4 === 0) draw()
    else if (!owner) {
      if (s.auction?.index !== i && !queue.includes(i)) s.action = 'buy'
    } else if (owner !== p) {
      const paid = pay(p, rent(s, i), owner)
      owner.rents += paid
      note('rent', `${p.name} paid ${owner.name} ¤${paid} for ${places[i]}.`, p.id)
      say(randomInt(2) ? owner : p, 'rent')
    } else {
      income(p, 30)
      note('rent', `${p.name} earned ¤30 from ${places[i]}.`, p.id)
    }
  }
  function draw() {
    const p = captain(),
      deck = Object.keys(cards).filter((c) => c !== 'drift' || s.lots.some((l, i) => i % 4 && !l.owner)),
      id = deck[randomInt(deck.length)]
    beat({ k: 'card', who: p.id, id })
    note('card', `${p.name} drew “${cards[id].title}”.`, p.id)
    const others = s.sailors.filter((q) => q !== p)
    if (id === 'grant') income(p, 85)
    else if (id === 'repairs') pay(p, 32)
    else if (id === 'tailwind') throwDice()
    else if (id === 'crew') p.coupon = true
    else if (id === 'fog') s.fog = s.round + 1
    else if (id === 'regatta') {
      income(p, 70)
      others.forEach((q) => income(q, 20))
    } else if (id === 'tax') {
      const rank = s.sailors.slice().sort((a, b) => worth(s, b) - worth(s, a))
      pay(rank[0], 60, rank.at(-1))
    } else if (id === 'chest') income(p, 40 + 20 * p.laps)
    else if (id === 'party') others.forEach((q) => pay(q, Math.min(15, q.cash), p))
    else if (id === 'drift') {
      let n = 1
      while ((p.pos + n) % 4 === 0 || s.lots[(p.pos + n) % 24].owner) n++
      travel(p, n)
      arrive()
    }
  }
  function buy() {
    const p = captain(),
      i = p.pos
    if (s.action !== 'buy' || free(s, p) < price(i) || s.lots[i].owner) return
    p.cash -= price(i)
    s.lots[i].owner = p.id
    s.action = 'settle'
    beat({ k: 'buy', who: p.id, i, n: price(i) })
    note('buy', `${p.name} bought ${places[i]} for ¤${price(i)}.`, p.id)
    say(p, 'buy')
  }
  function improve(i: number) {
    const p = captain(),
      l = s.lots[i],
      cost = p.coupon ? 0 : upgradeCost
    if (!s.permit || !l || l.owner !== p.id || free(s, p) < cost || l.level >= 3) return
    s.permit = p.coupon = false
    l.level++
    p.cash -= cost
    p.builds++
    beat({ k: 'build', who: p.id, i, n: l.level })
    note('build', `${p.name} raised ${places[i]} to tier ${l.level + 1}.`, p.id)
  }
  function ride() {
    const p = captain()
    if (!s.ferry || free(s, p) < fare) return
    const from = p.pos
    s.ferry = false
    p.cash -= fare
    p.rides++
    p.pos = from === 4 ? 16 : 4
    beat({ k: 'ferry', who: p.id, from, to: p.pos })
    note('ferry', `${p.name} took the ferry across the bay.`, p.id)
  }
  function hammer(i: number) {
    if (s.auction) {
      if (queue.length < 4) queue.push(i)
      return
    }
    s.auction = { index: i, high: openBid(i), leader: '', until: ctx.now() + 10000, limit: ctx.now() + 25000 }
    beat({ k: 'auction', i })
    note('gavel', `${places[i]} goes to auction from ¤${openBid(i)}.`)
  }
  function raise(p: Sailor, amount: number) {
    const a = s.auction
    if (
      !a ||
      ctx.now() >= a.until ||
      a.leader === p.id ||
      !Number.isInteger(amount) ||
      amount < minBid(a) ||
      amount > p.cash
    )
      return
    s.auction = {
      ...a,
      leader: p.id,
      high: amount,
      until: Math.min(a.limit, Math.max(a.until, ctx.now() + 4500)),
    }
  }
  function sold() {
    const a = s.auction!,
      p = find(a.leader)
    s.auction = undefined
    if (p && p.cash >= a.high) {
      p.cash -= a.high
      p.hammers++
      s.lots[a.index] = { owner: p.id, level: 0 }
      beat({ k: 'sold', who: p.id, i: a.index, n: a.high })
      note('gavel', `${p.name} won ${places[a.index]} for ¤${a.high}.`, p.id)
      say(p, 'win')
    } else {
      beat({ k: 'sold', who: '', i: a.index, n: 0 })
      note('gavel', `Nobody took ${places[a.index]}.`)
    }
    if (queue.length) hammer(queue.shift()!)
  }
  function offer(p: Sailor, index: number, amount: number, swap: number) {
    const l = s.lots[index]
    if (!s.haggle || !l?.owner || l.owner === p.id || !Number.isInteger(amount)) return
    const given = Number.isInteger(swap) ? s.lots[swap] : undefined
    if (swap !== undefined && swap !== -1 && given?.owner !== p.id) return
    if (amount < (given ? 0 : price(index)) || amount > free(s, p)) return
    const until = ctx.now() + 18000
    s.haggle = false
    s.deal = {
      index,
      amount,
      buyer: p.id,
      seller: l.owner,
      swap: given ? swap : -1,
      to: l.owner,
      round: 1,
      until,
    }
    s.until = Math.max(s.until, until + 6000)
    sideAt = ctx.now() + 1500
    say(p, 'deal')
  }
  function settle(yes: boolean) {
    const d = s.deal!,
      buyer = find(d.buyer)!,
      seller = find(d.seller)!
    if (yes) {
      if (free(s, buyer) < d.amount || s.lots[d.index].owner !== seller.id) return
      if (d.swap >= 0 && s.lots[d.swap].owner !== buyer.id) return
      buyer.cash -= d.amount
      seller.cash += d.amount
      s.lots[d.index].owner = buyer.id
      if (d.swap >= 0) s.lots[d.swap].owner = seller.id
      if (d.amount) beat({ k: 'pay', from: buyer.id, to: seller.id, n: d.amount })
      const extra = d.swap >= 0 ? ` and ${places[d.swap]}` : ''
      note(
        'deal',
        `${buyer.name} got ${places[d.index]} from ${seller.name} for ¤${d.amount}${extra}.`,
        buyer.id,
      )
    } else note('deal', `No deal over ${places[d.index]}.`)
    s.deal = undefined
    brainAt = ctx.now() + 900
  }
  function counter(amount: number) {
    const d = s.deal!
    if (!Number.isInteger(amount) || amount < 0 || amount > 2000 || amount === d.amount || d.round >= 4)
      return
    if (d.to === d.buyer && amount > free(s, find(d.buyer)!)) return
    d.amount = amount
    d.round++
    d.to = d.to === d.seller ? d.buyer : d.seller
    d.until = ctx.now() + 18000
    s.until = Math.max(s.until, d.until + 6000)
    sideAt = ctx.now() + 1500
  }
  function think() {
    const p = captain(),
      m = mind(p),
      now = ctx.now()
    if (now - began > 6100 && s.action !== 'move') return next()
    if (s.action === 'move') {
      const n = chooseDie(s, p, m),
        cardsBefore = s.roll
      sail(n)
      brainAt =
        now + 650 + n * 260 + (p.pos % 8 === 0 && p.pos % 12 ? 1500 : 0) + (s.roll > cardsBefore ? 700 : 0)
      return
    }
    brainAt = now + 800
    if (s.action === 'buy' && wantsLot(s, p, m)) return buy()
    if (s.action === 'buy') return next()
    if (s.ferry && !p.done.includes('rides') && p.cash > 80 && p.pos === 4 && Math.random() < m.nerve) {
      ride()
      brainAt = now + 1700
      return
    }
    if (s.permit) {
      const i = chooseUpgrade(s, p, m)
      if (i >= 0) return improve(i)
    }
    if (p.loans && p.cash > 260) return repay(p)
    if (s.haggle && s.round > 2 && Math.random() < 0.35) {
      const o = chooseOffer(s, p)
      if (o) return offer(p, o.index, o.amount, -1)
    }
    next()
  }
  function repay(p: Sailor) {
    if (!p.loans || free(s, p) < loanCost) return
    p.loans--
    p.cash -= loanCost
    note('loan', `${p.name} repaid a loan.`, p.id)
  }
  // Bots answer offers and bid while someone else plays.
  function side() {
    const d = s.deal,
      a = s.auction
    if (d) {
      const p = find(d.to)!
      if (auto(p)) {
        const r = answer(s, d, p, mind(p))
        if (typeof r === 'number') counter(r)
        else settle(r)
        if (s.deal === d && d.to === p.id) settle(false)
        return true
      }
    }
    if (!a) return false
    const p = s.sailors[randomInt(s.sailors.length)]
    if (!auto(p) || a.leader === p.id) return false
    const limit = Math.min(p.cash - 15, value(s, p, a.index) * (0.8 + mind(p).nerve * 0.3)),
      bid = minBid(a) + (randomInt(3) ? 0 : 10)
    if (bid > limit) return false
    raise(p, bid)
    return true
  }
  for (const p of s.sailors) {
    assign(p)
    assign(p)
  }
  s.graph.push(s.sailors.map((p) => worth(s, p)))
  note('ship', 'Pick a ferry die to sail. Every lap pays ¤120.')
  start()
  return {
    join(player) {
      const p = find(player.id)
      if (p) p.away = false
      ctx.changed()
    },
    leave(id) {
      const p = find(id)
      if (!p || closed || p.away) return
      p.away = true
      if (humans().length < (s.sailors.some((q) => q.bot) ? 1 : 2)) return finish()
      note('ship', `${p.name} left. A steward keeps the books.`, id)
      brainAt = began = ctx.now() + 600
      ctx.changed()
    },
    action(id, raw) {
      if (closed || !raw || typeof raw !== 'object') return
      const a = raw as { type: string; n: number; amount: number; swap: number; call: string }
      const p = find(id)
      if (!p || auto(p) || typeof a.type !== 'string' || a.type === 'input') return
      if (a.type === 'emote') {
        if (!Number.isInteger(a.n) || !emotes[a.n] || ctx.now() - (lastEmote.get(id) ?? -9999) < 900) return
        lastEmote.set(id, ctx.now())
        return beat({ k: 'say', who: id, text: emotes[a.n] })
      }
      if (s.over) {
        if (a.type !== 'done' || s.over.ready.includes(id)) return
        s.over.ready.push(id)
        if (humans().every((q) => s.over!.ready.includes(q.id))) return finish()
        return ctx.changed()
      }
      const d = s.deal
      if (d && ['accept', 'reject', 'counter'].includes(a.type)) {
        if (d.to !== id || ctx.now() >= d.until) return
        if (a.type === 'counter') counter(a.amount)
        else settle(a.type === 'accept')
      } else if (a.type === 'raise') raise(p, a.amount)
      else if (a.type === 'call') {
        const locked = id === s.who && s.action === 'move'
        if ((a.call !== 'short' && a.call !== 'long') || p.call || locked || free(s, p) < stake) return
        p.call = a.call
      } else if (a.type === 'loan') {
        if (p.loans >= 2) return
        p.loans++
        p.cash += loanSize
        note('loan', `${p.name} borrowed ¤${loanSize}.`, id)
      } else if (a.type === 'repay') repay(p)
      else {
        if (id !== s.who) return
        if (a.type === 'cancel') s.deal = undefined
        else if (d) return
        else if (a.type === 'end' && s.action !== 'move') next()
        else if (a.type === 'sail' && s.action === 'move' && s.dice.includes(a.n)) sail(a.n)
        else if (a.type === 'buy') buy()
        else if (a.type === 'ferry') ride()
        else if (a.type === 'upgrade' && Number.isInteger(a.n)) improve(a.n)
        else if (a.type === 'bid' && Number.isInteger(a.n)) offer(p, a.n, a.amount, a.swap)
      }
      audit()
      ctx.changed()
    },
    tick() {
      if (closed) return
      const now = ctx.now()
      if (s.over) {
        if (now >= s.over.until) finish()
        return
      }
      let dirty = false
      if (s.auction && now >= s.auction.until) {
        sold()
        dirty = true
      }
      if (now >= sideAt) {
        sideAt = now + 650 + randomInt(500)
        dirty = side() || dirty
      }
      if (s.deal && now >= s.deal.until) {
        settle(false)
        dirty = true
      }
      if (!s.deal && auto(captain()) && now >= brainAt) {
        think()
        dirty = true
      } else if (now >= s.until) {
        s.deal = undefined
        // A card may grant a second throw, so sail until the turn settles.
        for (let n = 0; s.action === 'move' && n < 6; n++) sail(chooseDie(s, captain(), minds[0]))
        next()
        dirty = true
      }
      if (!dirty) return
      if (!s.over) audit()
      ctx.changed()
    },
    view: (id) => ({
      ...s,
      sailors: s.sailors.map((p) =>
        p.id === id || s.over ? p : { ...p, goals: [], call: p.call ? ('?' as const) : '' },
      ),
    }),
    scores,
    dispose() {
      closed = true
    },
  }
}
