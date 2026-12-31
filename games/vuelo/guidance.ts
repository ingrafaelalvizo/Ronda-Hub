import { clamp, gap } from '../common/net'
import { cells, latitude } from './plans'

export const degrees = 180 / Math.PI
export const glideSlope = 0.053
export const schoolDistance = 4050

// The yoke commands a flight path in guided mode. Drag and lift still depend on
// airspeed. A slow, loaded wing needs a higher nose attitude for the same path.
export function incidence(speed: number, rotation: number, flaps: boolean) {
  const loading = (rotation / Math.max(30, speed)) ** 2
  return clamp((loading - 0.3) * (flaps ? 0.144 : 0.115), 0, 0.205)
}

export function pathTarget(height: number, speed: number, glide: number, final: boolean, flare: boolean) {
  const error = glide - height
  if (!final) return clamp(error / 340, -0.11, 0.165)
  if (flare && height < 17) {
    // Ease the sink rate out of the three-degree glide until the wheels meet the strip.
    return -clamp(1.33 + height * 0.15, 1.33, 4.1) / Math.max(32, speed)
  }
  return clamp((error / 6 - glideSlope * speed) / Math.max(speed, 32), -0.123, 0.12)
}

export function approachLights(error: number, remaining: number) {
  // Four white lights above the slope, two red and two white on it.
  const step = clamp(remaining * 0.004, 2, 14)
  return error < -2 * step ? 0 : error < -step ? 1 : error < step ? 2 : error < step * 2 ? 3 : 4
}

export function touchdownFault(
  s: { gear: boolean; vertical: number; roll: number; v: number; x: number; yaw: number; pitch: number },
  remain: number,
) {
  if (Math.abs(remain) >= 470) return remain > 0 ? 'Short of the runway' : 'Past touchdown zone'
  if (Math.abs(s.x) >= 30) return 'Off centreline'
  if (!s.gear) return 'Gear up'
  if (Math.abs(s.roll) >= 0.14) return 'Wings not level'
  if (Math.abs(gap(s.yaw, 0)) >= 0.18) return 'Nose misaligned'
  if (s.v >= 91) return 'Too fast'
  if (s.pitch > 0.21) return 'Tail strike'
  if (s.vertical <= -6) return 'Hard landing'
  return ''
}

// Distances are in metres along the active track. Use position for the events
// so dispatch, cabin and the pilot see the same front, including after a divert.
export function weatherAt(
  s: { weather: string; length: number; d: number; v: number; rain: number; elapsed: number },
  remaining: number,
) {
  const storm = s.weather === 'storm'
  const wind = s.weather === 'wind' || storm
  const overcast = s.weather === 'cloud'
  const speed = Math.max(s.v, 40)
  const front = storm
    ? cells(s.length).find(([a, b]) => a * s.length <= s.d + remaining && b * s.length > s.d)
    : null
  const untilCloud = front ? front[0] * s.length - s.d : Infinity
  const fog = overcast ? latitude((4450 - remaining) / 950) * latitude((remaining + 70) / 680) : 0
  const shear = wind ? latitude((3950 - remaining) / 410) * latitude((remaining - 2480) / 460) : 0
  const phase = shear ? ((3950 - remaining) / 1470) * Math.PI : 0
  const core = shear * Math.sin(phase)
  const eta = Math.min(untilCloud, remaining - (wind ? 3950 : 4450)) / speed
  const name =
    untilCloud / speed < 20
      ? 'Thunderstorm'
      : eta > 20
        ? ''
        : overcast && remaining > 0
          ? 'Coastal fog'
          : wind && remaining > 2480
            ? 'Wind shear'
            : ''
  const flash = storm && s.rain > 0.5 ? Math.max(0, 1 - (s.elapsed % 11) * 2.9) : 0
  return {
    name,
    eta: name ? Math.max(0, Math.ceil(eta)) : 0,
    fog,
    flash,
    // A wind shift followed by a downdraft on the outer approach.
    shear,
    headwind: shear * 10 * Math.cos(phase),
    down: core * 3.8 + s.rain * Math.max(0, Math.sin(s.elapsed * 0.71)) * 3.1,
  }
}
