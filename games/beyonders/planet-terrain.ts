// The ground you see. Heights live in a texture, one patch grid is instanced at several sizes around the camera,
// and the fragment shader paints soil, rock, paths and paving from slope, height and the biome mask.
import * as T from 'three'
import type { Tier } from '../common/render'
import type { PlanetId, V3 } from './data'
import { half, side, step, type Ground } from './ground'
import { lampsInReach } from './matter'
import { groundTextures } from './planet-textures'
import { zoneSide, zoneStep, zones } from './planet-zones'

type Paint = {
  base: number
  base2: number
  biome: number // where the biome mask is high
  rock: number
  rock2: number
  high: number // snow caps, pale tops
  shore: number
  path: number
  pave: number
  rockAt: [number, number] // steepness (1 - normal.y) where rock shows
  highAt: [number, number] // metres
  strata?: number // layered cliffs
  ripple?: number // wind ripples
  ember?: number // glowing cracks where the mask is high
  ice?: number // smooth, shiny biome
  rough?: number
  litter: number // under trees: leaves, moss, needles
  mud: number // churned soil of a battlefield
  puddle: number // 0 dry .. 1 water, or glazed ice, in every crater
  coals?: number // craters that still glow
}
export const paints: Record<PlanetId, Paint> = {
  solace: {
    base: 0x4f5a2e,
    base2: 0x67683a,
    biome: 0x3f4f2b,
    rock: 0x7d7567,
    rock2: 0x4f4a42,
    high: 0x8f8873,
    shore: 0x7d6f52,
    path: 0x6f5d43,
    pave: 0x8d8678,
    rockAt: [0.16, 0.3],
    highAt: [165, 215],
    litter: 0x3f3a22,
    mud: 0x3a2f24,
    puddle: 0.9,
  },
  kharat: {
    base: 0xa08462,
    base2: 0xb39a78,
    biome: 0x80604a,
    rock: 0x8f5638,
    rock2: 0x5f3626,
    high: 0xa9805a,
    shore: 0xa07f55,
    path: 0x8f6b45,
    pave: 0x94795a,
    rockAt: [0.2, 0.34],
    highAt: [400, 500],
    strata: 1,
    ripple: 1,
    litter: 0x7a5c3c,
    mud: 0x54402f,
    puddle: 0.0,
    coals: 0.5,
  },
  veyra: {
    base: 0x2f3d20,
    base2: 0x414a27,
    biome: 0x433723,
    rock: 0x525a50,
    rock2: 0x30382f,
    high: 0x566248,
    shore: 0x3a3224,
    path: 0x4f3f2c,
    pave: 0x5f5240,
    rockAt: [0.2, 0.36],
    highAt: [120, 160],
    litter: 0x3b2c1a,
    mud: 0x40342a,
    puddle: 1,
  },
  nerith: {
    base: 0x8c8165,
    base2: 0x776f58,
    biome: 0x3a5330,
    rock: 0x4b5354,
    rock2: 0x2f3638,
    high: 0x475a37,
    shore: 0x6f684f,
    path: 0x6f6651,
    pave: 0x66717a,
    rockAt: [0.22, 0.4],
    highAt: [200, 260],
    litter: 0x4a4a30,
    mud: 0x4c483e,
    puddle: 1,
  },
  morrow: {
    base: 0x2f2c30,
    base2: 0x454145,
    biome: 0x2a2224,
    rock: 0x464248,
    rock2: 0x211f24,
    high: 0x6a6566,
    shore: 0x141113,
    path: 0x5a504d,
    pave: 0x575154,
    rockAt: [0.12, 0.3],
    highAt: [110, 190],
    ember: 1,
    rough: 0.72,
    litter: 0x2a2628,
    mud: 0x393337,
    puddle: 0.0,
    coals: 1,
  },
  hyoth: {
    base: 0xb9c8d6,
    base2: 0x9fb3c6,
    biome: 0x6f8da0,
    rock: 0x515f6c,
    rock2: 0x343f4b,
    high: 0xcfdbe6,
    shore: 0x93abbf,
    path: 0x7f8b96,
    pave: 0x6d7a86,
    rockAt: [0.24, 0.42],
    highAt: [230, 300],
    ripple: 0.55,
    ice: 1,
    litter: 0x8b9aa8,
    mud: 0x4a4f57,
    puddle: 0.55,
  },
}
const quads = 32,
  farStep = 40,
  farSide = 129,
  farHalf = 2560

