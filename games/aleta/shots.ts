import * as T from 'three'
import type { World } from '../common/stage'
import type { Sfx } from '../common/audio'
import type { Shot } from './server'

type Line = { mesh: T.Object3D; tip: T.Object3D; from: T.Vector3; to: T.Vector3; age: number }
// Turns server events into sound, particles and camera hits.
export function shots(w: World) {
  const lines: Line[] = [],
    later: { at: number; run: () => void }[] = []
  const api = { recoil: undefined as ((id: string, power: number) => void) | undefined, update }
  let time = 0
  const stop = w.props.subscribe((e: Shot & { type?: string }) => {
    if (e?.type === 'fx' && Number.isFinite(e.x) && Number.isFinite(e.z)) play(e)
  })
  w.controller.signal.addEventListener('abort', stop)
  const wait = (s: number, run: () => void) => later.push({ at: time + s, run })
  // Rings that spread over the water.
  const disc = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    waves: { mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>; age: number; life: number; size: number }[] = []
  function wave(x: number, z: number, color: number, size: number, life: number) {
    if (waves.length > 12) return
    const mesh = new T.Mesh(
      disc,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { color: { value: new T.Color(color) }, f: { value: 0 } },
        vertexShader:
          'varying vec2 u; void main(){ u = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec2 u; uniform vec3 color; uniform float f; void main(){
          float r = length(u), k = smoothstep(.8, .97, r) * smoothstep(1., .97, r) + .16 * smoothstep(.3, .95, r) * step(r, .97);
          gl_FragColor = vec4(color * 1.6, k * (1. - f) * (1. - f)); }`,
      }),
    )
    mesh.position.set(x, 0.28, z)
    mesh.renderOrder = 6
    w.scene.add(mesh)
    waves.push({ mesh, age: 0, life, size: size / 2 })
  }
  function play(e: Shot) {
    const { x, z, n = 0 } = e,
      own = e.who === w.id,
      at = { x, y: 0.4, z }
    const sfx = (name: Sfx, gain = 1, rate = 1) => w.sfx(name, at, { gain, rate, range: 75 })
    const hop = (preset: 'splash' | 'foam' | 'magic' | 'sparks' | 'confetti' | 'shock', o = {}) =>
      w.fx.burst(preset, x, 0.4, z, o)
    const ring = (color: number, size: number, life = 0.6) => wave(x, z, color, size, life)
    switch (e.kind) {
      case 'bite':
        hop('splash', { n: 40, speed: 8 })
        w.fx.emit(x, 0.5, z, {
          sprite: 'smoke',
          n: 9,
          color: 0xff5a5a,
          size: 0.7,
          grow: 2.6,
          life: 1.1,
          speed: 2,
          spread: 1,
          drag: 2,
          alpha: 0.5,
        })
        sfx('crash', 0.5, 1.5)
        sfx('bump', 1)
        if (e.who) api.recoil?.(e.who, 1)
        if (own) {
          w.shake(0.6)
          w.look.hurt = 0.9
        } else w.shake(0.25)
        break
      case 'snap':
        hop('splash', { n: 12, speed: 5 })
        sfx('wood', 0.9, 0.7)
        break
      case 'charge':
        hop('splash', { n: 40, speed: 8 })
        sfx('dash', 1, 0.7)
        if (own) w.shake(0.25)
        break
      case 'dive':
        hop('splash', { n: 30, speed: 6 })
        hop('foam', { n: 12, size: 1 })
        sfx('plop', 1, 0.5)
        sfx('bubble', 1, 0.6)
        break
      case 'breach':
        hop('splash', { n: 90, speed: 12, spread: 0.4, size: 0.22, life: 1 })
        ring(0xffffff, 9)
        sfx('splash', 1.4, 0.7)
        sfx('whoosh', 1, 0.6)
        w.shake(own ? 0.4 : 0.3)
        break
      case 'slam':
        hop('splash', { n: 130, speed: 13, spread: 0.6, size: 0.24, life: 1.1, area: 1.6 })
        hop('foam', { n: 26, size: 1.3, speed: 4, area: 2 })
        ring(0xffffff, 15, 0.7)
        sfx('splash', 1.6, 0.5)
        sfx('explosion', 0.4, 1.3)
        w.shake(0.55)
        break
      case 'crash':
        w.fx.burst('dust', x, 0.8, z, { n: 26, size: 0.9, speed: 5 })
        hop('splash', { n: 40 })
        sfx('crash', 0.9, 0.7)
        sfx('thud', 1.2)
        w.shake(own ? 0.7 : 0.3)
        if (e.who) api.recoil?.(e.who, 1)
        break
      case 'harpoon': {
        const from = new T.Vector3(x, 0.8, z),
          to = new T.Vector3(e.tx ?? x, 0.5, e.tz ?? z)
        const g = w.group(w.scene)
        const cord = w.part(g, 0xfff2cf, 0, 0, 0.5, 0.05, 0.05, 1, 'box', { bevel: 0 })
        const tip = w.group(g)
        w.part(tip, 0xd8e4ea, 0, 0, -0.4, 0.1, 0.1, 1.5, 'box', { metal: 0.8, rough: 0.3 })
        w.part(tip, 0x7df3ff, 0, 0, 0.4, 0.3, 0.7, 0.3, 'cone', { glow: 2.5 }).rotation.x = Math.PI / 2
        lines.push({ mesh: g, tip, from, to, age: 0 })
        g.userData.cord = cord
        sfx('shot', 0.35, 1.5)
        sfx('swipe', 0.8)
        w.fx.burst('flash', x, 0.8, z, { color: 0x9ff6ff, size: 1.3 })
        if (own) w.shake(0.12)
        if (!n)
          wait(0.13, () => {
            w.fx.burst('splash', to.x, 0.2, to.z, { n: 18 })
            w.sfx('plop', to)
          })
        break
      }
      case 'stun':
        wait(0.12, () => {
          w.fx.burst('sparks', x, 0.6, z, { n: n ? 60 : 34, color: [0x8df5ff, 0xffffff], to: 0x3a8cff })
          ring(0x8df5ff, n ? 14 : 9)
          sfx('laser', 0.8, 0.6)
          sfx(n ? 'powerup' : 'hit', 0.8)
          w.shake(own ? 0.55 : 0.2)
          if (e.who) api.recoil?.(e.who, n ? 1.6 : 1)
        })
        break
      case 'sonar':
        ring(0x7de8ff, 34, 1.5)
        wait(0.25, () => ring(0x7de8ff, 34, 1.5))
        w.audio.play('sonar', { gain: own ? 1 : 0.8 })
        break
      case 'decoy':
        hop('splash', { n: 14 })
        sfx('pop', 1, 1.5)
        sfx('servo', 1, 2.4)
        break
      case 'duck':
        w.fx.emit(x, 0.8, z, {
          sprite: 'chip',
          n: 26,
          color: [0xffd23c, 0xffeb8a, 0xff7a2e],
          size: 0.22,
          life: 1.4,
          speed: 7,
          spread: 0.7,
          dir: [0, 1, 0],
          gravity: 9,
          spin: 8,
        })
        sfx('pop', 1.4, 0.8)
        sfx('servo', 1.4, 3)
        break
      case 'raft':
        hop('foam', { n: 10, size: 0.9 })
        sfx('steam', 0.8)
        sfx('pop', 1, 0.7)
        break
      case 'pop':
        w.fx.emit(x, 0.6, z, {
          sprite: 'chip',
          n: 24,
          color: [0xff7a3d, 0xfff3dc],
          size: 0.3,
          life: 1.2,
          speed: 8,
          spread: 0.8,
          dir: [0, 1, 0],
          gravity: 8,
          spin: 8,
        })
        sfx('blast', 0.7, 1.7)
        w.shake(own ? 0.4 : 0.15)
        break
      case 'tick':
        w.fx.burst('magic', x, 2, z, {
          n: n ? 22 : 10,
          color: n ? [0xffe66b, 0xffffff] : [0x7dffb0, 0xffffff],
        })
        sfx(n ? 'star' : 'coin', 0.8)
        break
      case 'sparks':
        w.fx.burst('sparks', x, 1.6, z, { n: 44 })
        sfx('clank', 1.6)
        ring(0xffc04a, 12)
        if (own) w.shake(0.35)
        break
      case 'deliver':
      case 'done':
        w.fx.burst('confetti', x, 2.4, z, {
          n: e.kind === 'done' ? 70 : 24,
          color: [0x7dffb0, 0xffe66b, 0xffffff],
        })
        ring(0x7dffb0, 15, 0.9)
        w.audio.play(e.kind === 'done' ? 'success' : 'place', { gain: own ? 1 : 0.6 })
        break
      case 'pick':
      case 'drop':
        hop('splash', { n: 10, speed: 3 })
        sfx(e.kind === 'pick' ? 'pick' : 'plop')
        break
      case 'supply':
        w.fx.burst('magic', x, 0.9, z, { n: 18 })
        sfx('powerup', 0.7)
        break
      case 'jet':
        hop('foam', { n: 12, size: 0.9, speed: 3 })
        sfx('whoosh', 1, 1.2)
        break
      case 'sting':
        w.fx.burst('sparks', x, 0.5, z, { n: 20, color: [0xff86d0, 0xffffff], to: 0xb060ff, speed: 5 })
        sfx('relay', 1.3)
        sfx('laser', 0.6, 1.6)
        if (own) w.shake(0.25)
        break
      case 'down':
        w.audio.play(own ? 'powerdown' : 'alarm', { gain: 0.6 })
        break
      case 'saved':
        w.fx.burst('magic', x, 1, z, { n: 30, color: [0x9dffb8, 0xffffff] })
        ring(0x9dffb8, 9)
        sfx('success', 0.7)
        break
      case 'caught':
        hop('foam', { n: 30, size: 1.2, area: 1.4 })
        w.fx.emit(x, 1, z, {
          sprite: 'chip',
          n: 22,
          color: 0xffffff,
          size: 0.2,
          life: 2.2,
          speed: 4,
          spread: 0.6,
          dir: [0, 1, 0],
          gravity: 1.4,
          drag: 1.4,
          spin: 5,
        })
        w.audio.play(own ? 'fail' : 'bell', { gain: 0.6, rate: own ? 1 : 0.6 })
        break
      case 'squawk':
        w.fx.emit(x, 4.4, z, {
          sprite: 'ring',
          n: 1,
          color: 0xfff0b0,
          size: 1,
          grow: 12,
          life: 0.6,
          speed: 0,
          add: 0.5,
        })
        sfx('servo', 1.4, 3.4)
        wait(0.14, () => sfx('servo', 1.4, 2.9))
        break
      case 'splat':
        w.fx.emit(x, 4, z, {
          sprite: 'drop',
          n: 8,
          color: 0xf6fbf0,
          size: 0.4,
          life: 0.35,
          speed: 9,
          dir: [0, -1, 0],
          spread: 0.1,
          stretch: 0.03,
        })
        wait(0.28, () => {
          w.fx.burst('splash', x, 0.6, z, { n: n ? 40 : 14, color: 0xf6fbf0, speed: 5, size: 0.24 })
          sfx('plop', 1.4, 0.6)
        })
        break
      case 'fish':
        w.fx.burst('magic', x, 1, z, { n: 20, color: 0xffd65a })
        w.audio.play('coin')
        break
      case 'boat':
        w.audio.play('bell', { gain: 0.9, rate: 0.5 })
        w.audio.play('alarm', { gain: 0.5 })
        break
      case 'aboard':
        w.fx.burst('confetti', x, 1.5, z, { n: 60 })
        w.audio.play('cheer', { gain: own ? 0.9 : 0.5 })
        break
    }
  }
  function update(dt: number) {
    time += dt
    for (let i = later.length - 1; i >= 0; i--) if (later[i].at <= time) later.splice(i, 1)[0].run()
    for (let i = waves.length - 1; i >= 0; i--) {
      const q = waves[i],
        f = (q.age += dt) / q.life
      if (f >= 1) {
        q.mesh.removeFromParent()
        q.mesh.material.dispose()
        waves.splice(i, 1)
        continue
      }
      q.mesh.material.uniforms.f.value = f
      q.mesh.scale.setScalar(0.5 + q.size * (1 - (1 - f) ** 2.2))
    }
    for (let i = lines.length - 1; i >= 0; i--) {
      const q = lines[i]
      q.age += dt
      const f = q.age < 0.13 ? q.age / 0.13 : Math.max(0, 1 - (q.age - 0.26) / 0.3)
      if (q.age > 0.56) {
        q.mesh.removeFromParent()
        lines.splice(i, 1)
        continue
      }
      const reach = q.from.distanceTo(q.to) * Math.min(1, f)
      q.mesh.position.copy(q.from)
      q.mesh.lookAt(q.to)
      q.tip.position.z = reach
      const cord = q.mesh.userData.cord as T.Object3D
      cord.scale.z = Math.max(0.01, reach)
      cord.position.z = reach / 2
    }
  }
  return api
}
