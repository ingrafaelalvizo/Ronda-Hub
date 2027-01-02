// Loads the models that `bake/` sculpts and gives them their material: cloth, knit, rubber, steel, rope, bone…
import * as T from 'three'
import file from './art/models.bin?url'

type Head = { lo: number[]; hi: number[]; n: number; t: number; at: number; far: number[]; joints?: string[] }
const store = new Map<string, T.BufferGeometry[]>(),
  bones = new Map<string, string[]>()
let wait: Promise<void> | undefined
export const sculptures = () =>
  (wait ??= fetch(file)
    .then((r) =>
      r.ok
        ? new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
        : Promise.reject(Error('Could not load the cave models.')),
    )
    .then((b) => {
      const size = new DataView(b).getUint32(0, true),
        heads = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, size))) as Record<string, Head>,
        all = new Uint8Array(b)
      for (const [name, h] of Object.entries(heads)) {
        let at = 4 + size + h.at
        // The file holds differences between neighbours, one plane of bytes per number
        const wide = (out: Uint16Array, stride: number) => {
            const n = out.length / stride
            for (let c = 0; c < stride; c++, at += n * 2)
              for (let i = 0, p = 0; i < n; i++) {
                const d = all[at + i] | (all[at + n + i] << 8)
                out[i * stride + c] = p += (d >> 1) ^ -(d & 1)
              }
            return out
          },
          bytes = <A extends Uint8Array | Int8Array>(out: A) => {
            const n = out.length / 4
            for (let c = 0; c < 4; c++, at += n)
              for (let i = 0, p = 0; i < n; i++) out[i * 4 + c] = p += all[at + i]
            return out
          }
        const raw = wide(new Uint16Array(h.n * 3), 3),
          nor = bytes(new Int8Array(h.n * 4)),
          pos = new Float32Array(h.n * 3)
        for (let i = 0; i < pos.length; i++)
          pos[i] = h.lo[i % 3] + (raw[i] / 65535) * (h.hi[i % 3] - h.lo[i % 3])
        const n = new Float32Array(h.n * 3)
        for (let i = 0; i < h.n; i++) for (let k = 0; k < 3; k++) n[i * 3 + k] = nor[i * 4 + k] / 127
        const g = new T.BufferGeometry()
        g.setAttribute('position', new T.BufferAttribute(pos, 3))
        g.setAttribute('normal', new T.BufferAttribute(n, 3))
        g.setAttribute('paint', new T.BufferAttribute(bytes(new Uint8Array(h.n * 4)), 4, true))
        g.setAttribute('surf', new T.BufferAttribute(bytes(new Uint8Array(h.n * 4)), 4, true))
        if (h.joints) {
          g.setAttribute('skinIndex', new T.BufferAttribute(bytes(new Uint8Array(h.n * 4)), 4))
          g.setAttribute('skinWeight', new T.BufferAttribute(bytes(new Uint8Array(h.n * 4)), 4, true))
          bones.set(name, h.joints)
        }
        g.setIndex(new T.BufferAttribute(wide(new Uint16Array(h.t), 1), 1))
        g.computeBoundingSphere()
        // Lighter versions share the points
        const far = h.far.map((t) => {
          const f = new T.BufferGeometry()
          for (const a in g.attributes) f.setAttribute(a, g.attributes[a])
          f.setIndex(new T.BufferAttribute(wide(new Uint16Array(t), 1), 1))
          f.boundingSphere = g.boundingSphere
          return f
        })
        store.set(name, [g, ...far])
      }
    })
    .catch((e) => {
      wait = undefined
      throw e
    }))
// 0 is the full model, 2 the lightest.
export const sculpture = (name: string, far = 0) => {
  const g = store.get(name)?.[far]
  if (!g) throw Error('No such model: ' + name)
  return g
}
export const jointsOf = (name: string) => bones.get(name) ?? []

