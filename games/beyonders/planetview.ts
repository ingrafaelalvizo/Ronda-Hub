// A whole planet surface on screen: terrain, plants, buildings, water, sky and weather, built a slice per frame.
import * as T from 'three'
import type { World } from '../common/stage'
import { planets, type Side } from './data'
import type { Ground } from './ground'
import { PlanetBuild } from './planet-build'
import { PlanetFlora } from './planet-flora'
import { PlanetSky } from './planet-sky'
import { PlanetTerrain } from './planet-terrain'

export class PlanetView {
  ready = 0 // 0..1, playable from 1. Distant places keep filling in a little later
  root = new T.Group()
  terrain: PlanetTerrain
  flora: PlanetFlora
  build: PlanetBuild
  sky: PlanetSky
  private jobs: { run: Generator<void>; weight: number }[]
  private done = 0
  private total: number
  private steps = 0
  private gone = false
  private shown = false

  constructor(
    readonly w: World,
    readonly g: Ground,
  ) {
    const tier = w.pipe.tier,
      sun = new T.Vector3(...planets[g.id].light.dir).normalize()
    this.terrain = new PlanetTerrain(g, [sun.x, sun.y, sun.z], tier)
    this.sky = new PlanetSky(w, g, this.terrain.height, tier)
    this.flora = new PlanetFlora(g, this.terrain, tier)
    this.build = new PlanetBuild(g, tier === 'low' ? 1 : tier === 'medium' ? 2 : 3)
    this.root.add(this.terrain.mesh, this.sky.root, this.flora.root, this.build.root)
    void this.warm()
    const from = w.camera.position.lengthSq() > 1 ? w.camera.position : g.pad
    this.jobs = [
      { run: this.terrain.prepare(), weight: 3 },
      { run: this.flora.prepare(), weight: 1 },
      { run: this.build.prepare(from), weight: 6 },
    ]
    this.total = this.jobs.reduce((n, j) => n + j.weight, 0)
    Object.assign(w.look, {
      exposure: 1,
      bloom: 0.5,
      shafts: g.id === 'veyra' ? 0.55 : g.id === 'nerith' ? 0 : 0.3,
      ao: 0.8,
      aoRadius: 1.2,
      aoFar: 70,
      saturation: 1.06,
      ...looks[g.id],
    })
  }
  // Shader programs compile in parallel off the main thread. Nothing is drawn before they are there.
  private async warm() {
    const { renderer, scene, camera } = this.w,
      target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType }),
      extras = new T.Group(),
      old = renderer.getRenderTarget()
    extras.add(...this.flora.samples(), this.build.sample())
    this.root.add(extras)
    renderer.setRenderTarget(target)
    const done = renderer.compileAsync(this.root, camera, scene)
    renderer.setRenderTarget(old)
    this.root.remove(extras)
    await Promise.race([done, new Promise((next) => setTimeout(next, 6000))]).catch(() => {})
    extras.clear()
    target.dispose()
    if (this.gone) return
    this.shown = true
    scene.add(this.root)
  }
  private work(ms: number) {
    const end = performance.now() + ms
    while (this.jobs.length && performance.now() < end) {
      const job = this.jobs[0]
      this.steps++
      if (job.run.next().done) {
        this.done += job.weight
        this.jobs.shift()
        this.steps = 0
      }
    }
    const inner = this.jobs.length ? (1 - Math.exp(-this.steps / 60)) * this.jobs[0].weight : 0
    this.ready = this.jobs.length || !this.shown ? Math.min(0.99, (this.done + inner) / this.total) : 1
  }
  update(dt: number, t: number, eye: T.Vector3) {
    if (this.ready < 1) this.work(18)
    const c = this.w.camera
    c.updateMatrixWorld()
    this.terrain.update(c, t)
    this.flora.update(c)
    this.build.update(dt, eye, planets[this.g.id].sky.fog * 1.05)
    this.sky.update(dt, t, eye)
  }
  banner(townId: string, side: Side) {
    this.build.banner(townId, side)
  }
  dispose() {
    this.gone = true
    this.jobs = []
    this.terrain.dispose()
    this.flora.dispose()
    this.build.dispose()
    this.sky.dispose()
    this.root.removeFromParent()
  }
}
const looks: Partial<Record<Ground['id'], Partial<World['look']>>> = {
  kharat: { exposure: 0.92, saturation: 1.1 },
  veyra: { exposure: 1.12, bloom: 0.7 },
  nerith: { exposure: 1.05, saturation: 0.98 },
  morrow: { exposure: 1.3, bloom: 0.8, saturation: 0.96 },
  hyoth: { exposure: 0.9, bloom: 0.6 },
}
