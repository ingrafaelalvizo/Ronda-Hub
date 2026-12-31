// Finds a road from an open end back to the start line. Used by the "Finish the loop" helper of the editor.
import { attach, type Joint } from './course'
import { cellsOf, exitOf, inside, kindAt, overlap, type Piece } from './track'

const moves: [string, number, number][] = [
  ['long', 0, 2.6],
  ['short', 0, 1],
  ['curve', 0, 3],
  ['curve', 1, 3],
  ['sweeper', 0, 4.4],
  ['sweeper', 1, 4.4],
  ['hairpin', 0, 2.6],
  ['hairpin', 1, 2.6],
  ['hill', 0, 2.6],
  ['hill', 1, 2.6],
  ['bend', 0, 3.2],
  ['bend', 1, 3.2],
]
type Node = { j: Joint; cost: number; guess: number; piece?: Piece; from?: Node; depth: number }
export function connect(pieces: Piece[], from: Joint, to: Joint, most = 60): Piece[] | undefined {
  const taken = new Map<number, { lo: number; hi: number }[]>()
  for (const p of pieces)
    for (const c of cellsOf(p)) {
      const k = c.x * 64 + c.z
      if (!taken.has(k)) taken.set(k, [])
      taken.get(k)!.push(c)
    }
  const free = (p: Piece) =>
    cellsOf(p).every(
      (c) => !(taken.get(c.x * 64 + c.z) ?? []).some((o) => c.lo < o.hi + 0.8 && o.lo < c.hi + 0.8),
    )
  const goal = (j: Joint) => j.x === to.x && j.z === to.z && j.y === to.y && j.d === to.d
  const guess = (j: Joint) => {
    const turns = Math.min((j.d - to.d + 4) % 4, (to.d - j.d + 4) % 4)
    return Math.abs(j.x - to.x) + Math.abs(j.z - to.z) + Math.abs(j.y - to.y) * 1.2 + turns * 0.8
  }
  const key = (j: Joint) => ((j.x * 64 + j.z) * 16 + j.y) * 4 + j.d
  // Buckets keep the queue cheap: costs are small and grow steadily.
  const queue: Node[][] = [],
    seen = new Map<number, number>()
  const add = (n: Node) => {
    const b = Math.round((n.cost + n.guess) * 4)
    ;(queue[b] ??= []).push(n)
  }
  add({ j: from, cost: 0, guess: guess(from), depth: 0 })
  let left = 26000
  for (let b = 0; b < queue.length; b++)
    while (queue[b]?.length) {
      const n = queue[b].pop()!
      if (goal(n.j)) {
        const out: Piece[] = []
        for (let q: Node | undefined = n; q?.piece; q = q.from) out.unshift(q.piece)
        return out
      }
      if (--left < 0) return
      if (n.depth >= most || (seen.get(key(n.j)) ?? 1e9) < n.cost) continue
      for (const [id, m, price] of moves) {
        const piece = attach(kindAt[id], m, 0, n.j),
          j = exitOf(piece)
        if (piece.y < 0 || !inside(piece)) continue
        const cost = n.cost + price,
          k = key(j)
        if ((seen.get(k) ?? 1e9) <= cost || !free(piece)) continue
        let clash = false
        for (let q: Node | undefined = n; q?.piece && !clash; q = q.from) clash = overlap(q.piece, piece)
        if (clash) continue
        seen.set(k, cost)
        add({ j, cost, guess: guess(j), piece, from: n, depth: n.depth + 1 })
      }
    }
}
