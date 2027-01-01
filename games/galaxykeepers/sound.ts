import type { Mood, Sfx } from '../common/audio'
import type { Mood as BiomeMood } from './biomes'
import { place, type MobId } from './data'
import type { View } from './sim'

// Different noise filters produce very different levels. Leave headroom
// for a quiet call even in Mossgrave's constant rain.
export const weatherGain: Record<BiomeMood['loop'], number> = {
  rain: 0.052,
  wind: 0.16,
  fire: 0.13,
  hum: 0.045,
}

// These creatures call when they pick up a target. Lampmoths beat their
// wings on the separate dive event. No voices are triggered by proximity.
export const huntCalls: Partial<Record<MobId, Sfx>> = {
  skitter: 'skitterRasp',
  listener: 'listenerBreath',
  brute: 'hornbackGrowl',
}

// Footfalls that carry through the building. Creatures missing here make no sound at all.
// A Skinwalker that wears a friend walks exactly like one.
export type Gait = { sound: Sfx; stride: number; gain: number; rate: number; range: number }
export const gaits: Partial<Record<MobId | 'crew', Gait>> = {
  crew: { sound: 'stepMetal', stride: 2.1, gain: 0.55, rate: 1, range: 30 },
  brute: { sound: 'thud', stride: 1.7, gain: 0.85, rate: 0.62, range: 42 },
  listener: { sound: 'stepMetal', stride: 1.9, gain: 0.8, rate: 0.5, range: 36 },
  skitter: { sound: 'tap', stride: 0.55, gain: 0.34, rate: 1.7, range: 26 },
  skinner: { sound: 'tap', stride: 0.8, gain: 0.3, rate: 0.8, range: 22 },
}

export function expeditionMusic(
  v: Pick<View, 'phase' | 'at' | 'raid' | 'over' | 'music'>,
  zone: 'space' | 'inside' | 'ground',
  cabin: boolean,
): Mood | null {
  if (v.over) return v.over.win ? 'party' : 'space'
  if (v.phase === 'choose') return 'lofi'
  if (zone === 'inside') return null
  if (v.music && !v.raid && (cabin || v.phase === 'space')) return 'party'
  if (v.at === 'halo') return 'market'
  if (v.phase === 'space' && v.raid) return 'battle'
  if (v.phase !== 'ground' || v.at === 'quarry') return 'space'
  return !cabin && zone === 'ground' && place(v.at)?.kind === 'danger' ? 'wastes' : null
}
