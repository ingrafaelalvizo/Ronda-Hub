import type { GameOptions } from '../../../packages/game-sdk'
import { kitMap, kits } from './field/machines'
export const titles: Record<string, string> = {
  alarm: 'Motion alarm',
  clock: 'Digital clock',
  chip: 'Logic chip',
  camera: 'Camera network',
  car: 'Electric car',
  ...kitMap((k) => kits[k].name),
  core: 'Fusion core',
  suit: 'Powered exosuit',
  flyer: 'Flying car',
  free: 'Free build',
}
export const experimental = ['core', 'suit', 'flyer']
export function workshop(mode: unknown) {
  return mode === 'workshop' || mode === 'showcase'
}
export function available(key: unknown, world: unknown): key is string {
  return (
    typeof key === 'string' && Object.hasOwn(titles, key) && (world === 'sci' || !experimental.includes(key))
  )
}
export function startName(o: GameOptions) {
  return titles[String(o.project)] ?? titles.alarm
}
