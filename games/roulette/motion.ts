import { wheel } from './rules'
export const circle = Math.PI * 2
export const arc = circle / wheel.length
export const dock = Math.PI - 0.35
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const ease = (t: number) => 1 - (1 - t) ** 2

// Spin the rotor clockwise under a counter-rotating ball. The last fraction
// of a turn is locked to the winning pocket as the ball rattles to a stop.
export function pose(previous: number, result: number, t: number, power: number) {
  const index = wheel.indexOf(result)
  const end = dock - index * arc
  const start = previous < 0 ? 0 : dock - wheel.indexOf(previous) * arc
  const rotor = start + (end - start + circle * (2 + Math.round(power))) * ease(t)
  const orbit = clamp(t / 0.85)
  const rattle = clamp((t - 0.64) / 0.22)
  const travel = 1 - ease(orbit)
  const ball =
    rotor +
    index * arc +
    circle * (6 + Math.round(power * 3)) * travel +
    0.068 * Math.sin(rattle * 21) * (1 - rattle) * rattle * 4
  const radius =
    0.844 - 0.251 * ease(clamp((t - 0.49) / 0.34)) + 0.03 * Math.sin(23 * rattle) * Math.sin(Math.PI * rattle)
  return { rotor, ball, radius, bounce: 0.08 * Math.abs(Math.sin(14 * rattle)) * (1 - rattle) }
}
