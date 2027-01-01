// Water surface, terrain in chunks, and the light of each zone.
import * as T from 'three'
import { clamp } from '../common/net'
import type { World } from '../common/stage'
import type { Zone } from './data'
import { blend, sea, skin } from './forge'
import { floor, half, isles, noise, zoneAt } from './world'

type Mood = { near: number; gulf: number; far: number; clear: number; top: number }
// Underwater colour near the surface, deep colour, sight distance and absorption.
export const moods: Record<Zone, Mood> = {
  tropics: { near: 0x2fb9c4, gulf: 0x0b5f82, far: 92, clear: 0.024, top: 0xb5fff0 },
  open: { near: 0x1b77b8, gulf: 0x04243f, far: 84, clear: 0.026, top: 0x9fdcff },
  antarctica: { near: 0x4f9fb5, gulf: 0x0a3550, far: 76, clear: 0.028, top: 0xd9f6ff },
  fishing: { near: 0x3b8f86, gulf: 0x0b3b3c, far: 66, clear: 0.034, top: 0xd6f2c0 },
  jungle: { near: 0x4f9a6a, gulf: 0x123f33, far: 58, clear: 0.036, top: 0xe2f5b0 },
  sanctuary: { near: 0x45cdc9, gulf: 0x14749a, far: 100, clear: 0.018, top: 0xd9ffe8 },
}
const ground = (x: number, z: number, y: number, steep: number) => {
  const zone = zoneAt(x, z),
    n = noise(x * 0.09, z * 0.09),
    m = noise(x * 0.4, z * 0.4)
  if (zone === 'antarctica') {
    if (y > -1.2) return blend(blend(0xdcecf7, 0xffffff, n), 0x9db8cc, clamp((steep - 0.5) * 1.5, 0, 0.8))
    return blend(blend(0x5f6e78, 0x87949a, n), 0x36424c, clamp(steep * 0.7, 0, 1))
  }
  let c = blend(blend(0xe6cf98, 0xf7e6b8, m), 0xc2a874, clamp(-y / 60, 0, 1))
  if (zone === 'open') c = blend(c, 0x6a7688, 0.55)
  if (zone === 'fishing') c = blend(c, 0x8b8a68, 0.55)
  const isle = y > -3 && isles.find((i) => Math.hypot(i.x - x, i.z - z) < i.r * 1.4)
  if (isle && isle.look === 'volcano') {
    // Black sand, green slopes and a scorched cone.
    const high = clamp((y - 4) / 12, 0, 1),
      soil = y > 1.1 ? blend(0x3f3b39, 0x5d8a45, clamp(1.3 - high * 2 + n * 0.4, 0, 1)) : 0x4a4644
    return blend(soil, y > isle.top * 0.66 ? blend(0x6b3a2c, 0x8f4a32, m) : 0x37322f, clamp(high + (steep - 0.7) * 0.8, 0, 1))
  }
  if (zone === 'jungle') {
    // Silt under water, mud at the edge, dark soil and moss inland.
    c = blend(c, 0x6f6a45, y < 0.9 ? 0.72 : 0.3)
    if (y > 0.7) c = blend(c, blend(0x2f6b2f, 0x5c9a3c, m * 0.7 + n * 0.3), clamp((y - 0.7) * 1.1, 0, 1))
    return blend(c, 0x5c4a35, clamp((steep - 0.6) * 1.8, 0, 1))
  }
  if (y > 1.1) c = blend(c, blend(0x5fa14a, 0x86bf56, m), clamp((y - 1.1 + n * 0.8) * 0.9, 0, 1))
  else if (y < -2) c = blend(c, 0x6b8f5c, clamp((n - 0.62) * 3.2, 0, 0.55))
  return blend(c, blend(0x7a6d5c, 0x5a564f, m), clamp((steep - 0.55) * 2.2, 0, 1))
}
const size = 75,
  cells = 30
