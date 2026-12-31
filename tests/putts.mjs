// Derive replayable shots from the same fixed-step integrator used by the server.
import { ball, step, shoot, holes, idle } from '../games/mareas/green.ts'
const paths = []
for (let hole = 0; hole < 6; hole++) {
  const goal = holes[hole]
  let clock = 1
  const b = ball('test'),
    shots = []
  function test(a, power) {
    const sim = { ...b }
    shoot(sim, a, power)
    let n = 0
    while (!idle(sim) && !sim.sunk && n < 630) {
      n++
      step(sim, hole, clock + n / 60, 1 / 60)
    }
    return { angle: a, power, sim, distance: sim.sunk ? 0 : Math.hypot(sim.x - goal.x, sim.z - goal.z), n }
  }
  for (let i = 0; i < 6 && !b.sunk; i++) {
    let best
    search: for (let j = 0; j < 80; j++) {
      for (let k = 1; k < 33; k++) {
        const s = test(
          Math.atan2(goal.x - b.x, b.z - goal.z) + (Math.ceil(j / 2) * (j % 2 ? 1 : -1) * Math.PI) / 40,
          k / 32,
        )
        if (!best || s.distance < best.distance) best = s
        if (best.sim.sunk) break search
      }
    }
    Object.assign(b, best.sim)
    shots.push([best.angle, best.power])
    clock += (best.n + 32) / 60
  }
  console.log(hole + 1, b.sunk, JSON.stringify(shots))
  if (!b.sunk) process.exitCode = 1
  paths.push(shots)
}
