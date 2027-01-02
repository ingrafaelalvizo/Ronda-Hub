// Rock, ice and water surfaces, plus the chunks that stream in around the caver.
import * as T from 'three'
import { noise, type Cave, type Crater } from './cave'
import { chunk, type Mesh } from './mesher'
import type { Ask } from './mesh.worker'

// Tileable relief: height, slope x, slope y and a second, broader height.
function relief() {
  const S = 512,
    h = new Float32Array(S * S),
    b = new Float32Array(S * S)
  const fold = (x: number, y: number, f: number, seed: number) => {
    // Sample noise on a torus, so the edges meet.
    const u = (x / S) * 6.2832,
      v = (y / S) * 6.2832,
      r = f / 6.2832
    return noise(Math.cos(u) * r + seed, Math.sin(u) * r + Math.cos(v) * r, Math.sin(v) * r + seed * 2)
  }
  // Broken rock is made of tilted plates. The highest plate wins, which leaves sharp creases between them.
  const plates = (n: number, seed: number, lean: number) => {
    const dice = (i: number, k: number) => (((Math.sin(i * k + seed) * 43758.5453) % 1) + 1) % 1
    return Array.from({ length: n }, (_, i) => ({ x: dice(i, 127.1) * S, y: dice(i, 311.7) * S, h: dice(i, 74.7) * 0.5, u: (dice(i, 269.5) - 0.5) * lean, v: (dice(i, 183.3) - 0.5) * lean }))
  }
  const big = plates(34, 1.3, 0.011),
    small = plates(190, 7.7, 0.02)
  const top = (list: typeof big, x: number, y: number, fall: number) => {
    let best = -1e9
    for (const p of list) {
      let dx = x - p.x,
        dy = y - p.y
      if (dx > S / 2) dx -= S
      else if (dx < -S / 2) dx += S
      if (dy > S / 2) dy -= S
      else if (dy < -S / 2) dy += S
      const d = p.h + dx * p.u + dy * p.v - (Math.abs(dx) + Math.abs(dy)) * fall
      if (d > best) best = d
    }
    return best
  }
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const wx = fold(x, y, 7, 3) * 16,
        wy = fold(x, y, 7, 23) * 16
      let v = 0
      for (const [f, a, s] of [[13, 0.3, 9], [34, 0.22, 17], [80, 0.16, 31]]) v += fold(x, y, f, s) * a
      const wrap = (n: number) => ((n % S) + S) % S
      h[y * S + x] = 0.34 + top(big, wrap(x + wx), wrap(y + wy), 0.0055) * 0.75 + top(small, x, y, 0.014) * 0.24 + v * 0.34
      b[y * S + x] = 0.5 + fold(x, y, 4, 50) * 0.5 + fold(x, y, 9, 70) * 0.25
    }
  const data = new Uint8Array(S * S * 4)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x,
        q = (a: number, c: number) => h[((c + S) % S) * S + ((a + S) % S)]
      const clip = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
      data.set([clip(h[i] * 255), clip(128 + (q(x - 1, y) - q(x + 1, y)) * 760), clip(128 + (q(x, y - 1) - q(x, y + 1)) * 760), clip(b[i] * 255)], i * 4)
    }
  const t = new T.DataTexture(data, S, S)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}
