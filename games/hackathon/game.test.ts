import { expect, test, vi } from 'vitest'
import type { GameContext } from '../../packages/game-sdk'
import { Bot, skills } from './bots'
import { Game } from './game'
import manifest from './manifest'
import { solve } from './puzzles'
import start from './server'
import { intruder, leaves, rules, suggest, todo, type Fx } from './shared'

function table(n = 2, emit?: (fx: Fx, side?: number) => void) {
  const g = new Game(42, emit)
  for (let i = 0; i < n; i++) g.add('p' + i, 'Player ' + i, i, false)
  for (let i = 0; i < n; i++) g.act(i, { type: 'ready', on: true })
  while (g.phase !== 'play') g.tick(50)
  return g
}
const total = (g: Game) => g.sides.reduce((n, s) => n + s.files, 0)
function answer(g: Game, who: number) {
  const s = g.sides[who]
  while (g.t < s.crack!.puzzle.started + 3000) g.tick(20)
  const p = s.crack!.puzzle,
    right = solve(p, g.t - p.started)
  if (right.elapsed !== undefined) {
    while (g.t < p.started + right.elapsed) g.tick(5)
    right.elapsed = g.t - p.started
  }
  g.act(who, { type: 'answer', ...right })
}
function open(g: Game, who: number, side: number, node: number) {
  g.act(who, { type: 'crack', side, node })
  expect(g.sides[who].crack).toBeTruthy()
  while (g.sides[who].crack) answer(g, who)
  while (g.sides[who].stun) g.tick(50)
}
// Default posts: firewall on 3 and 7, trap on 5, decoy on 8.
const plain = 4

