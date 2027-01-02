// Draws every tree and rock with two instanced meshes per kind, and wraps grass around the camera on the GPU.
import * as T from 'three'
import { windClock, type Tier } from '../common/render'
import type { PlanetId } from './data'
import { half, type FloraId, type Ground } from './ground'
import { lampsInReach } from './matter'
import { models, plantGeometry } from './planet-plants'
import { heightGlsl, paints, type PlanetTerrain } from './planet-terrain'
import { groundTextures, leafAtlas } from './planet-textures'
import { warAt, zoneSide, zoneStep } from './planet-zones'

const stretch: Record<Tier, number> = { low: 0.6, medium: 0.8, high: 1, ultra: 1.35 }
type Kind = {
  id: FloraId
  data: Float32Array
  count: number
  near: T.InstancedMesh
  far: T.InstancedMesh
  reachNear: number
  reachFar: number
}
type Blades = {
  near: number
  far: number
  h: number
  root: number
  tip: number
  flower: number[]
  bloom: number
  patchy: number
  isle: number
} // isle: 1 grows only where the biome mask is high
const blades: Partial<Record<PlanetId, Blades>> = {
  solace: {
    near: 0.85,
    far: 0.85,
    h: 0.46,
    root: 0x38471f,
    tip: 0x7f8648,
    flower: [0xffffff, 0xf2c94a, 0x8f7fe0],
    bloom: 0.07,
    patchy: 0.1,
    isle: 0,
  },
  kharat: {
    near: 0.3,
    far: 0.25,
    h: 0.42,
    root: 0x7a6038,
    tip: 0xb39a68,
    flower: [0xe8607a, 0xf0d060, 0xffffff],
    bloom: 0.02,
    patchy: 0.85,
    isle: 0,
  },
  veyra: {
    near: 0.6,
    far: 0.45,
    h: 0.4,
    root: 0x22331a,
    tip: 0x55683a,
    flower: [0x8dffd0, 0x9fb8ff, 0xffe08a],
    bloom: 0.05,
    patchy: 0.3,
    isle: 0,
  },
  nerith: {
    near: 0.9,
    far: 0.8,
    h: 0.5,
    root: 0x33492a,
    tip: 0x64754a,
    flower: [0xffffff, 0xf2a04a, 0xe06a8a],
    bloom: 0.05,
    patchy: 0.1,
    isle: 1,
  },
  morrow: {
    near: 0.12,
    far: 0.1,
    h: 0.34,
    root: 0x1d191b,
    tip: 0x5d4a44,
    flower: [0xff6a20, 0xff8a30, 0xffb050],
    bloom: 0.08,
    patchy: 0.8,
    isle: 0,
  },
  hyoth: {
    near: 0.16,
    far: 0.12,
    h: 0.3,
    root: 0x8296a6,
    tip: 0xb0b6b0,
    flower: [0x9fd8ff, 0xffffff, 0xc0e8ff],
    bloom: 0.03,
    patchy: 0.8,
    isle: 0,
  },
}
const burns = new Set<FloraId>(['oak', 'poplar', 'mid', 'pine', 'palm', 'deadtree'])
const soft = new Set<FloraId>(['bush', 'fern', 'scrub', 'reed', 'shroom'])
// Dark, tired leaves under a war sky.
const dusk: Record<PlanetId, number> = {
  solace: 0x9a9a84,
  kharat: 0xb5a590,
  veyra: 0x829484,
  nerith: 0x86948a,
  morrow: 0xb0a8a8,
  hyoth: 0xa9b8c8,
}
export class PlanetFlora {
  root = new T.Group()
  private kinds: Kind[] = []
  private at = new T.Vector3(1e9, 0, 0)
  private turn = 9
  private material = plantMaterial()
  private depth = plantDepth()
  private grass: T.Mesh[] = []
  private eye = { value: new T.Vector3() }
  private ahead = { value: new T.Vector3() } // view direction on the ground

