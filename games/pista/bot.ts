// Automatic driver. Fills empty grid slots, checks user tracks and proves in tests that every course can be finished.
import { clamp, type Spec } from './car'
import { bumpers, wayStep, type Course } from './course'
import { axes, gravity, hazard, idle, speedOf, tick, type Ball, type Body, type Input } from './physics'

export type Line = { off: Float32Array; speed: Float32Array }
// Smooth line through the available width, then the fastest speed that each point allows.
export function racingLine(c: Course, s: Spec, skill = 1): Line {
  const n = c.way.length,
    off = new Float32Array(n),
    speed = new Float32Array(n)
  const lo = new Float32Array(n),
    hi = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const w = c.way[i],
      { kind: k, back } = c.pieces[w.piece]
    hi[i] = k.gap || k.loop ? 0.4 : Math.max(0.3, w.half - 2.1)
    lo[i] = -hi[i]
    // Thread the pinball posts on one side of the middle one.
    if (k.hazard === 'bumper') {
      for (const [s, q] of bumpers) {
        if (Math.abs(w.at - s) > 3.5) continue
        const side = back ? -q : q
        if (side > 0) hi[i] = Math.min(hi[i], side - 2)
        else lo[i] = Math.max(lo[i], side + 2)
        if (!q) hi[i] = 2.6
      }
    }
  }
  for (let pass = 0; pass < 260; pass++)
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n,
        b = (i + 1) % n
      // Tighten toward the inside of the bend, relax toward the neighbours.
      off[i] = clamp((off[a] + off[b]) / 2 + c.way[i].bend * wayStep * wayStep * 0.5, lo[i], hi[i])
    }
  const at = (i: number) => {
    const w = c.way[(i + n) % n],
      q = off[(i + n) % n]
    return [w.x + w.rx * q, w.z + w.rz * q]
  }
  for (let i = 0; i < n; i++) {
    const [ax, az] = at(i - 2),
      [bx, bz] = at(i),
      [cx, cz] = at(i + 2)
    const a = Math.hypot(bx - ax, bz - az),
      b = Math.hypot(cx - bx, cz - bz),
      turn = Math.abs(
        Math.atan2(
          (bx - ax) * (cz - bz) - (bz - az) * (cx - bx),
          (bx - ax) * (cx - bx) + (bz - az) * (cz - bz),
        ),
      )
    const w = c.way[i],
      p = c.pieces[w.piece],
      bend = p.kind.loop && w.y > p.oy + 0.5 ? 0 : turn / Math.max(1, (a + b) / 2),
      mu = s.grip[p.s] * skill * 0.88,
      lean = Math.hypot(w.rx, w.rz) > 0.2 ? Math.min(1.4, Math.abs(w.ry) / Math.hypot(w.rx, w.rz)) : 0
    // Banking adds its slope to the usable grip.
    const side = (mu + lean) / Math.max(0.25, 1 - mu * lean * 0.55)
    let v = Math.sqrt(
      (side * gravity) / Math.max(1e-4, bend - ((mu * (s.down[0] + s.down[1])) / s.mass) * 0.7),
    )
    if (p.kind.loop) v = clamp(v, 24, 40)
    if (p.kind.hazard) v = Math.min(v, p.kind.hazard === 'bumper' ? 21 : 25)
    // Stay on the ground over crests that lead into a bend.
    const crest = (c.way[(i + n - 1) % n].ty - c.way[(i + 1) % n].ty) / (2 * wayStep)
    if (crest > 0.004 && !p.kind.gap && !p.kind.lift && !p.kind.loop)
      v = Math.min(v, Math.sqrt((gravity * 1.1) / crest))
    speed[i] = Math.min(v || 90, 90)
  }
  for (let i = 2 * n; i--;) {
    const j = i % n,
      w = c.way[j],
      mu = s.grip[c.pieces[w.piece].s] * skill,
      k = c.pieces[w.piece].kind,
      // Tyres cannot brake in the air.
      slow = Math.min(s.brake * 1.1, mu) * gravity * (k.gap ? 0.05 : k.lift ? 0.2 : 0.55)
    speed[j] = Math.min(speed[j], Math.sqrt(speed[(j + 1) % n] ** 2 + 2 * slow * wayStep))
  }
  // Commit to every gap, whatever follows it.
  for (let i = 0; i < n; i++) {
    const { kind } = c.pieces[c.way[i].piece]
    if (!kind.gap) continue
    for (let j = 0; j < 16; j++)
      speed[(i - j + n) % n] = Math.max(speed[(i - j + n) % n], kind.id === 'leap' ? 39 : 28)
  }
  return { off, speed }
}
// Points where a moving obstacle sweeps the road, in driving order.
type Station = { at: number; piece: number; n: number }
const stops: Partial<Record<string, number[]>> = { hammer: [12, 28], spinner: [20], slider: [10, 30] }
function stations(c: Course) {
  const out: Station[] = []
  c.way.forEach((w, i) => {
    stops[c.pieces[w.piece].kind.hazard ?? '']?.forEach((s, n) => {
      if (Math.abs(w.at - s) <= wayStep / 2 && out.at(-1)?.at !== i - 1)
        out.push({ at: i, piece: w.piece, n })
    })
  })
  return out
}
export type Pilot = {
  line: Line
  stuck: number
  back: number
  tries: number
  off: number
  care: number
  gate: number
  skill: number
  mood: number
  stations: Station[]
}
export const pilot = (c: Course, s: Spec, skill = 1): Pilot => ({
  line: racingLine(c, s, skill),
  stuck: 0,
  back: 0,
  tries: 0,
  off: 0,
  care: 1,
  gate: -1,
  skill,
  mood: 0,
  stations: stations(c),
})
const balls: Ball[] = Array.from({ length: 12 }, () => ({
  x: 0,
  y: 0,
  z: 0,
  r: 0,
  tall: 0,
  vx: 0,
  vz: 0,
  bounce: 0,
}))
// Lane that will be free when the car gets there.
function dodge(c: Course, e: Station, clock: number) {
  const p = c.pieces[e.piece],
    w = c.way[e.at],
    count = hazard(p, clock, balls)
  const [from, to] =
    p.kind.hazard === 'spinner'
      ? [0, 3]
      : p.kind.hazard === 'hammer'
        ? [e.n, e.n + 1]
        : [e.n * 2, e.n * 2 + 2]
  let q = 0
  for (let i = from; i < Math.min(to, count); i++) q += (balls[i].x - w.x) * w.rx + (balls[i].z - w.z) * w.rz
  return (q > 0 ? -1 : 1) * (p.kind.hazard === 'spinner' ? 3.5 : 4)
}
export function autopilot(b: Body, s: Spec, c: Course, p: Pilot): Input {
  const i = idle(),
    n = c.way.length
  if (!n) return i
  if (b.hold > 0) {
    i.gas = b.hold < 24 ? 1 : 0
    return i
  }
  const v = speedOf(b),
    a = axes(b),
    ahead = b.vx * a.fx + b.vy * a.fy + b.vz * a.fz
  const look = Math.round((4.5 + v * 0.26) / wayStep),
    j = (b.at + look) % n,
    w = c.way[j]
  let q = p.line.off[j] + Math.sin(b.clock * 0.013 + p.mood) * 0.5 * (p.mood ? 1 : 0)
  for (const e of p.stations) {
    const gap = ((e.at - b.at + n + 3) % n) - 3
    if (gap * wayStep > 16 + v * 0.9) continue
    q = dodge(c, e, b.clock + (Math.max(0, gap) * wayStep) / Math.max(8, v) / tick)
    break
  }
  const dx = w.x + w.rx * q - b.x,
    dy = w.y + w.ry * q - b.y,
    dz = w.z + w.rz * q - b.z
  const right = dx * a.rx + dy * a.ry + dz * a.rz,
    front = dx * a.fx + dy * a.fy + dz * a.fz,
    angle = Math.atan2(right, Math.max(0.5, front)),
    d = Math.hypot(right, front)
  // Pure pursuit, converted to the steering limit of the current speed.
  const bend = (2 * Math.sin(angle)) / Math.max(4, d),
    want = Math.atan(bend * (s.front + s.rear)) + clamp(b.slip * 0.15, -0.1, 0.1)
  const most = Math.min(
    0.62,
    Math.atan(((s.front + s.rear) * s.grip[Math.max(0, b.floor)] * gravity * 1.1) / Math.max(25, v * v)) +
      s.peak * 0.95,
  )
  i.steer = front < 0 ? Math.sign(right) || 1 : clamp((want * 1.35) / most, -1, 1)
  if (b.gate !== p.gate) {
    p.gate = b.gate
    p.care = 1
  }
  // Every failed attempt at a stretch makes the next one slower, except where speed is what clears it.
  const { kind } = c.pieces[c.way[b.at].piece],
    target =
      p.line.speed[(b.at + Math.round((v * 0.09) / wayStep)) % n] * (kind.gap || kind.loop ? 1 : p.care)
  // Slow down when off the planned line, and give up on long trips through the grass.
  const here = c.way[b.at],
    own = (b.x - here.x) * here.rx + (b.z - here.z) * here.rz,
    wide = Math.abs(own - p.line.off[b.at])
  const err = (wide > 1.6 ? Math.max(4, target / (1 + (wide - 1.6) * 0.13)) : target) - ahead
  i.gas = err > 0 ? clamp(0.25 + err * 0.5, 0, 1) : 0
  i.brake = err < -1.2 ? clamp(-err * 0.22, 0, 1) : 0
  if (b.boost > 45 && err > 9 && Math.abs(i.steer) < 0.35 && p.skill > 0.9) i.boost = 1
  if (b.burst && b.boost > 6 && err > 4) i.boost = 1
  // Reverse out of a dead end, then ask for a reset.
  p.stuck = v < 2.2 && !b.out ? p.stuck + 1 : Math.max(0, p.stuck - 2)
  if (p.back > 0) {
    p.back--
    i.gas = 0
    i.brake = 1
    i.steer = -i.steer
  } else if (p.stuck > 70) {
    p.stuck = 0
    p.back = 45
    if (p.tries++ % 2) i.reset = 1
  }
  const dir = w.tx * a.fx + w.tz * a.fz
  if (dir < -0.4 && v < 8 && b.clock % 90 === 0) i.reset = 1
  if (b.out === 1) p.care = Math.max(0.45, p.care * 0.82)
  p.off = b.floor === 3 ? p.off + 1 : Math.max(0, p.off - 4)
  if (p.off > 80) {
    p.off = 0
    i.reset = 1
  }
  return i
}
