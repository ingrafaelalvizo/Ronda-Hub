import { Cave, type Crater } from './cave'
import { build, chunk, lampOf } from './mesher'

// The page sends a seed once, then asks for chunks. Craters and mined ore arrive as they happen.
export type Ask =
  | { type: 'start'; seed: number }
  | { type: 'dig'; craters: Crater[] }
  | { type: 'gone'; ids: number[] }
  | { type: 'forget'; n: number }
  | { type: 'chunk'; key: string; x: number; y: number; z: number; version: number }
let cave: Cave
const gone = new Set<number>()
self.onmessage = (e: MessageEvent<Ask>) => {
  const m = e.data
  if (m.type === 'start') cave = new Cave(m.seed)
  else if (m.type === 'dig') for (const c of m.craters) cave.dig(c)
  else if (m.type === 'forget') cave.forget(m.n)
  else if (m.type === 'gone') for (const id of m.ids) gone.add(id)
  else {
    const s = cave.reach((m.y + 0.5) * chunk)
    const lamps = []
    for (let i = Math.max(cave.low, s - 1); i <= s + 1; i++)
      for (const p of cave.dress(i).props) {
        const l = lampOf(p)
        if (l && !(p.kind === 'ore' && gone.has(p.id))) lamps.push(l)
      }
    const mesh = build(cave, m.x, m.y, m.z, lamps)
    const moved = mesh
      ? [
          mesh.position.buffer,
          mesh.normal.buffer,
          mesh.tint.buffer,
          mesh.kind.buffer,
          mesh.glow.buffer,
          mesh.index.buffer,
        ]
      : []
    ;(self as unknown as Worker).postMessage(
      { key: m.key, version: m.version, mesh },
      moved as Transferable[],
    )
  }
}
