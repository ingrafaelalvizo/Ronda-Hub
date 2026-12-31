import { lengthOf, radiusOf, type Food, type Kind } from './data'
import { aboard, harpoonRange, provisions, sight, yacht } from './dive'
import { bits, Lock, look } from './move'
import type { Animal, Sim, V } from './sim'
import { alive, blocksAt, floor, member } from './world'

// A shot is resolved on the server, from the diver's eye and current heading.
// An animal can fill the frame even when its centre is well out of reach.
function aim(sim: Sim, a: Animal) {
  const b = a.b,
    d = look(b.yaw, b.pitch)
  let reach = b.camera ? (b.y < 0 ? sight(b.y) : 48) : harpoonRange
  for (let i = 0.4; i < reach; i += 0.4) {
    const x = b.x + d.x * i,
      y = b.y + d.y * i,
      z = b.z + d.z * i
    if (
      y < floor(x, z) ||
      (y < yacht.deck &&
        y > -1.3 &&
        Math.abs(x - yacht.x) < yacht.beam &&
        z > yacht.z - yacht.bow &&
        z < yacht.z + yacht.stern) ||
      blocksAt(x, z).some((o) => o.low < y && y < o.top && Math.hypot(o.x - x, o.z - z) < o.r)
    )
      reach = i
  }
  let target: Animal | undefined, subject: Kind | Food | undefined
  const consider = (p: V, r: number, k: Kind | Food, t?: Animal, axis?: V, offset = 0) => {
    const x = p.x - b.x + (axis?.x ?? 0) * offset,
      y = p.y - b.y + (axis?.y ?? 0) * offset,
      z = p.z - b.z + (axis?.z ?? 0) * offset
    const along = x * d.x + y * d.y + z * d.z
    if (along <= 0 || along - r > reach) return
    const width = r + (b.camera ? along * 0.135 : 0.09),
      miss = x * x + y * y + z * z - along * along
    if (miss > width * width) return
    const hit = along - Math.sqrt(Math.max(0, r * r - miss))
    if (hit > reach) return
    reach = Math.max(0, hit)
    subject = k
    target = t
  }
  for (const t of sim.animals) {
    if (
      !sim.live(t) ||
      t.kind === 'human' ||
      t.b.camo ||
      t.b.lock === Lock.hidden ||
      Math.abs(t.b.x - b.x) > reach + 30 ||
      Math.abs(t.b.z - b.z) > reach + 30
    )
      continue
    const l = lengthOf(t.kind, t.b.g),
      r = radiusOf(t.kind, t.b.g),
      axis = look(t.b.yaw, t.b.pitch)
    consider(t.b, r, t.kind, t)
    for (const end of [-1, 1]) consider(t.b, r * 0.85, t.kind, t, axis, l * 0.24 * end)
  }
  if (b.camera)
    for (const s of sim.schools) {
      if (Math.abs(s.x - b.x) > reach + 8 || Math.abs(s.z - b.z) > reach + 8) continue
      for (let i = 0; i < s.n; i++) if (alive(s, i)) consider(member(s, i, sim.time), 0.14, s.food)
    }
  return { target, subject, reach }
}

export function investigate(sim: Sim, a: Animal, fresh: number) {
  const { b, dive } = a
  if (!dive || b.lock !== Lock.free) return
  if (fresh & bits.rest && dive.meals > 0 && a.food < 99) {
    dive.meals--
    a.food = Math.min(100, a.food + 40)
    a.ate++
  }
  if (aboard(b)) dive.meals = provisions
  if (b.casts === a.casts) return
  a.casts = b.casts
  const { target, subject, reach } = aim(sim, a)
  if (b.camera) {
    const first = !!subject && !dive.record.includes(subject)
    if (subject && first) dive.record.push(subject)
    sim.emit({ type: 'photo', seq: a.ack, subject, first, depth: Math.round(Math.max(0, -b.y)) }, a.id)
  } else {
    const d = look(b.yaw, b.pitch)
    sim.emit({ type: 'dart', x: b.x, y: b.y, z: b.z, dx: d.x, dy: d.y, dz: d.z, reach, n: a.n })
    if (target && sim.fair(a, target)) sim.hurt(target, 42, a, 'harpooned', 3)
  }
}
