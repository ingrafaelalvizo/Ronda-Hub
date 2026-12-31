import { expect, test } from 'vitest'
import { recoil } from './aim'
import {
  Field,
  bit,
  drive,
  idle,
  insertPhase,
  reloadProgress,
  startReload,
  traceRound,
  vector,
} from './blocks'
import { Killcam } from './killcam'
import { Unit, kits } from './map'
import type { Kill } from './server'
import { footingAt, material, spatialMix } from './sound'

const field = new Field(false)
const forward = vector(0, 0, -1)

test('oblique shots spend more energy, and a second wall always stops the round', () => {
  const source = vector(25.3, 1.65, 8.4)
  const carbine = traceRound(field, source, forward, 0)
  expect(carbine.through?.b.kind).toBe('panel')
  expect(carbine.b?.kind).toBe('panel')
  expect(carbine.retained).toBeLessThan(traceRound(field, source, forward, 2).retained)
  for (const kit of [1, 3]) {
    const stopped = traceRound(field, source, forward, kit)
    expect(stopped.through).toBeUndefined()
    expect(stopped.b?.i).toBe(carbine.through?.b.i)
  }
  const angle = traceRound(field, vector(25.3 - 0.96, 1.65, 5.4 + 0.28), vector(0.96, 0, -0.28), 0)
  expect(angle.b?.kind).toBe('panel')
  expect(angle.through).toBeUndefined()
})
test('glass allows an attenuated shot, while deck and metal remain solid', () => {
  const down = vector(0, -1, 0)
  expect(traceRound(field, vector(31, 8, 8), down, 3).through?.b.kind).toBe('skylight')
  for (const p of [vector(26, 8, 8), vector(26, 3, 11)]) {
    const hit = traceRound(field, p, down, 2)
    expect(['deck', 'metal']).toContain(hit.b?.kind)
    expect(hit.through).toBeUndefined()
  }
})
test('profiles distinguish weapons, repeatable lateral pull, ads reduction and recovery', () => {
  const profiles = kits.map((_, kit) => recoil(kit, 1, 0.8, false))
  expect(new Set(profiles.map((p) => p.recovery)).size).toBe(4)
  expect(profiles[1].pitch).toBeGreaterThan(profiles[2].pitch)
  expect(profiles[2].pitch).toBeGreaterThan(profiles[0].pitch)
  expect(profiles[0].pitch).toBeGreaterThan(profiles[3].pitch)
  expect(recoil(3, 4, 0.8, false).yaw).toBeLessThan(0)
  expect(profiles[3].yaw).toBeGreaterThan(0)
  for (const [i, p] of profiles.entries()) {
    expect(recoil(i, 1, 0.8, true).pitch).toBeLessThan(p.pitch)
    expect(recoil(i, 1, 0.8, false)).toEqual(p)
  }
})

function gun(kit: number, ammo: number) {
  const u = Object.assign(new Unit(), { kit, ammo })
  const advance = (count = 1, bits = 0) => {
    for (let i = 0; i < count; i++) drive(u, field, { ...idle(u), bits }, 1 / 60, () => {})
  }
  return { u, advance }
}
test.each([0, 2, 3])('kit %i keeps a chambered round and reloads faster when partially full', (kit) => {
  const { u, advance } = gun(kit, 1)
  advance(1, bit.reload)
  const short = u.reload
  expect(reloadProgress(u)).toBe(0)
  advance(Math.floor(short * 30))
  expect(u.ammo).toBe(1)
  expect(reloadProgress(u)).toBeCloseTo(0.5, 1)
  advance(Math.ceil(short * 30) + 1)
  expect(u.ammo).toBe(kits[kit].max)
  u.ammo = 1
  advance(1, bit.fire)
  expect(u.ammo).toBe(0)
  expect(u.reload).toBe(kits[kit].reload)
  expect(short).toBeLessThan(u.reload)
  advance(130)
  expect(u.ammo).toBe(kits[kit].max)
})
test('Copper reloads the actual number of missing shells and can fire before it is full', () => {
  const { u, advance } = gun(1, 0)
  startReload(u)
  advance(20)
  expect(u.ammo).toBe(0)
  advance(30)
  expect(Math.floor(insertPhase(u))).toBe(2)
  expect(u.ammo).toBe(2)
  advance(1, bit.fire)
  expect(u.serial).toBe(1)
  expect(u.ammo).toBe(1)
  expect(u.reload).toBe(0)
  startReload(u)
  expect(u.reload).toBeCloseTo(1.8)
  advance(120)
  expect(u.ammo).toBe(6)
})
test('wet street, steel steps and indoor floors emit different cues and cover dampens sound', () => {
  expect(footingAt(field, vector(0, 0, 10))).toBe('wet')
  expect(footingAt(field, vector(25, 0, 8))).toBe('concrete')
  const stair = field.blocks.find((b) => b.kind === 'stair')!
  expect(footingAt(field, vector(stair.x, stair.y + stair.h / 2, stair.z))).toBe('steel')
  expect(material(stair)).toBe('steel')
  const ear = vector(-145, 1.65, -145),
    source = vector(-139, 1.65, -145)
  const right = spatialMix(field, ear, 0, source, 40)!
  expect(right.pan).toBeGreaterThan(0.75)
  expect(spatialMix(field, ear, Math.PI, source, 40)!.pan).toBeLessThan(-0.75)
  expect(spatialMix(field, ear, 0, source, 4)).toBeUndefined()
  expect(spatialMix(field, vector(25.3, 1.65, 8.4), 0, vector(25.3, 1.65, 2.4), 40)!.gain).toBeLessThan(
    right.gain * 0.5,
  )
})

test('killcam plays a frozen history with exact kit and shot counters, never a live attacker', () => {
  const tape = new Killcam()
  const shooter = Object.assign(new Unit(), { id: 'a', x: 0, kit: 0, aim: 3.1 })
  const victim = Object.assign(new Unit(), { id: 'b' })
  const kill: Kill = { n: 1, by: 'a', hit: 'b', t: 1, with: 'kit2', team: 0, head: true, assist: '' }
  tape.push([shooter, victim], 0, undefined, true, 0)
  Object.assign(shooter, { x: 2, serial: 1, kit: 2, aim: -3.1 })
  Object.assign(victim, { hp: 0, respawn: 2.45 })
  tape.push([shooter, victim], 1, kill, true, 1000)
  shooter.x = 40
  tape.push([shooter, victim], 1.5, kill, true, 1500)
  const half = tape.view(1920)
  expect(half.focus).toMatchObject({ id: 'a', x: 1, kit: 0, serial: 0 })
  expect(half.focus!.aim).toBeCloseTo(Math.PI)
  expect(tape.view(2900).focus).toMatchObject({ id: 'a', x: 2, kit: 2, serial: 1 })
  tape.skip()
  tape.push([shooter, victim], 2, kill, true, 3000)
  expect(tape.view(3100).focus).toBeUndefined()
  const off = new Killcam()
  off.push([shooter, victim], 2, kill, false, 3000)
  expect(off.view(3100).focus).toBeUndefined()
})
