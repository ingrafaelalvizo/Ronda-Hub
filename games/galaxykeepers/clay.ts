// Merged low-part models. Each limb or room becomes one mesh with color, roughness, metalness and glow per vertex.
import * as T from 'three'
import { bevelBox, bevelTube, windClock } from '../common/render'
import { patina } from './patina'

export type Finish = {
  rough?: number
  metal?: number
  glow?: number
  bevel?: number
  rot?: [number, number, number]
  top?: number
  sides?: number
  plain?: boolean
}
const base = {
  box: bevelBox(),
  ball: new T.IcosahedronGeometry(0.5, 3),
  nub: new T.IcosahedronGeometry(0.5, 1),
  gem: new T.IcosahedronGeometry(0.5, 0),
  dome: new T.SphereGeometry(0.5, 20, 10, 0, 6.2832, 0, Math.PI / 2),
}
const tubes = new Map<string, T.BufferGeometry>()
const tube = (sides: number, top: number) => {
  const k = sides + '/' + top
  if (!tubes.has(k)) tubes.set(k, bevelTube(sides, top))
  return tubes.get(k)!
}
const c = new T.Color(),
  e = new T.Euler(),
  q = new T.Quaternion(),
  s = new T.Vector3(),
  p = new T.Vector3()
function grow<A extends Float32Array | Uint32Array>(old: A, need: number): A {
  if (need <= old.length) return old
  const next = new (old.constructor as new (n: number) => A)(Math.max(need, old.length * 2))
  next.set(old)
  return next
}
export class Clay {
  // Position, normal, color and surface, twelve numbers per corner, in a buffer that doubles when full.
  private data = new Float32Array(1536)
  private count = 0
  private index = new Uint32Array(512)
  private used = 0
  private frame = new T.Matrix4()
  // Draw inside a moved and turned frame.
  at(x: number, y: number, z: number, rx: number, ry: number, rz: number, draw: () => void, scale = 1) {
    const old = this.frame
    this.frame = old
      .clone()
      .multiply(
        new T.Matrix4().compose(
          new T.Vector3(x, y, z),
          new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
          new T.Vector3(scale, scale, scale),
        ),
      )
    draw()
    this.frame = old
    return this
  }
  mesh(
    g: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    w = 1,
    h = 1,
    d = 1,
    o: Finish = {},
  ) {
    const [rx, ry, rz] = o.rot ?? [0, 0, 0]
    const m = this.frame
      .clone()
      .multiply(new T.Matrix4().compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(w, h, d)))
    const nm = new T.Matrix3().getNormalMatrix(m).elements,
      k = m.elements,
      from = this.count
    const P = g.getAttribute('position').array,
      N = g.getAttribute('normal').array,
      I = g.getAttribute('inset')?.array,
      C = g.getAttribute('color')?.array, // sculpted shapes bring their own paint
      S = g.getAttribute('surf')?.array,
      corners = P.length / 3,
      size = g.index?.count ?? corners
    const bevel = Math.min(o.bevel ?? 0.03, 0.3 * Math.min(Math.abs(w), Math.abs(h), Math.abs(d)))
    const bx = bevel / Math.abs(w),
      by = bevel / Math.abs(h),
      bz = bevel / Math.abs(d),
      rough = o.rough ?? 0.7,
      metal = o.metal ?? 0,
      glow = o.glow ?? 0
    c.setHex(color)
    this.data = grow(this.data, (from + corners) * 12)
    this.index = grow(this.index, this.used + size)
    const { data, index } = this
    for (let i = 0, a = from * 12; i < corners * 3; i += 3, a += 12) {
      let x = P[i],
        y = P[i + 1],
        z = P[i + 2]
      if (I) {
        x += I[i] * bx
        y += I[i + 1] * by
        z += I[i + 2] * bz
      }
      data[a] = k[0] * x + k[4] * y + k[8] * z + k[12]
      data[a + 1] = k[1] * x + k[5] * y + k[9] * z + k[13]
      data[a + 2] = k[2] * x + k[6] * y + k[10] * z + k[14]
      const u = nm[0] * N[i] + nm[3] * N[i + 1] + nm[6] * N[i + 2],
        v = nm[1] * N[i] + nm[4] * N[i + 1] + nm[7] * N[i + 2],
        n = nm[2] * N[i] + nm[5] * N[i + 1] + nm[8] * N[i + 2],
        l = Math.sqrt(u * u + v * v + n * n) || 1
      data[a + 3] = u / l
      data[a + 4] = v / l
      data[a + 5] = n / l
      data[a + 6] = C ? C[i] : c.r
      data[a + 7] = C ? C[i + 1] : c.g
      data[a + 8] = C ? C[i + 2] : c.b
      data[a + 9] = S ? S[i] : rough
      data[a + 10] = S ? S[i + 1] : metal
      data[a + 11] = S ? S[i + 2] : glow
    }
    const order = g.index?.array
    for (let i = 0; i < size; i++) index[this.used + i] = from + (order ? order[i] : i)
    this.count += corners
    this.used += size
    return this
  }
  box = (color: number, x: number, y: number, z: number, w: number, h: number, d: number, o?: Finish) =>
    this.mesh(base.box, color, x, y, z, w, h, d, o)
  ball = (color: number, x: number, y: number, z: number, w: number, h = w, d = w, o?: Finish) =>
    this.mesh(base.ball, color, x, y, z, w, h, d, o)
  gem = (color: number, x: number, y: number, z: number, w: number, h = w, d = w, o?: Finish) =>
    this.mesh(base.gem, color, x, y, z, w, h, d, { rough: 0.35, ...o })
  dome = (color: number, x: number, y: number, z: number, w: number, h = w, d = w, o?: Finish) =>
    this.mesh(base.dome, color, x, y, z, w, h, d, o)
  tube = (color: number, x: number, y: number, z: number, w: number, h: number, d = w, o: Finish = {}) =>
    this.mesh(tube(o.sides ?? 14, o.top ?? 0.5), color, x, y, z, w, h, d, o)
  cone = (color: number, x: number, y: number, z: number, w: number, h: number, d = w, o: Finish = {}) =>
    this.mesh(tube(o.sides ?? 10, 0.03), color, x, y, z, w, h, d, o)
  ring = (color: number, x: number, y: number, z: number, r: number, t: number, o: Finish = {}) => {
    const g = new T.TorusGeometry(r, t, 8, 28)
    this.mesh(g, color, x, y, z, 1, 1, 1, o)
    g.dispose()
    return this
  }
  // Tapered limb between two points.
  limb(
    color: number,
    a: [number, number, number],
    b: [number, number, number],
    r0: number,
    r1 = r0,
    o: Finish = {},
  ) {
    const A = new T.Vector3(...a),
      d = new T.Vector3(...b).sub(A),
      l = d.length()
    const g = new T.CylinderGeometry(r1, r0, l, o.sides ?? 9, 1)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()))
    this.mesh(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, 1, 1, 1, o)
    g.dispose()
    // Rounded ends. Scenery repeats dozens of times, so it gets coarse ones.
    const end = o.plain ? base.nub : base.ball
    if (o.plain && r0 < 0.06) return this
    this.mesh(end, color, ...a, r0 * 2, r0 * 2, r0 * 2, o)
    return this.mesh(end, color, ...b, r1 * 2, r1 * 2, r1 * 2, o)
  }
  get empty() {
    return !this.count
  }
  build() {
    const g = new T.BufferGeometry()
    ;['position', 'normal', 'color', 'surf'].forEach((name, k) => {
      const out = new Float32Array(this.count * 3)
      for (let i = 0, a = k * 3; i < out.length; i += 3, a += 12) {
        out[i] = this.data[a]
        out[i + 1] = this.data[a + 1]
        out[i + 2] = this.data[a + 2]
      }
      g.setAttribute(name, new T.BufferAttribute(out, 3))
    })
    const order = this.index.subarray(0, this.used)
    g.setIndex(new T.BufferAttribute(this.count > 65535 ? order.slice() : new Uint16Array(order), 1))
    return g
  }
}
// Real lamps know which room they stand in: walls stop their light and open doorways let it through.
// Slots 0 to 6 are the point lights of the scene, 7 to 10 its spot lights.
const vectors = () => Array.from({ length: 11 }, () => new T.Vector4())
// Fog that settles in low ground: height it sits at, how fast it thins upward, and how thick it is.
export const mist = { value: new T.Vector3(0, 0.4, 0) }
export const gates = { box: { value: vectors() }, from: { value: vectors() }, side: { value: vectors() } }
const gated = T.ShaderChunk.lights_fragment_begin
  .replace(
    'getPointLightInfo( pointLight, geometryPosition, directLight );',
    'if (any(greaterThan(pointLight.color,vec3(0.)))) { $& if (directLight.visible) directLight.color *= lampGate(UNROLLED_LOOP_INDEX); } else { directLight.visible = false; }',
  )
  .replace(
    'getSpotLightInfo( spotLight, geometryPosition, directLight );',
    'if (any(greaterThan(spotLight.color,vec3(0.)))) { $& if (directLight.visible) directLight.color *= lampGate(7 + UNROLLED_LOOP_INDEX); } else { directLight.visible = false; }',
  )
  // Many scenes only use a few of the eleven fixed light slots. Spare dark
  // fragments the PBR evaluation without recompiling when lights turn on.
  .replaceAll(
    'RE_Direct( directLight,',
    'if (directLight.visible && any(greaterThan(directLight.color, vec3(0.)))) RE_Direct( directLight,',
  )
