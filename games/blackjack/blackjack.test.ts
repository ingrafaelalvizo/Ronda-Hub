import { describe, expect, it } from 'vitest'
import type { GameContext, Player, Score } from '../../packages/game-sdk'
import { blackjack } from '../../apps/web/goals/blackjack'
import { getGame } from '../../packages/contracts/catalog'
import { modules } from '../../apps/server/registry'
import { createTable } from './server'
import { type View, moves, value } from './rules'

function table(cards: number[], count = 1, bots = false) {
  const guests: Player[] = Array.from({ length: count }, (_, i) => ({
    id: 'p' + i,
    avatar: i,
    handle: 'p' + i,
    name: 'Friend ' + i,
  }))
  const options = { mode: bots ? 'house' : count === 1 ? 'practice' : 'table' }
  let time = 500
  const scores: Score[][] = []
  const ctx: GameContext = {
    options,
    players: () => guests,
    now: () => time,
    matchId: 'test-table',
    ownerId: 'p0',
    changed: () => {},
    emit: () => {},
    finish: (s) => scores.push(s),
    load: () => {},
    save: () => {},
    ownsAudio: () => false,
    hasAudio: () => false,
  }
  const api = createTable(ctx, () => [...cards, ...Array.from({ length: 100 }, () => 9)])
  const view = () => structuredClone(api.view('p0')) as View
  const me = () => view().players[0]
  const send = (type: string, i = 0, amount?: unknown) =>
    api.action('p' + i, { type, round: view().round, turn: view().turn, amount })
  const bet = (amount: unknown = 100, i = 0) => send('bet', i, amount)
  const advance = (ms = 30000) => {
    time += ms
    api.tick!(1 / 60)
  }
  const deal = (amount = 100) => {
    for (let i = 0; i < count; i++) bet(amount, i)
    advance(1100)
  }
  const settle = () => {
    for (let n = 0; n < 50 && ['deal', 'play', 'dealer'].includes(view().phase); n++) {
      const s = view()
      if (s.phase === 'play' && s.who.startsWith('p')) send('stand', Number(s.who.slice(1)))
      else advance(1500)
    }
    expect(view().phase).toBe('result')
  }
  const goal = (state: View | null = view()) => blackjack({ state, id: 'p0', options, now: time })
  return { view, send, bet, me, api, advance, deal, settle, goal, scores, guests }
}