export const clock = { value: 0 }
function rockMaterial(map: T.Texture) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 })
  m.customProgramCacheKey = () => 'cavern-rock'
  m.onBeforeCompile = (s) => {
    s.uniforms.relief = { value: map }
    s.uniforms.clock = clock
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 tint; attribute vec4 glow; varying vec4 vTint; varying vec3 vGlow, vAt, vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = tint; vGlow = glow.rgb * glow.rgb * 1.62; vAt = position; vFace = normal;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D relief; uniform float clock; varying vec4 vTint; varying vec3 vGlow, vAt, vFace;
        vec4 gHi, gLo; vec3 gBump; float gHeight, gIce, gMine, gWet;
        vec4 tri(vec3 p, vec3 w, out vec3 bump){
          vec4 a = texture2D(relief, p.zy), b = texture2D(relief, p.xz), c = texture2D(relief, p.xy);
          vec2 na = a.yz * 2. - 1.004, nb = b.yz * 2. - 1.004, nc = c.yz * 2. - 1.004;
          bump = vec3(0., na.y, na.x) * w.x + vec3(nb.x, 0., nb.y) * w.y + vec3(nc.x, nc.y, 0.) * w.z;
          return a * w.x + b * w.y + c * w.z;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 face = normalize(vFace), w = pow(abs(face), vec3(5.)); w /= w.x + w.y + w.z;
        gIce = vTint.y; gMine = vTint.z; gWet = vTint.w;
        vec3 bigBump, tinyBump;
        vec3 p = vAt; p.y *= mix(1.25, .7, gIce);
        gLo = tri(p * .19, w, bigBump);
        gHi = tri(p * .83 + .37, w, tinyBump);
        float fine = 1. / (1. + dot(fwidth(vAt), vec3(1.)) * 9.);
        gBump = bigBump * .8 + tinyBump * .62 * fine;
        gHeight = gLo.x * .65 + gHi.x * .35;
        float layer = .5 + .5 * sin(vAt.y * 5.2 + gLo.w * 7. + gLo.x * 3.), broad = gLo.w;
        vec3 lime = mix(vec3(.19,.165,.14), vec3(.46,.4,.32), smoothstep(.25, .85, gHeight));
        lime = mix(lime, vec3(.33,.22,.14), smoothstep(.55, .85, broad) * .65);
        lime *= .8 + layer * .28;
        vec3 coal = mix(vec3(.07,.062,.058), vec3(.25,.2,.165), smoothstep(.25, .9, gHeight));
        coal = mix(coal, vec3(.28,.13,.06), smoothstep(.62, .9, broad) * .55);
        vec3 ice = mix(vec3(.16,.34,.46), vec3(.66,.82,.9), smoothstep(.2, .8, gHeight * .55 + broad * .5));
        ice = mix(ice, vec3(.9,.95,.98), smoothstep(.55, .95, face.y) * .75);
        vec3 stone = mix(mix(lime, coal, gMine), ice, gIce);
        // Dust settles on ledges, damp darkens the low parts.
        stone = mix(stone, stone * vec3(1.25,1.16,1.02) + .012, smoothstep(.6, .95, face.y) * (1. - gIce) * .7);
        float damp = clamp(gWet * .9 + smoothstep(.55, .3, broad) * .45 * (1. - gMine), 0., 1.);
        stone *= 1. - damp * .42 * (1. - gIce);
        diffuseColor.rgb = stone * mix(.55, 1., gHeight) * (.35 + .65 * vTint.x);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = mix(.94 - damp * .68, .16 + gHi.x * .3, gIce);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ // Sediment makes little steps in the walls
          float bed = vAt.y * 3.1 + gLo.w * 5. + gLo.x * 2.2; face.y += (cos(bed) * .2 + cos(bed * 2.7) * .12) * (1. - abs(face.y)) * (1. - gIce) * (1. - gMine * .5);
          vec3 wn = normalize(face + gBump * mix(1.25, .38, gIce)); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance += diffuseColor.rgb * vGlow * 1.7 + gIce * vec3(.002,.007,.011) * vTint.x;
         totalEmissiveRadiance += gIce * vGlow * .1;`,
      )
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vTint.x * vTint.x; reflectedLight.indirectSpecular *= vTint.x * vTint.x;')
  }
  return m
}
export function waterMaterial(flow = false) {
  const m = new T.MeshStandardMaterial({ color: flow ? 0x5f8790 : 0x0b2a30, roughness: 0.08, metalness: 0.1, transparent: true, opacity: flow ? 0.55 : 0.84, side: T.DoubleSide, depthWrite: false })
  m.customProgramCacheKey = () => 'cavern-water' + flow
  m.onBeforeCompile = (s) => {
    s.uniforms.clock = clock
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec2 vRun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz; vRun = uv;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float clock; varying vec3 vAt; varying vec2 vRun;
        float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1)), f.x), f.y); }
        float wave(vec2 p){ ${flow ? 'return n2(vec2(p.x * 5., p.y * 1.3 - clock * 3.2)) * .6 + n2(vec2(p.x * 13., p.y * 3.1 - clock * 5.)) * .4;' : 'return n2(p * .9 + clock * .16) * .5 + n2(p * 2.3 - clock * .21) * .32 + n2(p * 6.1 + clock * .3) * .18;'} }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ vec2 q = ${flow ? 'vRun' : 'vAt.xz'}; float e = .04, a = wave(q), bx = wave(q + vec2(e, 0.)), by = wave(q + vec2(0., e));
           vec3 wn = normalize(vec3((a - bx) * ${flow ? '5.' : '1.5'}, 1., (a - by) * ${flow ? '5.' : '1.5'})); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz) * (gl_FrontFacing ? 1. : -1.);
           ${flow ? 'float foam = smoothstep(.56, .86, a); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.93,.95), foam); diffuseColor.a = mix(diffuseColor.a, .95, foam) * smoothstep(0., .14, vRun.x) * smoothstep(1., .86, vRun.x);' : ''} }`,
      )
  }
  return m
}

