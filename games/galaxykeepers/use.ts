// What the E key does right now. The server and the client share the choice so the prompt never lies.
import { caches, canReviveAtStation, heroes, improvised, items, mobs, rules, type HeroId } from './data'
import { eyeOf, look, Lock, type Body } from './walk'
import { inShip, type Level, type V } from './ground'
import type { Ship } from './space'

export type Scene = {
  phase: string
  level: Level
  ship: Pick<Ship, 'pilot' | 'fuel'>
  loot: Iterable<V & { id: number; kind: string }>
  people: Iterable<
    V & { id: string; lock: number; hero: HeroId; name?: string; recovery?: string; dragging?: string }
  >
  ore: number[]
  helmFree: (id: string) => string // reason the helm is refused, or ''
  searched: ArrayLike<number> // 1 for every emptied cache
  outage: boolean // lamps are out and the breaker can bring them back
  raid: boolean
  gunner: (post: number, id: string) => string // who sits there, or ''
}
export type Option = V & { id: string; label: string; hold: number }
export function choose(s: Scene, id: string, b: Body): Option | undefined {
  if (b.lock === Lock.seat)
    return {
      id: 'stand',
      label: b.post ? 'Leave the turret' : 'Leave the helm',
      hold: 0,
      x: b.x,
      y: b.y + 1,
      z: b.z,
    }
  if (b.lock) return
  const eye = { x: b.x, y: b.y + eyeOf(b), z: b.z },
    dir = look(b.yaw, b.pitch)
  let best: Option | undefined,
    score = -Infinity
  const offer = (o: Option, range = 2.6, bonus = 0) => {
    const x = o.x - eye.x,
      y = o.y - eye.y,
      z = o.z - eye.z,
      d = Math.hypot(x, y, z)
    if (d > range) return
    const face = (x * dir.x + y * dir.y + z * dir.z) / (d || 1)
    if (face < 0.25 && d > 1.3) return
    const v = face * 1.6 - d * 0.42 + bonus
    if (v <= score) return
    score = v
    best = o
  }
  const crew = Array.from(s.people)
  for (const p of crew) {
    if (p.id === id) continue
    if (p.lock === Lock.dead && p.recovery === 'field' && !b.busy && !crew.some((m) => m.dragging === p.id))
      offer(
        {
          id: 'drag:' + p.id,
          label: 'Drag ' + (p.name ?? heroes[p.hero].name) + ' to ship',
          hold: 0.45,
          x: p.x,
          y: p.y + 0.35,
          z: p.z,
        },
        2.9,
        2.6,
      )
    if (p.lock === Lock.down)
      offer(
        {
          id: 'revive:' + p.id,
          label: 'Revive ' + (p.name ?? heroes[p.hero].name),
          hold: rules.revive,
          x: p.x,
          y: p.y + 0.4,
          z: p.z,
        },
        3,
        2,
      )
  }
  for (const q of s.loot) {
    const kind = items[q.kind]
    if (!kind) continue
    offer(
      {
        id: 'take:' + q.id,
        label: (improvised(q.kind) ? (b.weapon === 'none' ? 'Equip ' : 'Swap for ') : 'Pick up ') + kind.name,
        hold: kind.big ? 0.5 : 0,
        x: q.x,
        y: q.y + 0.3,
        z: q.z,
      },
      2.7,
      0.3,
    )
  }
  const ground = s.phase === 'ground'
  for (const q of s.level.spots) {
    const ship = inShip(q, s.level.frame)
    if (!ship && !ground) continue
    if (q.id === 'lever' || q.id === 'release') {
      if (!ground || (q.id === 'lever') !== inShip(b, s.level.frame)) continue
      const open = s.level.ground.rampOpen
      if (open && q.id === 'release') continue
      offer({ ...q, label: open ? 'Close the ship door' : 'Open the ship door', hold: 0 })
      continue
    }
    if (q.id === 'helm') {
      if (ground && inShip(b, s.level.frame))
        offer({ ...q, id: 'depart', label: 'Leave ' + s.level.place?.name, hold: 0 })
      if (s.phase !== 'space') continue
      const no = s.helmFree(id)
      offer({ ...q, label: no || q.label, id: no ? 'nothing' : 'helm', hold: 0 }, 2.6)
      continue
    }
    if (q.id === 'store' && crew.some(canReviveAtStation)) {
      offer({ ...q, label: 'Supplies · Revive crew', hold: 0 }, 2.9)
      continue
    }
    if (q.id === 'relay' && !s.raid) continue
    if (q.id === 'breaker' && !s.outage) continue
    if (q.id === 'gun1' || q.id === 'gun2') {
      if (s.phase !== 'space') continue
      const who = s.gunner(+q.id[3], id),
        no = b.busy ? 'Drop the large item first' : who && who + ' is on this turret'
      offer({ ...q, label: no || q.label, id: no ? 'nothing' : q.id, hold: 0 }, 2.4)
      continue
    }
    offer({ ...q, hold: q.hold ?? 0 }, q.id.startsWith('in') || q.id.startsWith('out') ? 3 : 2.7)
  }
  if (ground) {
    s.level.doors.forEach((d, n) => {
      if (s.level.ground.open[n]) return
      offer(
        {
          id: 'door:' + n,
          label: heroes[b.hero].unlock < 2 ? 'Bypass the lock' : 'Force the lock. Tech is faster',
          hold: heroes[b.hero].unlock,
          x: d.x,
          y: d.y + 1.2,
          z: d.z,
        },
        2.9,
      )
    })
    s.level.caches.forEach((q, n) => {
      if (!s.searched[n])
        offer(
          {
            id: 'search:' + n,
            label: caches[q.kind].label,
            hold: caches[q.kind].hold,
            x: q.x,
            y: q.y + cacheTop[q.kind],
            z: q.z,
          },
          2.5,
          -0.1,
        )
    })
    s.level.nodes.forEach((n, k) => {
      if (s.ore[k] > 0)
        offer(
          {
            id: 'mine:' + k,
            label: n.crystal ? 'Mine crystal' : 'Mine alloy',
            hold: 1.1,
            x: n.x,
            y: n.y + 0.7,
            z: n.z,
          },
          3,
        )
    })
  }
  return best
}
const cacheTop = { locker: 1.2, drawer: 0.7, crate: 0.6, body: 0.35, vent: 0.6, panel: 1.2, wreck: 0.8 }
export const mobTip = (kind: keyof typeof mobs) => mobs[kind].tip
