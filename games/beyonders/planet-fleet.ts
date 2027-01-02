// The war in orbit, far outside the reach of any ship: fleets that trade fire, burning giants and drifting wreckage.
import * as T from 'three'
import { Clay } from '../galaxykeepers/clay'
import { rng } from '../common/net'
import { planets, type PlanetId } from './data'
import { matter, type Matter } from './matter'
import { instanced, mergeHulls, sparkMaterial, type Flight } from './planet-battle'
import { groundTextures } from './planet-textures'
import type { Rock } from './sector'

// az 0 looks along +z, away from the planet. The planet fills the sky around az 3.1.
const far = 9000
const ship = (
  hull: Flight['hull'],
  az: number,
  up: number,
  yaw: number,
  size: number,
  burn = 0,
  roll = 0,
  pitch = 0,
): Flight => ({ hull, az, up, yaw, size: size * 2.5, burn, roll, pitch, far })
const fleets: Record<PlanetId, { ships: Flight[]; war: number }> = {
  solace: {
    war: 1,
    ships: [
      ship('leviathan', 2.45, 0.2, 0.9, 2.6, 0, 0.1),
      ship('leviathan', 2.2, 0.05, 1.1, 2, 0),
      ship('harrow', 2.62, 0.08, 0.7, 2.4),
      ship('citadel', 1.62, 0.12, -1, 2.8, 0.5, -0.12),
      ship('citadel', 1.34, 0.24, -1.2, 2),
      ship('aurora', 1.8, 0.02, -0.8, 2.6, 0.3),
      ship('citadel', -0.7, -0.1, 0.5, 2.4, 1, 0.8, 0.4),
      ship('leviathan', 0.25, 0.1, 1.3, 1.7, 0.6, 0.4, 0.2),
      ship('aurora', -0.1, 0.02, -1, 1.9),
    ],
  },
  kharat: {
    war: 0.7,
    ships: [
      ship('leviathan', -2.3, 0.16, -0.8, 2.6),
      ship('harrow', -2.55, 0.06, -0.6, 2.6),
      ship('citadel', -1.5, 0.1, 1.2, 2.2, 0.8, 0.3),
      ship('aurora', -1.72, 0.2, 0.9, 2.6),
      ship('leviathan', 1.1, -0.16, 0.9, 3, 1, 1.1, -0.3),
    ],
  },
  veyra: {
    war: 0.25,
    ships: [
      ship('citadel', 1.9, -0.12, 0.6, 3.2, 0.9, 0.9, 0.3),
      ship('leviathan', -2, 0.24, 1, 1.5),
      ship('harrow', -1.85, 0.18, 1.1, 1.8),
      ship('leviathan', 0.15, 0.06, 0.8, 2.4, 0.8, -0.5, 0.25),
    ],
  },
  nerith: {
    war: 0.8,
    ships: [
      ship('citadel', 2.3, 0.18, -1, 2.6),
      ship('citadel', 2.05, 0.05, -1.1, 1.8, 0.6),
      ship('aurora', 2.5, 0.05, -0.9, 2.4),
      ship('leviathan', 1.3, 0.14, 1.1, 2.8, 0.25),
      ship('harrow', 1.55, 0.25, 0.9, 2.4),
      ship('leviathan', -1.2, -0.14, 0.4, 2.6, 1, 0.7, 0.5),
      ship('citadel', 0.2, 0.12, 1.2, 1.9),
      ship('harrow', -0.15, 0.04, -1, 1.9),
    ],
  },
  morrow: {
    war: 1,
    ships: [
      ship('leviathan', 2.4, 0.2, 1, 3.2),
      ship('leviathan', 2.1, 0.02, 1.2, 2.4),
      ship('leviathan', -2.5, 0.22, -1, 2.2),
      ship('harrow', 2.62, 0.05, 0.9, 2.8),
      ship('citadel', 1.3, 0.14, -1.2, 2.6, 0.9, -0.3, 0.1),
      ship('aurora', 1.55, 0.03, -1, 2.8, 0.5),
      ship('citadel', -0.9, 0.1, 0.7, 2.6, 1, 0.9, 0.3),
      ship('leviathan', 0.2, 0.12, -1.1, 2.2),
      ship('aurora', -0.1, 0.04, 1, 2, 0.6, 0.3),
    ],
  },
  hyoth: {
    war: 0.12,
    ships: [
      // Nobody answers on any of these.
      ship('leviathan', 2.1, 0.12, 0.3, 3.4, 0.5, 0.7, 0.2),
      ship('citadel', -1.9, -0.06, 1.3, 3, 0.7, -0.8, 0.4),
      ship('aurora', 1.4, 0.3, 0.2, 2.6, 0.2, 1.2),
      ship('harrow', 0.1, -0.05, 1.4, 2.8, 0.6, -0.9, 0.3),
    ],
  },
}
const hull = (u: Record<string, T.IUniform>) =>
  new T.ShaderMaterial({
    uniforms: u,
    vertexShader: `attribute vec3 color; attribute vec2 info; varying vec3 vC, vN, vP; varying vec2 vI;
      void main(){ vC = color; vN = normal; vP = position; vI = info; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 vC, vN, vP; varying vec2 vI; uniform sampler2D soft; uniform vec3 sunDir, sunTint, haze; uniform float time;
      void main(){
        vec3 n = normalize(vN), q = abs(n); vec2 uv = q.y > max(q.x, q.z) ? vP.xz : q.x > q.z ? vP.zy : vP.xy;
        float skin = texture2D(soft, uv * .0011).a, plate = texture2D(soft, uv * .0062).b, fine = texture2D(soft, uv * .021).b;
        vec3 c = vC * (.5 + .7 * plate * (.6 + fine * .8)) * (sunTint * max(0., dot(n, sunDir)) * 2.6 + haze * .16);
        float rows = step(.8, fract(uv.y * .021)) * step(.5, fract(uv.x * .012 + floor(uv.y * .021) * .37)) * step(q.y, .7);
        c += vec3(1., .82, .6) * rows * .3 * step(.5, skin) * (1. - vI.y * .8) + vC * min(vI.x, 1.) * 1.3 * (1. - step(.95, vI.y));
        float heat = skin * .6 + plate * .5, wound = vI.y * smoothstep(.5, .6, heat);
        c = mix(c, vec3(.006), wound * .8) + vec3(2.6, .7, .16) * wound * smoothstep(.6, .7, heat) * (.6 + .4 * sin(time * 2.4 + vP.x * .01));
        gl_FragColor = vec4(mix(c, haze * .1, .22), 1.);
      }`,
  })
