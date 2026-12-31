import { expect, test } from 'vitest'
import { Physics, box, circle, polygon } from './physics'
const run = (w: Physics, s: number, each?: () => void) => {
  for (let i = 0; i < s * 60; i++) {
    each?.()
    w.step(1 / 60)
  }
}
const ground = (w: Physics) => w.solid([box(80, 2, 0, -1)])
test('a tall stack settles without drifting and goes to sleep', () => {
  const w = new Physics()
  ground(w)
  const crates = Array.from({ length: 10 }, (_, i) => w.dynamic([box(1, 1)], 0, 0.5 + i * 1.01))
  run(w, 6)
  crates.forEach((b, i) => {
    // Soft contacts may overlap by at most 1.5 % of a crate.
    const gap = b.y - (i ? crates[i - 1].y : -0.5)
    expect(gap).toBeGreaterThan(0.985)
    expect(gap).toBeLessThan(1.005)
    expect(Math.abs(b.x)).toBeLessThan(0.05)
    expect(b.asleep).toBe(true)
  })
})
test('restitution, friction and rolling behave plausibly', () => {
  const w = new Physics()
  ground(w)
  const ball = w.dynamic([circle(0.5, 0, 0, { bounce: 0.8 })], -8, 5.5)
  let top = 0,
    fell = false
  run(w, 3, () => {
    if (ball.vy > 0) fell = true
    if (fell) top = Math.max(top, ball.y - 0.5)
  })
  expect(top).toBeGreaterThan(2.4)
  expect(top).toBeLessThan(3.6)
  const slider = w.dynamic([box(1, 1, 0, 0, 0, { friction: 0.5 })], 5, 0.5)
  slider.vx = 5
  run(w, 3)
  // v² / (2 μ g)
  expect(slider.x - 5).toBeGreaterThan(2)
  expect(slider.x - 5).toBeLessThan(3)
})
test('collisions conserve momentum and compound bodies find their center of mass', () => {
  const w = new Physics(0, 0)
  const a = w.dynamic([box(1, 1)], -3, 0.2),
    b = w.dynamic([box(1, 1, 0, 0, 0, { density: 3 })], 0, 0)
  a.vx = 6
  run(w, 2)
  expect(a.vx * a.mass + b.vx * b.mass).toBeCloseTo(6, 3)
  expect(b.vx).toBeGreaterThan(1)
  const c = w.dynamic([box(1, 1, 0, 0), box(1, 1, 2, 0)], 10, 10)
  expect(c.mass).toBeCloseTo(2)
  expect(c.x).toBeCloseTo(11)
  expect(c.origin().x).toBeCloseTo(10)
  // Two unit squares one meter from the shared center.
  expect(c.inertia).toBeCloseTo(2 * (1 / 6 + 1))
})
test('pins, welds, ropes, motors and suspension hold their constraints', () => {
  const w = new Physics()
  const roof = w.solid([box(1, 1)], 0, 10)
  let last = roof
  for (let i = 0; i < 8; i++) {
    const link = w.dynamic([box(0.8, 0.2)], 0.5 + i * 0.8, 10)
    w.joint(last, link, 0.1 + i * 0.8, 10)
    last = link
  }
  run(w, 5)
  for (const j of w.joints) {
    const [p, q] = j.anchors()
    expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(0.03)
  }
  const car = new Physics()
  ground(car)
  const hull = car.dynamic([box(3, 0.6)], 0, 1.4),
    wheels = [-1, 1].map((x) => car.dynamic([circle(0.4, 0, 0, { friction: 1.4 })], x, 0.8))
  const springs = wheels.map((q) =>
    car.joint(hull, q, q.x, q.y, {
      axis: { x: 0, y: 1 },
      hertz: 4,
      range: [-0.4, 0.3],
      motor: { speed: -20, torque: 12 },
    }),
  )
  run(car, 4)
  expect(hull.x).toBeGreaterThan(8)
  expect(Math.abs(hull.a)).toBeLessThan(0.4)
  springs.forEach((j) => expect(Math.abs(j.slide())).toBeLessThan(0.45))
  const beam = new Physics(),
    wall = beam.solid([box(1, 1)], 0, 0),
    arm = beam.dynamic([box(2, 0.2)], 1.5, 0)
  beam.joint(wall, arm, 0.5, 0, { weld: true })
  run(beam, 3)
  expect(Math.abs(arm.a)).toBeLessThan(0.05)
})
test('overloaded joints break and report impacts', () => {
  const w = new Physics()
  const roof = w.solid([box(1, 1)], 0, 10),
    load = w.dynamic([box(1, 1, 0, 0, 0, { density: 50 })], 0, 9)
  ground(w)
  let broke = 0,
    loudest = 0
  w.onBreak = () => broke++
  w.joint(roof, load, 0, 9.5, { strength: 200 })
  run(w, 3, () => w.hits.forEach((h) => (loudest = Math.max(loudest, h.speed))))
  expect(broke).toBe(1)
  expect(load.y).toBeCloseTo(0.5, 1)
  expect(loudest).toBeGreaterThan(10)
})
test('ray casts, sensors and explosions report geometry', () => {
  const w = new Physics(0, 0)
  w.solid([box(2, 2)], 5, 0)
  const zone = w.solid([circle(1, 0, 0, { sensor: true, tag: 'zone' })], -5, 0),
    probe = w.dynamic([polygon([{ x: 0, y: 0 }, { x: 0.4, y: 0 }, { x: 0.2, y: 0.4 }])], -5, 0)
  const hit = w.ray(0, 0, 10, 0)!
  expect(hit.x).toBeCloseTo(4)
  expect(hit.nx).toBeCloseTo(-1)
  w.step(1 / 60)
  expect(w.sensors.some((s) => s.sensor === zone && s.other === probe)).toBe(true)
  w.explode(-6, 0, 4, 2)
  expect(probe.vx).toBeGreaterThan(1)
})
test('three hundred bodies fit inside a 60 Hz server tick', () => {
  const w = new Physics()
  ground(w)
  for (let i = 0; i < 300; i++) w.dynamic([box(0.6, 0.6)], (i % 30) * 1.2 - 18, 1 + Math.floor(i / 30) * 0.7)
  run(w, 0.5)
  const t = performance.now()
  run(w, 0.5)
  expect((performance.now() - t) / 30).toBeLessThan(16)
})
