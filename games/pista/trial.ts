// The five-second launch test of the workshop. It runs the real car physics on a long straight.
import { specOf, type Car } from './car'
import { compile, type Course } from './course'
import { idle, spawn, speedOf, step } from './physics'
import { chain } from './tracks'

export type Launch = {
  rpm: number[]
  gear: number[]
  speed: number[]
  sprint: number
  end: number
  far: number
  stop: number
}
let strip: Course | undefined
export function launch(car: Car): Launch {
  strip ??= compile({
    v: 1,
    id: 'strip',
    name: 'Strip',
    theme: 'meadow',
    pieces: chain('15L', 18, 34, 0).pieces,
    decor: [],
  })
  const spec = specOf(car),
    b = spawn(strip, spec, 0, 0),
    out: Launch = { rpm: [], gear: [], speed: [], sprint: 0, end: 0, far: 0, stop: 0 },
    from = b.z
  for (let i = 0; i < 40; i++) step(b, idle(), spec, strip)
  for (let i = 0; i < 300; i++) {
    step(b, { ...idle(), gas: 1 }, spec, strip)
    const v = speedOf(b)
    out.rpm.push(b.rpm)
    out.gear.push(b.gear)
    out.speed.push(v)
    if (!out.sprint && v * 3.6 >= 100) out.sprint = (i + 1) / 60
  }
  out.end = speedOf(b) * 3.6
  out.far = Math.abs(b.z - from)
  // Braking distance from the final speed, scaled to 100 km/h.
  const z = b.z,
    v = speedOf(b)
  for (let i = 0; i < 480 && speedOf(b) > 1; i++) step(b, { ...idle(), brake: 1 }, spec, strip)
  out.stop = Math.abs(b.z - z) * (100 / 3.6 / v) ** 2
  return out
}
