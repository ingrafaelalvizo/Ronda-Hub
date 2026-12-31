import type { Part, Reading, Scene } from './engine'
import { isKit } from './field/machines'
import { saturate, type Feed, type Sample } from './power'

export const ambient = 22
const gravity = 9.81
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
const approach = (value: number, target: number, rate: number, dt: number) =>
  value + (target - value) * (1 - Math.exp(-rate * dt))
const rest: Scene = { x: 0, speed: 0, height: 0, angle: 0, rpm: 0, heat: ambient, energy: 0 }

// Positive tractive power pushes forward. Rolling resistance, quadratic drag
// and the brakes remove momentum without ever reversing a stopped vehicle.
function travel(s: Scene, force: number, brake: number, mass: number, airborne: boolean, dt: number) {
  const old = s.speed
  const v = old + (force / mass) * dt
  const loss = (brake * 9 + (airborne ? 0 : 0.014 * gravity) + (0.42 * v * v) / mass) * dt
  s.speed = Math.sign(v) * Math.max(0, Math.abs(v) - loss)
  s.x += (old + s.speed) * dt * 0.5
}

export function motion(
  p: Part,
  read: Sample,
  feed: Feed,
  last: Reading | undefined,
  dt: number,
  tripped: boolean,
): Reading | undefined {
  const s = { ...(last?.scene ?? rest) }
  const { volts, watts } = feed
  const voltage = saturate(volts / 48)
  const command = saturate(read(p, 1))
  const result = (out: number[], active: boolean, label: string, warn?: string): Reading => ({
    out,
    active,
    label,
    scene: s,
    ...(warn ? { warn } : {}),
  })
  if (isKit(p.kind)) {
    // A loaded output shaft for bench readings. The field test applies
    // this power to the actual chassis and attached payload.
    const drive = read(p, 0) * (1 - command)
    s.rpm = approach(
      s.rpm,
      Math.sign(drive) * Math.sqrt(Math.abs(drive) / p.value) * 60,
      command ? 12 : 5,
      dt,
    )
    s.energy = 100 * saturate(Math.abs(drive) / 3400)
    return result([drive, s.rpm], Math.abs(drive) > 1, Math.round(drive) + ' W')
  }
  switch (p.kind) {
    case 'flywheel': {
      const shaft = read(p, 0),
        omega = (s.rpm * Math.PI) / 30
      const torque = shaft / Math.max(20, Math.abs(omega))
      const driven = omega + (dt * torque) / p.value
      const next =
        Math.sign(driven) *
        Math.max(0, Math.abs(driven) - (dt * (0.004 * Math.abs(driven) + command * 12)) / p.value)
      s.angle = (s.angle + (dt * (omega + next) * 90) / Math.PI) % 360
      s.rpm = (next * 30) / Math.PI
      const joules = 0.5 * p.value * next ** 2
      return result([s.rpm, joules], Math.abs(next) > 0.1, Math.round(s.rpm) + ' rpm')
    }
    case 'motor': {
      const direction = read(p, 2) >= 0.5 ? -1 : 1
      const target = direction * 5600 * voltage * command
      s.rpm = approach(s.rpm, target, 5, dt)
      s.angle = (s.angle + s.rpm * 6 * dt) % 360
      s.energy = 100 * saturate(watts / p.value)
      // A direction change first spins the rotor down. No propulsion is
      // available from the shaft when power is cut, even during coast-down.
      const shaft = watts * 0.86 * clamp(s.rpm / Math.max(1, Math.abs(target)), -1, 1)
      return result([shaft, s.rpm], Math.abs(s.rpm) > 1, Math.round(s.rpm) + ' rpm')
    }
    case 'car': {
      const shaft = read(p, 0)
      const force = shaft / Math.max(2.4, Math.abs(s.speed))
      const before = s.speed
      travel(s, force, command, p.value, false, dt)
      const radius = 0.29
      s.rpm = (s.speed * 60) / (2 * Math.PI * radius)
      const acceleration = dt > 0 ? (s.speed - before) / dt : 0
      s.angle = approach(s.angle, clamp(-0.7 * acceleration, -5, 5), 9, dt)
      s.energy = 100 * saturate(Math.abs(shaft) / 3400)
      return result([s.speed, s.x], Math.abs(s.speed) > 0.01, s.speed.toFixed(1) + ' m/s')
    }
    case 'core': {
      // A fictional source. Its losses raise the temperature, with heat
      // removed in proportion to the temperature above ambient and fan speed.
      const load = saturate(watts / (p.value * 1000))
      const enabled = volts > 0
      const cooling = 0.03 + 0.65 * command
      const equilibrium = ambient + (enabled ? 10 + 26 * load : 0) / cooling
      s.heat = approach(s.heat, equilibrium, cooling, dt)
      s.energy = 100 * voltage
      s.rpm = approach(s.rpm, enabled ? 720 + load * 1500 : 0, 3, dt)
      s.angle = (s.angle + s.rpm * 6 * dt) % 360
      return result(
        [volts, s.heat, load],
        enabled,
        Math.round(s.heat) + ' °C · ' + Math.round(load * 100) + '%',
        tripped ? 'Cooling down' : feed.limited ? 'Power limit' : s.heat > 80 ? 'Add cooling' : undefined,
      )
    }
    case 'suit': {
      // A damped position servo lifts against gravity up to its force limit.
      const target = command * 1.5
      const force = 6000 * voltage ** 2
      const load = (gravity * p.value) / 6000
      const acceleration = clamp((target - s.height) * 28 - 9 * s.speed, -gravity, force / p.value - gravity)
      s.speed += acceleration * dt
      s.height = clamp(s.height + s.speed * dt, 0, 1.5)
      if (!s.height || s.height === 1.5) s.speed = 0
      s.angle = 75 - 50 * s.height
      s.energy = 100 * voltage
      return result(
        [s.height, load],
        s.height > 0.001 || (volts > 0 && command > 0),
        s.height.toFixed(2) + ' m',
        command > 0 && force > 0 && force < p.value * gravity ? 'Too heavy' : undefined,
      )
    }
    case 'flyer': {
      // Momentum theory for an ideal lift rotor, with a combined 20 m²
      // disk area and 80% efficiency. Pitch borrows vertical thrust.
      const cruise = saturate(read(p, 2)),
        brake = saturate(read(p, 3))
      s.angle = approach(s.angle, cruise * (1 - brake) * 25, 3, dt)
      const tilt = (s.angle * Math.PI) / 180
      s.rpm = approach(s.rpm, 3200 * Math.cbrt(Math.max(0, watts) / 62000), 5, dt)
      const power = 62000 * (s.rpm / 3200) ** 3
      const lift = (power * 0.8 * Math.sqrt(2 * 1.2 * 20)) ** (2 / 3)
      const vy = last?.out[2] ?? 0
      const drag = 3 * vy * Math.abs(vy) + 42 * vy
      const climb = vy + ((lift * Math.cos(tilt) - drag) / p.value - gravity) * dt
      s.height = Math.max(0, s.height + climb * dt)
      travel(s, lift * Math.sin(tilt), brake, p.value, s.height > 0, dt)
      s.energy = 100 * saturate(power / 62000)
      return result(
        [s.height, s.speed, s.height > 0 ? climb : 0],
        s.height > 0 || s.rpm > 1,
        s.height.toFixed(1) + ' m',
        command > 0.05 && s.height === 0 && s.rpm > 100 && lift * Math.cos(tilt) < gravity * p.value
          ? 'Need more lift'
          : undefined,
      )
    }
  }
}