test('there is one mode and two simple settings', () => {
  expect(manifest.settings.map((s) => s.key)).toEqual(['chairs', 'bots'])
  expect(manifest.min).toBe(1)
  expect(manifest.validate(manifest.defaults)).toBe(true)
})
test('setup starts complete, moves files through the hand and swaps defences', () => {
  const g = new Game(1)
  g.add('a', 'A', 0, false)
  g.add('b', 'B', 1, false)
  const s = g.sides[0]
  expect(s.files).toBe(rules.files)
  expect(s.pool).toBe(0)
  g.act(0, { type: 'files', node: 3, by: -1 })
  g.act(0, { type: 'ready', on: true })
  expect(s.ready).toBe(false)
  expect(todo(g.view(0)).text).toContain('Hide 1 more file')
  g.act(0, { type: 'files', node: 6, by: 1 })
  expect(s.files).toBe(rules.files)
  g.act(0, { type: 'post', guard: 0, node: 5 })
  expect(s.posts).toEqual([5, 7, 3, 8])
  expect(s.nodes[5].guard).toBe('firewall')
  expect(s.nodes[3].guard).toBe('trap')
  g.act(0, { type: 'files', node: 3, by: -1 })
  for (let i = 0; i < 1000; i++) g.tick(60) // the clock starts the match and stores leftovers
  expect(g.phase).toBe('play')
  expect(s.pool).toBe(0)
  expect(total(g)).toBe(16)
})
test('only a machine next to one you control can be opened', () => {
  const g = table()
  for (const node of [1, 2, 3, 8]) {
    g.act(0, { type: 'crack', side: 1, node })
    expect(g.sides[0].crack).toBeNull()
  }
  g.act(0, { type: 'steal', side: 1, node: plain })
  expect(g.sides[0].steal).toBeNull()
  open(g, 0, 1, 0)
  g.act(0, { type: 'crack', side: 1, node: plain })
  expect(g.sides[0].crack).toBeNull()
  open(g, 0, 1, 1)
  open(g, 0, 1, plain)
  expect(g.sides[1].nodes[plain].known).toEqual([0])
  g.act(0, { type: 'crack', side: 0, node: 0 })
  expect(g.sides[0].crack).toBeNull()
})
test('a rival view hides files, traps and decoys until the machine is open', () => {
  const g = table()
  const blank = g.view(0).sides[1]
  expect(blank.nodes[0]).toEqual({ seen: true, open: false, guard: undefined })
  for (const n of blank.nodes.slice(1)) expect(n).toEqual({ seen: false, open: false })
  open(g, 0, 1, 0)
  open(g, 0, 1, 1)
  const near = g.view(0).sides[1]
  expect(near.nodes[3]).toEqual({ seen: true, open: false, guard: 'firewall' })
  expect(near.nodes[5]).toEqual({ seen: true, open: false, guard: undefined })
  expect(near.nodes[7]).toEqual({ seen: false, open: false })
  const text = JSON.stringify(g.view(0).sides[1])
  expect(text).not.toMatch(/trap|decoy|fake/)
  expect(JSON.stringify(g.view(-1))).not.toMatch(/"files":\d+,"guard"|trap|decoy/)
  open(g, 0, 1, plain)
  expect(g.view(0).sides[1].nodes[plain].files).toBe(g.sides[1].nodes[plain].files)
})
test('stealing moves one file at a time, into the machine the thief chose', () => {
  const log: [Fx, number | undefined][] = []
  const g = table(3, (fx, side) => log.push([fx, side]))
  open(g, 0, 1, 0)
  open(g, 0, 1, 1)
  open(g, 0, 1, plain)
  g.act(0, { type: 'drop', node: 6 })
  const before = g.sides[0].nodes[6].files
  g.act(0, { type: 'steal', side: 1, node: plain })
  for (let t = 0; t < rules.steal - 100; t += 50) g.tick(50)
  expect(g.sides[0].files).toBe(8)
  g.tick(100)
  expect(g.sides[0].nodes[6].files).toBe(before + 1)
  expect([g.sides[0].files, g.sides[1].files, total(g)]).toEqual([9, 7, 24])
  // A bystander hears about it without learning which machine was involved.
  const seen = log.filter(([fx, side]) => fx.type === 'file' && side === 2)
  expect(seen).toEqual([[{ type: 'file', from: 1, to: 0, node: -1, drop: -1 }, 2]])
  expect(log.find(([fx, side]) => fx.type === 'file' && side === 1)![0]).toMatchObject({ drop: -1 })
})
test('tapping Pull helps, within a limit', () => {
  const g = table()
  for (const n of [0, 1, plain]) open(g, 0, 1, n)
  g.act(0, { type: 'steal', side: 1, node: plain })
  for (let i = 0; i < 500; i++) g.act(0, { type: 'pull' })
  expect(g.sides[0].steal!.pulled).toBe(rules.pull)
  for (let i = 0; i < 25; i++) (g.tick(90), g.act(0, { type: 'pull' }))
  expect(g.sides[0].steal!.pulled).toBeLessThanOrEqual(rules.pullMost + rules.pull)
})
test('three whacks interrupt the theft, change the password and start a recharge', () => {
  const g = table()
  for (const n of [0, 1, plain]) open(g, 0, 1, n)
  g.act(0, { type: 'steal', side: 1, node: plain })
  g.tick(2000)
  const v = g.view(1)
  expect(intruder(v)).toMatchObject({ who: 0, node: plain, doing: 'steal' })
  expect(todo(v)).toMatchObject({ tone: 'bad' })
  g.act(1, { type: 'kick', node: plain })
  const paws = g.sides[1].kick!.paws
  g.act(1, { type: 'whack', cell: paws[1] })
  expect(g.sides[1].kick!.hits).toBe(0)
  for (const cell of paws) g.act(1, { type: 'whack', cell })
  expect(g.sides[0].steal).toBeNull()
  expect(g.sides[0].stun?.kind).toBe('kick')
  expect(g.sides[1].nodes[plain].known).toEqual([])
  expect(g.sides[1].nodes[1].known).toEqual([0]) // the way in stays open
  expect(total(g)).toBe(16)
  while (g.sides[0].stun) g.tick(50)
  open(g, 0, 1, plain)
  g.sides[1].kickAt = g.t + 1000
  g.act(1, { type: 'kick', node: plain })
  expect(g.sides[1].kick).toBeNull()
})
test('firewalls take two locks, traps zap once and decoys go first', () => {
  const g = table()
  open(g, 0, 1, 0)
  open(g, 0, 1, 1)
  g.act(0, { type: 'crack', side: 1, node: 3 })
  expect(g.sides[0].crack!.steps).toBe(2)
  answer(g, 0)
  expect(g.sides[0].crack!.step).toBe(1)
  answer(g, 0)
  expect(g.sides[1].nodes[3].known).toEqual([0])
  g.act(0, { type: 'crack', side: 1, node: 5 })
  answer(g, 0)
  expect(g.sides[0].stun?.kind).toBe('zap')
  expect(g.sides[1].nodes[5].known).toEqual([])
  while (g.sides[0].stun) g.tick(50)
  open(g, 0, 1, 5)
  expect(g.sides[1].nodes[5].known).toEqual([0])
  open(g, 0, 1, 2)
  open(g, 0, 1, 8)
  const real = g.sides[1].nodes[8].files
  expect(g.view(0).sides[1].nodes[8].files).toBe(real + 2)
  g.act(0, { type: 'steal', side: 1, node: 8 })
  for (let i = 0; i < rules.steal * 2; i += 50) g.tick(50)
  expect(g.sides[1].nodes[8]).toMatchObject({ files: real, fake: 0 })
  expect(g.sides[0].files).toBe(8)
})
test('gadgets hit once, then give the victim time to recover', () => {
  const g = table(3)
  for (const [i, gadget] of (['popups', 'flip', 'freeze'] as const).entries()) {
    g.sides[0].gadget = gadget
    g.sides[1].calm = 0
    g.act(0, { type: 'gadget', side: 0 })
    g.act(0, { type: 'gadget', side: 9 })
    expect(g.sides[0].gadget).toBe(gadget)
    g.act(0, { type: 'gadget', side: 1 })
    expect(g.sides[0].gadget).toBeNull()
    expect([g.sides[1].popups, g.sides[1].flip, g.sides[1].stun][i]).toBeTruthy()
  }
  g.sides[2].gadget = 'freeze'
  g.act(2, { type: 'gadget', side: 1 })
  expect(g.sides[2].gadget).toBe('freeze')
  for (let i = 0; i < 4; i++) g.act(1, { type: 'close' })
  expect(g.sides[1].popups).toBeNull()
})
test('the last place gets help and nobody is ever out', () => {
  const g = table(3)
  for (const n of leaves)
    ((g.sides[1].nodes[n].files += g.sides[0].nodes[n].files), (g.sides[0].nodes[n].files = 0))
  for (let i = 0; i < 900; i++) g.tick(50)
  expect(g.sides[0].underdog).toBe(true)
  expect(g.sides[0].gadget).toBeTruthy()
  for (const n of [0, 1]) open(g, 0, 1, n)
  g.act(0, { type: 'crack', side: 1, node: 3 })
  expect(g.sides[0].crack!.steps).toBe(1)
  expect(todo(g.view(1)).text).toBeTruthy()
})
test('bots of every skill play whole matches and never create or lose a file', { timeout: 60_000 }, () => {
  for (const [k, skill] of Object.values(skills).entries())
    for (const n of [2, 4]) {
      const g = new Game(k * 97 + n),
        bots = Array.from(
          { length: n },
          (_, i) => new Bot(g, g.add('b' + i, 'B' + i, i, true), skill, i + k * 9),
        )
      let steps = 0
      while (g.phase !== 'results' && steps++ < 40_000) {
        g.tick(1000 / 60)
        bots.forEach((b) => b.tick())
        if (steps % 50 === 0) expect(total(g)).toBe(n * rules.files)
      }
      expect(g.phase).toBe('results')
      expect(g.sides.reduce((a, s) => a + s.stolen, 0)).toBeGreaterThan(2)
      expect(g.sides.reduce((a, s) => a + s.stolen, 0)).toBe(g.sides.reduce((a, s) => a + s.lost, 0))
      expect(g.awards).toHaveLength(n)
      const top = Math.max(...g.sides.map((s) => s.files))
      expect(g.winner < 0 || g.sides[g.winner].files === top).toBe(true)
    }
})
test('nonsense is ignored in every phase', () => {
  const g = new Game(5)
  g.add('a', 'A', 0, false)
  g.add('b', 'B', 1, false)
  const junk = [null, 1, 'x', [], {}, { type: 4 }, { type: 'constructor' }]
  const types = [
    'files',
    'post',
    'shuffle',
    'crack',
    'steal',
    'answer',
    'pull',
    'stop',
    'kick',
    'whack',
    'drop',
    'gadget',
    'close',
    'finish',
    'ready',
  ]
  const values = [undefined, null, -1, 0, 3, 99, 1.5, NaN, Infinity, 'a', {}, [], [1]]
  for (const phase of ['setup', 'play', 'results']) {
    while (g.phase !== phase) g.tick(500)
    for (const j of junk) for (const who of [0, 1, -1, 7]) expect(() => g.act(who, j)).not.toThrow()
    for (const type of types)
      for (const v of values)
        expect(() =>
          g.act(0, { type, side: v, node: v, by: v, guard: v, cell: v, picks: v, elapsed: v }),
        ).not.toThrow()
    g.tick(16)
    expect(total(g)).toBe(16)
  }
})