type Slot = { x: number; y: number; z: number; version: number; state: 'none' | 'wait' | 'ready'; stale: boolean; mesh?: T.Mesh }
export class Terrain {
  group = new T.Group()
  material: T.MeshStandardMaterial
  private map = relief()
  private slots = new Map<string, Slot>()
  private workers: { w: Worker; busy: number }[] = []
  private order: [number, number, number][] = []
  private clock = 0
  private list: string[] = []
  private dead = false
  constructor(
    scene: T.Object3D,
    readonly cave: Cave,
    private reach = 5,
  ) {
    this.material = rockMaterial(this.map)
    scene.add(this.group)
    for (let x = -reach; x <= reach; x++)
      for (let y = -4; y <= 4; y++)
        for (let z = -reach; z <= reach; z++) if (Math.hypot(x, y * 1.15, z) <= reach + 0.3) this.order.push([x, y, z])
    this.order.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
    for (let i = 0; i < 2; i++) {
      const w = new Worker(new URL('./mesh.worker.ts', import.meta.url), { type: 'module' })
      const o = { w, busy: 0 }
      w.onmessage = (e: MessageEvent<{ key: string; version: number; mesh?: Mesh }>) => {
        o.busy--
        this.accept(e.data)
      }
      w.postMessage({ type: 'start', seed: cave.seed } satisfies Ask)
      this.workers.push(o)
    }
  }
  private accept({ key, version, mesh }: { key: string; version: number; mesh?: Mesh }) {
    const s = this.slots.get(key)
    if (!s || this.dead) return
    s.state = 'ready'
    if (version < s.version) s.stale = true
    if (s.mesh) {
      s.mesh.geometry.dispose()
      s.mesh.removeFromParent()
      s.mesh = undefined
    }
    if (!mesh) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(mesh.position, 3))
    g.setAttribute('normal', new T.BufferAttribute(mesh.normal, 3))
    g.setAttribute('tint', new T.BufferAttribute(mesh.tint, 4, true))
    g.setAttribute('glow', new T.BufferAttribute(mesh.glow, 4, true))
    g.setIndex(new T.BufferAttribute(mesh.index, 1))
    g.computeBoundingSphere()
    s.mesh = new T.Mesh(g, this.material)
    s.mesh.castShadow = s.mesh.receiveShadow = true
    s.mesh.matrixAutoUpdate = false
    this.group.add(s.mesh)
  }
  private redo(x: number, y: number, z: number, r: number) {
    for (const s of this.slots.values())
      if (Math.abs((s.x + 0.5) * chunk - x) < r + chunk / 2 && Math.abs((s.y + 0.5) * chunk - y) < r + chunk / 2 && Math.abs((s.z + 0.5) * chunk - z) < r + chunk / 2) {
        s.version++
        s.stale = true
      }
  }
  dig(c: Crater[]) {
    for (const o of this.workers) o.w.postMessage({ type: 'dig', craters: c } satisfies Ask)
    for (const k of c) this.redo(k.x, k.y, k.z, k.r + 1.5)
  }
  dim(id: number, x: number, y: number, z: number) {
    for (const o of this.workers) o.w.postMessage({ type: 'gone', ids: [id] } satisfies Ask)
    this.redo(x, y, z, 5)
  }
  // Ask for the closest missing chunks and drop the far ones.
  update(x: number, y: number, z: number, dt: number) {
    const cx = Math.floor(x / chunk),
      cy = Math.floor(y / chunk),
      cz = Math.floor(z / chunk)
    if ((this.clock -= dt) <= 0) {
      this.clock = 0.25
      for (const [k, s] of this.slots)
        if (Math.hypot(s.x - cx, s.y - cy, s.z - cz) > this.reach + 2.2 && s.state !== 'wait') {
          s.mesh?.geometry.dispose()
          s.mesh?.removeFromParent()
          this.slots.delete(k)
        }
      this.cave.reach(y)
      this.list = []
      for (const [dx, dy, dz] of this.order) {
        const sx = cx + dx,
          sy = cy + dy,
          sz = cz + dz,
          key = sx + ',' + sy + ',' + sz,
          s = this.slots.get(key)
        if (s && !s.stale) continue
        if (!s) {
          if (!this.cave.hollow(sx * chunk, sy * chunk, sz * chunk, chunk)) continue
          this.slots.set(key, { x: sx, y: sy, z: sz, version: 0, state: 'none', stale: true })
        }
        this.list.push(key)
      }
    }
    while (this.list.length) {
      const o = this.workers.reduce((a, b) => (b.busy < a.busy ? b : a))
      if (o.busy > 3) return
      const key = this.list.shift()!,
        s = this.slots.get(key)
      if (!s || !s.stale || s.state === 'wait') continue
      s.stale = false
      s.state = 'wait'
      o.busy++
      o.w.postMessage({ type: 'chunk', key, x: s.x, y: s.y, z: s.z, version: s.version } satisfies Ask)
    }
  }
  // True once the rock around a point can be drawn.
  ready(x: number, y: number, z: number) {
    for (const [dx, dy, dz] of this.order) {
      if (Math.hypot(dx, dy, dz) > 1.8) return true
      const sx = Math.floor(x / chunk) + dx,
        sy = Math.floor(y / chunk) + dy,
        sz = Math.floor(z / chunk) + dz,
        s = this.slots.get(sx + ',' + sy + ',' + sz)
      if (s ? s.state !== 'ready' : this.cave.hollow(sx * chunk, sy * chunk, sz * chunk, chunk)) return false
    }
    return true
  }
  dispose() {
    this.dead = true
    for (const o of this.workers) o.w.terminate()
    this.map.dispose()
    this.material.dispose()
  }
}
