import { Raycaster, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { heroIds, heroes } from './data'
import { chasmHalf, generate, roomPoint } from './ground'
import { stepMob } from './mobs'
import { Nav } from './nav'
import { indoor } from './rooms'
import { Sim } from './sim'
import { bit, body, Lock, pack, step } from './walk'

const dt = 1 / 60
const yaw = -Math.PI / 2
function crossing(bot = false) {
  const s = new Sim(7, { crew: bot ? 2 : 0 }, () => 'p')
  s.join('p', 'Pilot')
  if (!bot) s.join('f', 'Friend')
  s.phase = 'ground'
  s.at = 'moss'
  s.level = generate(s.at, 37)
  s.nav = new Nav(s.level)
  s.spawnIn = s.gloamAt = s.skinAt = 90
  const gap = s.level.ground.chasms[0]
  const pilot = s.mate('p')!
  const friend = s.crew.find((c) => c !== pilot)!
  Object.assign(pilot.body, { x: gap.x + 4, y: gap.y, z: gap.z })
  Object.assign(friend.body, { x: gap.x - 4, y: gap.y, z: gap.z, yaw })
  return { s, pilot, friend, gap }
}

describe('facility chasms', () => {
  it('cuts occasional straight crossings and leaves every interaction on solid ground', () => {
    let withGap = 0
    for (let seed = 32; seed < 52; seed++) {
      const lv = generate('moss', seed)
      const g = lv.ground
      if (!g.chasms.length) continue
      withGap++
      expect(generate('moss', seed).ground.chasms).toEqual(g.chasms)
      for (const q of g.chasms) {
        const n = lv.rooms.indexOf(q)
        const neighbours = lv.links.get(n)!.map((i) => lv.rooms[i])
        expect(neighbours.map((p) => p.i).sort()).toEqual([q.i - 1, q.i + 1])
        expect(neighbours.every((p) => p.j === q.j)).toBe(true)
        const spawn = roomPoint(lv, n, () => 0.5)
        expect(g.chasmAt(spawn.x, spawn.z, 0.5)).toBeUndefined()
      }
      for (const p of [...lv.spots, ...lv.caches, ...lv.loot, lv.vault])
        expect(g.chasmAt(p.x, p.z, 0.5)).toBeUndefined()
    }
    expect(withGap).toBeGreaterThan(0)
    expect(withGap).toBeLessThan(20)
  })

  it('lines up the rendered platforms, depth and collision rays', () => {
    const lv = generate('moss', 41)
    const g = lv.ground
    const gap = g.chasms[0]
    const mesh = indoor(lv).clusters[lv.rooms.indexOf(gap)]
    mesh.updateMatrixWorld(true)
    for (const offset of [-1.25, -0.75, 0, 0.75, 1.25]) {
      const eye = new Vector3(gap.x + offset, gap.y + 1, gap.z)
      const down = new Vector3(0, -1, 0)
      const depth = new Raycaster(eye, down).intersectObject(mesh)[0].distance
      const solid = Math.abs(offset) > chasmHalf
      expect(depth, String(offset)).toBeCloseTo(solid ? 1 : 25, 0)
      expect(g.cast(eye, down, 20)).toBeCloseTo(solid ? 1 : 20)
      expect(g.floor(eye.x, eye.z, eye.y) === gap.y).toBe(solid)
    }
  })

  it('allows every hero to jump in either direction with a full bag and heavy cargo', () => {
    const g = generate('moss', 37).ground
    const q = g.chasms[0]
    for (const id of heroIds)
      for (const sign of [-1, 1]) {
        const b = body(id)
        Object.assign(b, {
          x: q.x - sign * 4,
          y: q.y,
          z: q.z,
          load: 0.6 + heroes[id].slots * 0.06,
          busy: true,
        })
        for (let tick = 0; tick < 180 && (b.x - q.x) * sign < 2; tick++) {
          const jump = (q.x - b.x) * sign <= chasmHalf && b.ground
          step(b, { mx: 0, mz: 1, yaw: yaw * sign, pitch: 0, bits: bit.run | (jump ? bit.jump : 0) }, dt, g)
          expect(g.missedLanding(b), id).toBe(false)
        }
        expect((b.x - q.x) * sign, id).toBeGreaterThan(chasmHalf)
      }
  })

  it('kills a sprinting player immediately without a down timer or a recoverable body', () => {
    const { s, friend, gap } = crossing()
    friend.body.hero = 'gamory'
    for (let seq = 1; seq <= 60 && friend.body.lock !== Lock.dead; seq++) {
      const key = pack(seq, { mx: 0, mz: 1, yaw, pitch: 0, bits: bit.run })
      s.action(friend.id, { type: 'move', key, id: '', n: 0 })
      s.tick(dt)
    }
    expect(friend.body.lock).toBe(Lock.dead)
    expect(friend.recovery).toBe('abyss')
    expect(friend.bleed).toBe(0)
    expect(friend.downs).toBe(0)
    expect(friend.body.x).toBeLessThan(gap.x + chasmHalf)
  })

  it('does not predict a last-second step back onto a ledge after falling', () => {
    const g = generate('moss', 37).ground
    const gap = g.chasms[0]
    const b = body('gamory')
    Object.assign(b, { x: gap.x - 2, y: gap.y, z: gap.z })
    for (let i = 0; i < 36; i++) step(b, { mx: 0, mz: 1, yaw, pitch: 0, bits: bit.run }, dt, g)
    expect(g.missedLanding(b)).toBe(true)
    expect(b.y).toBeLessThan(gap.y - 1)
  })

  it('lets a bot sprint and jump across to reach a downed teammate', () => {
    const { s, pilot, friend, gap } = crossing(true)
    s.hurt(pilot, 999, pilot.body, 'pool')
    let jumped = false
    for (let tick = 0; tick < 180; tick++) {
      s.tick(dt)
      if (friend.body.y > gap.y + 0.3) jumped = true
    }
    expect(jumped).toBe(true)
    expect(friend.body.lock).toBe(Lock.free)
    expect(friend.body.x).toBeGreaterThan(gap.x + chasmHalf)
  })

  it('keeps a pursuing creature on a traversable arc over the shaft', () => {
    const { s, friend, gap } = crossing()
    s.leave(friend.id)
    const mob = s.addMob('skitter', { x: gap.x - 4, y: gap.y, z: gap.z })!
    mob.yaw = yaw
    mob.met = 0 // It has already stood and watched.
    let peak = 0
    for (let tick = 0; tick < 100; tick++) {
      s.time += dt
      stepMob(s, mob, dt)
      expect(mob.y).toBeGreaterThanOrEqual(gap.y)
      peak = Math.max(peak, mob.y - gap.y)
    }
    expect(peak).toBeGreaterThan(0.4)
    expect(mob.x).toBeGreaterThan(gap.x + chasmHalf)
  })
})
