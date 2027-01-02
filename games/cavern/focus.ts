// What a caver is looking at, and how long it takes to use it. Shared, so the prompt always matches the rule.
import { bridgeAt } from './walk'
import { deck, type Cave, type Prop } from './cave'
import { finds, items, limits, minerals, sights, type Hand, type Item } from './data'

export type Thing = {
  id: number
  k: 'item' | 'ore' | 'glow' | 'flare' | 'dynamite' | 'rock'
  item?: string
  n?: number
  x: number
  y: number
  z: number
  v: number
  t: number
}
export type Other = { id: string; name: string; st: string; x: number; y: number; z: number; h: number }
export type Near = {
  cave: Cave
  gone: Set<number>
  seen: Set<number> // fossils and animals somebody already recorded
  moved: Set<number>
  broken: Set<number>
  ropes: Map<number, { tested: boolean; bad: boolean; mine: boolean }>
  sound: Set<number> // bridges that were tested
  others: Iterable<Other>
  things: Iterable<Thing>
  hand: Hand
  has: (i: Item) => boolean
}
export type Target =
  | {
      kind: 'ore' | 'loot' | 'skeleton' | 'page' | 'relic'
      id: number
      prop: Prop
      text: string
      time: number
    }
  | { kind: 'sight'; id: number; prop: Prop; text: string; time: number; photo: boolean }
  | { kind: 'thing'; id: number; text: string; time: number; x: number; y: number; z: number }
  | { kind: 'friend'; id: string; text: string; time: number; x: number; y: number; z: number }
  | {
      kind: 'rope' | 'climb' | 'pull'
      id: number
      text: string
      time: number
      x: number
      y: number
      z: number
      test?: boolean
    }
  | { kind: 'bridge'; id: number; text: string; time: number; x: number; y: number; z: number; test: boolean }