export class PlanetTerrain {
  mesh: T.Mesh<T.InstancedBufferGeometry, T.MeshStandardMaterial>
  height: T.DataTexture
  info: T.DataTexture // normal x, normal z, path, biome
  shade: T.DataTexture // sun reaching the ground past hills, canopy above it
  soil: T.DataTexture // war, shade of leaves, wet soil, soot of towns
  private far: T.DataTexture
  private infoData = new Uint8Array(side * side * 4)
  private shadeData = new Uint8Array(side * side * 2).fill(255)
  private farData = new Float32Array(farSide * farSide)
  private patches: T.InstancedBufferAttribute
  private eye = { value: new T.Vector3() }
  private reach = { value: new T.Vector2() }
  private frustum = new T.Frustum()
  private matrix = new T.Matrix4()
  private box = new T.Box3()
  private bounds = new Map<number, [number, number]>()
  private max = 240
  uniforms: Record<string, { value: unknown }>

  constructor(
    readonly g: Ground,
    readonly sun: V3,
    tier: Tier,
  ) {
    const data = (
      d: Uint8Array | Float32Array,
      n: number,
      format: T.PixelFormat,
      type: T.TextureDataType,
      soft: boolean,
    ) => {
      const t = new T.DataTexture(d as never, n, n, format, type)
      t.magFilter = soft ? T.LinearFilter : T.NearestFilter
      t.minFilter = soft ? T.LinearFilter : T.NearestFilter
      t.needsUpdate = true
      return t
    }
    this.height = data(g.heights, side, T.RedFormat, T.FloatType, false)
    this.info = data(this.infoData, side, T.RGBAFormat, T.UnsignedByteType, true)
    this.shade = data(this.shadeData, side, T.RGFormat, T.UnsignedByteType, true)
    this.soil = data(zones(g).soil, zoneSide, T.RGBAFormat, T.UnsignedByteType, true)
    this.far = data(this.farData, farSide, T.RedFormat, T.FloatType, false)
    const near = tier === 'low' ? 150 : tier === 'medium' ? 190 : tier === 'high' ? 235 : 300
    this.reach.value.set(near, near * 2.1)
    const p = paints[g.id],
      c = (v: number) => ({ value: new T.Color(v) }),
      tex = groundTextures()
    this.uniforms = {
      heightMap: { value: this.height },
      infoMap: { value: this.info },
      shadeMap: { value: this.shade },
      farMap: { value: this.far },
      soilMap: { value: this.soil },
      softMap: { value: tex.soft },
      rockMap: { value: tex.rock },
      eye: this.eye,
      reach: this.reach,
      cBase: c(p.base),
      cBase2: c(p.base2),
      cBiome: c(p.biome),
      cRock: c(p.rock),
      cRock2: c(p.rock2),
      cHigh: c(p.high),
      cShore: c(p.shore),
      cPath: c(p.path),
      cPave: c(p.pave),
      cLitter: c(p.litter),
      cMud: c(p.mud),
      scars: { value: new T.Vector2(p.puddle, p.coals ?? 0) },
      bands: { value: new T.Vector4(...p.rockAt, ...p.highAt) },
      extra: { value: new T.Vector4(p.strata ?? 0, p.ripple ?? 0, p.ember ?? 0, p.ice ?? 0) },
      level: { value: new T.Vector2(g.water ?? -9999, p.rough ?? 0.95) },
      time: { value: 0 },
    }
    const geometry = new T.InstancedBufferGeometry()
    grid(geometry)
    this.patches = new T.InstancedBufferAttribute(new Float32Array(this.max * 4), 4)
    this.patches.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('tile', this.patches)
    geometry.instanceCount = 0
    this.mesh = new T.Mesh(geometry, this.material())
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = 20 // after buildings and trees, which hide much of it
    this.measure()
  }
  // Lowest and highest point of every patch, for culling.
  private measure() {
    const h = this.g.heights,
      n = 20
    const leaf: [number, number][] = []
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        let lo = 1e9,
          hi = -1e9
        for (let b = 0; b <= quads; b += 2)
          for (let a = 0; a <= quads; a += 2) {
            const v = h[(j * quads + b) * side + i * quads + a]
            if (v < lo) lo = v
            if (v > hi) hi = v
          }
        leaf.push([lo - 3, hi + 3])
      }
    const put = (x: number, z: number, s: number): [number, number] => {
      const k = s / 128
      let lo = 1e9,
        hi = -1e9
      for (let b = 0; b < k; b++)
        for (let a = 0; a < k; a++) {
          const q = leaf[(z + b) * n + x + a]
          lo = Math.min(lo, q[0])
          hi = Math.max(hi, q[1])
        }
      this.bounds.set(z * 10000 + x * 100 + k, [lo, hi])
      return [lo, hi]
    }
    for (const s of [128, 256, 512])
      for (let z = 0; z < n; z += s / 128) for (let x = 0; x < n; x += s / 128) put(x, z, s)
  }
  // Work that is spread over frames: normals, masks, distant land and baked light.
  *prepare(): Generator<void> {
    const { g } = this,
      h = g.heights,
      { mask, raw } = g.shape,
      out = this.infoData
    for (let j = 0; j < side; j++) {
      for (let i = 0; i < side; i++) {
        const k = j * side + i,
          dx = (h[i ? k - 1 : k] - h[i < side - 1 ? k + 1 : k]) / (step * 2),
          dz = (h[j ? k - side : k] - h[j < side - 1 ? k + side : k]) / (step * 2),
          l = Math.hypot(dx, dz, 1)
        out[k * 4] = (dx / l) * 127.5 + 127.5
        out[k * 4 + 1] = (dz / l) * 127.5 + 127.5
        out[k * 4 + 2] = g.roads[k]
        out[k * 4 + 3] = mask(i * step - half, j * step - half, h[k]) * 255
      }
      if (j % 16 === 15) yield
    }
    // Bare trodden soil under every roof, so no grass grows through a floor.
    for (const c of [...g.towns, ...g.sites]) {
      for (const o of g.solids(c.x, c.z, c.r + 12)) {
        const w = o.r ? o.r * 2 : (o.w ?? 0),
          d = o.r ? o.r * 2 : (o.d ?? 0),
          rise = o.y0 - g.height(o.x, o.z)
        if (Math.min(w, d) < 4.5 || Math.max(w, d) > 40 || rise < 1.8 || rise > 7) continue
        const e = Math.cos(o.yaw ?? 0),
          q = Math.sin(o.yaw ?? 0),
          far = Math.hypot(w, d) / 2 + step
        for (let j = Math.ceil((o.z - far + half) / step); j <= (o.z + far + half) / step; j++)
          for (let i = Math.ceil((o.x - far + half) / step); i <= (o.x + far + half) / step; i++) {
            if (i < 0 || j < 0 || i >= side || j >= side) continue
            const x = i * step - half - o.x,
              z = j * step - half - o.z,
              over = Math.max(Math.abs(x * e - z * q) - w / 2, Math.abs(x * q + z * e) - d / 2)
            // Interpolation needs one covered cell beyond the walls.
            const v = 190 * Math.min(1, Math.max(0, 1.6 - over / (step * 0.75)))
            const k = (j * side + i) * 4 + 2
            out[k] = Math.max(out[k], v)
          }
      }
      yield
    }
    for (let j = 0; j < farSide; j++) {
      for (let i = 0; i < farSide; i++)
        this.farData[j * farSide + i] = raw(i * farStep - farHalf, j * farStep - farHalf)
      if (j % 12 === 11) yield
    }
    // March toward the sun. Cells behind a hill lose direct light.
    const [sx, sy, sz] = this.sun,
      flat = Math.hypot(sx, sz),
      ux = sx / flat,
      uz = sz / flat,
      rise = sy / flat,
      top = h.reduce((a, b) => Math.max(a, b), -1e9),
      s = this.shadeData
    // Every second cell is enough for soft shadows, the rest is filled in between.
    for (let j = 0; j < side; j += 2) {
      for (let i = 0; i < side; i += 2) {
        const k = j * side + i,
          base = h[k] + 0.6
        let lit = 1
        for (let d = 2.4; d < 130; d *= 1.22) {
          const a = Math.round(i + ux * d),
            b = Math.round(j + uz * d),
            y = base + rise * d * step
          if (y > top || a < 0 || b < 0 || a >= side || b >= side) break
          const over = h[b * side + a] - y
          if (over > 0) {
            lit = Math.min(lit, 1 - over / (1.2 + d * 0.35))
            if (lit <= 0) break
          }
        }
        s[k * 2] = Math.max(0, lit) * 255
        if (i) s[k * 2 - 2] = (s[k * 2] + s[k * 2 - 4]) >> 1
      }
      if (j)
        for (let i = 0, k = (j - 1) * side; i < side; i++, k++)
          s[k * 2] = (s[(k - side) * 2] + s[(k + side) * 2]) >> 1
      if (j % 16 === 0) yield
    }
    // Trees darken the ground below them and a little down-sun.
    const wide: Record<string, number> = {
      oak: 4.5,
      poplar: 2,
      giant: 11,
      crown: 13,
      mid: 3.5,
      pine: 3,
      palm: 2.6,
      stack: 5,
      spire: 2.5,
      basalt: 2.5,
      bush: 1.5,
      icespike: 1.5,
    }
    const cover = new Float32Array(side * side)
    for (const p of g.plants) {
      const r = (wide[p.kind] ?? 0) * p.s
      if (!r) continue
      const x = (p.x - ux * r * 0.7 + half) / step,
        z = (p.z - uz * r * 0.7 + half) / step,
        q = r / step + 0.7
      for (let b = Math.max(0, Math.ceil(z - q)); b <= Math.min(side - 1, z + q); b++)
        for (let a = Math.max(0, Math.ceil(x - q)); a <= Math.min(side - 1, x + q); a++) {
          const d = Math.hypot(a - x, b - z) / q
          cover[b * side + a] += (1 - d) * (p.kind === 'bush' ? 0.5 : 1.3)
        }
    }
    for (let i = 0; i < cover.length; i++) s[i * 2 + 1] = 255 * Math.exp(-cover[i])
    this.info.needsUpdate = this.shade.needsUpdate = this.far.needsUpdate = true
  }
  update(camera: T.PerspectiveCamera, t: number) {
    this.uniforms.time.value = t
    const e = this.eye.value.copy(camera.position),
      a = this.patches.array as Float32Array,
      [r1, r2] = this.reach.value.toArray()
    this.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    let n = 0
    const put = (x: number, z: number, s: number, level: number) => {
      if (n < this.max) a.set([x, z, s, level], n++ * 4)
    }
    const visit = (i: number, j: number, s: number) => {
      const k = s / 128,
        x = i * 128 - half,
        z = j * 128 - half,
        [lo, hi] = this.bounds.get(j * 10000 + i * 100 + k)!
      this.box.min.set(x, lo, z)
      this.box.max.set(x + s, hi, z + s)
      if (!this.frustum.intersectsBox(this.box)) return
      const d = Math.hypot(
        Math.max(x - e.x, 0, e.x - x - s),
        Math.max(z - e.z, 0, e.z - z - s),
        Math.max(0, e.y - hi),
      )
      if (s > 128 && d < (s === 256 ? r1 : r2)) {
        const h = k / 2
        for (const [u, v] of [
          [0, 0],
          [h, 0],
          [0, h],
          [h, h],
        ])
          visit(i + u, j + v, s / 2)
      } else put(x, z, s, s === 128 ? 0 : s === 256 ? 1 : 2)
    }
    for (let j = 0; j < 20; j += 4) for (let i = 0; i < 20; i += 4) visit(i, j, 512)
    for (let j = -2; j < 2; j++)
      for (let i = -2; i < 2; i++) {
        if (i >= -1 && i < 1 && j >= -1 && j < 1) continue
        this.box.min.set(i * 1280, -60, j * 1280)
        this.box.max.set(i * 1280 + 1280, 420, j * 1280 + 1280)
        if (this.frustum.intersectsBox(this.box)) put(i * 1280, j * 1280, 1280, 9)
      }
    this.mesh.geometry.instanceCount = n
    this.patches.clearUpdateRanges()
    this.patches.addUpdateRange(0, n * 4)
    this.patches.needsUpdate = true
  }
  private material() {
    const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 })
    m.customProgramCacheKey = () => 'planet-terrain'
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms)
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec4 tile; uniform highp sampler2D farMap; uniform vec3 eye; uniform vec2 reach;
          varying vec3 vWorld; varying vec4 vFar;
          ${heightGlsl}
          float farAt(vec2 p){ ivec2 i = clamp(ivec2(floor((p + ${farHalf}.) / ${farStep}. + .5)), ivec2(0), ivec2(${farSide - 1})); return texelFetch(farMap, i, 0).r; }`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `vec2 q = position.xz * ${quads}.; float cellSize = tile.z / ${quads}.;
          vec2 flatp = tile.xy + q * cellSize; float h; vFar = vec4(0., 1., 0., 0.);
          if (tile.w > 5.) {
            h = farAt(flatp);
            vFar = vec4(normalize(vec3(farAt(flatp - vec2(${farStep}., 0.)) - farAt(flatp + vec2(${farStep}., 0.)), ${farStep * 2}., farAt(flatp - vec2(0., ${farStep}.)) - farAt(flatp + vec2(0., ${farStep}.)))), 1.);
          } else {
            // Slide odd corners onto the next coarser grid before the patch is swapped.
            if (tile.w < 1.5) {
              float far = tile.w < .5 ? reach.x : reach.y, k = smoothstep(far * .68, far * .97, distance(eye.xz, flatp));
              flatp -= mod(q, 2.) * cellSize * k;
            }
            h = heightAt(flatp);
          }
          vec3 objectNormal = vec3(0., 1., 0.);
          #ifdef USE_TANGENT
            vec3 objectTangent = vec3(tangent.xyz);
          #endif`,
        )
        .replace(
          '#include <begin_vertex>',
          'vec3 transformed = vec3(flatp.x, h - position.y * (4. + cellSize * .8), flatp.y); vWorld = transformed;',
        )
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vWorld; varying vec4 vFar;
          uniform sampler2D infoMap, shadeMap, softMap, rockMap, soilMap;
          uniform vec3 cBase, cBase2, cBiome, cRock, cRock2, cHigh, cShore, cPath, cPave, cLitter, cMud; uniform vec4 bands, extra; uniform vec2 level, scars; uniform float time;
          float gRough, gEmber, gSun, gSky; vec3 gNormal, gColor;
          float hash2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          // One shell hole per cell: xy slope, z depth of the bowl 0..1, w scorched ring.
          vec4 shell(vec2 p, float size, float chance){
            vec2 q = p / size, id = floor(q); float h = hash2(id + 3.7); if (h > chance) return vec4(0.);
            float r = .17 + .2 * hash2(id + 17.3); vec2 d = q - id - .5 - (vec2(hash2(id + 31.1), hash2(id + 47.9)) - .5) * (1. - r * 2.7); float l = length(d) / r;
            if (l > 2.2) return vec4(0.);
            float slope = l < 1. ? -l * (1.6 - .6 * l) : 1.15 * exp(-(l - 1.) * 4.5) * smoothstep(1., 1.12, l);
            return vec4(d / max(l * r, .001) * slope, smoothstep(1., .15, l), smoothstep(2.1, .8, l));
          }
          void paintGround(){
            vec2 p = vWorld.xz, uv = ((p + ${half}.) / ${step}. + .5) / ${side}.;
            float dist = length(vViewPosition);
            vec4 info = texture2D(infoMap, uv); vec2 shade = texture2D(shadeMap, uv).rg;
            vec3 n = vec3(info.x * 2. - 1., 0., info.y * 2. - 1.); n.y = sqrt(max(.02, 1. - dot(n.xz, n.xz)));
            float road = info.z, mask = info.w;
            if (vFar.w > .5) { n = normalize(vFar.xyz); road = 0.; mask = smoothstep(.1, .25, 1. - n.y); shade = vec2(1.); }
            vec4 a = texture2D(softMap, p * .31), b = texture2D(softMap, p.yx * .047 + .3), c = texture2D(softMap, p * .0071);
            float near = 1. - smoothstep(30., 110., dist), macro = c.b * .65 + b.b * .35;
            float slope = 1. - n.y;
            // Soil
            vec3 col = mix(cBase, cBase2, smoothstep(.36, .62, macro));
            float isle = smoothstep(.3, .7, mask + (b.b - .5) * .7);
            col = mix(col, cBiome, isle);
            col *= .74 + .26 * (a.b + b.b) + (c.a - .5) * .35;
            vec2 bump = (a.xy - .5) * .5 * near + (b.xy - .5) * .45;
            gRough = level.y;
            // Wind ripples on loose ground, broken up by noise
            if (extra.y > 0.) {
              float calm = extra.y * (1. - isle) * (1. - smoothstep(.1, .22, slope)) * (1. - smoothstep(.1, .4, road));
              vec2 dir = vec2(.8, .6); // one wind: a turning direction would fold the waves far from the origin
              float wave = dot(p, dir) * 5.2 + b.b * 7. + c.b * 30. + a.b * 1.2, fine = calm * (1. - smoothstep(12., 46., dist));
              bump += dir * cos(wave) * .2 * fine; col *= 1. + sin(wave) * .05 * fine;
              float swell = dot(p, dir) * .42 + c.b * 16.;
              bump += dir * cos(swell) * .09 * calm; 
            }
            vec4 soil = texture2D(soilMap, ((p + ${half}.) / ${zoneStep}. + .5) / ${zoneSide}.);
            float crisp = (1. - smoothstep(9., 38., dist)) * (1. - extra.y * .7); vec4 grit = texture2D(rockMap, p * .43 + b.xy * .05, 1.6);
            // Leaves and moss gather under trees.
            float litter = smoothstep(.35, .75, soil.g * .8 + (b.b - .5) * 1.3 + (a.b - .5) * .4) * (1. - smoothstep(.12, .3, slope));
            col = mix(col, cLitter * (.55 + a.b * .6 + grit.b * .35), litter * .85);
            // Fine stones close to the eye
            col *= 1. + (grit.a - .42) * .55 * crisp; bump += (grit.xy - .5) * .34 * crisp;
            // Cliffs: two projections with cracks, and layers on worlds with sediment
            float cliff = smoothstep(bands.x, bands.y, slope + (b.b - .5) * .2 + (a.b - .5) * .06);
            if (cliff > .003) {
              vec2 w = pow(abs(n.xz), vec2(3.)); w /= w.x + w.y + .001;
              vec2 slab = vec2(.046, .1); vec4 rx = texture2D(rockMap, vWorld.zy * slab), rz = texture2D(rockMap, vWorld.xy * slab + .5);
              vec4 r = rx * w.x + rz * w.y, big = mix(texture2D(rockMap, vWorld.xy * .019), texture2D(rockMap, vWorld.zy * .019), w.x);
              vec3 stone = mix(cRock2, cRock, smoothstep(.15, .75, r.b * .55 + big.b * .6));
              if (extra.x > 0.) {
                float y = vWorld.y + (big.b - .5) * 9. + sin(p.x * .013) * 4.;
                float band = hash2(vec2(floor(y / 5.), 4.)), thin = hash2(vec2(floor(y / 1.3), 9.));
                stone *= .74 + band * .42 + thin * .12; stone = mix(stone, cHigh, step(.8, band) * .55);
              }
              stone *= .72 + r.a * .45 + (a.b - .5) * .4;
              col = mix(col, stone, cliff);
              bump = mix(bump, (r.xy - .5) * 1.1 + (big.xy - .5) * .8, cliff);
              gRough = mix(gRough, .86, cliff);
            }
            // Ice: blue, smooth, with white frost in the grooves
            if (extra.w > 0.) {
              float ice = isle * extra.w * (1. - smoothstep(.1, .4, road));
              vec4 crackv = texture2D(rockMap, p * .027 + bump * .01);
              col = mix(col, mix(cBiome * .55, cBiome * 1.15, crackv.b), ice);
              col = mix(col, vec3(.86, .93, .98), ice * smoothstep(.55, .8, b.b) * .8);
              gRough = mix(gRough, .16 + b.b * .4, ice); bump = mix(bump, (crackv.xy - .5) * .35, ice);
            }
            col = mix(col, cHigh * (.8 + .4 * a.b), smoothstep(bands.z, bands.w, vWorld.y + (b.b - .5) * 50.) * (1. - cliff * .6));
            // Wet sand by the water
            float above = vWorld.y - level.x, beach = 1. - smoothstep(.5, 1.9, above + (b.b - .5) * 1.4);
            col = mix(col, cShore * (.85 + .3 * a.b), beach * (1. - cliff));
            float wet = 1. - smoothstep(.1, .9, above + (b.b - .5) * .5);
            col *= 1. - wet * .45; gRough = mix(gRough, .38, wet * (1. - extra.z));
            // Trodden ground, tracks and paving
            float edge = road + (b.b - .5) * .28 + (a.b - .5) * .16;
            float worn = smoothstep(.2, .55, edge), track = smoothstep(.58, .74, edge);
            vec3 dirt = cPath * (.68 + .5 * a.b + (b.a - .5) * .3);
            col = mix(col, dirt, max(worn * .55, track) * (1. - cliff * .5));
            // Ground that armies fought over: torn soil, shell holes, soot and standing water
            float war = smoothstep(.3, .62, soil.r + (b.b - .5) * .75 + (c.b - .5) * .3) * (1. - cliff), deep = 0.;
            if (soil.r > .06) {
              vec3 clods = cMud * (.5 + grit.b * .75 + (a.b - .5) * .5);
              col = mix(col, clods, war * .88); bump += ((grit.xy - .5) * .7 * near + (b.xy - .5) * .5) * war; gRough = mix(gRough, .97, war);
              vec4 s1 = shell(p, 19., .25 + soil.r * .6), s2 = shell(p + 7.3, 6.5, soil.r * .62);
              float live = smoothstep(.1, .3, soil.r + (b.b - .5) * .2) * (1. - smoothstep(.72, .86, road)) * (1. - cliff);
              bump += (s1.xy * 1.05 + s2.xy * .8) * live * (1. - smoothstep(60., 190., dist)); deep = max(s1.z, s2.z * .8) * live;
              float ring = clamp(max(s1.w, s2.w) * live * (.55 + b.b * .9 - .25), 0., 1.);
              col = mix(col, cMud * (.32 + grit.b * .3), ring * .8); col *= 1. - deep * .42;
              float pool = smoothstep(.56, .74, deep + (1. - b.b) * .16) * scars.x + smoothstep(.66, .8, 1. - b.b + soil.b * .1) * war * scars.x * .55; pool = min(1., pool * (1. - slope * 3.));
              if (pool > 0.) { col = mix(col, cMud * .22 + cBase * .05 * extra.w * 5., pool); bump = mix(bump, (texture2D(softMap, p * .23 + time * .012).xy - .5) * .05, pool); gRough = mix(gRough, .09, pool); }
            }
            // Burnt and dirty corners of a town
            float soot = soil.a * smoothstep(.5, .7, (1. - b.b) * .8 + c.b * .35 + (a.b - .5) * .25);
            col = mix(col, cMud * (.45 + .5 * grit.b), soot * .6);
            float wetland = soil.b * (1. - cliff) * step(0., level.x + 999.); col *= 1. - wetland * .22; gRough = mix(gRough, gRough * .72, wetland * (1. - extra.z));
            float laid = smoothstep(.87, .93, road + (a.b - .5) * .05) * smoothstep(.1, .3, 1.02 - soot * .9 + (grit.b - .5) * .5);
            if (laid > 0.) {
              vec2 q = p / 1.2; q.x += step(.5, fract(floor(q.y) * .5)) * .5; vec2 id = floor(q), f = abs(fract(q) - .5);
              float gap = max(f.x, f.y), aa = fwidth(q.x) + fwidth(q.y), seam = smoothstep(.45 - aa, .485, gap) * (1. - smoothstep(.25, 1., aa)), tone = hash2(id);
              col = mix(col, cPave * (.72 + .26 * tone * (1. - smoothstep(.3, 1.2, aa)) + (a.b - .5) * .45) * (1. - seam * .62) * (1. - (1. - b.b) * .5) * (1. - soot * .5) * (.82 + .36 * grit.a), laid);
              bump = mix(bump, (a.xy - .5) * .2 + (fract(q) - .5) * smoothstep(.4, .5, gap) * .5 * near, laid); gRough = mix(gRough, .66 + tone * .2, laid);
            }
            // Heat under thin crust
            gEmber = 0.;
            if (extra.z > 0.) {
              vec4 crust = texture2D(rockMap, p * .061);
              float heat = mask * extra.z * (1. - smoothstep(.1, .3, road)) * (1. - smoothstep(1., 9., above));
              gEmber = (1. - smoothstep(.1, .3, crust.b)) * smoothstep(.2, .75, heat + (b.b - .5) * .4) * (.6 + .4 * sin(time * .7 + c.b * 40.));
            }
            if (scars.y > 0.) gEmber += scars.y * smoothstep(.5, .95, deep) * (1. - smoothstep(.1, .26, grit.b)) * .5 * (.6 + .4 * sin(time * 1.1 + b.b * 30.));
            gColor = col;
            gSun = shade.x * mix(1., shade.y, smoothstep(34., 52., dist) * .8); gSky = mix(1., shade.y, .42) * (.8 + .2 * smoothstep(.2, .6, a.b + b.b * .5));
            gNormal = normalize(vec3(n.x + bump.x * (1. - cliff) , n.y, n.z + bump.y * (1. - cliff)) + (cliff > .003 ? vec3(-bump.x * n.z + bump.x * .3, bump.y, bump.x * n.x) * cliff : vec3(0.)));
          }`,
        )
        .replace('#include <color_fragment>', 'paintGround(); diffuseColor.rgb = gColor;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
        .replace(
          '#include <normal_fragment_begin>',
          'vec3 normal = normalize(mat3(viewMatrix) * gNormal); vec3 nonPerturbedNormal = normal;',
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vec3(3.4, .75, .1) * gEmber;')
        .replace(
          '#include <lights_fragment_begin>',
          lampsInReach.replace(
            'getDirectionalLightInfo( directionalLight, directLight );',
            '$& directLight.color *= gSun;',
          ),
        )
        .replace(
          '#include <aomap_fragment>',
          'reflectedLight.indirectDiffuse *= gSky; reflectedLight.indirectSpecular *= gSky * .6;',
        )
    }
    return m
  }
  dispose() {
    for (const t of [this.height, this.info, this.shade, this.soil, this.far]) t.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.removeFromParent()
  }
}
// Height on the same two triangles per quad that the server walks on.
export const heightGlsl = /* glsl */ `
  uniform highp sampler2D heightMap;
  float heightAt(vec2 p){
    vec2 u = clamp((p + ${half}.) / ${step}., vec2(0.), vec2(${side - 1}.001 - .002)); ivec2 i = ivec2(min(floor(u), vec2(${side - 2}.))); vec2 f = u - vec2(i);
    float a = texelFetch(heightMap, i, 0).r, d = texelFetch(heightMap, i + ivec2(1), 0).r;
    if (f.x > f.y) { float b = texelFetch(heightMap, i + ivec2(1, 0), 0).r; return a + (b - a) * f.x + (d - b) * f.y; }
    float c = texelFetch(heightMap, i + ivec2(0, 1), 0).r; return a + (c - a) * f.y + (d - c) * f.x;
  }`
// A square of quads with a skirt. y is 1 on the lower edge of the skirt.
function grid(g: T.BufferGeometry) {
  const pos: number[] = [],
    index: number[] = [],
    n = quads + 1
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pos.push(i / quads, 0, j / quads)
  for (let j = 0; j < quads; j++)
    for (let i = 0; i < quads; i++) {
      const a = j * n + i
      index.push(a, a + n, a + n + 1, a, a + n + 1, a + 1)
    }
  const edge = (at: (k: number) => number, flip: boolean) => {
    const from = pos.length / 3
    for (let k = 0; k < n; k++) {
      const v = at(k)
      pos.push(pos[v * 3], 1, pos[v * 3 + 2])
    }
    for (let k = 0; k < quads; k++) {
      const a = at(k),
        b = at(k + 1),
        c = from + k,
        d = from + k + 1
      index.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c]))
    }
  }
  edge((k) => k, false)
  edge((k) => quads * n + k, true)
  edge((k) => k * n, true)
  edge((k) => k * n + quads, false)
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3))
  g.setIndex(index)
}
