import type { Spec } from '../engine'

// Existing electric and sci-fi chassis keep their original pins and saves.
export const kits = {
  robot: { name: 'Courier robot', kg: 45, task: 'Collect the batteries in the depot maze.' },
  drone: { name: 'Quad drone', kg: 10, task: 'Thread the floating gates and touch down.' },
  rover: { name: 'Survey rover', kg: 85, task: 'Visit the beacons across the dunes.' },
  sub: { name: 'Submersible', kg: 150, task: 'Dive for samples and surface at the buoy.' },
  rocket: { name: 'Hopper rocket', kg: 30, task: 'Climb to 30 m and land gently on the pad.' },
  arm: { name: 'Robotic arm', kg: 65, task: 'Pick up cargo and load the matching bins.' },
  factory: { name: 'Sorting line', kg: 120, task: 'Route eight parcels and tune belt speed.' },
}
export type Kit = keyof typeof kits
export type Machine = Kit | 'car' | 'suit' | 'flyer'
export const isKit = (kind: string): kind is Kit => Object.hasOwn(kits, kind)
export const isMachine = (kind: string): kind is Machine =>
  kind === 'car' || kind === 'suit' || kind === 'flyer' || isKit(kind)
export const kitKeys = Object.keys(kits) as Kit[]
export function kitMap<T>(fn: (k: Kit) => T): Record<Kit, T> {
  return Object.fromEntries(kitKeys.map((k) => [k, fn(k)])) as Record<Kit, T>
}
export const kitSpecs = kitMap<Spec>((k) => ({
  group: 'Motion',
  label: kits[k].name,
  info: 'Connect a motor shaft and start Field test. ' + kits[k].task,
  inputs: ['Shaft', 'Brake'],
  outputs: ['Watts', 'RPM'],
  knob: ['Mass', 5, 800, 5, 'kg'],
}))
