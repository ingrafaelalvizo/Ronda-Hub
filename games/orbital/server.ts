import { randomInt } from 'node:crypto'
import type { GameContext, GameServer } from '../../packages/game-sdk'
import { bot, paths, cargo, payable, plan, pathName, type Table, type Deal, type Fleet } from './model'
export default function orbital(ctx: GameContext): GameServer {
  const players = ctx.players().map((p) => ({ id: p.id, name: p.name }))
  if (ctx.options.mode === 'practice') players.push({ id: bot, name: 'Capitana Cobre' })
  const fleets: Fleet[] = players.map(({ id, name }) => ({ id, name, paths: [], score: 0, count: 6 }))
  const active = new Set(fleets.map((p) => p.id))
  const hands = new Map(fleets.map((p) => [p.id, [0, 1, 2, 3, randomInt(4), randomInt(4)]]))
  const goals = new Map(
    fleets.map((p) => {
      const i = randomInt(8)
      return [p.id, [i, (i + 1) % 8]]
    }),
  )
  const rounds = Number(ctx.options.rounds)
  let serial = 0,
    deadline = ctx.now() + 35000,
    offer: Deal | undefined,
    traded = false,
    final = false,
    finished = false,
    num = 0,
    aiAt = 0
  const log: string[] = []
  const current = () => fleets[serial % fleets.length]
  const note = (value: string) => {
    log.unshift(value)
    log.length = Math.min(3, log.length)
    ctx.changed()
  }
  const scores = () =>
    fleets
      .filter((f) => f.id !== bot)
      .map((f) => ({
        id: f.id,
        points: f.score,
        detail:
          f.paths.length +
          ' rutas · ' +
          (f.score === Math.max(...fleets.map((x) => x.score)) ? 'Primer lugar' : 'En órbita'),
      }))
  const finish = () => {
    if (!finished) {
      finished = true
      ctx.finish(scores())
    }
  }
  function next() {
    offer = undefined
    traded = false
    do {
      serial++
    } while (serial < rounds * fleets.length && !active.has(current().id))
    final = serial >= rounds * fleets.length || ![...active].some((id) => id !== bot)
    deadline = ctx.now() + (final ? 12500 : 35000)
    aiAt = ctx.now() + 1700
    ctx.changed()
  }
  function exchange(yes: boolean) {
    if (!offer) return
    const { from, to, give, want } = offer
    const a = hands.get(from)!,
      b = hands.get(to)!
    if (yes && a.includes(give) && b.includes(want)) {
      a[a.indexOf(give)] = want
      b[b.indexOf(want)] = give
      note('Intercambio completado.')
    } else note('La oferta se cerró sin intercambio.')
    offer = undefined
    traded = true
  }
  function pass() {
    const actor = current(),
      cards = hands.get(actor.id)!
    if (cards.length >= 9) cards.splice(0, 2)
    cards.push(randomInt(4), randomInt(4))
    actor.count = cards.length
    note(actor.name + ' tomó dos cartas.')
    next()
  }
  function route(i: number, chosen: number[]) {
    const actor = current(),
      cards = hands.get(actor.id)!
    if (
      !Number.isInteger(i) ||
      !paths[i] ||
      actor.paths.includes(i) ||
      chosen.length !== 2 ||
      chosen[0] === chosen[1] ||
      chosen.some((j) => !Number.isInteger(j) || !cargo[cards[j]]) ||
      !payable(
        chosen.map((j) => cards[j]),
        i,
      )
    )
      return
    const reward = plan(actor.paths, i, goals.get(actor.id)!)
    actor.score += reward.points
    actor.paths.push(i)
    for (const k of chosen) cards[k] = randomInt(4)
    note(actor.name + ' · ' + pathName(i) + '  +' + reward.points)
    next()
  }
  function ai() {
    const actor = current(),
      cards = hands.get(bot)!
    const choices = paths
      .map((_, i) => i)
      .filter((i) => !actor.paths.includes(i) && payable(cards, i))
      .sort(
        (a, b) => plan(actor.paths, b, goals.get(bot)!).points - plan(actor.paths, a, goals.get(bot)!).points,
      )
    if (!choices.length) {
      pass()
      return
    }
    for (let a = 0; a < cards.length; a++)
      for (let b = a + 1; b < cards.length; b++) {
        if (payable([cards[a], cards[b]], choices[0])) {
          route(choices[0], [a, b])
          return
        }
      }
  }
  function view(me: string): Table {
    return {
      me,
      fleets: fleets.filter((f) => active.has(f.id)),
      turn: current().id,
      round: Math.min(rounds, Math.floor(serial / fleets.length) + 1),
      total: rounds,
      serial,
      until: deadline,
      hand: hands.get(me) ?? [],
      goal: goals.get(me) ?? [],
      offer: offer && (offer.from === me || offer.to === me) ? offer : undefined,
      negotiating: !!offer,
      traded,
      log,
      final,
    }
  }
  return {
    join() {
      ctx.changed()
    },
    leave(id) {
      active.delete(id)
      if (offer?.to === id) exchange(false)
      if (id === current().id && !final) next()
      ctx.changed()
    },
    view,
    action(id, raw) {
      if (!active.has(id) || !raw || typeof raw !== 'object' || finished) return
      const a = raw as Record<string, unknown>
      if (final) {
        if (a.type === 'done') finish()
        return
      }
      if (a.serial !== serial || ctx.now() >= deadline) return
      if (
        offer &&
        a.offer === offer.id &&
        a.type === 'reply' &&
        (offer.to === id || (offer.from === id && a.accept === false))
      ) {
        exchange(offer.to === id && a.accept === true)
        return
      }
      if (id !== current().id || offer) return
      if (a.type === 'pass') pass()
      if (a.type === 'route' && Array.isArray(a.cards)) route(a.index as number, a.cards)
      if (
        a.type === 'trade' &&
        !traded &&
        typeof a.to === 'string' &&
        active.has(a.to) &&
        a.to !== id &&
        typeof a.give === 'number' &&
        hands.get(id)?.includes(a.give) &&
        typeof a.want === 'number' &&
        Number.isInteger(a.want) &&
        cargo[a.want] &&
        a.give !== a.want
      ) {
        offer = { id: ++num, from: id, to: a.to, give: a.give, want: a.want }
        aiAt = ctx.now() + 950
        ctx.changed()
      }
    },
    tick() {
      const now = ctx.now()
      if (final) {
        if (now >= deadline) finish()
        return
      }
      if (now >= deadline) {
        pass()
        return
      }
      if (now >= aiAt && offer?.to === bot) exchange(true)
      if (now >= aiAt && current().id === bot) ai()
    },
    scores,
    dispose() {
      active.clear()
      hands.clear()
      goals.clear()
    },
  }
}
