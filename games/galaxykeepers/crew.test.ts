import { Mesh, type Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { Sim } from './sim'
import { inShip } from './ground'
import { hero, outfitHero } from './heroes'
import { actorDetail, dropModels } from './models'
import { dyes, costumes, headgear } from './wardrobe'

const tick = (s: Sim, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) s.tick(1 / 60)
}
const start = () => {
  const s = new Sim(5, { crew: 5, danger: 'hard' }, () => 'p0')
  s.join('p0', 'Pilot')
  s.setHero(s.mate('p0')!, 'quill')
  return s
}

describe('AI downtime', () => {
  it('pairs nearby speakers, trades lines and moves to other stations', () => {
    const s = start()
    s.phase = 'space'
    tick(s, 5)
    const first = s.view('p0').crew
    const talk = first.find((c) => c.gesture === 'talk')!
    const listen = first.find((c) => c.gesture === 'listen')!
    expect(talk.line).toBeTruthy()
    expect(Math.hypot(talk.x - listen.x, talk.z - listen.z)).toBeLessThan(2.6)
    expect(first.filter((c) => c.line)).toHaveLength(1)
    expect(first.some((c) => c.gesture === 'work' || c.gesture === 'stretch')).toBe(true)
    tick(s, 5)
    const reply = s.view('p0').crew.find((c) => c.line)!
    expect(reply.id).toBe(listen.id)
    expect(reply.line).not.toBe(talk.line)
    tick(s, 11)
    const moved = s.mate(talk.id)!.body
    expect(Math.hypot(talk.x - moved.x, talk.z - moved.z)).toBeGreaterThan(2)
    expect(s.crew.every((c) => inShip(c.body))).toBe(true)
  })
  it('dances with the mixtape but immediately breaks for a raid', () => {
    const s = start()
    s.phase = 'space'
    s.music = true
    tick(s, 6)
    expect(s.crew.filter((c) => c.brain?.gesture === 'dance').length).toBeGreaterThanOrEqual(2)
    Object.assign(s.ship, { x: 0, y: 260, z: 700, speed: 40, throttle: 0.5, auto: false })
    s.pirates.due = 0
    tick(s, 1)
    expect(s.raid).toBe(true)
    expect(s.crew.some((c) => c.brain?.gesture || c.brain?.line)).toBe(false)
  })
})

describe('character appearance', () => {
  it('validates colors and gear and replicates them to the crew across hero changes', () => {
    const s = start()
    s.join('p1', 'Friend')
    const wear = (n: number) => s.action('p0', { type: 'appearance', n, id: 'p1', key: '' })
    const invalid = dyes.length * headgear.length * costumes.length
    wear(invalid - 1)
    for (const n of [-1, 0.5, NaN, invalid]) wear(n)
    s.setHero(s.mate('p0')!, 'rocky')
    s.phase = 'space'
    wear(1)
    expect(s.mate('p0')!.outfit).toBe(1)
    wear(invalid - 1)
    s.mate('p0')!.body.x = 55
    wear(0)
    const crew = s.view('p1').crew
    expect(crew.find((c) => c.id === 'p0')?.outfit).toBe(invalid - 1)
    expect(crew.find((c) => c.id === 'p1')?.outfit).toBe(0)
  })
  it('shares detail levels, preserves paint and restores the close model', () => {
    const triangles = (root: Object3D) => {
      let n = 0
      root.traverse((obj) => {
        if (obj instanceof Mesh) n += obj.geometry.index.count / 3
      })
      return n
    }
    const a = hero('quill'),
      b = hero('quill')
    outfitHero(a, 'quill', dyes.length + 2)
    expect(a.headgear?.parent).toBe(a.head)
    expect(b.headgear).toBeUndefined()
    const close = triangles(a.root)
    actorDetail(a.root, 20, 5)
    const distant = triangles(a.root)
    expect(distant).toBeLessThan(close * 0.65)
    expect(a.material.userData.dye.value.getHex()).toBe(dyes[2][1])
    expect(b.material.userData.dye.value.getHex()).toBe(0)
    actorDetail(a.root, 1, 5)
    expect(triangles(a.root)).toBe(close)
    outfitHero(a, 'quill', 0)
    expect(a.headgear).toBeUndefined()
    a.material.dispose()
    b.material.dispose()
    dropModels()
  })
})
