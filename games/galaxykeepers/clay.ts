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
const v = new T.Vector3(),
  n = new T.Vector3(),
  c = new T.Color(),
  e = new T.Euler(),
  q = new T.Quaternion(),
  s = new T.Vector3(),
  p = new T.Vector3()
export class Clay {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private surf: number[] = []
  private index: number[] = []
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
    const nm = new T.Matrix3().getNormalMatrix(m),
      from = this.pos.length / 3
    const P = g.getAttribute('position'),
      N = g.getAttribute('normal'),
      I = g.getAttribute('inset'),
      C = g.getAttribute('color'), // sculpted shapes bring their own paint
      S = g.getAttribute('surf')
    const bevel = Math.min(o.bevel ?? 0.03, 0.3 * Math.min(Math.abs(w), Math.abs(h), Math.abs(d)))
    c.setHex(color)
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i)
      if (I) {
        v.x += (I.getX(i) * bevel) / Math.abs(w)
        v.y += (I.getY(i) * bevel) / Math.abs(h)
        v.z += (I.getZ(i) * bevel) / Math.abs(d)
      }
      v.applyMatrix4(m)
      n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize()
      this.pos.push(v.x, v.y, v.z)
      this.nor.push(n.x, n.y, n.z)
      if (C) this.col.push(C.getX(i), C.getY(i), C.getZ(i))
      else this.col.push(c.r, c.g, c.b)
      if (S) this.surf.push(S.getX(i), S.getY(i), S.getZ(i))
      else this.surf.push(o.rough ?? 0.7, o.metal ?? 0, o.glow ?? 0)
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.index.push(from + g.index.getX(i))
    else for (let i = 0; i < P.count; i++) this.index.push(from + i)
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
    return !this.pos.length
  }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3))
    g.setAttribute('surf', new T.Float32BufferAttribute(this.surf, 3))
    g.setIndex(this.index)
    return g
  }
}
// Real lamps know which room they stand in: walls stop their light and open doorways let it through.
// Slots 0 to 6 are the point lights of the scene, 7 to 10 its spot lights.
const vectors = () => Array.from({ length: 11 }, () => new T.Vector4())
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
      coat,
      rim,
      amount,
      haze,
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
        attribute vec3 surf; varying vec3 vSurf; varying vec3 vSpot; varying vec3 vUp; uniform float wind; uniform vec3 amount;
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
        vLocal = position; vSurf = surf; mat4 place = modelMatrix;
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
        varying vec3 vSurf; varying vec3 vSpot; varying vec3 vUp; uniform float flash; uniform vec3 tint, coat, rim, amount;
        float gh(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        varying vec3 vLocal; uniform sampler2D patina; uniform float wear;
        float gRough; uniform float haze; uniform vec4 lampBox[11], lampFrom[11], lampSide[11];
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
        'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFogDepth) * haze);',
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
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = clamp(gRough + (grime - .5) * .35, .05, 1.);',
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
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
