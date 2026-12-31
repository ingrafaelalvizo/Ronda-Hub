import { expect, it } from 'vitest'
import type { GameContext, Score } from '../../packages/game-sdk'
import { awards, best, type Seat, type Table as Poker } from '../poker/rules'
import { bets, color, payout, spinTime, wheel, type Table as Roulette } from '../roulette/rules'
import { arc, pose, circle } from '../roulette/motion'
import { prize, travel, type Match as Plinko } from '../plinko/rules'
import poker from '../poker/server'
import roulette from '../roulette/server'
import plinko from '../plinko/server'

function match<T>(create: typeof poker, count = 1, mode = 'table') {
  let time = 1000
  const players = Array.from({ length: count }, (_, n) => ({
    id: 'p' + n,
    handle: 'p' + n,
    name: 'Seat ' + n,
    avatar: n,
  }))
  const scores: Score[][] = []
  const ctx: GameContext = {
    matchId: 'm',
    ownerId: 'p0',
    players: () => players,
    now: () => time,
    options: { mode },
    emit() {},
    changed() {},
    save() {},
    load() {},
    ownsAudio: () => false,
    hasAudio: () => false,
    finish: (s) => scores.push(s),
  }
  const game = create(ctx)
  const view = (i = 0) => structuredClone(game.view('p' + i)) as T
  const send = (a: object, i = 0) => game.action('p' + i, a)
  const wait = (ms: number) => {
    time += ms
    game.tick!(1 / 60)
  }
  return { game, view, send, wait, scores }
}
it('ranks all Hold’em categories, ace-low straights, kickers and best five of seven', () => {
  const hands = [
    [0, 15, 6, 10, 12],
    [0, 13, 2, 3, 6],
    [0, 13, 1, 14, 2],
    [0, 13, 26, 3, 8],
    [0, 1, 2, 3, 17],
    [2, 4, 6, 8, 0],
    [0, 13, 26, 3, 16],
    [0, 13, 26, 39, 8],
    [0, 9, 10, 11, 12],
  ]
  hands.forEach((hand, i) => expect(best(hand).category).toBe(i))
  expect(best([1, 2, 3, 4, 18]).score).toBeGreaterThan(best(hands[4]).score)
  expect(best([0, 13, 26, 3, 16, 29, 9]).score).toBe(best(hands[6]).score)
  expect(best([0, 13, 12, 4, 5]).score).toBeGreaterThan(best([0, 13, 11, 4, 5]).score)
})
it('settles unequal all-ins, folded chips and split pots with odd chips', () => {
  const seats = [
    { cards: [0, 13], committed: 20 },
    { cards: [12, 25], committed: 50 },
    { cards: [9, 22], committed: 100 },
    { cards: [11, 24], folded: true, committed: 50 },
  ] as Seat[]
  expect(awards(seats, 0, [1, 16, 31, 8, 10])).toEqual([80, 90, 50, 0])
  seats[2].folded = true
  for (const p of seats) p.committed = 1
  expect(awards(seats.slice(0, 3), 0, [0, 9, 10, 11, 12])).toEqual([1, 2, 0])
})
it('keeps pockets private and prevents out-of-turn moves, stale actions and invalid raises', () => {
  const { send, view, wait } = match<Poker>(poker, 2)
  const s = view()
  expect(s.actor).toBe(0)
  expect(s.players[1].cards).toEqual([-1, -1])
  expect(view(1).players[0].cards).toEqual([-1, -1])
  const a = { round: 1, turn: s.turn, type: 'raise', amount: 1000 }
  send(a, 1)
  for (const amount of [10, -10, 21, 39.5, NaN, 1001]) send({ ...a, amount })
  expect(view()).toEqual(s)
  send(a)
  send(a)
  expect(view().actor).toBe(1)
  send({ ...a, turn: s.turn + 1, type: 'call' }, 1)
  expect(view().phase).toBe('runout')
  for (let i = 0; i < 3; i++) wait(1001)
  const final = view()
  expect(final.phase).toBe('result')
  expect(new Set([...final.board, ...final.players.flatMap((p) => p.cards)]).size).toBe(9)
  expect(final.players.reduce((a, b) => a + b.bank, 0)).toBe(2000)
})
it('runs out a short all-in blind without asking for an uncontested call', () => {
  const { view, send, wait } = match<Poker>(poker, 2)
  const move = (type: string, amount?: number) => {
    const s = view()
    send({ type, amount, round: s.round, turn: s.turn }, s.actor)
  }
  move('raise', 995)
  move('raise', 1000)
  move('fold')
  expect(view().players[0].bank).toBe(5)
  for (let i = 0; i < 2; i++) send({ type: 'next', round: 1 }, i)
  expect(view().phase).toBe('runout')
  for (let i = 0; i < 3; i++) wait(1000)
  expect(view().players.reduce((n, p) => n + p.award, 0)).toBe(10)
  expect(view().players.reduce((n, p) => n + p.bank, 0)).toBe(2000)
})
it('runs every street and rotates the dealer beyond the old hand limit', () => {
  const { view, send, scores } = match<Poker>(poker, 3)
  for (let round = 1; round <= 20; round++) {
    expect(view().dealer).toBe((round - 1) % 3)
    for (let i = 0; i < 12; i++) {
      const s = view()
      expect(s.street).toBe(Math.floor(i / 3))
      send({ type: 'call', round, turn: s.turn }, s.actor)
    }
    expect(view().phase).toBe('result')
    for (let i = 0; i < 3; i++) send({ type: 'next', round }, i)
  }
  expect(scores).toHaveLength(0)
  expect(view().round).toBe(21)
  expect(view().players.reduce((n, p) => n + p.bank + p.committed, 0)).toBe(3000)
})
it('passes the button clockwise when the current dealer leaves', () => {
  const { game, send, view } = match<Poker>(poker, 4)
  for (let round = 1; round <= 2; round++) {
    for (let i = 0; i < 3; i++) {
      const s = view()
      send({ type: 'fold', round, turn: s.turn }, s.actor)
    }
    if (round === 2) game.leave('p1')
    for (let i = 0; i < 4; i++) send({ type: 'next', round }, i)
    const s = view()
    expect(s.players[s.dealer].id).toBe('p' + round)
  }
})
it('keeps playing solo against bots, including runouts and player folds', () => {
  const { view, wait, send, scores } = match<Poker>(poker)
  for (let i = 0; i < 1000 && view().round < 12; i++) {
    const s = view()
    if (s.phase === 'result') send({ type: 'next', round: s.round })
    else if (s.actor === 0) send({ type: s.round === 1 ? 'fold' : 'call', turn: s.turn, round: s.round })
    else wait(2000)
  }
  expect(view().round).toBe(12)
  expect(scores).toHaveLength(0)
  expect(view().players).toHaveLength(4)
})
it('waits for showdown and revives just the busted stack before posting the next blinds', () => {
  // A pair of aces against deuces on a dry board.
  const deck = () => [0, 13, 1, 14, 2, 17, 32, 9, 37].reverse()
  const { send, view, wait, scores } = match<Poker>((ctx) => poker(ctx, deck), 2)
  send({ round: 1, turn: view().turn, type: 'raise', amount: 1000 })
  send({ round: 1, turn: view().turn, type: 'call' }, 1)
  expect(view().players.map((p) => p.bank)).toEqual([0, 0])
  for (let i = 0; i < 3; i++) wait(1000)
  expect(view().players.map((p) => p.bank)).toEqual([2000, 0])
  wait(11999)
  expect(view().round).toBe(1)
  wait(1)
  expect(view().round).toBe(2)
  expect(view().players.map((p) => p.bank)).toEqual([1980, 990])
  expect(view(1).players[1].cards).toHaveLength(2)
  expect(view().players[0].wins).toBe(1)
  send({ round: 1, type: 'next' }, 1)
  expect(view().players[1].bank).toBe(990)
  expect(scores).toHaveLength(0)
})
const friend = { id: 'p1', name: 'Guest', handle: 'guest', avatar: 1 }
it('brings bots back for the last human and seats a new friend only between poker hands', () => {
  const { game, send, view, wait, scores } = match<Poker>(poker, 2)
  game.leave('p0')
  expect(view(1).phase).toBe('result')
  send({ round: 1, type: 'next' }, 1)
  expect(view(1).players.filter((p) => p.bot)).toHaveLength(3)
  expect(view(1).players[0].bank + view(1).players[0].committed).toBe(1010)
  const late = { ...friend, id: 'p2' }
  game.join(late)
  game.join(late)
  expect(view(2).players).toHaveLength(5)
  expect(view(2).players.at(-1)?.cards).toHaveLength(0)
  expect(view(2).players[0].cards).toEqual([-1, -1])
  for (let n = 0; n < 60 && view(1).phase !== 'result'; n++) wait(31000)
  send({ round: 2, type: 'next' }, 1)
  expect(view(2).round).toBe(3)
  expect(view(2).players.map((p) => p.id)).toEqual(['p1', 'p2'])
  expect(view(2).players[1].cards).toHaveLength(2)
  expect(scores).toHaveLength(0)
})
it('uses a single zero, standard payouts and matching rotor / ball coordinates on every pocket', () => {
  expect(new Set(wheel).size).toBe(37)
  expect(color(0)).toBe('green')
  expect(color(32)).toBe('red')
  expect(color(29)).toBe('black')
  for (const [key, bet] of bets) {
    const total = wheel.reduce((n, x) => n + payout([{ key, value: 10 }], x), 0)
    expect(total).toBe(360)
    if (key !== 'n0') expect(bet.covers).not.toContain(0)
  }
  wheel.forEach((n, i) => {
    for (const previous of [-1, 0, 27]) {
      const end = pose(previous, n, 1, 1)
      expect((end.ball - end.rotor - i * arc) % circle).toBeCloseTo(0)
      expect(end.radius).toBeCloseTo(0.593)
    }
  })
})
it('locks shared bets, rejects spoofed chips and pays exactly once, then repeats the stake', () => {
  const { view, wait, send } = match<Roulette>(roulette, 2)
  const red = { round: 1, type: 'place', key: 'red', value: 250 }
  send({ ...red, value: -50 })
  send({ ...red, key: 'invalid' })
  expect(view().players[0].chips).toHaveLength(0)
  for (let i = 0; i < 5; i++) send(red)
  expect(view().players[0].chips).toHaveLength(4)
  send({ round: 1, type: 'undo' })
  send({ round: 1, type: 'spin' })
  send({ round: 1, type: 'clear' })
  expect(view().phase).toBe('bet')
  send(red, 1)
  send({ round: 1, type: 'spin' }, 1)
  expect(view().phase).toBe('spin')
  expect(view().players[0].bank).toBe(250)
  wait(spinTime)
  const s = view()
  expect(s.players[0].bank).toBe(color(s.result) === 'red' ? 1750 : 250)
  wait(100)
  expect(view()).toEqual(s)
  wait(10000)
  send({ round: 2, type: 'repeat' }, 1)
  expect(view().players[1].chips).toEqual([{ key: 'red', value: 250 }])
})
it('refills losing roulette players only on the next spin and keeps recent history bounded', () => {
  const { view, send, wait, scores } = match<Roulette>(roulette, 2)
  for (let round = 1; round <= 15; round++) {
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 4; j++) send({ round, type: 'place', key: 'n' + i, value: 250 }, i)
      send({ round, type: 'spin' }, i)
    }
    wait(spinTime)
    const settled = view()
    expect(settled.phase).toBe('result')
    if (round === 1) expect(settled.players.some((p) => !p.bank)).toBe(true)
    wait(10000)
    expect(view().round).toBe(round + 1)
    expect(view().players.map((p) => p.bank)).toEqual(settled.players.map((p) => p.bank || 1000))
  }
  expect(view().history).toHaveLength(6)
  expect(scores).toHaveLength(0)
})
it('allows friends to join roulette during a spin without affecting its timer or payout', () => {
  const { game, view, send, wait } = match<Roulette>(roulette)
  send({ round: 1, type: 'place', key: 'red', value: 50 })
  send({ round: 1, type: 'spin' })
  const end = view().until
  game.join(friend)
  expect(view().until).toBe(end)
  wait(spinTime)
  expect(view().players[1].bank).toBe(1000)
  send({ round: 1, type: 'next' }, 1)
  game.leave('p0')
  expect(view().players.map((p) => p.id)).toEqual(['p1'])
  expect(view().until).toBe(0)
  send({ round: 2, type: 'place', key: 'black', value: 50 }, 1)
  send({ round: 2, type: 'spin' }, 1)
  expect(view().phase).toBe('spin')
})
it('follows each Plinko path to its bin, rejects overspending and settles every launch once', () => {
  const { view, send, wait, scores } = match<Plinko>(plinko)
  const drop = { type: 'drop', lane: 0, stake: 50, count: 5, wild: true, sent: 0 }
  for (const data of [{ lane: 3 }, { stake: -10 }, { count: 100 }, { stake: 250 }, { wild: 0 }, { sent: 1 }])
    send({ ...drop, ...data })
  expect(view().players[0].sent).toBe(0)
  send(drop)
  send(drop)
  send({ ...drop, sent: 5, count: 1, wild: false })
  const p = view().players[0]
  expect(p.bank).toBe(750)
  for (const d of p.active) {
    expect(d.path[0]).toBe(0)
    d.path.slice(1).forEach((n, i) => expect([0, 1]).toContain(n - d.path[i]))
    expect(d.slot).toBe(d.path.at(-1))
  }
  wait(travel - 1)
  expect(view().players[0].bank).toBe(750)
  wait(2000)
  expect(view().players[0].bank).toBe(750 + p.active.reduce((n, b) => n + prize(b), 0))
  send({ ...drop, count: 3, sent: 5 })
  wait(4000)
  send({ ...drop, count: 1, sent: 8 })
  expect(view().players[0].sent).toBe(9)
  expect(scores).toHaveLength(0)
})
it('allows ongoing multiplayer drops with no overall timer or ball limit', () => {
  const { game, view, send, wait, scores } = match<Plinko>(plinko)
  game.join(friend)
  const drop = { type: 'drop', lane: 1, stake: 10, count: 5, wild: false }
  for (let sent = 0; sent < 50; sent += 10) {
    send({ ...drop, sent }, 1)
    send({ ...drop, sent: sent + 5 }, 1)
    send({ ...drop, sent: sent + 10 }, 1)
    expect(view().players[1].active).toHaveLength(10)
    wait(900000)
  }
  expect(view().players[1].sent).toBe(50)
  expect(view().players[1].recent).toHaveLength(6)
  game.leave('p0')
  expect(view().players).toHaveLength(1)
  expect(scores).toHaveLength(0)
})
it('refills Plinko only after every outstanding ball pays', () => {
  const { game, view, send, wait } = match<Plinko>(plinko)
  const p = (game.view('p0') as Plinko).players[0]
  p.bank = 30
  send({ type: 'drop', lane: 1, stake: 10, count: 3, wild: true, sent: 0 })
  for (const b of p.active) b.slot = 6
  wait(travel)
  expect(view().players[0].bank).toBe(1)
  wait(400)
  expect(view().players[0].bank).toBe(1000)
  expect(view().players[0].recent).toHaveLength(3)
  expect(view().players[0].refilled).toBe(true)
  send({ type: 'drop', lane: 1, stake: 10, count: 1, wild: true, sent: 3 })
  expect(view().players[0].refilled).toBe(false)
})