export class Ground {
  private chunks = new Map<string, T.Mesh>()
  private near = skin({ rough: 0.95 })
  onChunk?: (key: string, x: number, z: number) => void
  onDrop?: (key: string) => void
  constructor(readonly w: World) {
    const coarse = new T.Mesh(this.sheet(-half, -half, half * 2, 216), skin({ rough: 0.95, coarse: true }))
    coarse.frustumCulled = false
    w.scene.add(coarse)
  }
  private sheet(x0: number, z0: number, span: number, n: number) {
    const pos = new Float32Array((n + 1) ** 2 * 3),
      nor = new Float32Array(pos.length),
      col = new Float32Array(pos.length),
      index = new Uint32Array(n * n * 6),
      d = span / n,
      high = new Float32Array((n + 3) ** 2),
      c = new T.Color()
    for (let j = 0; j < n + 3; j++)
      for (let i = 0; i < n + 3; i++) high[j * (n + 3) + i] = floor(x0 + (i - 1) * d, z0 + (j - 1) * d)
    for (let j = 0, k = 0; j <= n; j++)
      for (let i = 0; i <= n; i++, k++) {
        const q = (j + 1) * (n + 3) + i + 1,
          x = x0 + i * d,
          z = z0 + j * d,
          gx = (high[q + 1] - high[q - 1]) / (2 * d),
          gz = (high[q + n + 3] - high[q - n - 3]) / (2 * d),
          l = Math.hypot(gx, 1, gz)
        pos.set([x, high[q], z], k * 3)
        nor.set([-gx / l, 1 / l, -gz / l], k * 3)
        c.setHex(ground(x, z, high[q], Math.hypot(gx, gz)))
        col.set([c.r, c.g, c.b], k * 3)
      }
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i < n; i++, k += 6) {
        const a = j * (n + 1) + i
        index.set([a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2], k)
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(pos, 3))
    g.setAttribute('normal', new T.BufferAttribute(nor, 3))
    g.setAttribute('color', new T.BufferAttribute(col, 3))
    g.setIndex(new T.BufferAttribute(index, 1))
    return g
  }
  // Builds at most `budget` chunks per call, nearest first.
  update(x: number, z: number, budget = 1) {
    const cx = Math.floor(x / size),
      cz = Math.floor(z / size),
      want: { key: string; i: number; j: number; d: number }[] = []
    for (let i = cx - 2; i <= cx + 2; i++)
      for (let j = cz - 2; j <= cz + 2; j++) {
        if (Math.abs(i * size + size / 2) > half + size || Math.abs(j * size + size / 2) > half + size)
          continue
        const d = Math.hypot((i + 0.5) * size - x, (j + 0.5) * size - z)
        if (d < 165) want.push({ key: i + ',' + j, i, j, d })
      }
    want.sort((a, b) => a.d - b.d)
    for (const q of want) {
      if (this.chunks.has(q.key)) continue
      if (budget-- <= 0) break
      const m = new T.Mesh(this.sheet(q.i * size, q.j * size, size, cells), this.near)
      m.receiveShadow = true
      this.w.scene.add(m)
      this.chunks.set(q.key, m)
      this.onChunk?.(q.key, q.i * size, q.j * size)
    }
    for (const [key, m] of this.chunks) {
      const [i, j] = key.split(',').map(Number)
      if (Math.hypot((i + 0.5) * size - x, (j + 0.5) * size - z) < 230) continue
      m.removeFromParent()
      m.geometry.dispose()
      this.chunks.delete(key)
      this.onDrop?.(key)
    }
  }
}
export const chunk = size
export const swell = (x: number, z: number, t: number) =>
  Math.sin(x * 0.09 + t * 0.9) * 0.16 +
  Math.sin(z * 0.13 - t * 0.75) * 0.13 +
  Math.sin((x + z) * 0.31 + t * 1.5) * 0.05