export class Fleet {
  root = new T.Group()
  private u = {
    soft: { value: undefined as unknown as T.Texture },
    sunDir: { value: new T.Vector3() },
    sunTint: { value: new T.Color() },
    haze: { value: new T.Color() },
    time: { value: 0 },
  }
  private ships = new T.Mesh(new T.BufferGeometry(), hull(this.u))
  private sparks = new T.Mesh(new T.BufferGeometry(), sparkMaterial(this.u))
  constructor() {
    for (const m of [this.ships, this.sparks]) {
      m.frustumCulled = false
      this.root.add(m)
    }
    this.ships.renderOrder = -860
    this.sparks.renderOrder = -855
  }
  enter(id: PlanetId, sun: T.Vector3, tint: number, haze: number) {
    this.u.soft.value = groundTextures().soft
    this.u.sunDir.value.copy(sun)
    this.u.sunTint.value.setHex(tint)
    this.u.haze.value.setHex(haze)
    const { ships, war } = fleets[id],
      r = rng(planets[id].seed + 5),
      from: number[] = [],
      to: number[] = [],
      look: number[] = [],
      dir = (az: number, up: number) => [
        Math.sin(az) * Math.cos(up) * far,
        Math.sin(up) * far,
        Math.cos(az) * Math.cos(up) * far,
      ],
      live = ships.filter((s) => s.burn < 1)
    this.ships.geometry.dispose()
    this.ships.geometry = mergeHulls(ships, 0)
    const red = (s: Flight) => s.hull === 'leviathan' || s.hull === 'harrow'
    for (let i = 0; i < Math.round(110 * war); i++) {
      const a = live[Math.floor(r() * live.length)],
        foes = live.filter((s) => red(s) !== red(a) && Math.abs(s.az - a.az) < 1.9),
        b = foes[Math.floor(r() * foes.length)]
      if (!b) continue
      from.push(...dir(a.az + (r() - 0.5) * 0.14, a.up + (r() - 0.5) * 0.03))
      to.push(...dir(b.az + (r() - 0.5) * 0.2, b.up + (r() - 0.5) * 0.08))
      look.push(3 + r() * 5, r(), red(a) ? 1 : 2, 9 + r() * 9)
    }
    for (let i = 0; i < Math.round(26 * war) + 3; i++) {
      const s = ships[Math.floor(r() * ships.length)]
      from.push(...dir(s.az + (r() - 0.5) * 0.3, s.up + (r() - 0.5) * 0.12))
      to.push(0, 0, 0)
      look.push(4 + r() * 11, r(), 0, 120 + r() * 330)
    }
    this.sparks.geometry.dispose()
    this.sparks.geometry = instanced({
      from: { size: 3, data: from },
      to: { size: 3, data: to },
      look: { size: 4, data: look },
    })
  }
  update(t: number, eye: T.Vector3) {
    this.u.time.value = t
    this.root.position.copy(eye)
  }
}
// Torn plates and girders that tumble among the rocks. Too small to hurt a ship.
let scraps: T.BufferGeometry[] | undefined
const scrapShapes = () => {
  if (scraps) return scraps
  const metal = { metal: 0.65, rough: 0.55 }
  scraps = [0, 1].map((kind) => {
    const c = new Clay(),
      r = rng(60 + kind)
    // Plain sticks without the round ends of Clay.limb: there are hundreds of these.
    const up = new T.Vector3(0, 1, 0)
    const bar = (
      a: [number, number, number],
      b: [number, number, number],
      r: number,
      color = 0x4a4e54,
      sides = 4,
    ) => {
      const A = new T.Vector3(...a),
        d = new T.Vector3(...b).sub(A),
        g = new T.CylinderGeometry(r, r, d.length(), sides, 1)
      A.addScaledVector(d, 0.5)
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, d.normalize()))
      c.mesh(g, color, A.x, A.y, A.z, 1, 1, 1, metal)
      g.dispose()
    }
    if (kind === 0) {
      c.box(0x8d9094, 0, 0, 0, 5, 0.3, 3, metal).box(0x565a60, 1.4, 0.3, 0.4, 2, 0.5, 1.2, metal)
      for (let i = 0; i < 3; i++)
        bar([2, 0, -1 + i], [3.2 + r(), r() - 0.5, -1 + i + r() * 0.4], 0.12, 0x3a3d42)
    } else {
      for (const q of [-1, 1]) bar([-4, q * 0.5, 0], [4, q * 0.5, 0.3], 0.2)
      for (let i = 0; i < 5; i++) bar([-3.6 + i * 1.5, -0.5, 0], [-2.6 + i * 1.5, 0.5, 0.1], 0.11, 0x5f646b)
      bar([2.6, -0.6, -0.9], [3.8, 0.6, 0.9], 0.8, 0x6d7278, 7)
    }
    return c.build()
  })
  return scraps
}
// What the camera sees, with a margin for the turn it makes until the frame is drawn.
export class Sight {
  private cone = new T.Frustum()
  private both = new T.Matrix4()
  private eye = new T.Vector3()
  aim(camera: T.Camera) {
    camera.updateWorldMatrix(true, false)
    this.both.copy(camera.matrixWorld).invert().premultiply(camera.projectionMatrix)
    this.cone.setFromProjectionMatrix(this.both)
    this.eye.setFromMatrixPosition(camera.matrixWorld)
  }
  // Distance to a ball, or -1 when it is out of view.
  to(x: number, y: number, z: number, r: number) {
    const a = x - this.eye.x,
      b = y - this.eye.y,
      c = z - this.eye.z,
      d = Math.sqrt(a * a + b * b + c * c),
      wide = r + d * 0.08
    for (const { normal: n, constant } of this.cone.planes)
      if (n.x * x + n.y * y + n.z * z + constant < -wide) return -1
    return d
  }
}
export function debris(id: PlanetId, rocks: Rock[], skin: Matter) {
  const r = rng(planets[id].seed + 71),
    o = new T.Object3D(),
    n = rocks.length
  return scrapShapes().map((g) => {
    const m = new T.InstancedMesh(g, skin, n),
      all = new Float32Array(n * 16)
    for (let i = 0; i < n; i++) {
      const k = rocks[Math.floor(r() * rocks.length)],
        out = k.r * 1.1 + 12 + r() * 120,
        a = r() * 6.28,
        b = (r() - 0.5) * 1.6
      o.position.set(k.x + Math.cos(a) * out, k.y + Math.sin(b) * out * 0.7, k.z + Math.sin(a) * out)
      o.rotation.set(r() * 6, r() * 6, r() * 6)
      o.scale.setScalar(0.7 + r() ** 3 * 4.5)
      o.updateMatrix()
      o.matrix.toArray(all, i * 16)
    }
    m.frustumCulled = false
    // Smaller than a pixel beyond this.
    const pick = (sight: Sight) => {
      const to = m.instanceMatrix.array as Float32Array
      let c = 0
      for (let i = 0; i < n * 16; i += 16) {
        const d = sight.to(all[i + 12], all[i + 13], all[i + 14], 25)
        if (d < 0 || d > 5000) continue
        for (let j = 0; j < 16; j++) to[c * 16 + j] = all[i + j]
        c++
      }
      m.count = c
      m.visible = c > 0
      m.instanceMatrix.needsUpdate = true
    }
    return { m, pick }
  })
}
export const scrapSkin = () => {
  const m = matter({ wear: 0.9, panels: 0.9 })
  m.userData.u.hurt.value = 0.42
  return m
}
