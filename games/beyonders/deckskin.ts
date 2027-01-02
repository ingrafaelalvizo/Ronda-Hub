// The surface of every room and of every ship that stands in a hangar. All lamps are baked into the vertices, so a pixel
// costs two texture reads, a few lines of plating and a cheap mirror image of the ceiling lights.
import * as T from 'three'
import { patina } from '../galaxykeepers/patina'

// Repeating lights under the ceiling that the floor mirrors: height, spacing, offset and half size in metres.
export type Roof = {
  h: number
  sx: number
  sz: number
  ox: number
  oz: number
  w: number
  l: number
  color: number
  power: number
}
export type Air = { haze: number; thick: number; wear: number; panels: number }
type Shared = {
  slots: { value: T.Color[] }
  lamps: { value: T.Color }
  power: { value: number }
  hurt: { value: number }
  time: { value: number }
}
export const shared = (time: { value: number }, slots: number[]): Shared => ({
  slots: { value: slots.map((c) => new T.Color(c)) },
  lamps: { value: new T.Color(1, 1, 1) },
  power: { value: 1 },
  hurt: { value: 0 },
  time,
})
export type Skin = T.ShaderMaterial

const vertex = `
  attribute vec4 paint, surf, light;
  uniform vec3 slots[4];
  varying vec3 vP, vN, vPaint, vSurf; varying vec4 vLight;
  #ifdef SHIP
    varying vec3 vL, vFace; varying float vSlot;
  #endif
  void main(){
    vec3 c = paint.rgb * paint.rgb; int s = int(paint.a * 255. + .5);
    if (s > 0) c = slots[s - 1] * c.r * 2.;
    vPaint = c; vSurf = vec3(surf.xy, surf.z * 8.); vLight = vec4(light.rgb * light.rgb * 4., light.a);
    vec4 p = modelMatrix * vec4(position, 1.);
    vP = p.xyz; vN = mat3(modelMatrix) * normal;
    #ifdef SHIP
      vL = position; vFace = normal; vSlot = float(s);
    #endif
    gl_Position = projectionMatrix * viewMatrix * p;
  }`
