import { rng, clamp, type Room } from '../common/net'
import type { Flight } from './director'

export const repairPoints = 22
const duties = {
  radio: 'First officer',
  power: 'Engineer',
  sensor: 'Engineer',
  fuel: 'Engineer',
  cargo: 'Dispatch',
  engine: 'Captain',
} as const
export type System = keyof typeof duties
export type Advisory = { system: System; role: string; seconds: number; active: boolean }

// Both cabin stations and the shared panel use the same roster. A missing specialist
// can be covered immediately. After 12 seconds, everyone can help with recovery.
export function responsible(
  s: { roles: Record<string, string>; elapsed: number; faultAt: number },
  id: string,
  role: string,
) {
  return role === s.roles[id] || !Object.values(s.roles).includes(role) || s.elapsed - s.faultAt >= 12
}

export function forecastFor(r: Room) {
  let seed = Math.floor(r.ctx.now())
  for (const letter of r.ctx.matchId) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619)
  const rand = rng(seed)
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)]
  const weather =
    !r.options.weather || r.options.weather === 'random'
      ? pick(['clear', 'cloud', 'wind', 'storm'])
      : String(r.options.weather)
  const random = !r.options.incident || r.options.incident === 'random'
  const first = random ? pick<System>(['radio', 'sensor', 'fuel', 'cargo']) : (r.options.incident as System)
  const possible: System[] = ['radio', 'sensor', 'cargo', 'engine']
  const events: { at: number; system: System }[] = []
  const later = () => pick(possible.filter((v) => !events.some((e) => e.system === v)))
  if (r.options.incident !== 'none') {
    events.push({ at: random ? 0.255 + rand() * 0.065 : 0.29, system: first })
    if (random && r.options.route === 'regional') events.push({ at: 0.43 + rand() * 0.05, system: later() })
    events.push({ at: random ? 0.65 + rand() * 0.075 : 0.68, system: random ? later() : 'engine' })
  }
  return { weather, events, rand }
}

export function systems(s: Flight, plan: ReturnType<typeof forecastFor>, log: (line: string) => void) {
  const { events, rand } = plan
  let index = 0
  function begin(system: System) {
    s.faultAt = s.elapsed
    s.incident = true
    if (system === 'radio') {
      s.code = String(100 + Math.floor(rand() * 900))
      s.bus = s.radio = false
      log('Power lost · reset the bus, then relay the tower code')
    }
    if (system === 'sensor') {
      s.sensor = false
      log('Altitude sensor offline · reset the breaker')
    }
    if (system === 'fuel') {
      s.leak = true
      s.fuel = Math.min(s.fuel, (s.length * 0.49) / 1500)
      log('Fuel leak · isolate it and check the diversion')
    }
    if (system === 'cargo') {
      s.cargo = Array.from({ length: 4 }, () => Math.floor(rand() * 4)).join('')
      s.matched = 0
      log('Cargo alarm · repeat the four symbols on your panel')
    }
    if (system === 'engine') {
      s.fire = 1
      s.fireAt = s.elapsed
      log('Bird strike · isolate left engine')
    }
  }
  const fault = (): System | null =>
    !s.bus
      ? 'power'
      : !s.radio
        ? 'radio'
        : !s.sensor
          ? 'sensor'
          : s.leak
            ? 'fuel'
            : s.cargo
              ? 'cargo'
              : s.fire
                ? 'engine'
                : null
  return (dt: number, routeLength: number) => {
    const progress = s.d / routeLength
    if (s.advisory?.active && !fault()) s.resolved++
    const event = events[index]
    if (event && progress >= event.at && !fault()) {
      index++
      begin(event.system)
    }
    const active = fault()
    if (active) {
      const limit = s.fire ? 26 : 32
      const age = s.elapsed - s.faultAt
      const role = s.fire === 2 ? 'Engineer' : duties[active]
      s.advisory = { system: active, role, seconds: Math.max(0, limit - age), active: true }
      s.comfort = Math.max(0, s.comfort - dt * (s.fire ? 0.18 : 0.085))
      if (s.fire === 1 && age > 10 && (s.a.length === 1 || s.a.find((q) => q.id === s.pilot)?.walk))
        s.fire = 2
      if (age >= limit) {
        if (s.leak) s.fuel += 6
        s.leak = false
        s.cargo = ''
        s.fire = 0
        s.bus = s.radio = s.sensor = true
        s.comfort = Math.max(0, s.comfort - (s.a.length > 1 ? 10 : 5))
        s.missed++
        s.advisory = null
        log('Backup system activated · comfort lost')
      }
      return
    }
    const eta = event ? ((event.at - progress) * routeLength) / Math.max(1, s.v) : Infinity
    if (event && eta <= 14) {
      const system = event.system === 'radio' ? 'power' : event.system
      s.advisory = { system, role: duties[system], seconds: clamp(eta, 0, 14), active: false }
    } else s.advisory = null
  }
}
