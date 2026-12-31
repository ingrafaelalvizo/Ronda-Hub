import { expect, it } from 'vitest'
import { make } from '../arts/testkit'
import { studyCard, similarity, valid, type Stroke } from './model'
import ink from './server'
it('scores drawn outlines, flood fills and erasing in the right layer', () => {
  const diag: Stroke = { tool: 'Line', width: 5, color: '#232323', points: [100, 100, 900, 900] }
  const oval: Stroke = { ...diag, tool: 'Oval' },
    box: Stroke = { ...diag, tool: 'Box' }
  const fill: Stroke = { ...diag, tool: 'Fill', points: [500, 500] }
  expect(similarity([oval], [diag])).toBeLessThan(30)
  expect(similarity([box], [diag])).toBeLessThan(30)
  expect(similarity([box], [box, fill])).toBeLessThan(70)
  expect(similarity([diag], [diag, { ...diag, color: 'erase' }])).toBe(0)
  expect(similarity([diag], [diag, { ...diag, layer: 1, color: 'erase' }])).toBe(100)
})
it('does not give the first story an award on a silent timeout', () => {
  const g = make(ink, 2, { length: 3, seconds: 30, challenge: 0 })
  g.advance(31000)
  g.advance(31000)
  for (let i = 0; i < 2; i++) g.go(0, { type: 'skip', start: g.view().start })
  g.advance(36000)
  expect(g.view().awards).toEqual([-1, -1, -1])
  expect(g.api.scores!().every((p) => p.points === 0)).toBe(true)
})
const opts = { length: 3, seconds: 30, challenge: 0 }
const stroke: Stroke = {
  points: [124, 123, 456, 567],
  width: 11,
  tool: 'Crayon',
  layer: 1,
  mirror: true,
  color: '#e01011',
  pressure: [4, 6],
}
it('checks pen data and fill limits before accepting a drawing', () => {
  const g = make(ink, 2, opts)
  for (const bad of [
    { tool: 'unknown' },
    { width: Infinity },
    { points: [true, 0] },
    { layer: 8 },
    { mirror: 'yes' },
    { pressure: [0] },
    { pressure: [20, 20] },
    { color: 7 },
    { tool: 'Fill' },
  ]) {
    expect(valid({ ...stroke, ...bad })).toBe(false)
    g.go(0, { type: 'send', round: 1, strokes: [{ ...stroke, ...bad }] })
  }
  g.go(0, {
    type: 'send',
    round: 1,
    strokes: Array(9).fill({ ...stroke, tool: 'Fill', points: [0, 0], pressure: undefined, mirror: false }),
  })
  expect(g.view().ready).toEqual([])
  g.go(0, { type: 'send', round: 1, strokes: [stroke] })
  g.go(0, { type: 'sticker', value: 1 })
  expect(g.view(1).stickers[1]).toBe(1)
  expect(g.view(1).task.draft).toBeUndefined()
})
it('runs every speed turn, without showing the answer to guessers', () => {
  const g = make(ink, 3, { ...opts, mode: 1 })
  for (let round = 0; round < 3; round++) {
    const word = g.view(round).task.previous.text
    const other = (round + 1) % 3
    expect(g.view(other).task.previous).toBeUndefined()
    expect(JSON.stringify(g.view(other))).not.toContain('"' + word + '"')
    g.go(round, { type: 'draft', round, strokes: [stroke] })
    expect(g.view(other).task.previous.strokes).toEqual([stroke])
    g.go(other, { type: 'send', round, text: 'bad guess' })
    expect(g.view(other).task.feedback).toBe('Try again!')
    for (let i = 0; i < 3; i++) if (i !== round) g.go(i, { type: 'send', round, text: word.toUpperCase() })
  }
  expect(g.view().mode).toBe('show')
  expect(g.view().points.p0).toBe(260)
})
it('keeps creature parts secret until reveal, rotates artists, restores drafts and respects the host', () => {
  const g = make(ink, 3, { ...opts, mode: 2 })
  for (let round = 0; round < 3; round++) {
    for (let i = 0; i < 3; i++) {
      expect(g.view(i).task.previous).toBeUndefined()
      g.go(i, { type: 'send', round, strokes: [stroke] })
    }
  }
  for (let i = 0; i < 2; i++) g.go(0, { type: 'next', start: g.view().start })
  expect(g.view().reveal.pages.map((p: any) => p.author)).toEqual(g.ids)
  g.api.leave('p0')
  for (let i = 0; i < 3; i++) g.go(1, { type: 'skip', start: g.view(1).start })
  g.go(1, { type: 'vote', index: 0, funny: 1, artist: 2 })
  g.go(2, { type: 'vote', index: 0, funny: 1, artist: 2 })
  expect(g.view(1).awards).toEqual([0, 1, 2])
  g.go(1, { type: 'story', value: 2 })
  expect(g.view(1).gallery[2].pages).toHaveLength(3)
  expect(g.view(2).gallery[2].pages).toHaveLength(0)
})
it('scores copies after study time and skips a disconnected speed artist', () => {
  const g = make(ink, 2, { ...opts, mode: 3 })
  const strokes = g.view().task.study
  g.go(0, { type: 'send', round: 0, strokes })
  expect(g.view().ready).toEqual([])
  g.advance(6000)
  expect(g.view().task.study).toBeUndefined()
  g.go(0, { type: 'send', round: 0, strokes })
  g.go(1, { type: 'send', round: 0, strokes: [stroke] })
  expect(g.view().points.p0).toBe(100)
  expect(g.view().points.p1).toBeLessThan(100)
  for (let i = 0; i < 4; i++) expect(similarity(studyCard(i), studyCard(i))).toBe(100)
  const speed = make(ink, 3, { ...opts, mode: 1 })
  speed.api.leave('p0')
  expect(speed.view(1).round).toBe(1)
  speed.api.join({ id: 'unknown', name: '', handle: '', avatar: 1 })
  expect((speed.api.view('unknown') as any).task).toBeUndefined()
})