describe('Blackjack', () => {
  it('registers open-ended solo, friends and two-bot tables', () => {
    const g = getGame('blackjack')!
    expect(g.spectator).toBe(true)
    expect(modules.has(g.id)).toBe(true)
    expect(g.limits(g.defaults)).toEqual([1, 6])
    expect(g.limits({ mode: 'house' })).toEqual([1, 4])
    expect(g.limits({ mode: 'practice' })).toEqual([1, 1])
    expect(g.validate({ ...g.defaults, rounds: '0' })).toBe(false)
  })
  it('counts multiple aces as one whenever an eleven would bust', () => {
    expect(value([0, 13, 26, 4])).toEqual({ total: 18, soft: true })
    expect(value([0, 13, 26, 4, 9])).toEqual({ total: 18, soft: false })
    expect(value([10, 11, 12]).total).toBe(30)
  })
  it('rejects invalid, stale, duplicate or unaffordable bets from any sender', () => {
    const x = table([4, 3, 6, 6, 7, 8], 2)
    for (const bad of [0, -10, 5, 400.5, 505, 510, Infinity, NaN, {}, '20', true]) x.bet(bad)
    x.api.action('stranger', { type: 'bet', amount: 100, round: 1 })
    x.api.action('p0', { type: 'bet', amount: 50, round: 0 })
    expect(x.me().bet).toBe(0)
    x.bet(20)
    x.bet(100)
    expect(x.me().bet).toBe(20)
    expect(x.me().bank).toBe(1000)
    x.bet(10, 1)
    expect(x.me().bank).toBe(980)
    x.send('hit')
    expect(x.me().hands[0].cards).toHaveLength(2)
  })
  it('conceals the hole card and shoe on every client and ignores the wrong player and stale double clicks', () => {
    const x = table([2, 3, 5, 4, 7, 42, 1, 9], 2)
    x.deal()
    for (const id of ['p0', 'p1', 'outsider']) {
      const v = x.api.view(id) as View
      expect(v.dealer).toEqual([5])
      expect(JSON.stringify(v)).not.toContain('42')
      expect(v).not.toHaveProperty('shoe')
    }
    x.send('hit', 1)
    expect(x.view().players[1].hands[0].cards).toHaveLength(2)
    const old = x.view().turn
    x.send('hit')
    x.api.action('p0', { type: 'hit', round: 1, turn: old })
    x.send('double')
    expect(x.me().hands[0].cards).toEqual([2, 4, 1])
    expect(x.me().bank).toBe(900)
    x.send('stand')
    expect(x.view().who).toBe('p1')
    x.send('stand', 1)
    expect(x.view().dealer).toEqual([5, 42])
  })
  it('waits for the solo player, auto-bets the multiplayer minimum, auto-stands and waits for all ready players', () => {
    const solo = table([4, 5, 2, 3])
    solo.advance(900000)
    expect(solo.view().phase).toBe('bet')
    solo.deal()
    solo.advance(900000)
    expect(solo.view().phase).toBe('play')
    solo.settle()
    solo.advance(900000)
    expect(solo.view().phase).toBe('result')
    const x = table([4, 5, 10, 7, 8, 7], 2)
    x.bet(40, 1)
    x.advance(29999)
    expect(x.goal().urgent).toContain('auto-bet')
    x.advance(1)
    expect(x.me().bet).toBe(10)
    x.advance(1100)
    x.advance(24999)
    expect(x.goal().urgent).toContain('Auto-stand')
    expect(x.view().who).toBe('p0')
    x.advance(1)
    expect(x.view().who).toBe('p1')
    x.settle()
    x.send('next')
    expect(x.view().round).toBe(1)
    x.send('next', 1)
    expect(x.view().round).toBe(2)
    expect(x.me().hands).toHaveLength(0)
  })
  it.each([
    [[0, 9, 12, 9], 'Blackjack', 150],
    [[0, 0, 12, 12], 'Push', 0],
    [[9, 0, 9, 12], 'Lost', -100],
    [[11, 0, 7, 5], 'Won', 100],
    [[10, 9, 8, 8], 'Push', 0],
    [[5, 10, 9, 5, 7], 'Won', 100],
  ] as const)(
    'settles %j as %s with the correct stake return',
    (cards: readonly number[], result: string, net: number) => {
      const x = table([...cards])
      x.deal()
      if (cards[0] === 0 || (cards[1] === 0 && cards[3] === 12)) expect(x.view().phase).toBe('dealer')
      x.settle()
      expect(x.me().hands[0].result).toBe(result)
      expect(x.me().bank).toBe(1000 + net)
      if (cards[1] === 0 && cards[3] === 5) expect(x.view().dealer).toHaveLength(2)
    },
  )
  it('loses the wager when bust, with no extra charge or unnecessary dealer draws', () => {
    const x = table([10, 3, 7, 6, 11])
    x.deal()
    x.send('hit')
    x.settle()
    expect(x.me().bank).toBe(900)
    expect(x.me().hands[0].result).toBe('Bust')
    expect(x.view().dealer).toHaveLength(2)
  })
  it('doubles for one card and pays even money on a three-card 21', () => {
    const x = table([4, 9, 5, 9, 11])
    x.deal(500)
    x.send('double')
    expect(x.view().phase).toBe('dealer')
    expect(x.me().bank).toBe(0)
    x.settle()
    expect(x.me().bank).toBe(2000)
    expect(x.goal().medals.map((m) => m[2])).toEqual([true, false, true])
  })
  it('plays both split hands independently and checks funds before a second double', () => {
    const x = table([7, 9, 20, 6, 2, 2, 9, 10])
    x.deal(300)
    x.send('split')
    expect(x.me().bank).toBe(400)
    expect(x.me().hands.map((h) => h.cards)).toEqual([
      [7, 2],
      [20, 2],
    ])
    x.send('double')
    expect(x.view().hand).toBe(1)
    expect(x.me().bank).toBe(100)
    expect(moves(x.me(), 1)).toEqual(['hit', 'stand'])
    x.send('double')
    expect(x.me().hands[1].cards).toHaveLength(2)
    x.settle()
    expect(x.me().bank).toBe(1300)
    expect(x.me().net).toBe(300)
  })
  it('ends split aces after one card each and never pays the natural bonus', () => {
    const x = table([0, 9, 13, 8, 12, 9])
    x.deal()
    x.send('split')
    expect(x.view().phase).toBe('dealer')
    x.settle()
    expect(x.me().bank).toBe(1200)
    expect(x.me().wins).toBe(2)
    expect(x.me().naturals).toBe(0)
  })
  it('rejects split attempts with mismatched ranks and re-splitting', () => {
    const x = table([11, 9, 12, 8])
    x.deal()
    x.send('split')
    expect(x.me().hands).toHaveLength(1)
    const y = table([6, 9, 19, 8, 6, 6])
    y.deal()
    y.send('split')
    y.send('split')
    expect(y.me().bank).toBe(800)
    expect(y.me().hands).toHaveLength(2)
  })
  it('refills a busted solo player only at the next deal without changing net winnings', () => {
    const x = table([5, 9, 3, 8, 1])
    x.deal(500)
    x.send('double')
    x.settle()
    expect(x.me().bank).toBe(0)
    expect(x.goal().next).toContain('$1,000')
    x.send('next')
    x.send('next')
    x.advance()
    expect(x.scores).toHaveLength(0)
    expect(x.view().round).toBe(2)
    expect(x.me().bank).toBe(1000)
    expect(x.me().totalNet).toBe(-1000)
    x.deal(100)
    expect(x.me().bank).toBe(900)
  })
  it('keeps dealing to two independent bots beyond the former limit', () => {
    const x = table([5, 7, 1, 6, 10, 20, 4, 10, 8, 9], 1, true)
    for (let round = 1; round <= 20; round++) {
      x.deal()
      expect(x.view().round).toBe(round)
      x.settle()
      expect(x.view().players).toHaveLength(3)
      expect(x.view().players.every((p) => p.hands.length && p.hands.every((h) => h.result))).toBe(true)
      x.send('next')
    }
    expect(x.scores).toHaveLength(0)
    expect(x.api.scores!().map((q) => q.id)).toEqual(['p0'])
  })
  it('moves on when the active player leaves, with no extra seats or chips on rejoin', () => {
    const x = table([3, 4, 5, 6, 7, 8], 2)
    x.deal()
    x.api.leave('p0')
    expect(x.view().who).toBe('p1')
    x.api.join(x.guests[0])
    expect(x.view().players).toHaveLength(2)
    expect(x.me().bank).toBe(900)
    x.send('stand', 1)
    expect(x.view().phase).toBe('dealer')
    x.settle()
    expect(x.me().hands[0].result).toBeDefined()
  })
  it('never stalls a six-player room when every guest stops responding', () => {
    const x = table(Array(14).fill(9), 6)
    for (let n = 0; n < 50; n++) x.advance(31000)
    expect(x.view().round).toBeGreaterThan(3)
    expect(x.scores).toHaveLength(0)
    expect(x.view().players).toHaveLength(6)
    expect(x.view().players.every((p) => p.bank + (x.view().phase === 'result' ? 0 : p.bet) === 1000)).toBe(
      true,
    )
  })
  it('uses only the public up card for hints and recommends keeping a pair of tens', () => {
    const a = table([9, 6, 9, 10])
    const b = table([9, 6, 9, 3])
    a.deal()
    b.deal()
    expect(a.goal().next).toBe(b.goal().next)
    expect(a.goal().next).toMatch(/Stand/)
  })
  it('returns a busted guest to the very next deal without changing the other stack', () => {
    const x = table([2, 8, 9, 3, 9, 7, 1], 2)
    x.bet(500)
    x.bet(20, 1)
    x.advance(1200)
    x.send('double')
    x.settle()
    expect(x.me().bank).toBe(0)
    const other = x.view().players[1].bank
    x.send('next')
    x.send('next', 1)
    expect(x.view().players.map((p) => p.bank)).toEqual([1000, other])
    x.bet(10)
    expect(x.me().bet).toBe(10)
    x.bet(10, 1)
    expect(x.view().phase).toBe('deal')
    expect(x.me().hands).toHaveLength(1)
  })
  it('seats a new friend next deal and restores solo timing after they leave', () => {
    const x = table([3, 4, 5, 6, 7, 8], 2)
    x.api.leave('p1')
    x.bet()
    x.advance(1100)
    expect(x.view().until).toBe(0)
    x.api.join(x.guests[1])
    expect(x.view().until).toBeGreaterThan(0)
    expect(x.view().players[1].hands).toEqual([])
    x.settle()
    x.send('next')
    x.deal()
    expect(x.view().players[1].hands).toHaveLength(1)
    x.api.leave('p1')
    expect(x.view().multiplayer).toBe(false)
    expect(x.view().until).toBe(0)
  })
  it('provides a pregame guide and unlocks natural only once the dealer has lost', () => {
    const x = table([0, 5, 9, 10])
    expect(x.goal(null).medals.every((m) => !m[2])).toBe(true)
    expect(x.goal(null).win).toContain('$1,000')
    x.deal()
    expect(x.goal().medals.every((m) => !m[2])).toBe(true)
    x.settle()
    expect(x.goal().medals.map((m) => m[2])).toEqual([true, true, false])
  })
})