function room(options = {}) {
  let now = 0
  const ctx = {
    matchId: 'm1',
    ownerId: 'u1',
    options: { ...manifest.defaults, ...options },
    players: () => [],
    now: () => now,
    emit: vi.fn(),
    changed: vi.fn(),
    finish: vi.fn(),
    load: () => null,
    ownsAudio: () => false,
    hasAudio: () => false,
    save: vi.fn(),
  } satisfies GameContext
  const api = start(ctx),
    user = (id: string) => ({ id, name: id, avatar: 1, handle: id })
  const run = (s: number) => {
    for (let i = 0; i < s * 60; i++) ((now += 1000 / 60), api.tick!(1 / 60))
  }
  return { api, ctx, user, run, view: (id: string) => api.view(id) as ReturnType<Game['view']> }
}
test('solo play fills with bots, starts on Ready and finishes once with a human score', () => {
  const r = room()
  r.api.join(r.user('u1'))
  r.run(1)
  expect(r.view('u1').sides).toHaveLength(3)
  expect(r.view('u1').phase).toBe('setup')
  r.api.action('u1', { type: 'ready', on: true })
  r.run(4)
  expect(r.view('u1').phase).toBe('play')
  expect(suggest(r.view('u1').sides[1])).toBe(0)
  r.run(245)
  expect(r.view('u1').phase).toBe('results')
  r.api.action('u2', { type: 'finish' })
  expect(r.ctx.finish).not.toHaveBeenCalled()
  r.run(30)
  expect(r.ctx.finish).toHaveBeenCalledOnce()
  expect(r.ctx.finish.mock.calls[0][0]).toHaveLength(1)
})
test('leaving hands the network to a bot, coming back returns it, and a late friend replaces a bot', () => {
  const r = room()
  r.api.join(r.user('u1'))
  r.api.join(r.user('u2'))
  r.run(1)
  for (const id of ['u1', 'u2']) r.api.action(id, { type: 'ready', on: true })
  r.run(30)
  const seat = r.view('u2').me
  r.api.leave('u2')
  expect(r.view('u1').sides[seat].bot).toBe(true)
  r.run(20)
  r.api.join(r.user('u2'))
  expect(r.view('u2').me).toBe(seat)
  expect(r.view('u1').sides[seat].bot).toBe(false)
  r.api.join(r.user('u3'))
  expect(r.view('u3').me).toBe(2)
  r.api.join(r.user('u4'))
  expect(r.view('u4').me).toBe(3)
  r.api.join(r.user('u5'))
  expect(r.view('u5').me).toBe(-1)
  expect(() => r.api.action('u5', { type: 'crack', side: 0, node: 0 })).not.toThrow()
  r.run(10)
  expect(r.view('u1').sides.reduce((n, s) => n + s.files, 0)).toBe(32)
})
test('an answer from a clock slightly ahead of the server still counts, a stale one does not', () => {
  const g = table(2)
  for (let tries = 0; tries < 40; tries++) {
    g.sides[0].stun = null
    g.act(0, { type: 'crack', side: 1, node: 0 })
    const p = g.sides[0].crack!.puzzle
    // Orbit and echo judge the moment of the press, so use a board that only needs the right picks.
    if (p.kind === 'orbit' || p.kind === 'echo') {
      g.act(0, { type: 'stop' })
      continue
    }
    const right = solve(p, 0)
    while (g.t < p.started - 400) g.tick(5)
    if (g.t < p.started - 310) {
      g.act(0, { type: 'answer', ...right })
      expect(g.sides[0].crack!.puzzle).toBe(p)
    }
    while (g.t < p.started - 60) g.tick(5)
    expect(g.t).toBeLessThan(p.started)
    g.act(0, { type: 'answer', ...right })
    expect(g.sides[0].crack).toBeNull()
    expect(g.sides[1].nodes[0].known).toContain(0)
    return
  }
  throw new Error('No plain board came up')
})

test('players-only networks stay vacant until another human arrives', () => {
  const r = room({ chairs: '0' })
  expect(manifest.limits(r.ctx.options)).toEqual([2, 4])
  for (const name of ['u1', 'u2']) r.api.join(r.user(name))
  r.run(1)
  const index = r.view('u2').me
  r.api.leave('u2')
  r.run(1)
  expect(r.view('u1').sides[index]).toMatchObject({ bot: false, name: 'Open seat' })
  r.api.join(r.user('u3'))
  expect(r.view('u3').me).toBe(index)
  expect(r.view('u1').sides).toHaveLength(2)
})

test('a vacant network cannot win the match or a prize', () => {
  const g = table(3)
  g.sides[0].vacant = true
  g.sides[0].stolen = 8
  g.sides[1].stolen = 2
  for (const n of leaves) {
    g.sides[0].nodes[n].files += g.sides[2].nodes[n].files
    g.sides[2].nodes[n].files = 0
  }
  g.finish()
  expect(g.winner).toBe(1)
  expect(g.awards.map((a) => a.side).sort()).toEqual([1, 2])
  expect(g.awards[0]).toMatchObject({ title: 'Master thief', side: 1 })
})
