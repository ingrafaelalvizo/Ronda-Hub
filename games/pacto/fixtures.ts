// Established towns from the first save format. The original raid, market
// and diplomacy scenarios start in mid-game, with a populated river.
export function established(n: number, mode: string, goal: string) {
  const council = Object.fromEntries(
    Array.from({ length: n }, (_, i) => ['id' + i, { town: i, name: 'City ' + i }]),
  )
  const opening = ['', 'field', '', 'woodmill', '', 'home', '', 'hall', '', 'field', '', 'market', '', 'home']
  const cities = Array.from({ length: mode === 'practice' ? 2 : n }, (_, id) => ({
    id,
    ai: id >= n,
    people: 8,
    stock: { wood: 21, rock: 17, food: 25, coin: 20 },
    militia: 2,
    plots: Array.from({ length: 20 }, (_, i) => opening[i] ?? ''),
    levels: Array(20).fill(0),
  }))
  const bridges = Array.from({ length: Math.ceil(cities.length / 2) }, (_, id) => ({
    id,
    owner: -1,
    guards: 0,
  }))
  return { version: 1, mode, goal, limit: 300, state: { seconds: 0, cities, council, bridges } }
}