  constructor(
    readonly g: Ground,
    readonly terrain: PlanetTerrain,
    readonly tier: Tier,
  ) {
    const p = paints[g.id]
    // Stones match the cliffs around them. Snow and dust settle on top.
    this.material.userData.u.coat.value.setHex(
      g.id === 'hyoth'
        ? 0xeef6fb
        : g.id === 'veyra'
          ? 0x587a3a
          : g.id === 'kharat'
            ? p.base2
            : g.id === 'morrow'
              ? 0x4a4446
              : p.base2,
    )
    this.material.userData.u.settle.value.set(
      g.id === 'hyoth' ? 1 : g.id === 'veyra' ? 0.6 : 0.3,
      g.id === 'hyoth' ? 0.75 : 0,
    )
    this.material.userData.u.stone.value.setHex(p.rock)
    this.material.color.setHex(dusk[g.id])
  }
  // Tiny stand-ins that compile the plant and grass programs early.
  samples() {
    const o = new T.InstancedMesh(plantGeometry('boulder', false), this.material, 1)
    this.sow()
    return [o, ...this.grass]
  }
  *prepare(): Generator<void> {
    const groups = new Map<FloraId, number[]>()
    for (const q of this.g.plants) {
      // Shells stripped the trees of a front and left nothing of the undergrowth.
      let kind = q.kind
      const war = warAt(this.g, q.x, q.z) + (((q.yaw * 97) % 1) - 0.5) * 0.3
      if (war > 0.42) {
        if (soft.has(kind)) continue
        if (burns.has(kind)) kind = 'charred'
      }
      let l = groups.get(kind)
      if (!l) groups.set(kind, (l = []))
      l.push(q.x, q.y - 0.05, q.z, q.s, q.yaw)
    }
    const k = stretch[this.tier]
    for (const [id, list] of groups) {
      const m = models[id],
        count = list.length / 5
      const mesh = (close: boolean) => {
        const o = new T.InstancedMesh(
          plantGeometry(id, close),
          this.material,
          Math.min(count, close ? 900 : 6000),
        )
        o.count = 0
        o.frustumCulled = false
        o.castShadow = close && !!m.shadow
        o.receiveShadow = close
        o.customDepthMaterial = this.depth
        o.instanceMatrix.setUsage(T.DynamicDrawUsage)
        this.root.add(o)
        return o
      }
      const near = mesh(true)
      yield
      this.kinds.push({
        id,
        data: new Float32Array(list),
        count,
        near,
        far: mesh(false),
        reachNear: m.near * k,
        reachFar: m.far * k,
      })
      yield
    }
    for (const m of this.grass) this.root.add(m)
    this.at.x = 1e9
  }
  private sow() {
    const b = blades[this.g.id],
      density = { low: 0, medium: 0.5, high: 1, ultra: 1.6 }[this.tier]
    if (!b || !density) return
    for (const close of [true, false]) {
      const n = Math.round((close ? 17000 * b.near : 15000 * b.far) * density),
        g = new T.InstancedBufferGeometry(),
        seed = new Float32Array(n * 4)
      for (let i = 0; i < seed.length; i++) seed[i] = Math.random()
      tuft(g, close)
      g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4))
      g.instanceCount = n
      const m = new T.MeshLambertMaterial({ side: T.DoubleSide }),
        u = {
          ...this.terrain.uniforms,
          eye: this.eye,
          ahead: this.ahead,
          wind: windClock,
          field: {
            value: new T.Vector4(close ? 48 : 150, close ? 0 : 30, b.h * (close ? 1 : 1.25), close ? 1 : 1.7),
          },
          root: { value: new T.Color(b.root) },
          tip: { value: new T.Color(b.tip) },
          kind: { value: new T.Vector4(b.bloom, b.patchy, b.isle, this.g.water ?? -999) },
          blooms: { value: b.flower.map((c) => new T.Color(c)) },
          glowing: { value: this.g.id === 'veyra' || this.g.id === 'morrow' ? 1.6 : 0 },
        }
      m.customProgramCacheKey = () => 'planet-grass'
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, u)
        s.vertexShader = s.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            attribute vec4 seed; attribute float bud; uniform sampler2D infoMap, shadeMap, softMap, soilMap; uniform vec3 eye, ahead, root, tip, blooms[3], cBase, cBase2, cMud; uniform vec4 field, kind, bands; uniform float wind, glowing;
            varying vec3 vTone; varying float vGlow, vSun; ${heightGlsl}`,
          )
          .replace(
            '#include <beginnormal_vertex>',
            `vec2 cellAt = seed.xy * field.x, spot = cellAt + floor((eye.xz + ahead.xz * field.x * .36 - cellAt) / field.x + .5) * field.x;
            vec2 rel = abs(spot - eye.xz - ahead.xz * field.x * .36) / field.x; float d = distance(spot, eye.xz), away = 1. - smoothstep(.36, .49, max(rel.x, rel.y)); away *= smoothstep(field.y * .5, field.y * 1.1 + .01, d);
            vec2 uv2 = ((spot + ${half}.) / 4. + .5) / 641.; vec4 info = textureLod(infoMap, uv2, 0.);
            vec3 ground = vec3(info.x * 2. - 1., 0., info.y * 2. - 1.); ground.y = sqrt(max(.05, 1. - dot(ground.xz, ground.xz)));
            float h0 = heightAt(spot), broad = textureLod(softMap, spot * .0071, 0.).b * .65 + textureLod(softMap, spot.yx * .047 + .3, 2.).b * .35, clump = textureLod(softMap, spot * .047, 2.).b;
            float grow = away * (1. - smoothstep(.12, .42, info.z + (seed.w - .5) * .25)) * (1. - smoothstep(bands.x * .75, bands.x * 1.3, 1. - ground.y)) * smoothstep(1., 2.2, h0 - kind.w);
            grow *= smoothstep(kind.y * .62, kind.y * .62 + .12, clump + .1 + seed.w * .12 + (1. - kind.y) * .3);
            grow *= mix(1., smoothstep(.4, .7, info.w), kind.z) * (1. - smoothstep(bands.z * .8, bands.z, h0));
            vec4 torn = textureLod(soilMap, ((spot + ${half}.) / ${zoneStep}. + .5) / ${zoneSide}., 0.); float war = torn.r + (broad - .5) * .8 + (seed.w - .5) * .2;
            grow *= (1. - smoothstep(.16, .46, war)) * (1. - torn.a * .55);
            if (max(abs(spot.x), abs(spot.y)) > 1270.) grow = 0.;
            vec3 objectNormal = normalize(ground + vec3(0., .6, 0.));`,
          )
          .replace(
            '#include <begin_vertex>',
            `float ang = seed.z * 6.283, tall = field.z * (.55 + seed.w * .75) * (.6 + clump * .9) * grow, ca = cos(ang), sa = sin(ang);
            vec3 v = position; v.xz = vec2(v.x * ca + v.z * sa, -v.x * sa + v.z * ca) * (.7 + seed.w * .6) * field.w * smoothstep(0., .3, grow);
            bool flower = bud > .5; if (flower && seed.w > kind.x * 1. ) v *= 0.;
            float lift = v.y; vec2 gust = vec2(sin(wind * 1.7 + spot.x * .21 + spot.y * .13), cos(wind * 1.3 + spot.y * .24)) * .14 + sin(wind * 5. + seed.z * 30.) * .025;
            vec3 transformed = vec3(spot.x + v.x + gust.x * lift * lift * 1.6, h0 - .03 + v.y * tall, spot.y + v.z + gust.y * lift * lift * 1.6);
            if (grow < .04) transformed = vec3(0., -9999., 0.);
            vec3 soil = mix(cBase, cBase2, smoothstep(.36, .62, broad)) * .8;
            vTone = mix(mix(soil, root, .5), tip * (.75 + .5 * clump), lift * lift) * (.55 + .45 * smoothstep(0., .5, lift)) * (.85 + seed.w * .3); vTone = mix(vTone, mix(cMud, vec3(dot(vTone, vec3(.3, .6, .1))) * vec3(1.15, 1., .7), .6), smoothstep(.0, .3, war) * .8);
            vGlow = 0.; if (flower) { vTone = blooms[int(floor(fract(seed.z * 7. + clump * 3.) * 2.99))]; vGlow = glowing; }
            vec2 sh = textureLod(shadeMap, uv2, 0.).rg; vSun = sh.x * mix(1., sh.y, smoothstep(34., 52., d));`,
          )
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vTone; varying float vGlow, vSun;')
          .replace('#include <color_fragment>', 'diffuseColor.rgb = vTone;')
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vTone * vGlow;')
          .replace(
            '#include <normal_fragment_begin>',
            'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
          )
          .replace(
            '#include <lights_fragment_begin>',
            T.ShaderChunk.lights_fragment_begin
              .replace(
                'getDirectionalLightInfo( directionalLight, directLight );',
                '$& directLight.color *= vSun;',
              )
              .replace('NUM_POINT_LIGHTS > 0', 'NUM_POINT_LIGHTS > 99'), // lamps are not worth their price on blades
          )
      }
      const mesh = new T.Mesh(g, m)
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      mesh.renderOrder = 10
      this.grass.push(mesh)
    }
  }
  update(camera: T.PerspectiveCamera) {
    const e = camera.position
    this.eye.value.copy(e)
    const dir = camera.getWorldDirection(new T.Vector3()),
      yaw = Math.atan2(dir.x, dir.z),
      turned = Math.abs(Math.atan2(Math.sin(yaw - this.turn), Math.cos(yaw - this.turn)))
    this.ahead.value.set(Math.sin(yaw), 0, Math.cos(yaw))
    if (this.at.distanceTo(e) < 7 && turned < 0.2) return
    this.at.copy(e)
    this.turn = yaw
    // Everything in a wedge a bit wider than the view, plus a full circle close by for shadows.
    const wide = Math.min(Math.PI, Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 0.34),
      steep = Math.abs(dir.y) > 0.75,
      cut = Math.cos(wide),
      fx = Math.sin(yaw),
      fz = Math.cos(yaw)
    for (const k of this.kinds) {
      const { data, near, far } = k,
        a = near.instanceMatrix.array as Float32Array,
        b = far.instanceMatrix.array as Float32Array,
        capA = near.instanceMatrix.count,
        capB = far.instanceMatrix.count,
        n2 = k.reachNear ** 2,
        f2 = k.reachFar ** 2
      let na = 0,
        nb = 0
      for (let i = 0; i < data.length; i += 5) {
        const dx = data[i] - e.x,
          dz = data[i + 2] - e.z,
          d2 = dx * dx + dz * dz,
          s = data[i + 3]
        if (d2 > f2 * (s > 1 ? 1 : s)) continue
        const d = Math.sqrt(d2)
        if (d > 55 && !steep && dx * fx + dz * fz < cut * d) continue
        const close = d2 < n2 && na < capA
        if (!close && nb >= capB) continue
        const out = close ? a : b,
          o = (close ? na++ : nb++) * 16,
          c = Math.cos(data[i + 4]) * s,
          q = Math.sin(data[i + 4]) * s
        out[o] = c
        out[o + 1] = 0
        out[o + 2] = -q
        out[o + 3] = 0
        out[o + 4] = 0
        out[o + 5] = s
        out[o + 6] = 0
        out[o + 7] = 0
        out[o + 8] = q
        out[o + 9] = 0
        out[o + 10] = c
        out[o + 11] = 0
        out[o + 12] = data[i]
        out[o + 13] = data[i + 1]
        out[o + 14] = data[i + 2]
        out[o + 15] = 1
      }
      for (const [m, n] of [
        [near, na],
        [far, nb],
      ] as const) {
        m.count = n
        m.visible = n > 0
        m.instanceMatrix.clearUpdateRanges()
        m.instanceMatrix.addUpdateRange(0, n * 16)
        m.instanceMatrix.needsUpdate = true
      }
    }
  }
  dispose() {
    for (const k of this.kinds)
      for (const m of [k.near, k.far]) {
        m.geometry.dispose()
        m.dispose()
      }
    for (const m of this.grass) {
      m.geometry.dispose()
      ;(m.material as T.Material).dispose()
    }
    this.material.dispose()
    this.depth.dispose()
    this.root.removeFromParent()
  }
}
function tuft(g: T.BufferGeometry, close: boolean) {
  const p: number[] = [],
    bud: number[] = [],
    index: number[] = [],
    n = close ? 4 : 5
  for (let i = 0; i < n; i++) {
    const a = i * 2.4,
      d = close ? 0.03 + (i % 3) * 0.05 : i * 0.11,
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      w = close ? 0.022 : 0.05,
      wx = -Math.sin(a) * w,
      wz = Math.cos(a) * w,
      lean = close ? 0.16 : 0.2,
      h = 0.65 + ((i * 7) % 5) * 0.09,
      k = p.length / 3
    p.push(x - wx, 0, z - wz, x + wx, 0, z + wz)
    if (close)
      p.push(
        x - wx * 0.8 + Math.cos(a) * lean * 0.35,
        h * 0.55,
        z - wz * 0.8 + Math.sin(a) * lean * 0.35,
        x + wx * 0.8 + Math.cos(a) * lean * 0.35,
        h * 0.55,
        z + wz * 0.8 + Math.sin(a) * lean * 0.35,
      )
    p.push(x + Math.cos(a) * lean, h, z + Math.sin(a) * lean)
    if (close) index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4)
    else index.push(k, k + 1, k + 2)
  }
  while (bud.length < p.length / 3) bud.push(0)
  const k = p.length / 3,
    s = close ? 0.05 : 0.08
  p.push(-s, 1, -s, s, 1.03, -s, s, 1, s, -s, 1.03, s)
  bud.push(1, 1, 1, 1)
  index.push(k, k + 2, k + 1, k, k + 3, k + 2)
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(p.length).fill(0.5), 3))
  g.setAttribute('bud', new T.Float32BufferAttribute(bud, 1))
  g.setIndex(index)
}
const swayGlsl = `
  vec3 rootAt = instanceMatrix[3].xyz; float move = leaf.z;
  transformed.xz += (vec2(sin(wind * 1.1 + rootAt.x * .07 + rootAt.z * .05), cos(wind * .9 + rootAt.z * .08)) * .5 + vec2(sin(wind * 2.7 + position.y * 1.3 + rootAt.x), cos(wind * 2.3 + position.x * 1.7)) * .16) * move;
  transformed.y += sin(wind * 2.1 + position.x * 2. + position.z * 1.4) * .06 * move;`
function plantMaterial() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: T.DoubleSide })
  const u = {
    atlas: { value: leafAtlas() },
    rockMap: { value: groundTextures().rock },
    wind: windClock,
    coat: { value: new T.Color() },
    stone: { value: new T.Color() },
    settle: { value: new T.Vector2(0, 0) },
  }
  m.userData.u = u
  m.customProgramCacheKey = () => 'planet-plant'
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 leaf; uniform float wind; varying vec4 vLeaf; varying vec3 vAt, vUp; varying float vTint;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${swayGlsl}\nvLeaf = leaf; vAt = position * length(instanceMatrix[1].xyz) + rootAt * .13; vUp = mat3(instanceMatrix) * objectNormal; vTint = fract(sin(dot(rootAt.xz, vec2(12.9898, 78.233))) * 437.58);`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec4 vLeaf; varying vec3 vAt, vUp; varying float vTint; uniform sampler2D atlas, rockMap; uniform vec3 coat, stone; uniform vec2 settle;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float card = step(0., vLeaf.x); vec3 up = normalize(vUp);
        if (card > .5) {
          vec4 t = texture2D(atlas, vLeaf.xy); float cut = .5 - min(.28, fwidth(vLeaf.x) * 14.);
          if (t.a < cut) discard;
          diffuseColor.rgb *= t.rgb * 1.5 * (.86 + .28 * vTint) * mix(vec3(1.), vec3(1.1, 1.02, .8), vTint * vTint);
          diffuseColor.rgb = mix(diffuseColor.rgb, coat, settle.y * smoothstep(.25, .8, up.y + (t.r - .5) * .5));
        } else {
          vec2 w = abs(up.y) > .7 ? vAt.xz : abs(up.x) > abs(up.z) ? vAt.zy : vAt.xy;
          vec4 r = texture2D(rockMap, w * vec2(.34, .17)), q = texture2D(rockMap, w * .9);
          diffuseColor.rgb *= mix(.5 + r.a * .75 + q.b * .2, 1., step(.01, vLeaf.w));
          diffuseColor.rgb = mix(diffuseColor.rgb, coat * (.75 + .5 * r.b), settle.x * smoothstep(.5, .86, up.y + (r.b - .5) * .7) * step(vLeaf.w, .01));
        }`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize(vNormal); if (card < .5 && !gl_FrontFacing) normal = -normal; vec3 nonPerturbedNormal = normal;',
      )
      .replace('#include <lights_fragment_begin>', lampsInReach)
      .replace(
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance = vColor.rgb * max(0., vLeaf.w);
        #if NUM_DIR_LIGHTS > 0
          // Light through the leaves.
          float through = pow(max(0., dot(normalize(-vViewPosition), directionalLights[0].direction)), 3.);
          totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * card * (.035 + through * .22);
        #endif`,
      )
  }
  return m
}
function plantDepth() {
  const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
  m.customProgramCacheKey = () => 'planet-plant-depth'
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { atlas: { value: leafAtlas() }, wind: windClock })
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 leaf; uniform float wind; varying vec2 vLeaf;',
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${swayGlsl}\nvLeaf = leaf.xy;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLeaf; uniform sampler2D atlas;')
      .replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nif (vLeaf.x >= 0. && texture2D(atlas, vLeaf).a < .45) discard;',
      )
  }
  return m
}
