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