// One plane seen from both sides: reflections and foam from above, a bright rippling window from below.
export class Surface {
  mesh: T.Mesh
  u = {
    tide: sea.tide,
    sun: { value: new T.Vector3(0.4, 0.8, 0.3) },
    day: sea.sun,
    near: { value: new T.Color() },
    gulf: { value: new T.Color() },
    sky: { value: new T.Color() },
    top: { value: new T.Color() },
    far: { value: 400 },
    haze: { value: new T.Color() },
    map: { value: null as T.DataTexture | null },
  }
  constructor(w: World) {
    const n = 620,
      data = new Uint16Array(n * n)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++)
        data[j * n + i] = T.DataUtils.toHalfFloat(
          floor(((i + 0.5) / n - 0.5) * half * 2, ((j + 0.5) / n - 0.5) * half * 2),
        )
    const map = new T.DataTexture(data, n, n, T.RedFormat, T.HalfFloatType)
    map.minFilter = map.magFilter = T.LinearFilter
    map.needsUpdate = true
    this.u.map.value = map
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: this.u,
      vertexShader: `varying vec3 q; uniform float tide;
      void main(){ vec4 p = modelMatrix * vec4(position, 1.);
        float calm = 1. - smoothstep(90., 260., distance(p.xz, cameraPosition.xz));
        p.y += (sin(p.x * .09 + tide * .9) * .16 + sin(p.z * .13 - tide * .75) * .13 + sin((p.x + p.z) * .31 + tide * 1.5) * .05) * calm;
        q = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: `varying vec3 q; uniform sampler2D map; uniform float tide, day, far; uniform vec3 sun, near, gulf, sky, top, haze;
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float wave(vec2 p){ return n(p * .22 + tide * vec2(.22,.13)) * 1.5 + .62 * n(p * .62 - tide * vec2(.24,.36)) + .3 * n(p * 1.7 + tide * vec2(-.5,.4)) + .13 * n(p * 4.3 + tide * vec2(.7,.5)); }
      void main(){
        vec3 eye = cameraPosition - q; float dist = length(eye); eye /= dist;
        float fine = 1. - smoothstep(20., 170., dist), e = .16 + dist * .004;
        float a = wave(q.xz);
        vec3 nrm = normalize(vec3((a - wave(q.xz + vec2(e, 0.))) * (.35 + .65 * fine), e * 2.6, (a - wave(q.xz + vec2(0., e))) * (.35 + .65 * fine)));
        float fog = smoothstep(far * .25, far, dist);
        if (cameraPosition.y < q.y) {
          // From below: bright straight up, dark and reflective at a low angle.
          vec3 down = normalize(-eye + nrm * vec3(.55, 0., .55));
          float open = smoothstep(.36, .8, down.y);
          vec3 c = mix(mix(near, gulf, .25) * (.4 + day * .6), top * (.45 + 1.0 * day), open);
          float web = pow(1. - abs(sin(a * 7.2 + tide * .3)), 5.);
          c += top * web * (.12 + .8 * open) * day * fine;
          float disc = pow(max(0., dot(normalize(-eye + nrm * vec3(.32, 0., .32)), sun)), 90.);
          c += vec3(1., .96, .82) * disc * 5. * day;
          gl_FragColor = vec4(mix(c, haze, fog * .92), 1.);
          return;
        }
        vec2 uv = q.xz / ${(half * 2).toFixed(1)} + .5;
        float deep = max(0., -texture2D(map, clamp(uv, 0., 1.)).r);
        if (abs(q.x) > ${half}. || abs(q.z) > ${half}.) deep = 80.;
        float thick = 1. - exp(-deep * .24);
        vec3 body = mix(near * 1.25, gulf, smoothstep(.2, 1., thick)) * (.25 + .75 * day);
        float rim = .025 + .975 * pow(1. - max(0., dot(nrm, eye)), 5.);
        vec3 c = mix(body, sky, clamp(rim * 1.05, 0., .85));
        float glint = pow(max(0., dot(reflect(-sun, nrm), eye)), 240.);
        c += vec3(1., .93, .78) * glint * 7. * day;
        float edge = deep + (n(q.xz * 1.3 + tide * .25) - .5) * .5, roll = .42 + .2 * sin(tide * .8 + (q.x + q.z) * .1);
        float foam = smoothstep(roll, roll - .16, edge) * (.55 + .45 * n(q.xz * 4.));
        foam += .55 * (1. - smoothstep(0., .1, abs(edge - roll - .42))) * n(q.xz * 2.6 - tide * .2);
        foam += smoothstep(1.98, 2.2, a) * .4 * n(q.xz * 5.) * fine;
        c = mix(c, vec3(.95, 1., 1.) * (.2 + .8 * day), clamp(foam, 0., 1.));
        float alpha = mix(.35, .97, smoothstep(.05, .75, thick));
        alpha = max(max(alpha, rim), foam);
        gl_FragColor = vec4(mix(c, haze, fog), clamp(max(alpha, fog), 0., 1.));
      }`,
    })
    // Dense in the middle, wide at the rim.
    const g = new T.PlaneGeometry(2, 2, 110, 110).rotateX(-Math.PI / 2),
      p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++)
      p.setXYZ(
        i,
        Math.sign(p.getX(i)) * Math.abs(p.getX(i)) ** 2.1 * 1300,
        0,
        Math.sign(p.getZ(i)) * Math.abs(p.getZ(i)) ** 2.1 * 1300,
      )
    this.mesh = new T.Mesh(g, m)
    this.mesh.renderOrder = 950
    this.mesh.frustumCulled = false
    w.scene.add(this.mesh)
    w.controller.signal.addEventListener('abort', () => map.dispose())
  }
}
// Shafts of light that hang below the surface around the camera.
export class Beams {
  mesh: T.InstancedMesh
  private u = { tide: sea.tide, tint: { value: new T.Color() }, power: { value: 0 } }
  constructor(w: World) {
    const g = new T.PlaneGeometry(1, 1).translate(0, -0.5, 0)
    this.mesh = new T.InstancedMesh(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        uniforms: this.u,
        vertexShader: `varying vec2 q; varying float a; uniform float tide;
      void main(){ vec3 at = instanceMatrix[3].xyz; float seed = fract(at.x * .137 + at.z * .311);
        float wide = 1.6 + seed * 4.2, tall = 20. + seed * 24.;
        vec3 lean = normalize(vec3(-.32, -1., -.22)), eye = normalize(at - cameraPosition), side = normalize(cross(lean, eye));
        vec3 p = at + lean * tall * -position.y + side * position.x * wide * (1. - position.y * .7);
        q = vec2(position.x * 2., -position.y);
        float d = distance(at.xz, cameraPosition.xz);
        a = smoothstep(4., 14., d) * (1. - smoothstep(38., 62., d)) * (.35 + .65 * pow(.5 + .5 * sin(tide * (.35 + seed * .4) + seed * 40.), 2.));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
        fragmentShader: `varying vec2 q; varying float a; uniform vec3 tint; uniform float power, tide;
      void main(){ float s = max(0., 1. - abs(q.x)); s = s * s * (3. - 2. * s) * (.75 + .25 * sin(q.x * 9. + tide * .6));
        gl_FragColor = vec4(tint * s * pow(max(0., 1. - q.y), 1.5) * smoothstep(0., .04, q.y) * a * power, 1.); }`,
      }),
      42,
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 960
    w.scene.add(this.mesh)
  }
  update(eye: T.Vector3, tint: T.Color, power: number) {
    this.mesh.visible = power > 0.01
    if (!this.mesh.visible) return
    this.u.tint.value.copy(tint)
    this.u.power.value = power
    // One shaft per grid cell, so they stay put while the camera travels.
    const c = 17,
      ci = Math.round(eye.x / c),
      cj = Math.round(eye.z / c),
      m = new T.Matrix4()
    let n = 0
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 2; j++) {
        const x = ci + i,
          z = cj + j
        this.mesh.setMatrixAt(
          n++,
          m.makeTranslation(
            (x + noise(x * 7.1, z * 3.3) - 0.5) * c,
            0,
            (z + noise(x * 2.9 + 9, z * 8.7) - 0.5) * c,
          ),
        )
      }
    this.mesh.count = n
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
// Light, fog and grading for the place and hour. Values ease so crossing a border never flashes.
export class Climate {
  mood = {
    near: new T.Color(moods.tropics.near),
    gulf: new T.Color(moods.tropics.gulf),
    top: new T.Color(moods.tropics.top),
    far: 90,
    clear: 0.024,
  }
  day = 1
  below = true
  private c = new T.Color()
  private d = new T.Color()
  constructor(
    readonly w: World,
    readonly surface: Surface,
  ) {
    this.beams = new Beams(w)
  }
  private beams: Beams
  update(eye: T.Vector3, hour: number, dt: number, snap = false, prime = false) {
    const { w, mood } = this,
      m = moods[zoneAt(eye.x, eye.z)],
      f = snap ? 1 : 1 - Math.exp(-dt * 0.9),
      c = this.c,
      d = this.d
    mood.near.lerp(c.setHex(m.near), f)
    mood.gulf.lerp(c.setHex(m.gulf), f)
    mood.top.lerp(c.setHex(m.top), f)
    mood.far += (m.far - mood.far) * f
    mood.clear += (m.clear - mood.clear) * f
    // Day is long, the night never goes fully dark.
    const high = Math.sin(hour * Math.PI * 2 + 0.9)
    this.day = clamp(0.62 + high * 0.75, 0.16, 1)
    const dusk = clamp(1 - Math.abs(high + 0.32) * 3.2, 0, 1)
    sea.sun.value = this.day
    sea.clear.value = mood.clear * (prime ? 0.66 : 1)
    sea.gulf.value.copy(mood.gulf)
    sea.eye.value.copy(eye)
    const fog = w.scene.fog as T.Fog,
      u = w.skybox.uniforms,
      s = this.surface.u,
      depth = Math.max(0, -eye.y)
    this.below = eye.y < swell(eye.x, eye.z, sea.tide.value)
    s.near.value.copy(mood.near)
    s.gulf.value.copy(mood.gulf)
    s.top.value.copy(mood.top)
    if (this.below) {
      const dark = Math.exp(-depth * 0.022)
      c.copy(mood.gulf)
        .lerp(mood.near, 0.15 + 0.62 * dark)
        .multiplyScalar((0.22 + 0.78 * this.day) * (0.52 + 0.48 * dark))
      fog.color.copy(c)
      // Prime eyes resolve distant silhouettes without bringing daylight into the trench.
      fog.near = prime ? 14 : 1
      fog.far = prime
        ? 102 + 20 * dark + 12 * this.day
        : mood.far * (0.72 + 0.28 * this.day) * (0.72 + 0.28 * dark)
      u.horizon.value.copy(c)
      u.top.value.copy(c).lerp(mood.top, 0.42 * dark * this.day)
      u.ground.value.copy(c).multiplyScalar(0.45)
      sea.gloom.value = 0.45
      u.clouds.value = u.stars.value = 0
      u.size.value = 0.001
      u.glow.value = 0.35 * dark * this.day
      w.look.exposure = 1.05
      w.look.shafts = 0.55 * dark * this.day
      w.hemi.color.copy(mood.top)
      w.hemi.groundColor.copy(mood.near).multiplyScalar(0.7)
      w.hemi.intensity = (0.5 + 1.15 * this.day) * (0.62 + 0.38 * dark) + (prime ? 0.6 * (1 - dark) : 0)
      w.light.intensity = 3.1 * this.day * Math.exp(-depth * 0.02)
    } else {
      const polar = zoneAt(eye.x, eye.z) === 'antarctica'
      c.setHex(polar ? 0xd9ebf5 : 0xbfe3f2)
        .lerp(d.setHex(0xffb98a), dusk * 0.75)
        .multiplyScalar(0.1 + 0.9 * this.day)
      fog.color.copy(c)
      fog.near = 60
      fog.far = polar ? 330 : 520
      u.horizon.value.copy(c)
      u.top.value
        .setHex(0x3f8fd8)
        .lerp(d.setHex(0x5a4f9a), dusk * 0.6)
        .multiplyScalar(0.07 + 0.93 * this.day ** 1.4)
      u.ground.value.copy(c).multiplyScalar(0.7)
      sea.gloom.value = 0.7
      u.clouds.value = polar ? 0.62 : 0.45
      u.stars.value = clamp(0.5 - this.day, 0, 1) * 2
      u.size.value = 0.045
      u.glow.value = 1
      w.look.exposure = 1
      w.look.shafts = 0.3
      w.hemi.color.setHex(0xe8f6ff)
      w.hemi.groundColor.setHex(polar ? 0xbcd3e2 : 0x9fb5a0)
      w.hemi.intensity = 0.35 + 0.95 * this.day
      w.light.intensity = 3.4 * this.day
    }
    this.beams.update(eye, mood.top, this.below ? 0.34 * this.day * Math.exp(-depth * 0.035) : 0)
    w.light.color.setHex(0xfff1d8).lerp(d.setHex(0xff9a5a), dusk * 0.7)
    w.scene.environmentIntensity = (this.below ? 0.3 : 0.5) * this.day
    s.far.value = fog.far
    s.haze.value.copy(fog.color)
    s.sky.value.copy(u.horizon.value).lerp(u.top.value, 0.45)
    s.sun.value.copy(w.sunDir ?? w.light.position).normalize()
  }
}
