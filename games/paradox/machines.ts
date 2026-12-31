// Kinematics of doors, lifts and crushers. The client runs them a few ticks ahead of the last snapshot.
import { clamp } from '../common/net'
import { test, type Part } from './format'
import type { Box } from './move'

export const ids = { lift: 100, door: 200, crusher: 300, crate: 400, actor: 500, echo: 600 }
export type Motion = { state: number[]; extra: number[]; on: Record<string, boolean> }
export function housing(p: Part, i: number): Box | undefined {
  const base = { kind: 0 as const, x: p.x + p.w! / 2, vx: 0, vy: 0 }
  if (p.k === 'lift') return { ...base, id: ids.lift + i, y: p.y + 0.75, hw: p.w! / 2, hh: 0.25 }
  if (p.k === 'crusher') return { ...base, id: ids.crusher + i, y: p.y + 0.5, hw: p.w! / 2 - 0.05, hh: 0.5 }
  if (p.k !== 'door') return
  const wide = p.w! > p.h!
  return {
    ...base,
    id: ids.door + i,
    y: p.y + p.h! / 2,
    hw: wide ? p.w! / 2 : 0.22,
    hh: wide ? 0.22 : p.h! / 2,
  }
}
export const passable = (p: Part, state: number) => p.k === 'door' && state > 0.97
// Place a housing according to its state without moving time forward.
export function settleMachine(p: Part, m: Box, state: number) {
  if (p.k === 'lift') {
    m.x = p.x + p.w! / 2 + p.dx! * state
    m.y = p.y + 0.75 + p.dy! * state
  } else if (p.k === 'crusher') m.y = p.y + 0.5 - p.h! * state
  else if (p.w! > p.h!) {
    m.hw = (p.w! / 2) * (1 - state)
    m.x = p.x + p.w! - m.hw
  } else {
    m.hh = (p.h! / 2) * (1 - state)
    m.y = p.y + p.h! - m.hh
  }
}
export function advance(
  p: Part,
  i: number,
  m: Box,
  { state, extra, on }: Motion,
  dt: number,
  stuck?: () => boolean,
) {
  const x = m.x,
    y = m.y
  if (p.k === 'door') {
    const want = test(p.if, on) ? 1 : 0
    if (want > state[i]) state[i] = Math.min(1, state[i] + dt * 3.4)
    else if (want < state[i] && !stuck?.()) state[i] = Math.max(0, state[i] - dt * 3.4)
    settleMachine(p, m, state[i])
    return
  }
  if (p.k === 'lift') {
    const pace = (p.s! / (Math.hypot(p.dx!, p.dy!) || 1)) * dt
    if (p.if) {
      const to = test(p.if, on) ? 1 : 0
      state[i] = to > state[i] ? Math.min(to, state[i] + pace) : Math.max(to, state[i] - pace)
    } else if (extra[i] > 1) extra[i] = Math.max(1, extra[i] - dt)
    else if (extra[i] < -1) extra[i] = Math.min(-1, extra[i] + dt)
    else {
      state[i] = clamp(state[i] + pace * extra[i], 0, 1)
      if (state[i] === 0 || state[i] === 1) extra[i] = (state[i] ? -1 : 1) * (1 + p.t!)
    }
  } else {
    // Crusher: wait, slam, hold, rise.
    if (test(p.if, on) || extra[i] > 0) extra[i] = (extra[i] + dt) % p.t!
    const t = extra[i],
      wait = p.t! * 0.5
    state[i] =
      t < wait
        ? 0
        : t < wait + 0.16
          ? ((t - wait) / 0.16) ** 2
          : t < wait + 0.5
            ? 1
            : 1 - (t - wait - 0.5) / (p.t! - wait - 0.5)
  }
  settleMachine(p, m, state[i])
  m.vx = (m.x - x) / dt
  m.vy = (m.y - y) / dt
}