const fragment = `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  uniform sampler2D patina; uniform vec3 slots[4], lamps, haze, roofTint, mouthTint;
  uniform vec4 roof, roofAt, mouth; uniform float power, hurt, time, thick, wear, panels;
  varying vec3 vP, vN, vPaint, vSurf; varying vec4 vLight;
  #ifdef SHIP
    varying vec3 vL, vFace; varying float vSlot; uniform float pattern, scale;
    float motif(vec3 p){
      vec3 q = p / scale;
      if (pattern < 1.5) return step(.5, fract(q.z * .5)) * step(.3, abs(q.x));
      if (pattern < 2.5) return step(0., q.x);
      if (pattern < 3.5) return step(.5, fract(q.z * .6 - abs(q.x) * .6));
      if (pattern < 4.5) return step(.5, texture2D(patina, q.xz * .11).r * .6 + texture2D(patina, q.zy * .17).r * .4);
      return step(.5, fract((floor(q.x * 1.5) + floor(q.z * 1.5)) * .5));
    }
  #endif
  float hash2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  void main(){
    vec3 eye = cameraPosition - vP; float far = length(eye); vec3 V = eye / far;
    if (vSurf.z > .01) {
      // Lamps, strips and signs. A few of them are about to fail.
      float beat = abs(vSurf.z - 3.) < .03 ? step(.45, hash2(vec2(floor(time * 13.), floor(vP.x + vP.z)))) * .8 + .1 : 1.;
      #ifdef SHIP
        beat *= vSurf.z > 2. ? .14 : .5; // engines and cabins on standby
      #endif
      gl_FragColor = vec4(mix(haze, vPaint * vSurf.z * power * beat, exp(-far * thick * .5)), 1.);
    } else {
      vec3 N = normalize(vN);
      #ifdef SHIP
        vec3 q = vL, face = abs(vFace);
      #else
        vec3 q = vP, face = abs(N);
      #endif
      vec2 plane = face.y > max(face.x, face.z) ? q.xz : face.x > face.z ? q.zy : q.xy;
      float grain = .5 / max(1., panels);
      vec4 broad = texture2D(patina, plane * grain * .37), fine = texture2D(patina, plane.yx * grain * 1.31 + .37);
      float grime = broad.r * .62 + fine.r * .38, rough = vSurf.x, metal = vSurf.y;
      vec3 c = vPaint;
      #ifdef SHIP
        if (pattern > .5 && vSlot > .5 && vSlot < 1.5 && motif(vL) > .5) c *= slots[1] / max(slots[0], vec3(.004));
      #endif
      c *= 1. + (grime - .5) * (.3 + wear * .9);
      if (vLight.a > .5) {
        vec2 run = face.y > max(face.x, face.z) ? plane.yx : plane;
        float row = floor(run.y / panels), shift = hash2(vec2(row, 7.));
        vec2 tile = vec2(panels * (1.8 + 4. * hash2(vec2(row, 3.))), panels), cell = run / tile + vec2(shift * 9., 0.);
        vec2 edge = (.5 - abs(fract(cell) - .5)) * tile;
        float near = min(edge.x, edge.y), thin = max(.004, panels * .009), blur = max(thin, fwidth(near) * .75), id = hash2(floor(cell));
        float fade = 1. - smoothstep(panels * .25, panels * .9, fwidth(plane.x) + fwidth(plane.y));
        float seam = (1. - smoothstep(blur, blur * 2., near)) * fade * sqrt(thin / blur);
        c *= (1. + (id - .5) * .16 * fade - .2 * step(.86, id) * fade) * (1. - seam * .75);
        rough += (id - .5) * .16 * fade;
      }
      float chip = smoothstep(.66 - wear * .2, .72 - wear * .16, broad.g * .7 + fine.g * .3) * wear;
      c = mix(c, c * .25 + .05, chip * .8);
      c += .1 * fine.a * wear * .5 * vLight.a;
      c *= 1. - smoothstep(.45, .9, broad.b) * wear * .6 * (1. - face.y);
      float ember = 0.;
      if (hurt > 0.) {
        float scar = hurt * .85, burn = smoothstep(1. - scar * .85, 1.12 - scar * .7, broad.r * .65 + broad.g * .35 + fine.r * .1 + scar * .12);
        c = mix(c, vec3(.012, .011, .012), burn * .93); rough = mix(rough, .95, burn); metal *= 1. - burn;
        ember = smoothstep(.12, 0., abs(burn - .5)) * smoothstep(.35, .9, hurt) * (.5 + .5 * fine.g);
      }
      rough = clamp(rough + (grime - .5) * .45 + chip * .2, .08, 1.);
      metal = clamp(metal + chip * .2, 0., 1.);
      vec3 light = vLight.rgb * lamps, glint = vec3(0.), flash = vec3(0.);
      #if NUM_POINT_LIGHTS > 0
        vec3 Nv = mat3(viewMatrix) * N, Pv = (viewMatrix * vec4(vP, 1.)).xyz, Vv = normalize(-Pv);
        float sharp = mix(260., 9., sqrt(rough));
        #pragma unroll_loop_start
        for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
          if (pointLights[i].color.r + pointLights[i].color.b > .002) {
            vec3 L = pointLights[i].position - Pv; float d = length(L); L /= d;
            float fall = d / max(.01, pointLights[i].distance); fall = clamp(1. - fall * fall * fall * fall, 0., 1.);
            vec3 k = pointLights[i].color * max(0., dot(Nv, L)) * fall * fall / max(.3, pow(d, pointLights[i].decay));
            // Room lamps are in the bake already and only add their shine. Muzzle flashes light the wall too.
            if (pointLights[i].decay != 1.6) flash += k * .32;
            glint += k * pow(max(0., dot(Nv, normalize(L + Vv))), sharp) * (sharp * .02 + .1);
          }
        }
        #pragma unroll_loop_end
      #endif
      vec3 R = reflect(-V, N), f0 = mix(vec3(.04), c, metal);
      float fres = pow(1. - clamp(dot(N, V), 0., 1.), 5.), gloss = 1. - rough;
      vec3 F = f0 + (max(vec3(gloss), f0) - f0) * fres;
      vec3 env = light * (.55 + .45 * R.y);
      if (roof.w > 0. && R.y > .03 && N.y > .7 && vP.y < roof.x) {
        float t = (roof.x - vP.y) / R.y, soft = .25 + t * rough * rough * .55;
        vec2 at = vP.xz + (R.xz + (fine.rg - .5) * rough * .12) * t, e = abs(fract((at - roofAt.xy) / roof.yz + .5) - .5) * roof.yz - roofAt.zw;
        vec2 in2 = clamp(.5 - e / (soft * 2.), 0., 1.);
        env += roofTint * lamps * in2.x * in2.y * roof.w * min(1., (roofAt.z + .3) / soft) * step(t, 150.);
        if (mouth.w > 0. && R.z < -.01) {
          float m = (mouth.x - vP.z) / R.z; vec3 hit = vP + R * m;
          env += mouthTint * clamp((mouth.y - abs(hit.x)) * .25, 0., 1.) * clamp((mouth.z - hit.y) * .3, 0., 1.) * mouth.w;
        }
      }
      vec3 o = c * (light + flash) * (1. - metal * .55) + env * F * (.35 + gloss * 1.5) + min(glint * (F + .03), vec3(.9)) + vec3(1.1, .24, .04) * ember;
      gl_FragColor = vec4(mix(haze, o, exp(-far * thick)), 1.);
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
export function skin(
  s: Shared,
  air: Air,
  o: {
    roof?: Roof
    mouth?: { z: number; w: number; h: number; color: number; power: number }
    ship?: { pattern: number; scale: number }
  } = {},
): Skin {
  const { roof: r, mouth: m, ship } = o
  return new T.ShaderMaterial({
    lights: true,
    defines: ship ? { SHIP: 1 } : {},
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.lights),
      ...s,
      patina: { value: patina() },
      haze: { value: new T.Color(air.haze) },
      thick: { value: air.thick },
      wear: { value: air.wear },
      panels: { value: air.panels },
      roof: { value: r ? new T.Vector4(r.h, r.sx, r.sz, r.power) : new T.Vector4() },
      roofAt: { value: r ? new T.Vector4(r.ox, r.oz, r.w, r.l) : new T.Vector4() },
      roofTint: { value: new T.Color(r?.color ?? 0) },
      mouth: { value: m ? new T.Vector4(m.z, m.w / 2, m.h, m.power) : new T.Vector4() },
      mouthTint: { value: new T.Color(m?.color ?? 0) },
      pattern: { value: ship?.pattern ?? 0 },
      scale: { value: ship?.scale ?? 4 },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
  })
}

// Bytes instead of floats: 28 per corner where the sculpting buffers need 64. Palette colours become an index.
export function pack(g: T.BufferGeometry, light: Float32Array): T.BufferGeometry {
  const P = g.getAttribute('position').array as Float32Array,
    N = g.getAttribute('normal').array,
    C = g.getAttribute('color').array,
    S = g.getAttribute('surf').array,
    n = P.length / 3,
    normal = new Int8Array(n * 4),
    paint = new Uint8Array(n * 4),
    surf = new Uint8Array(n * 4),
    lamp = new Uint8Array(n * 4),
    byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255))),
    unit = 0.000303527
  for (let i = 0, a = 0, b = 0; i < n; i++, a += 3, b += 4) {
    for (let k = 0; k < 3; k++) {
      normal[b + k] = Math.round(N[a + k] * 127)
      paint[b + k] = byte(Math.sqrt(Math.max(0, C[a + k])))
      lamp[b + k] = byte(Math.sqrt(Math.max(0, light[b + k]) / 4))
    }
    lamp[b + 3] = byte(light[b + 3])
    surf[b] = byte(S[a])
    surf[b + 1] = byte(S[a + 1])
    surf[b + 2] = byte(S[a + 2] / 8)
    const r = C[a]
    if (r < 0.002) continue
    const x = C[a + 1] / r / unit,
      y = C[a + 2] / r / unit
    if (x > 10.6 || y < 0.6 || y > 4.6) continue
    paint[b] = byte(Math.sqrt(((0.4 + 0.1 * Math.round(x)) * r) / 2))
    paint[b + 3] = Math.round(y)
  }
  const out = new T.BufferGeometry()
  out.setAttribute('position', new T.BufferAttribute(P, 3))
  out.setAttribute('normal', new T.BufferAttribute(normal, 4, true))
  out.setAttribute('paint', new T.BufferAttribute(paint, 4, true))
  out.setAttribute('surf', new T.BufferAttribute(surf, 4, true))
  out.setAttribute('light', new T.BufferAttribute(lamp, 4, true))
  out.setIndex(g.index)
  return out
}