export function look(
  w: Near,
  b: { x: number; y: number; z: number; h: number; yaw: number; pitch: number; on: number },
): Target | undefined {
  if (b.on) return
  const ex = b.x,
    ey = b.y + b.h - 0.14,
    ez = b.z
  const c = Math.cos(b.pitch),
    dx = -Math.sin(b.yaw) * c,
    dy = Math.sin(b.pitch),
    dz = -Math.cos(b.yaw) * c
  let best: Target | undefined,
    top = 0.62
  // Score by angle first, then by distance.
  const aim = (x: number, y: number, z: number, wide = 0, far = limits.reach) => {
    const vx = x - ex,
      vy = y - ey,
      vz = z - ez,
      d = Math.hypot(vx, vy, vz)
    if (d > far) return 0
    const dot = d < 0.5 ? 1 : (vx * dx + vy * dy + vz * dz) / d
    return dot + wide - d * 0.05
  }
  const offer = (score: number, t: () => Target) => {
    if (score > top) {
      top = score
      best = t()
    }
  }
  for (const o of w.others)
    if (o.st === 'down')
      offer(aim(o.x, o.y + 0.25, o.z, 0.3), () => ({
        kind: 'friend',
        id: o.id,
        text: 'Help ' + o.name,
        time: w.has('medkit') ? 2.5 : 5,
        x: o.x,
        y: o.y + 0.4,
        z: o.z,
      }))
  const s = w.cave.stratumAt(b.y)
  for (let i = Math.max(w.cave.low, s - 1); i <= s + 1; i++) {
    if (Math.abs(w.cave.strata[i].rooms[0].y - b.y) > 90) continue
    for (const p of w.cave.dress(i).props) {
      if (
        p.kind !== 'ore' &&
        p.kind !== 'loot' &&
        p.kind !== 'skeleton' &&
        p.kind !== 'page' &&
        p.kind !== 'relic' &&
        p.kind !== 'sight'
      )
        continue
      if (
        Math.abs(p.x - ex) > 3.2 ||
        Math.abs(p.y - ey) > 3.2 ||
        Math.abs(p.z - ez) > 3.2 ||
        w.gone.has(p.id)
      )
        continue
      const kind = p.kind
      if (kind === 'ore')
        offer(aim(p.x + p.n[0] * 0.15, p.y + p.n[1] * 0.15, p.z + p.n[2] * 0.15), () => ({
          kind,
          id: p.id,
          prop: p,
          text: minerals[p.mineral!].name,
          time: 0,
        }))
      else if (kind === 'skeleton')
        offer(aim(p.x, p.y + 0.3, p.z, 0.16), () =>
          p.block && !w.moved.has(p.id)
            ? { kind, id: p.id, prop: p, text: 'Pull the bones out of the way', time: 1.6 }
            : { kind, id: p.id, prop: p, text: 'Search the bones', time: 0.7 },
        )
      else if (kind === 'sight') {
        if (w.seen.has(p.id)) continue
        const o = sights[p.sight!],
          // Nobody knows what it is before the dust is gone.
          text = o.photo
            ? 'Photograph ' +
              finds[p.sight!][0].replace(/^(A|An|White|Sleeping|Painted|Cave) /, (m) => m.toLowerCase())
            : 'Something in the stone. Brush it clean'
        offer(aim(p.x + p.n[0] * 0.1, p.y + p.n[1] * 0.1, p.z + p.n[2] * 0.1, 0.05, 3.2), () => ({
          kind,
          id: p.id,
          prop: p,
          text,
          time: o.photo ? 0.9 : 2.6,
          photo: !!o.photo,
        }))
      } else if (kind === 'loot')
        offer(aim(p.x, p.y + 0.2, p.z, 0.08), () => ({
          kind,
          id: p.id,
          prop: p,
          text: items[p.item!].name,
          time: 0.35,
        }))
      else
        offer(aim(p.x, p.y + 0.1, p.z, 0.08), () => ({
          kind,
          id: p.id,
          prop: p,
          text: kind === 'page' ? 'Read the page' : 'Take the relic',
          time: 0.35,
        }))
    }
  }
  for (const t of w.things)
    if (t.k === 'item' || t.k === 'ore')
      offer(aim(t.x, t.y, t.z, 0.06), () => ({
        kind: 'thing',
        id: t.id,
        text: t.k === 'ore' ? minerals[t.item as 'quartz'].name : items[t.item as Item].name,
        time: 0.2,
        x: t.x,
        y: t.y,
        z: t.z,
      }))
  for (const d of w.cave.drops.values()) {
    if (Math.abs(d.x - ex) > 4.5 || Math.abs(d.z - ez) > 4.5 || ey < d.bottom - 2 || ey > d.top + 4) continue
    const rope = d.fixed === 'ladder' ? { tested: true, bad: false, mine: false } : w.ropes.get(d.id)
    const atTop = Math.abs(b.y - d.lip[1]) < 1.6
    const y = atTop ? d.top - 0.2 : Math.min(ey, d.top)
    const score = aim(d.x, y, d.z, atTop ? 0.3 : 0.12, atTop ? 3.6 : 2.4)
    if (!score) continue
    const at = { x: d.x, y: atTop ? d.top + 0.3 : y, z: d.z }
    if (!rope) {
      if (atTop)
        offer(score, () => ({
          kind: 'rope',
          id: d.id,
          text: w.has('rope')
            ? `Fix a rope, ${Math.round(d.top - d.bottom)} m down`
            : `${Math.round(d.top - d.bottom)} m down. You need a rope`,
          time: w.has('rope') ? 1.4 : 0,
          ...at,
        }))
    } else if (!atTop && rope.mine && b.y < d.bottom + 3 && b.pitch < -0.35)
      offer(score, () => ({ kind: 'pull', id: d.id, text: 'Pull the rope down', time: 1.8, ...at }))
    else
      offer(score, () => ({
        kind: 'climb',
        id: d.id,
        time: 0,
        ...at,
        text:
          d.fixed === 'ladder'
            ? 'Climb the ladder'
            : !rope.tested
              ? 'Climb. Nobody tested this rope'
              : rope.bad
                ? 'The knot slips. Hold T to tie it again'
                : 'Climb. The rope holds',
        test: d.fixed !== 'ladder' && (!rope.tested || rope.bad),
      }))
  }
  if (!best)
    for (const e of w.cave.bridges.values()) {
      if (w.broken.has(e.id) || w.sound.has(e.id) || Math.abs(e.a[1] - b.y) > 2.5) continue
      for (const q of [e.a, e.b]) {
        const d = Math.hypot(q[0] - b.x, q[2] - b.z)
        if (d > 2.4 || (bridgeAt(e, b.x - dx, b.z - dz) === undefined && d > 2)) continue
        const t = q === e.a ? 0.06 : 0.94
        offer(aim(q[0], deck(e, t), q[2], 0.35, 3.4), () => ({
          kind: 'bridge',
          id: e.id,
          text: 'An old bridge',
          time: 0,
          x: q[0],
          y: q[1] + 0.3,
          z: q[2],
          test: true,
        }))
      }
    }
  return best
}