// Micro detail by surface type: weave, knit, grain, scratches.
const micro = `
vec4 microOf(float k){
  if (k < .5) return vec4(0., 0., .25, 0.);
  if (k < 1.5) return vec4(.8, 0., .25, 0.);
  if (k < 2.5) return vec4(0., 1., .3, 0.);
  if (k < 3.5) return vec4(0., 0., .7, 0.);
  if (k < 4.5) return vec4(0., 0., .2, 1.);
  if (k < 5.5) return vec4(0., 0., .18, .35);
  if (k < 6.5) return vec4(0., 0., .35, .3);
  if (k < 7.5) return vec4(.35, .25, .3, 0.);
  if (k < 8.5) return vec4(0., 0., 1., .25);
  if (k < 9.5) return vec4(0., 0., .5, 0.);
  if (k < 10.5) return vec4(0.);
  if (k < 11.5) return vec4(0., 0., 1.4, 0.);
  return vec4(0., .5, .8, 0.);
}`
export type Look = { tint?: T.ColorRepresentation; wet?: number; side?: T.Side; glow?: number }
export function surface(o: Look = {}) {
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 1, side: o.side ?? T.FrontSide })
  const u = {
    tint: { value: new T.Color(o.tint ?? 0xffffff) },
    wet: { value: o.wet ?? 0.25 },
    glowing: { value: o.glow ?? 1 },
    shade: { value: 1 },
    fill: { value: 0 },
  }
  m.userData.u = u
  m.customProgramCacheKey = () => 'cavern-sculpt'
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute vec4 paint; attribute vec4 surf; varying vec4 vPaint; varying vec3 vSurf; varying vec4 vMicro; varying float vTint; varying vec3 vSpot; varying vec3 vFacing;${micro}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPaint = paint; vSurf = surf.xyz; vSpot = position; vFacing = normal;
        float kind = floor(surf.w * 255. + .5); vTint = floor(kind / 16.) / 15.; vMicro = microOf(mod(kind, 16.));`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 tint; uniform float wet; uniform float glowing; uniform float shade; uniform float fill;
        varying vec4 vPaint; varying vec3 vSurf; varying vec4 vMicro; varying float vTint; varying vec3 vSpot; varying vec3 vFacing;
        float grit(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float grain(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
          return mix(mix(mix(grit(i), grit(i+vec3(1,0,0)), f.x), mix(grit(i+vec3(0,1,0)), grit(i+vec3(1,1,0)), f.x), f.y),
            mix(mix(grit(i+vec3(0,0,1)), grit(i+vec3(1,0,1)), f.x), mix(grit(i+vec3(0,1,1)), grit(i+vec3(1)), f.x), f.y), f.z); }
        float weave(vec2 p){ p *= 1900.; return sin(p.x) * sin(p.y) * .5 + .5; }
        float knit(vec2 p){ p *= 1050.; return abs(sin(p.x + abs(fract(p.y / 6.283) - .5) * 4.)) * (.6 + .4 * sin(p.y)); }`,
      )
      .replace(
        '#include <color_fragment>',
        `
        vec3 flank = pow(abs(vFacing), vec3(5.)); flank /= flank.x + flank.y + flank.z + 1e-4;
        float px = length(fwidth(vSpot));
        float near0 = smoothstep(.0007, .0002, px), near1 = smoothstep(.0015, .0004, px), near2 = smoothstep(.0045, .0012, px), near3 = smoothstep(.014, .004, px);
        float tissue = 0.;
        if (vMicro.x + vMicro.y > .02 && near1 > 0.) {
          tissue += vMicro.x * (weave(vSpot.yz) * flank.x + weave(vSpot.zx) * flank.y + weave(vSpot.xy) * flank.z);
          tissue += vMicro.y * 1.5 * (knit(vSpot.zy) * flank.x + knit(vSpot.zx) * flank.y + knit(vSpot.xy) * flank.z);
        }
        float pores = (grain(vSpot * 900.) * near0 + grain(vSpot * 330. + 4.) * near2 + grain(vSpot * 110.) * near3 * 1.4);
        float lines = grain(vec3(vSpot.x * 1500., vSpot.y * 60., vSpot.z * 1500.)) * near0;
        float relief = (tissue * near1 * .00022 + pores * vMicro.z * .00042 + lines * vMicro.w * .00006);
        float cloud = grain(vSpot * 21. + 9.) * .6 + grain(vSpot * 63.) * .4;
        // Points between two corners can land a little below zero
        vec4 coat = clamp(vPaint, 0., 1.);
        vec3 base = pow(coat.rgb, vec3(2.2));
        // A tinted suit keeps its dirt
        #ifdef USE_INSTANCING_COLOR
        vec3 dye = mix(vec3(1.), tint * vColor.rgb, vTint);
        #else
        vec3 dye = mix(vec3(1.), tint, vTint);
        #endif
        base *= dye;
        base *= (.8 + cloud * .4) * (1. - near1 * (.16 * (vMicro.x + vMicro.y)) * (1. - clamp(tissue, 0., 1.)));
        base *= mix(1., pow(coat.a, 1.3), .82);
        diffuseColor.rgb = base;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float damp = wet * smoothstep(.35, .7, cloud) * (1. - vSurf.y);
        float roughnessFactor = clamp(vSurf.x + (cloud - .5) * .22 + lines * vMicro.w * .1 - damp * .5, .04, 1.);`,
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace(
        '#include <normal_fragment_maps>',
        `{
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
          float det = dot(dpx, r1) * faceDirection;
          vec3 g = sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2);
          normal = normalize(abs(det) * normal - clamp(g, vec3(-abs(det)), vec3(abs(det))) * 1.);
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += pow(coat.rgb, vec3(2.2)) * dye * max(vSurf.z, 0.) * mix(8., 3.2, vTint) * glowing;',
      )
      .replace(
        '#include <aomap_fragment>',
        '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= coat.a; reflectedLight.indirectSpecular *= coat.a * coat.a; reflectedLight.directSpecular *= mix(1., coat.a, .7) * shade; reflectedLight.directDiffuse *= shade; reflectedLight.indirectDiffuse += diffuseColor.rgb * fill * coat.a * (.3 + .7 * clamp(normal.z * .7 + normal.y * .35 - normal.x * .25, 0., 1.));',
      )
  }
  return m
}
