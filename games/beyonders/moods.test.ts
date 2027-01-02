import { createHash } from 'node:crypto'
import * as T from 'three'
import { afterEach, describe, expect, test } from 'vitest'
import { finalSource, type Grade } from '../common/render'
import { planetIds } from './data'
import { ground } from './ground'
import { areaOf, moodKeys, moodOf, Moods, neutral, roomOf } from './moods'
import { areas, zones } from './planet-zones'
import { resetPrefs, setPrefs } from './prefs'

const world = () => {
  const look = { exposure: 1, contrast: 1, vignette: 0, grain: 0, bloom: 1, threshold: 1, shafts: 0 },
    pipe = { look, grade: undefined as Grade | undefined }
  return { pipe, look, scene: { fog: new T.Fog(0, 1, 2) as T.Fog | null } }
}
const make = (w: ReturnType<typeof world>) =>
  new Moods(w as unknown as ConstructorParameters<typeof Moods>[0])
afterEach(() => resetPrefs())

describe('the shared last pass', () => {
  // Hash of the shader before grading existed. Twenty other games draw with it.
  test('is the same text when no game grades', () => {
    expect(createHash('sha256').update(finalSource()).digest('hex')).toBe(
      'eafd7a58465fff97d3634e0740b098be78fa786ac4eafd048667ef2e1ef469f2',
    )
  })
  test('takes the grading of this game', () => {
    const w = world()
    make(w)
    const s = finalSource(w.pipe.grade)
    expect(s).toContain(w.pipe.grade!.head + '\nvoid main(){')
    expect(s.indexOf(w.pipe.grade!.code)).toBeGreaterThan(s.indexOf('void main(){'))
  })
})
describe('moods', () => {
  test.each(moodKeys)('%s is complete', (key) => {
    const m = moodOf(key)
    for (const [k, v] of Object.entries(m)) {
      if (k === 'sound' || k === 'fog') continue
      for (const n of [v].flat()) expect(Number.isFinite(n), k).toBe(true)
    }
    expect(m.exposure).toBeGreaterThan(0.5)
    expect(m.exposure).toBeLessThan(2.6)
    expect(!!m.fog).toBe(key.startsWith('planet:'))
  })
  test('rooms follow their owner', () => {
    expect(moodOf(roomOf('hangar', 'republic'))).not.toEqual(moodOf(roomOf('hangar', 'separatist')))
    expect(moodKeys).toContain(roomOf('no such room', 'republic'))
    expect(moodOf('attic:republic')).toEqual(moodOf('corridor:republic'))
  })
  test('blend inside a planet and cut between places', () => {
    const w = world(),
      m = make(w),
      calm = moodOf('planet:kharat').exposure,
      front = moodOf('planet:kharat:front').exposure
    m.set('planet:kharat')
    m.update(0.016)
    expect(w.look.exposure).toBeCloseTo(calm)
    m.set('front')
    m.update(0.75)
    expect(w.look.exposure).toBeCloseTo((calm + front) / 2)
    m.update(1)
    expect(w.look.exposure).toBeCloseTo(front)
    m.set('space:morrow')
    m.update(0.016)
    expect(w.look.exposure).toBeCloseTo(moodOf('space:morrow').exposure)
  })
  test('obey the settings at once', () => {
    const w = world(),
      m = make(w)
    m.set('planet:morrow')
    m.update(0.016)
    expect(w.look.bloom).toBeGreaterThan(0)
    setPrefs({ mood: false, bloom: false })
    for (let i = 0; i < 200; i++) m.update(0.016)
    expect(w.look.bloom).toBe(0)
    expect(w.look.contrast).toBeCloseTo(neutral.contrast)
    expect((w.pipe.grade!.uniforms.moodGain as T.Vector3).toArray()).toEqual([1, 1, 1])
    // The place still decides how much light the camera takes.
    expect(w.look.exposure).toBeCloseTo(moodOf('planet:morrow').exposure)
  })
})
describe.each(planetIds.map((id) => [id]))('zones of %s', (id) => {
  const g = ground(id),
    z = zones(g)
  test('have fronts away from the pad and the towns', () => {
    expect(z.fronts.length).toBeGreaterThan(1)
    for (const f of z.fronts) {
      expect(Math.hypot(f.x - g.pad.x, f.z - g.pad.z)).toBeGreaterThan(f.r)
      for (const t of g.towns) expect(Math.hypot(f.x - t.x, f.z - t.z)).toBeGreaterThan(t.r)
    }
  })
  test('name every place', () => {
    for (const t of g.towns) expect(areaOf(id, t.x, t.z)).toBe('planet:' + id + ':town')
    for (const f of z.fronts) expect(areaOf(id, f.x, f.z)).toBe('planet:' + id + ':front')
    for (const [x, zz] of [
      [0, 0],
      [9999, -9999],
    ])
      expect(moodKeys).toContain(areaOf(id, x, zz))
    expect(Math.max(...z.area)).toBeLessThan(areas.length)
  })
})
