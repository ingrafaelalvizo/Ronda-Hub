import { legal, sparks, type Card, type Flow, type Table } from './cards'
export type Mind = {
  name: string
  pace: number // seconds to think
  bold: number // spends attacks early
  sharp: number // notices jump-ins and silent last cards
  spice: number // emotes and throws
  lines: string[]
}
export const minds: Mind[] = [
  { name: 'Nova', pace: 0.85, bold: 0.9, sharp: 0.75, spice: 0.35, lines: ['cool', 'laugh'] },
  { name: 'Kelp', pace: 1.35, bold: 0.25, sharp: 0.5, spice: 0.15, lines: ['love', 'wow'] },
  { name: 'Pip', pace: 0.7, bold: 0.55, sharp: 0.35, spice: 0.7, lines: ['laugh', 'cry', 'wow'] },
  { name: 'Moss', pace: 1.45, bold: 0.4, sharp: 0.85, spice: 0.1, lines: ['cool', 'love'] },
  { name: 'Ember', pace: 0.8, bold: 1, sharp: 0.55, spice: 0.5, lines: ['angry', 'laugh'] },
  { name: 'Echo', pace: 1.1, bold: 0.5, sharp: 0.95, spice: 0.25, lines: ['wow', 'cool'] },
]
export function favourite(hand: readonly Card[]) {
  const n = [0, 0, 0, 0]
  for (const c of hand) if (c.h >= 0) n[c.h]++
  return n.indexOf(Math.max(...n))
}
// Scores every legal move from public knowledge and the bot's own hand.
export function choose(
  s: Table,
  me: Flow,
  hand: readonly Card[],
  mind: Mind,
  next: Flow,
  luck: () => number,
) {
  let best: { key: number; lane: number; h: number } | undefined,
    top = -Infinity
  const hue = favourite(hand),
    danger = next.team !== me.team && next.count <= 2
  for (const c of hand)
    for (const lane of [0, 1]) {
      if (!legal(s, me.id, c, lane)) continue
      let score = luck() * 2.4
      if (s.pending) score += c.v === '+2' ? 20 : 0
      if (sparks(c, s.top, lane)) score += 5
      if (c.h >= 0) score += hand.filter((o) => o.h === c.h).length * 0.45
      if (c.v === '+2') score += mind.bold * 3 + (danger ? 6 : 0)
      if (c.v === 'Skip' || c.v === 'Turn') score += mind.bold * 1.6 + (danger ? 4 : 0)
      if (c.h < 0) score += danger || hand.length <= 3 ? 3 : -4 + mind.bold * 2
      if (score > top) {
        top = score
        best = { key: c.key, lane, h: hue }
      }
    }
  return best
}
