const smooth = (start: number, end: number, t: number) => {
  const x = Math.max(0, Math.min(1, (t - start) / (end - start)))
  return x * x * (3 - 2 * x)
}

export const period = 54
// Use the match clock so a late arrival sees the same weather as everyone
// else. Each squall has a single diffuse pulse and a delayed thunder roll.
export function weatherAt(seconds: number, quiet: boolean) {
  const t = seconds % period
  const daylight = 0.52 * (1 - smooth(0, 11, t)) + smooth(17, 32, t) - 0.48 * smooth(39, period, t)
  const flash = quiet ? 0 : smooth(13, 13.42, t) * (1 - smooth(13.42, 15, t))
  return {
    daylight,
    flash,
    rain: 1 - 0.64 * daylight,
    thunder: !quiet && t >= 14.1 && t < 15.1,
    fogDistance: 124 + 86 * daylight,
    exposure: 0.85 + 0.24 * daylight,
  }
}

export type StormKind = 'downpour' | 'flood' | 'lightning' | 'blackout'
export const stormInfo: Record<StormKind, { name: string; warn: string; tip: string }> = {
  downpour: {
    name: 'Downpour',
    warn: 'Charge will double',
    tip: 'Stay in the open. Charge fills twice as fast',
  },
  flood: {
    name: 'Flash flood',
    warn: 'Climb onto something',
    tip: 'Streets are slow and conduct lightning. Go high',
  },
  lightning: {
    name: 'Lightning storm',
    warn: 'Get under a roof',
    tip: 'Leave the circles or get under a roof',
  },
  blackout: { name: 'Blackout', warn: 'Lights are failing', tip: 'Follow the glow of visors and tracers' },
}
const cycle: StormKind[] = ['downpour', 'flood', 'lightning', 'blackout']
// First event, spacing, length and warning in seconds.
export const stormClock = { first: 18, every: 28, length: 17, notice: 5 }
export type Storm = {
  kind: StormKind | null
  power: number // 0..1 with soft edges
  left: number
  next: StormKind
  wait: number // seconds until the next event
  water: number // metres above the street
  gain: number // charge per second in the open
  dark: number
}
// Every client derives the same events from the match clock and seed.
export function stormAt(t: number, seed: number): Storm {
  const { first, every, length } = stormClock
  const n = Math.floor((t - first) / every),
    at = t - first - n * every
  const kindOf = (k: number) => cycle[((((seed & 3) + k * (seed & 4 ? 3 : 1)) % 4) + 4) % 4]
  const on = n >= 0 && at < length,
    kind = on ? kindOf(n) : null,
    edge = kind === 'flood' ? 4 : 1.8
  const power = on ? smooth(0, edge, at) * (1 - smooth(length - edge, length, at)) : 0
  return {
    kind,
    power,
    left: on ? length - at : 0,
    next: kindOf(n + 1),
    wait: every - at,
    water: kind === 'flood' ? power * 0.56 : 0,
    gain: 3 * (1 + (kind === 'downpour' ? power * 1.4 : 0)),
    dark: kind === 'blackout' ? power : 0,
  }
}
export const seedOf = (id: unknown) => {
  let h = 0
  for (const c of String(id ?? '')) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0
  return h & 7
}
