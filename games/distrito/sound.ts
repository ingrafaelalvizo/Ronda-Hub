import type { World } from '../common/stage'
import type { Sfx } from '../common/audio'
import type { V } from './map'
import { vector, type Block, type Field } from './blocks'

// Occlusion follows the live destruction grid. A breach opens up sound too.
export function spatialMix(field: Field, ear: V, facing: number, source: V, range: number) {
  const dx = source.x - ear.x,
    dz = source.z - ear.z,
    dy = source.y - ear.y
  const distance = Math.hypot(dx, dy, dz)
  if (distance >= range) return
  const sin = Math.sin(facing),
    cos = Math.cos(facing)
  const pan = (dx * cos + dz * sin) / Math.max(1, distance)
  const rear = Math.max(0, (dz * cos - dx * sin) / Math.max(1, distance))
  const blocked = distance > 1 && !field.sees(ear, source)
  const level = (1 - distance / range) / (1 + distance * 0.028)
  return {
    pan: pan * (blocked ? 0.68 : 0.96),
    gain: level * (blocked ? 0.39 : 1) * (1 - rear * 0.15),
    rate: (blocked ? 0.74 : 1) * (1 - rear * 0.12 - (distance / range) * 0.08),
  }
}

export function spatial(
  w: World,
  field: Field,
  sound: Sfx,
  source: V,
  range: number,
  gain: number,
  rate = 1,
) {
  const mix = spatialMix(field, w.camera.position, -w.camera.rotation.y, source, range)
  if (mix) w.audio.play(sound, { pan: mix.pan, gain: gain * mix.gain, rate: rate * mix.rate })
}

export function material(b: Block) {
  switch (b.kind) {
    case 'window':
    case 'skylight':
      return 'glass'
    case 'column':
    case 'deck':
      return 'concrete'
    case 'panel':
      return 'panel'
    default:
      return 'steel'
  }
}
export const strikes = { glass: 'glass', concrete: 'hammer', panel: 'wood', steel: 'clank' } as const

export function footingAt(field: Field, p: V) {
  const floor = field.probe(vector(p.x, p.y + 0.14, p.z), vector(0, -1, 0), 0.38).b
  if (floor) return material(floor)
  return field.probe(vector(p.x, p.y + 0.4, p.z), vector(0, 1, 0), 30).b ? 'concrete' : 'wet'
}

export function step(w: World, field: Field, p: V, gain: number, local = false) {
  const source = vector(p.x, p.y + 0.16, p.z)
  const sound = (name: Sfx, volume: number, rate = 1) =>
    local
      ? w.audio.play(name, { gain: gain * volume, rate })
      : spatial(w, field, name, source, 26, gain * volume, rate)
  const floor = footingAt(field, p)
  if (floor === 'steel') sound('stepMetal', 1)
  else {
    sound('step', 1, floor === 'wet' ? 0.8 : 1.18)
    if (floor === 'wet') sound('splash', 0.17, 1.9)
    if (floor === 'glass') sound('glass', 0.22, 1.3)
    if (floor === 'panel') sound('wood', 0.64)
  }
  return floor
}
