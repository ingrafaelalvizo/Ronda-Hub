import { expect, test } from 'vitest'
import { Game } from './game'
import { command } from './commands'
import { solve } from './puzzles'

function session() {
  const game = new Game(42)
  game.add('one', 'Ada', 0, false)
  game.add('two', 'Bo', 1, false)
  const run = (side: number, node: number, text: string) => {
    const result = command(game.view(0), side, node, text)
    if (result.action) game.act(0, result.action)
    return result
  }
  return { game, run }
}

test('terminal setup shares file counts, locks and defence slots with the map', () => {
  const { game, run } = session()
  expect(run(0, 3, 'open files').app).toBe('Files')
  expect(run(0, 3, 'ls').text).toContain('.moth')
  run(0, 3, 'take')
  expect(game.view(0).pool).toBe(1)
  expect(run(0, 3, 'ready').action).toBeUndefined()
  expect(run(0, 3, 'cd SeRvEr 4').select).toBe(6)
  run(0, 6, 'put')
  run(0, 6, 'post 1')
  expect(game.view(0).sides[0].nodes[6].guard).toBe('firewall')
  expect(game.view(0).sides[0].files).toBe(8)
  run(0, 6, 'ready')
  expect(run(0, 6, 'take').action).toBeUndefined()
})

test('commands cannot see hidden files or skip locks and a transfer changes the real score', () => {
  const { game, run } = session()
  run(0, 3, 'ready')
  game.act(1, { type: 'ready', on: true })
  while (game.phase !== 'play') game.tick(50)
  expect(run(1, 0, 'cd server2').select).toBeUndefined()
  expect(run(1, 4, 'ls').text).not.toContain('.moth')
  expect(run(1, 4, 'steal').action).toBeUndefined()
  expect(run(1, 0, 'unlock; steal').action).toBeUndefined()
  for (const node of [0, 1, 4]) {
    expect(run(1, node, 'unlock').action?.type).toBe('crack')
    expect(game.view(0).crack).toBeTruthy()
    expect(run(1, node, 'steal').action).toBeUndefined()
    const puzzle = game.view(0).crack!.puzzle
    while (game.t < puzzle.started + 3000) game.tick(20)
    const answer = solve(puzzle, game.t - puzzle.started)
    if (answer.elapsed !== undefined) {
      while (game.t < puzzle.started + answer.elapsed) game.tick(5)
      answer.elapsed = game.t - puzzle.started
    }
    game.act(0, { type: 'answer', ...answer })
    expect(game.view(0).sides[1].nodes[node].open).toBe(true)
  }
  run(0, 6, 'drop')
  const start = game.view(0).sides[0].nodes[6].files!
  expect(run(1, 4, 'ls').text).toContain('.moth')
  run(1, 4, 'steal')
  for (let i = 0; i < 100; i++) game.tick(50)
  expect(game.view(0).sides[0].nodes[6].files).toBe(start + 1)
  const kick = command(game.view(1), 1, 4, 'kick')
  expect(kick.action).toEqual({ type: 'kick', node: 4 })
})