export type MatOptions = {
  haze?: number // how much of the material the fog may hide
  coat?: number // color that settles on upward faces: moss, snow, ash
  coatAmount?: number
  panels?: boolean // wall plate seams and grime
  wear?: number // chipped enamel and oxidized metal on equipment
  rim?: number
  rimColor?: number
  sway?: number
  flat?: boolean
  detail?: number
}
export type ClayMaterial = T.MeshStandardMaterial & {
  userData: {
    flash: { value: number }
    tint: { value: T.Color }
    fabric: { value: T.Color }
    dye: { value: T.Color }
    torn: { value: number } // suit damage, 0 leaves the material untouched
  }
}
export function clayMaterial(o: MatOptions = {}): ClayMaterial {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    flatShading: !!o.flat,
  }) as ClayMaterial
  const flash = { value: 0 },
    tint = { value: new T.Color(0xffffff) }
  m.userData.flash = flash
  m.userData.tint = tint
  m.userData.fabric = { value: new T.Color(0) }
  m.userData.dye = { value: new T.Color(0) }
  m.userData.torn = { value: 0 }
  const haze = { value: o.haze ?? 1 }
  const coat = { value: new T.Color(o.coat ?? 0) },
    rim = { value: new T.Color(o.rimColor ?? 0x9fc4ff).multiplyScalar(o.rim ?? 0) }
  m.defines = {
    ...(o.panels ? { PANELS: 1 } : {}),
    ...(o.sway ? { SWAY: 1 } : {}),
  }
  // Numbers are uniforms, not defines: every extra program costs half a second to compile on Windows.
  const amount = {
    value: new T.Vector3(o.detail ?? 0.5, o.coat === undefined ? 0 : (o.coatAmount ?? 0.8), o.sway ?? 0),
  }
  m.customProgramCacheKey = () => 'clay' + JSON.stringify(m.defines)
  m.onBeforeCompile = (x) => {
    Object.assign(x.uniforms, {
      flash,
      tint,
      fabric: m.userData.fabric,
      dye: m.userData.dye,
      torn: m.userData.torn,
      coat,
      rim,
      amount,
      haze,
      mist,
      wind: windClock,
      patina: { value: patina() },
      wear: { value: o.wear ?? (o.panels ? 1 : 0) },
      lampBox: gates.box,
      lampFrom: gates.from,
      lampSide: gates.side,
    })
    x.vertexShader = x.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 surf; attribute float seed; varying vec4 vSurf; varying vec3 vSpot; varying vec3 vUp; uniform float wind; uniform vec3 amount;
        varying vec3 vLocal; uniform vec3 fabric; uniform vec3 dye;`,
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        // Preserve the shadows and seams baked into each character's fabric.
        if (fabric.r > 0.) {
          float tone = dot(fabric, color.rgb) / dot(fabric, fabric);
          if (tone > .4 && tone < 1.95 && distance(color.rgb, tone * fabric) < .055 * length(color.rgb))
            vColor.rgb = dye * tone;
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vLocal = position; vSurf = vec4(surf, seed); mat4 place = modelMatrix;
        #ifdef USE_INSTANCING
          place = modelMatrix * instanceMatrix;
        #endif
        #ifdef SWAY
          vec3 root = place[3].xyz; float lift = max(0., position.y);
          transformed.xz += vec2(sin(wind * 1.6 + root.x * .3), cos(wind * 1.3 + root.z * .3)) * amount.z * lift * lift;
        #endif
        vSpot = (place * vec4(transformed, 1.)).xyz; vUp = normalize(mat3(place) * objectNormal);`,
      )
    x.fragmentShader = x.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vSurf; varying vec3 vSpot; varying vec3 vUp; uniform float flash, torn; uniform vec3 tint, coat, rim, amount;
        float gh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        varying vec3 vLocal; uniform sampler2D patina; uniform float wear;
        float soot;
        float tatter(vec3 p){
          vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
          return mix(
            mix(mix(gh(i), gh(i + vec3(1., 0., 0.)), f.x), mix(gh(i + vec3(0., 1., 0.)), gh(i + vec3(1., 1., 0.)), f.x), f.y),
            mix(mix(gh(i + vec3(0., 0., 1.)), gh(i + vec3(1., 0., 1.)), f.x), mix(gh(i + vec3(0., 1., 1.)), gh(i + 1.), f.x), f.y), f.z);
        }
        float gRough; uniform float haze; uniform vec3 mist; uniform vec4 lampBox[11], lampFrom[11], lampSide[11];
        float lampGate(int i){
          vec4 b = lampBox[i]; if (b.w < .5) return 1.;
          vec2 p = vSpot.xz - b.xy, l = lampFrom[i].xz - b.xy, d = p - l;
          if (max(abs(p.x), abs(p.y)) < b.z) return 1.;
          vec2 t = (sign(d) * b.z - l) / (abs(d) + 1e-4) * sign(d);
          bool x = t.x < t.y; float k = x ? t.x : t.y;
          float side = x ? l.y + d.y * k : l.x + d.x * k, y = mix(lampFrom[i].y, vSpot.y, k);
          vec4 open = lampSide[i]; float o = x ? (d.x > 0. ? open.x : open.y) : (d.y > 0. ? open.z : open.w);
          if (o > 1.5) return 1.; // no wall within a continuous gallery
          float floorY = lampFrom[i].w - (b.w > 1.5 ? sign(d.y) * 2. : 0.);
          return o * (1. - smoothstep(1.02, 1.3, abs(side))) * (1. - smoothstep(2.4, 2.75, y-floorY));
        }`,
      )
      .replace('#include <lights_fragment_begin>', gated)
      .replace(
        '#include <fog_fragment>',
        `float low = mist.z * smoothstep(3., 26., vFogDepth) * exp(-max(0., vSpot.y - mist.x) * mist.y);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, max(smoothstep(fogNear, fogFar, vFogDepth), low) * haze);`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= tint;
        // Use local coordinates so the paint rides with each moving object.
        // Two packed samples replace three octaves of per-pixel 3D noise.
        vec2 plane = abs(vUp.y) > .6 ? vLocal.xz : vec2(vLocal.x + vLocal.z, vLocal.y);
        vec4 tileWear = texture2D(patina, plane * .33);
        vec4 scuffs = texture2D(patina, plane.yx * .83 + vLocal.xz * .09);
        float grime = tileWear.r * .64 + scuffs.r * .36;
        gRough = vSurf.x;
        diffuseColor.rgb *= 1. + (grime - .5) * amount.x * 1.5;
        float flatOnly = step(vSurf.z, .01);
        float grow = smoothstep(.42, .85, vUp.y + (grime - .5) * 1.1) * amount.y * flatOnly;
        diffuseColor.rgb = mix(diffuseColor.rgb, coat * (.7 + grime * .6), grow); gRough = mix(gRough, .92, grow);
        float flake = tileWear.g * .72 + scuffs.g * .28;
        float runoff = smoothstep(.55, .89, tileWear.b) * (1. - abs(vUp.y));
        #ifdef PANELS
          bool slab = abs(vUp.y) > .6;
          vec2 tile = slab ? vec2(1.5) : vec2(1.18, .56);
          vec2 cellv = plane / tile;
          if (!slab) cellv.x += step(1.,mod(floor(cellv.y),2.)) * .5;
          vec2 gapv = (.5 - abs(fract(cellv) - .5)) * tile;
          float dist = min(gapv.x, gapv.y);
          float edge = 1. - smoothstep(.01,.084,dist);
          float seam = 1. - smoothstep(.003,.019,dist);
          float plate = gh(vec3(floor(cellv), 3.));
          float rivet = 1. - smoothstep(.012, .024, length(gapv - .065));
          diffuseColor.rgb *= mix(1., (.81 + plate * .38) * (1. - seam * .80) * (1. + rivet * .75), flatOnly);
          float dirt = (1. - smoothstep(.05, .70, vLocal.y)) * (1. - abs(vUp.y));
          diffuseColor.rgb *= 1. - dirt * .55 * flatOnly;
          flake += edge * .105 + dirt * .065;
          float wet = smoothstep(.54,.7,tileWear.r) * max(0.,vUp.y);
          gRough = mix(gRough + (plate - .5) * .27, .31, wet * .8);
          diffuseColor.rgb *= 1. - wet * .35;
        #endif
        if (wear > 0.) {
          float damage = wear * flatOnly;
          float chip = smoothstep(.598,.65,flake + runoff * .05);
          vec3 rust = mix(diffuseColor.rgb * vec3(.41,.29,.21), vec3(.032,.038,.041), smoothstep(.67,.77,flake));
          diffuseColor.rgb = mix(diffuseColor.rgb, rust, damage * max(chip,runoff * .81));
          diffuseColor.rgb += vec3(.19,.205,.216) * scuffs.a * damage;
          gRough = mix(gRough, .82, chip * damage) - scuffs.a * .28 * damage;
        }
        soot = 0.;
        if (torn > 0. && vSurf.w > .5) {
          // Every limb looks up its own corner of the noise, turned and bent so its grid never shows.
          // 1 unit is 1 metre on the suit. Numbers above 32 mark bare skin, which bruises but never rips.
          float bare = step(32., vSurf.w);
          vec3 o = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6) * vLocal + vSurf.w * vec3(3.17, 5.71, 2.39);
          float fine = tatter(o * 52.), mid = tatter(o * 17.);
          o += (vec3(mid, tatter(o * 13. + 7.), tatter(o * 11. + 3.)) - .5) * .075;
          float grit = (fine - .5) * .24 + (tatter(o * 120.) - .5) * .12;
          float cloth = flatOnly * step(vSurf.y, .5);
          float cover = flatOnly * (1. - .55 * smoothstep(.3, .8, vSurf.y));
          // Dust and mud first.
          float mud = smoothstep(.8 - torn * .42, 1.12 - torn * .3, tatter(o * 6.) * .68 + mid * .32 + grit);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.42, .34, .25) + vec3(.006, .004, .002), mud * .78);
          // Scorched patches with a brown edge.
          float burn = tatter(o * 4.6 + 17.) * .72 + mid * .28 + grit;
          float ash = smoothstep(.9 - torn * .23, .97 - torn * .23, burn);
          float toast = smoothstep(.79 - torn * .23, .93 - torn * .23, burn);
          diffuseColor.rgb *= mix(vec3(1.), vec3(.5, .34, .21), toast * cover);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .011, .011), ash * .9 * cover);
          // Scratches: thin streaks in two directions that only appear in worn spots.
          float worn = smoothstep(.66 - torn * .3, .84 - torn * .3, tatter(o * 8. + 5.));
          float line = max(
            smoothstep(.84, .93, tatter(vec3(vLocal.x + vLocal.y * .6, vLocal.y - vLocal.x * .6, vLocal.z - vLocal.y * .3) * vec3(210., 11., 160.) + vSurf.w)),
            smoothstep(.84, .93, tatter(vec3(vLocal.x - vLocal.y * .9, vLocal.y + vLocal.x * .9, vLocal.z + vLocal.y * .5) * vec3(190., 13., 130.) - vSurf.w)));
          line *= worn * min(1., torn * 2.);
          float pale = step(.16, dot(diffuseColor.rgb, vec3(.3, .6, .1)));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb + .07, diffuseColor.rgb * .3, pale), line * .8);
          // Rips: short tears that open onto a dark under-layer, with pale threads on the edge.
          float crease = abs(tatter(o * vec3(9., 13., 9.) + 31.) - .5 + (fine - .5) * .06);
          float place = smoothstep(.95 - torn * .36, 1.08 - torn * .36, tatter(o * 7.5 + 43.) + (mid - .5) * .2);
          float gap = (.03 + torn * .06) * place * (1. - bare);
          float rip = (1. - smoothstep(gap * .75, gap + .002, crease)) * step(.004, gap) * cloth;
          float fray = (1. - smoothstep(gap, gap + .03, crease)) * smoothstep(0., .012, gap) * cloth;
          // A little dried blood, mostly next to the worst tears.
          float stain = smoothstep(.25, .45, torn) * smoothstep(.86 - torn * .12, .94 - torn * .12, tatter(o * 5.1 + 71.) * .74 + mid * .26 + grit + place * .1);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.2, .05, .04) + vec3(.03, .003, .002), stain * .85 * flatOnly);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .55 + vec3(.13, .12, .1) * smoothstep(.3, .7, fine), fray * .75);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.006, .007, .009) + vec3(.025) * step(.66, fine), rip);
          gRough = mix(gRough, .95, max(max(mud * .7, ash), rip)); gRough = mix(gRough, .42, stain * (1. - rip) * .7);
          soot = clamp(mud * .55 + ash + rip + stain * .8, 0., 1.);
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = clamp(gRough + (grime - .5) * .35, .05, 1.);',
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y * (1. - soot);')
      .replace(
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance = vColor.rgb * vSurf.z;
        float facing = 1. - abs(dot(normalize(vViewPosition), normal));
        // In a blackout let the eye pick out a nearby wall and floor edge.
        // A short falloff keeps distant doors, loot and creatures in shadow.
        if (wear > 0. && vSpot.x > 220.) {
          float nearWall = 1. - smoothstep(1.85, 5.8, length(vViewPosition));
          float albedo = dot(diffuseColor.rgb, vec3(.3, .55, .15));
          float relief = (.012 + min(.024, albedo * .12)) * (.91 + .23 * vUp.y + .18 * facing);
          totalEmissiveRadiance += vec3(.91, 1., 1.15) * relief * nearWall;
        }
        totalEmissiveRadiance += rim * facing * facing * facing;
        totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(1.6, .55, .4), flash);`,
      )
  }
  return m
}
// Mesh that casts and receives shadows.
export function solid(
  parent: T.Object3D,
  clay: Clay | T.BufferGeometry,
  material: T.Material,
  shadow = true,
) {
  const m = new T.Mesh(clay instanceof Clay ? clay.build() : clay, material)
  m.castShadow = shadow
  m.receiveShadow = true
  parent.add(m)
  return m
}
export function free(root: T.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite)) return
    if (!(o instanceof T.Sprite) && !o.geometry.userData.shared) o.geometry.dispose()
    for (const m of [o.material].flat() as T.Material[]) if (!m.userData.shared) m.dispose()
    if (o instanceof T.InstancedMesh) o.dispose()
  })
  root.removeFromParent()
}
