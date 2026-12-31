// Plays a chamber from a short script. Tests use it to prove that every chamber can be finished alone.
//
//   go 12        walk to x = 12 and stop          run 12      keep running past x = 12
//   hop 14       jump toward x = 14 and land      leap 9 14   run to x = 9, jump there, land at x = 14
//   A 5 8, B 5 8 shoot a portal at a point        use, flip   press the key once
//   throw 9 6    throw toward a point             rec, cut    start and stop recording an echo
//   erase        remove the echo                  wait 1.5    stand still
//   on a, off a  wait for a signal                rise 6      climb a ladder to y = 6
//   left 0.4     hold a direction (also right, up, down, still)
//   warp right   hold a direction until a portal takes the explorer through
//   land 9       wait for solid ground, steering toward x = 9
//   when x>12    wait for a pose value (x, y, vx, vy, g)
//   chase x<9 left   hold a direction until a pose value matches. Add `jump` to keep jumping
import { bit, idle, type Input, type Pose } from './move'

export type Rig = { pose: () => Pose; on: () => Record<string, boolean>; send: (i: Input) => void }
const ways: Record<string, [number, number]> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, 1],
  down: [0, -1],
  still: [0, 0],
}
export function autopilot(script: string, rig: Rig, trace?: (line: string, p: Pose) => void) {
  let held = 0, // keys kept down between commands, used while recording
    look: [number, number] | undefined
  const send = (o: Partial<Input> = {}) => {
    const p = rig.pose(),
      [ax, ay] = look ? [look[0] - p.x, look[1] - p.y] : [p.face, 0]
    rig.send({ ...idle, ax, ay, ...o, b: (o.b ?? 0) | held })
  }
  const press = (b: number) => {
    send({ b })
    send()
  }
  const check = (rule: string) => {
    const [, key, op, value] = /^(\w+)([<>=])(-?[\d.]+)$/.exec(rule)!,
      v = rig.pose()[key as keyof Pose]
    return op === '<' ? v < +value : op === '>' ? v > +value : v === +value
  }
  const until = (done: () => boolean, input: () => Partial<Input>, line: string, seconds = 14) => {
    for (let n = 0; !done(); n++) {
      if (n > seconds * 60) throw Error(`Stuck at "${line}" ${JSON.stringify(rig.pose())}`)
      send(input())
    }
  }
  const steer = (x: number) => {
    const d = x - rig.pose().x
    return Math.abs(d) < 0.06
      ? 0
      : Math.abs(d) < 0.7
        ? Math.sign(d) * Math.max(0.2, Math.abs(d))
        : Math.sign(d)
  }
  for (const line of script
    .split(/[\n;]/)
    .map((l) => l.trim())
    .filter(Boolean)) {
    const [cmd, a, b, c] = line.split(/\s+/)
    if (cmd === 'go')
      until(
        () => Math.abs(rig.pose().x - +a) < 0.1 && Math.abs(rig.pose().vx) < 0.6 && rig.pose().on > 0,
        () => ({ x: steer(+a) }),
        line,
      )
    else if (cmd === 'run') {
      const dir = Math.sign(+a - rig.pose().x)
      until(
        () => (+a - rig.pose().x) * dir <= 0,
        () => ({ x: dir }),
        line,
      )
    } else if (cmd === 'hop' || cmd === 'leap') {
      const to = cmd === 'leap' ? +b : +a
      if (cmd === 'leap') {
        const dir = Math.sign(+a - rig.pose().x)
        until(
          () => (+a - rig.pose().x) * dir <= 0,
          () => ({ x: dir }),
          line,
        )
      }
      let n = 0
      until(
        () => n > 6 && rig.pose().on > 0,
        () => ({ b: n++ < 30 ? bit.jump : 0, x: steer(to) }),
        line,
      )
      until(
        () => Math.abs(rig.pose().x - to) < 0.12 && Math.abs(rig.pose().vx) < 0.6,
        () => ({ x: steer(to) }),
        line,
      )
    } else if (cmd === 'A' || cmd === 'B') {
      look = [+a, +b]
      for (let i = 0; i < 10; i++) send()
      press(cmd === 'A' ? bit.a : bit.b)
      look = undefined
    } else if (cmd === 'throw') {
      look = [+a, +b]
      press(bit.a)
      look = undefined
    } else if (cmd === 'use') press(bit.use)
    else if (cmd === 'flip') press(bit.flip)
    else if (cmd === 'erase') press(bit.erase)
    else if (cmd === 'replay') press(bit.replay)
    else if (cmd === 'jump') press(bit.jump)
    else if (cmd === 'rec') held |= bit.record
    else if (cmd === 'cut') {
      held &= ~bit.record
      send()
    } else if (cmd === 'wait') {
      for (let i = 0; i < +a * 60; i++) send()
    } else if (cmd === 'on')
      until(
        () => !!rig.on()[a],
        () => ({}),
        line,
      )
    else if (cmd === 'off')
      until(
        () => !rig.on()[a],
        () => ({}),
        line,
      )
    else if (cmd === 'rise')
      until(
        () => rig.pose().y > +a,
        () => ({ y: 1, x: b ? ways[b][0] : 0 }),
        line,
      )
    else if (cmd === 'when')
      until(
        () => check(a),
        () => ({}),
        line,
      )
    else if (cmd === 'chase')
      until(
        () => check(a),
        () => ({ x: ways[b][0], y: ways[b][1], b: c === 'jump' ? bit.jump : 0 }),
        line,
      )
    else if (cmd === 'land')
      until(
        () => rig.pose().on > 0,
        () => ({ x: a ? steer(+a) : 0 }),
        line,
      )
    else if (cmd === 'warp') {
      const { warps } = rig.pose()
      until(
        () => rig.pose().warps !== warps,
        () => ({ x: ways[a][0], y: ways[a][1] }),
        line,
      )
    } else if (cmd in ways)
      for (let i = 0; i < +a * 60; i++)
        send({ x: ways[cmd][0], y: ways[cmd][1], b: b === 'jump' ? bit.jump : 0 })
    else throw Error('Unknown command ' + line)
    trace?.(line, rig.pose())
  }
}
