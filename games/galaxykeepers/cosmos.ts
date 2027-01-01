// The star system seen from the ship: sky, worlds, stations, rocks, pods and the things nobody came back for.
import * as T from 'three'
import { rng } from '../common/net'
import { Clay, clayMaterial, solid } from './clay'
import { places, type Biome, type Place } from './data'
import { pods, rocks } from './space'

// Random values on a small repeating lattice. Hardware filtering turns one fetch into four smooth noises.
const lattice = (() => {
  const r = rng(90817),
    n = 32,
    t = new T.Data3DTexture(
      Uint8Array.from({ length: n ** 3 * 4 }, () => r() * 256),
      n,
      n,
      n,
    )
  t.format = T.RGBAFormat
  t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping
  t.minFilter = t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return { value: t }
})()
const clock = { value: 0 }
const noise = /* glsl */ `
uniform sampler3D lattice; uniform float time;
const mat3 turn = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6);
vec4 N(vec3 p){ vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return texture(lattice, (i + f + .5) / 32.); }
vec4 F(vec3 p){ vec4 s = vec4(0.); float a = .52; for (int i = 0; i < 5; i++) { s += a * N(p); p = turn * p * 2.03 + 7.1; a *= .5; } return s; }
vec4 F3(vec3 p){ vec4 s = vec4(0.); float a = .57; for (int i = 0; i < 3; i++) { s += a * N(p); p = turn * p * 2.03 + 7.1; a *= .5; } return s; }
vec4 H(vec3 p){ vec4 q = fract(vec4(p.xyzx) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
vec3 swirl(vec3 p, vec3 a, float r, float k){ float d = length(p - a), w = k * exp(-d * d / (r * r)), c = cos(w);
  return p * c + cross(a, p) * sin(w) + a * dot(a, p) * (1. - c); }
float ridge(float v, float w){ return smoothstep(w, 0., abs(v - .5)); }`
export const sunDir = new T.Vector3(0.62, 0.34, 0.5).normalize() // in system space
export const sunWorld = sunDir.clone() // turned with the system around the ship
const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z).normalize()
const hole = vec(-0.3, 0.33, -0.9) // the black hole, landmark of the whole sky
const ember = vec(0.78, 0.14, -0.6) // centre of the red nebula
const chill = vec(-0.85, -0.05, 0.55) // centre of the blue one

export function dome() {
  const glsl = (v: T.Vector3) => `vec3(${v.toArray().map((n) => n.toFixed(5))})`
  const m = new T.Mesh(
    new T.SphereGeometry(3000, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        sun: { value: sunDir },
        dim: { value: 1 },
        omen: { value: new T.Vector4(0, 0, 1, 0) }, // direction and strength of the far silhouette
        time: clock,
        lattice,
      },
      vertexShader:
        'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 sun; uniform vec4 omen; uniform float dim; ${noise}
        const vec3 hole = ${glsl(hole)}, ember = ${glsl(ember)}, chill = ${glsl(chill)}, spin = normalize(vec3(.27, .93, .04));
        vec3 stars(vec3 p, float size, float keep, float power, float px){
          vec3 c = floor(p * size); vec4 r = H(c); if (r.w > keep) return vec3(0.);
          vec3 s = normalize(c + .5 + (r.xyz - .5) * .6); if (floor(s * size) != c) return vec3(0.);
          float e = length(p - s) / px, m = H(c + 91.).x, b = pow(m, 14.) * 9. + pow(m, 5.) * .6 + .035;
          vec3 tone = mix(vec3(1.4, .7, .45), vec3(.75, .88, 1.2), smoothstep(.05, .5, H(c + 17.).y));
          return tone * b * power * (exp(-e * e * 1.4) + .045 * exp(-e * .62) * step(1.8, b)); }
        vec3 sky(vec3 p, float px){
          float band = exp(-pow((dot(p, normalize(vec3(.35, .86, -.36))) - .04) * 3.4, 2.));
          float red = smoothstep(.34, 1., dot(p, ember)), blue = smoothstep(.45, 1., dot(p, chill));
          vec4 w = F(p * 1.6 + 3.); vec3 q = p + (w.rgb - .5) * 1.1;
          vec4 a = F(q * 2.5 + 11.), b = F(q * 6.4 + w.a * 2.);
          float gas = smoothstep(.4, .74, a.r * .66 + b.r * .38), dust = smoothstep(.47, .63, a.b * .62 + b.b * .4);
          float thread = pow(1. - abs(2. * a.g - 1.), 9.) * (.35 + b.g), fine = pow(1. - abs(2. * b.a - 1.), 7.) * gas;
          vec3 c = vec3(.0005, .0006, .0011);
          c += (vec3(.046, .0026, .0034) * gas + vec3(.2, .014, .01) * thread * gas + vec3(.17, .03, .014) * fine * red) * red * red * .9;
          c += (vec3(.0022, .0085, .019) * gas + vec3(.014, .05, .085) * thread * gas + vec3(.018, .055, .08) * fine * blue) * blue * 1.05;
          c += vec3(.0085, .0074, .0082) * band * band * (.15 + 1.5 * gas + thread);
          float veil = 1. - .9 * dust * max(band, max(red, blue) * .85);
          c *= veil;
          float many = .35 + band * 1.5;
          vec3 s = stars(p, 24., .05, 2.6, px * 1.2) + stars(p, 62., .05, 1., px * .95) + stars(p, 130., .055 * many, .5, px * .85) + stars(p, 250., .15 * many * many, .2, px * .8);
          return c + s * mix(.35, 1., veil) * (1. - gas * max(red, blue) * .5); }
        // Light that passes the hole bends around it, so the far side of its disc shows above and below the shadow.
        vec3 well(inout vec3 p, out float keep){
          vec3 x = -hole * 58., v = p, sum = vec3(0.); keep = 1.;
          float l = dot(-x, v) - 17.; x += v * l; float h2 = dot(cross(x, v), cross(x, v)), was = dot(x, spin);
          float r = 17., n0 = 0.; for (int i = 0; i < 96; i++) { r = length(x);
            if (r < 1.02) { keep = 0.; return sum; } if (r > 18. && dot(x, v) > 0.) break;
            float k = .075 * r; v += -1.5 * h2 * x / pow(r, 5.) * k; vec3 y = x + v * k; float now = dot(y, spin);
            if (was * now < 0.) { vec3 z = mix(x, y, was / (was - now)); float R = length(z);
              if (R > 2.7 && R < 14. && ++n0 < 2.5) { vec3 u = normalize(cross(spin, z)), e1 = normalize(cross(spin, vec3(1., 0., 0.))), e2 = cross(spin, e1); float an = atan(dot(z, e1), dot(z, e2)) + time * .02 + 2.4 / R;
                vec4 n = N(vec3(R * 2.6, cos(an) * 2.2, sin(an) * 2.2)), n2 = N(vec3(R * 7., cos(an) * 5., sin(an) * 5.));
                float heat = pow(3. / R, 2.1), dens = smoothstep(2.7, 3.3, R) * smoothstep(14., 6., R) * (.3 + n.x * .85 + n2.y * .4);
                float shift = pow(max(.3, 1. - .5 * dot(u, normalize(v))), 3.);
                sum += keep * dens * shift * heat * mix(vec3(.95, .17, .035), vec3(2.6, 1.55, .85), heat * .8) * 1.5; keep *= 1. - min(.9, dens * .75); } }
            x = y; was = now; }
          if (r < 15.) keep = 0.; keep *= smoothstep(2.61, 2.9, sqrt(h2)); p = normalize(mix(p, normalize(v), smoothstep(.958, .985, dot(p, hole)))); return sum; }
        // Something long, with too many limbs. Only the missing stars give it away.
        float shape(vec3 p){ vec3 o = omen.xyz; if (omen.w < .01 || dot(p, o) < .86) return 0.;
          vec3 u = normalize(cross(o, vec3(.25, 1., 0.))), v = cross(u, o); vec2 q = vec2(dot(p, u), dot(p, v)) / .36; float t = time * .07;
          float bend = .16 * sin(q.x * 2.1 + t) + .1 * q.x * q.x, y = q.y - bend, x = q.x;
          float fat = .125 * pow(max(0., 1. - x * x * .95), .75) * (1. - .7 * smoothstep(-.35, .95, x)) * (1. + .05 * sin(x * 52.));
          float k = smoothstep(.008, -.008, abs(y) - fat);
          k = max(k, smoothstep(.01, -.01, length((vec2(x + .8, y + .03)) * vec2(.62, 1.35)) - .125));
          for (int i = 0; i < 9; i++) { float f = float(i), x0 = -.72 + f * .17, s = f == 2. || f == 6. ? -1. : 1., L = .62 + .24 * sin(f * 2.3);
            float along = -s * y / L; if (along < 0. || along > 1.) continue;
            float cx = x0 + along * along * (.75 + .25 * sin(f * 1.7)) + .06 * along * sin(along * 6. + t * 3. + f); k = max(k, smoothstep(.007, -.007, abs(x - cx) - .024 * (1. - along * .93))); }
          return k * omen.w; }
        void main(){ vec3 p = normalize(d), e = p; float px = length(fwidth(p)) * .62, keep = 1.; vec3 add = vec3(0.);
          if (dot(p, hole) > .955) add = well(p, keep);
          vec3 c = sky(p, px) * keep + add;
          float near = max(0., dot(e, hole)); c += (vec3(.11, .026, .008) * pow(near, 300.) * .5 + vec3(.009, .0016, .001) * pow(near, 30.)) * (.06 + .94 * keep);
          float g = max(0., dot(e, sun)), r = acos(min(1., g)); vec3 w = e - sun * g; float ray = N(normalize(w + 1e-5) * 3.4 + time * .01).x;
          c += vec3(2.1, 1.25, .62) * (smoothstep(.019, .0165, r) * 9. + .5 * exp(-r * 36.) + .05 * exp(-r * 10.) * (.3 + ray) + .002 * exp(-r * 2.8));
          c *= 1. - .985 * shape(e);
          gl_FragColor = vec4(c * dim, 1.); }`,
    }),
  )
  m.renderOrder = -900
  m.frustumCulled = false
  return m
}

type Look = {
  air: number // limb colour
  thick: number // height of the air as a share of the radius
  glow: number
  relief: number
  height: string // float from p, a unit vector on the surface
  paint: string // sets c, glow, gloss and cloud
}
const flash = `float bolts(vec3 p, float f, float w){ float s = 0.; for (int i = 0; i < 4; i++) { float q = time * f + float(i) * 3.37, k = floor(q), u = q - k;
  vec4 r = H(vec3(k, float(i) * 9., 4.)); vec3 a = normalize(r.xyz * 2. - 1. + 1e-4); float d = length(p - a);
  s += step(.35, r.w) * exp(-d * d * w) * exp(-u * 7.) * (.35 + .65 * step(.4, fract(u * 13. + r.x))); } return s; }`
const craters = `float pits(vec3 p, float size, float keep){ vec3 c = floor(p * size); vec4 r = H(c); if (r.w > keep) return 0.;
  float R = .16 + .2 * r.x; vec3 o = c + .5 + (r.yzx - .5) * (1. - 2.3 * R); float d = length(p * size - o) / R;
  return (d < 1. ? (d * d - 1.) * .9 : 0.) + exp(-pow((d - 1.05) * 5., 2.)) * .45; }`
const looks: Record<Biome, Look> = {
  // A drowned world: black water, moss and weather. Something in the swamps gives its own light.
  jungle: {
    air: 0x7fb89a,
    thick: 0.065,
    glow: 0.4,
    relief: 0.045,
    height: 'vec4 q = F(p * 2.1 + seed); return q.r * .72 + F3(p * 8. + q.gba * 1.5).g * .28;',
    paint: `vec4 q = F(p * 5. + seed); float land = smoothstep(.487, .51, h), river = ridge(F3(p * 3.1 + q.rgb * .7).b, .018) * land;
      c = mix(vec3(.0015, .0055, .006), vec3(.01, .022, .011), smoothstep(.42, .49, h));
      c = mix(c, mix(vec3(.008, .022, .009), vec3(.05, .062, .022), smoothstep(.38, .66, q.g)), land); c = mix(c, vec3(.1, .09, .07), smoothstep(.57, .7, h));
      c = mix(c, vec3(.002, .009, .009), river); gloss = 1. - land * (1. - river);
      vec3 s = swirl(swirl(p, normalize(vec3(.5, .45, .75)), .34, 2.6), normalize(vec3(-.7, -.3, .5)), .3, -2.4);
      vec4 w = F3(s * 2.3 + 9.), k = F(s * 3. + (w.rgb - .5) * 2.2 + vec3(time * .004, 0., 3.)); cloud = vec4(mix(vec3(.045, .06, .054), vec3(.2, .24, .215), smoothstep(.46, .7, k.a)), smoothstep(.47, .66, k.a) * .9);
      glow = vec3(.04, .5, .2) * night * pow(smoothstep(.5, .78, F3(p * 30.).r), 2.) * smoothstep(.48, .66, q.a) * (.5 + .5 * sin(time * .4 + q.b * 30.)) * 1.6;`,
  },
  // Ice over black water, torn by ridges. Aurora over the night pole.
  frost: {
    air: 0x86c8f0,
    thick: 0.045,
    glow: 0.5,
    relief: 0.03,
    height:
      'vec4 q = F(p * 2.4 + seed); return q.r * .5 + F3(p * 14.).r * .05 - ridge(F(p * 3.1 + q.gba * .6).g, .02) * .1 * smoothstep(.42, .6, q.b);',
    paint: `vec4 q = F(p * 2.4 + seed), m = F(p * 9. + 2.), z = F(p * 3.1 + q.gba * .6); float deep = smoothstep(.42, .6, q.b), split = ridge(z.g, .004 + .02 * deep) * (.35 + .65 * deep), line = ridge(z.r, .01) * .6 + ridge(F3(p * 7. + q.rgb).b, .012) * .5 + ridge(m.g, .02) * .35;
      c = mix(vec3(.035, .075, .115), vec3(.185, .235, .265), smoothstep(.38, .62, q.r * .6 + m.r * .4)); c = mix(c, vec3(.005, .03, .055), smoothstep(.52, .64, q.a) * .92);
      c = mix(c, vec3(.05, .026, .024), min(1., line) * .7); c = mix(c, vec3(.0015, .009, .018), split * .95); gloss = .2 + smoothstep(.54, .66, q.a) * .8;
      float lat = abs(p.y + .12 * (q.g - .5)); vec4 au = N(vec3(atan(p.x, p.z) * 5., time * .12, 2.));
      glow = mix(vec3(.05, .9, .5), vec3(.25, .2, 1.), smoothstep(.74, .9, lat)) * exp(-pow((lat - .78 - au.r * .06) * 16., 2.)) * (.2 + pow(au.g, 2.) * 2.2) * night * .6;
      glow += vec3(.01, .14, .22) * split * night * .5; cloud = vec4(.24, .28, .3, smoothstep(.5, .75, F(swirl(p, vec3(0., 1., 0.), .7, 3.) * 3.4 + vec3(time * .004)).a) * .5);`,
  },
  // Cooled crust around one enormous open wound.
  cinder: {
    air: 0xe04a18,
    thick: 0.055,
    glow: 0.5,
    relief: 0.06,
    height: 'vec4 q = F(p * 3. + seed); return q.r * .8 - ridge(F(p * 3.4 + q.gba * 1.2).g, .04) * .25;',
    paint: `vec4 q = F(p * 3. + seed), m = F(p * 9.); vec3 a = normalize(vec3(.45, .2, .87)); float d = length(p - a) + (q.b - .5) * .5;
      float crack = ridge(F(p * 3.4 + q.gba * 1.2).g, .008 + .05 * smoothstep(.95, .2, d)), fine = ridge(m.b, .03) * smoothstep(.9, .3, d);
      c = mix(vec3(.006, .005, .005), vec3(.045, .031, .026), smoothstep(.4, .65, q.r * .6 + m.r * .4)); float sea = smoothstep(.34, .2, d);
      float hot = max(max(crack, fine * .8), sea * (.25 + .9 * smoothstep(.45, .62, F(p * 6. + time * .01).r)));
      glow = mix(vec3(.7, .035, .004), vec3(3.4, .95, .16), hot * hot) * hot * (.5 + .22 * sin(time * .6 + q.a * 24.)) * (.18 + .82 * smoothstep(1.4, .2, d));
      vec4 k = F(swirl(p, a, .7, 2.) * 3. + vec3(0., time * .004, 0.)); float ash = smoothstep(.48, .7, k.g); cloud = vec4(.035, .027, .025, ash * .92); glow *= 1. - ash * .8;`,
  },
  // Crystal plates over a light that hums. Each facet answers the sun alone.
  violet: {
    air: 0x6f5cc0,
    thick: 0.055,
    glow: 0.4,
    relief: 0.045,
    height: 'vec4 q = F(p * 2.2 + seed); return q.r * .7 + F3(p * 9.).g * .2;',
    paint: `vec4 q = F(p * 2.2 + seed), m = F(p * 8.); vec3 s = (p + (q.rgb - .5) * .25) * mix(13., 30., step(.5, m.b)); vec4 r; float f1 = 9., f2 = 9.;
      for (int i = 0; i < 8; i++) { vec3 o = floor(s - .5) + vec3(i & 1, (i >> 1) & 1, i >> 2); vec4 k = H(o); float d = length((o + .25 + k.xyz * .5 - s) * vec3(1., .7, 1.3)); if (d < f1) { f2 = f1; f1 = d; r = k; } else f2 = min(f2, d); }
      float edge = smoothstep(.07, .0, f2 - f1), field = smoothstep(.47, .57, q.g), face = pow(max(0., dot(normalize(r.xyz - .5), normalize(vec3(sin(time * .05), .4, cos(time * .05))))), 4.);
      c = mix(vec3(.006, .011, .015), vec3(.03, .043, .05), smoothstep(.38, .62, q.r * .6 + m.r * .4)); c = mix(c, mix(vec3(.018, .01, .05), vec3(.05, .13, .15), r.w) * (.35 + face * 3.), field * .9); gloss = field * (.2 + 2. * r.z * r.z);
      float hum = .55 + .45 * sin(time * .5 + r.w * 6.28); glow = mix(vec3(.3, .05, .85), vec3(.04, .6, .6), smoothstep(.3, .7, q.a + r.x * .3 - .15)) * field * (edge * .5 + step(.8, r.z) * .7) * hum * (.07 + night * .7);
      glow += vec3(.2, .05, .6) * ridge(q.b, .006) * (.15 + night) * .8; cloud = vec4(.1, .1, .15, smoothstep(.5, .7, m.a) * .45);`,
  },
  // Pale dust. Under it lies the spine of the thing that died here.
  bones: {
    air: 0xe0b070,
    thick: 0.05,
    glow: 0.42,
    relief: 0.06,
    height: `vec3 a = normalize(vec3(.3, .85, -.2)), u = normalize(cross(a, vec3(0., 0., 1.))), v = cross(a, u); vec4 q = F(p * 2.4 + seed); float l = dot(p, a) + (q.g - .5) * .12, o = atan(dot(p, u), dot(p, v)) + (q.b - .5) * .35;
      float rib = smoothstep(.1, .85, sin(l * 30. - abs(o) * 2.2)) * smoothstep(1.5, .9, abs(o)) * smoothstep(.1, .22, abs(o)) * smoothstep(.72, .5, abs(l)); float back = smoothstep(.16, .05, abs(o)) * (.55 + .45 * sin(l * 60.)) * smoothstep(.95, .8, abs(l));
      return q.r * .6 + max(rib * .2, back * .26);`,
    paint: `vec4 q = F(p * 2.4 + seed), m = F(vec3(p.x, p.y * 4., p.z) * 4. + q.rgb); float bone = smoothstep(.06, .2, h - q.r * .6);
      c = mix(vec3(.075, .047, .024), vec3(.26, .185, .1), smoothstep(.36, .64, m.r * .6 + q.r * .4)); c *= .45 + .9 * smoothstep(.34, .6, m.g); c = mix(c, vec3(.035, .016, .012), smoothstep(.53, .68, q.a) * .8);
      c = mix(c, vec3(.6, .52, .39), bone); cloud = vec4(.26, .2, .13, smoothstep(.5, .78, F(swirl(p, vec3(0., 0., 1.), .6, 3.) * 3.5 + vec3(time * .006, 0., 0.)).b) * .45);`,
  },
  // Fog from pole to pole. Ridges break the surface like drowned backs.
  pines: {
    air: 0x8f9c98,
    thick: 0.1,
    glow: 0.42,
    relief: 0.02,
    height:
      'vec4 q = F(p * 2.6 + seed); return q.r * .25 + F(p * vec3(2., 5., 2.) + (q.gba - .5) * 1.4 + vec3(time * .008, 0., 0.)).r * .75;',
    paint: `vec4 q = F(p * 2.6 + seed), z = F(p * 7. + (q.gba - .5) * 1.2), m = F(p * vec3(2., 5., 2.) + (q.gba - .5) * 1.4 + vec3(time * .008, 0., 0.)); float back = pow(1. - abs(2. * z.g - 1.), 4.) * smoothstep(.47, .6, q.r + z.r * .12 - .06);
      c = mix(vec3(.055, .066, .064), vec3(.15, .168, .162), smoothstep(.34, .64, m.r)); c = mix(c, vec3(.004, .007, .006), smoothstep(.45, .85, back) * smoothstep(.62, .44, m.r) * .96); c *= .7 + .6 * smoothstep(.35, .6, m.g);
      vec3 a = normalize(vec3(-.75, .1, -.62)); glow = vec3(1.4, .6, .18) * (exp(-pow(length(p - a) * 90., 2.)) * 2. + exp(-length(p - a) * 26.) * .12) * night * step(.2, fract(time * .13));`,
  },
  // One storm that took the whole moon. Three eyes.
  rust: {
    air: 0xe0702c,
    thick: 0.08,
    glow: 0.45,
    relief: 0.016,
    height: 'return F(whirl(p) * vec3(1.6, 5.5, 1.6) + (F3(p * 5.).rgb - .5) * .9).r;',
    paint: `vec3 w = whirl(p), j = F3(p * 5.).rgb - .5; vec4 q = F(w * vec3(1.6, 5.5, 1.6) + j * .9), m = F(w * vec3(4., 13., 4.) + j * 2.4 + q.rgb); float v = q.r * .6 + m.r * .42;
      c = mix(vec3(.016, .006, .0035), vec3(.13, .042, .015), smoothstep(.37, .57, v)); c = mix(c, vec3(.34, .165, .075), smoothstep(.55, .7, v)); c *= .45 + .95 * smoothstep(.32, .62, m.g);
      for (int i = 0; i < 3; i++) { float d = length(p - eyes[i]) / (i == 0 ? 1. : .6); c *= 1. - .96 * smoothstep(.1, .05, d); c *= 1. - .45 * exp(-pow((d - .24) * 9., 2.)); c += vec3(.15, .055, .018) * exp(-pow((d - .125) * 26., 2.)) * (.5 + m.g); }
      glow = vec3(1.2, .45, .12) * bolts(p, .5, 160.) * (.1 + night) * .9 * (.3 + m.g);`,
  },
  // No land at all. Cyclones the size of continents and light inside them.
  storm: {
    air: 0x6f9cb4,
    thick: 0.055,
    glow: 0.36,
    relief: 0.03,
    height: 'return F(whirl(p) * vec3(3., 4.4, 3.) + (F3(p * 6.).rgb - .5) * .8).r;',
    paint: `vec3 w = whirl(p), j = F3(p * 6.).rgb - .5; vec4 q = F(w * vec3(3., 4.4, 3.) + j * .8), m = F(w * vec3(8., 12., 8.) + j * 2. + q.rgb); float cover = 0., pit = 0.;
      for (int i = 0; i < 4; i++) { float s = i == 0 ? 1. : .66, d = length(p - eyes[i]) / s; cover = max(cover, smoothstep(.85, .25, d)); pit = max(pit, smoothstep(.08, .05, d)); }
      c = mix(vec3(.0008, .002, .003), vec3(.002, .006, .009), q.g); gloss = 1.6; float k = smoothstep(.55 - cover * .17, .68 - cover * .12, q.r * .6 + m.r * .42);
      cloud = vec4(mix(vec3(.035, .05, .06), vec3(.27, .32, .35), smoothstep(.36, .66, m.g) * smoothstep(.42, .64, q.r + cover * .06)), k * .97 * (1. - pit)); glow = vec3(.5, .75, 1.5) * bolts(p, .8, 70.) * (.2 + k) * (.1 + night) * 2. * (.3 + m.g);`,
  },
  // Skin. The veins fill and empty together.
  flesh: {
    air: 0xd02414,
    thick: 0.06,
    glow: 0.4,
    relief: 0.018,
    height:
      'vec4 q = F3(p * 2. + seed); return q.r * .35 + ridge(F3(p * 2.2 + q.gba * 1.2).g, .09) * .16 + ridge(F3(p * 6. + q.rgb).b, .07) * .07 + F3(p * 24.).r * .03;',
    paint: `vec4 q = F3(p * 2. + seed), m = F(p * 11.), x = F3(p * 2.2 + q.gba * 1.2), y = F3(p * 6. + q.rgb); float big = ridge(x.g, .03) * smoothstep(.3, .55, x.r), mid = ridge(y.b, .028) * smoothstep(.36, .56, y.r), thin = ridge(m.g, .035) * smoothstep(.4, .6, y.g);
      float u = time * .32 - q.a * 1.6, b = exp(-fract(u) * 5.) + .55 * exp(-fract(u - .2) * 6.);
      c = mix(vec3(.0075, .0022, .0032), vec3(.062, .017, .016), smoothstep(.36, .62, q.r * .5 + m.r * .5)); c = mix(c, vec3(.15, .075, .058), smoothstep(.52, .68, q.b + m.b * .2 - .1) * .5); c = mix(c, vec3(.0035, .0008, .0015), smoothstep(.52, .66, q.g) * .9);
      c = mix(c, vec3(.03, .002, .006), max(big, max(mid * .8, thin * .5)) * .8); gloss = .12; glow = vec3(1.9, .085, .04) * (big * (.2 + b * 1.1) + mid * (.07 + b * .4) + thin * .03 * (1. + b * 2.)) * (.45 + night * .55);`,
  },
  // Permanent eclipse. Only its edge exists.
  void: {
    air: 0x9fc0ff,
    thick: 0.2,
    glow: 0,
    relief: 0.06,
    height: 'return 0.;',
    paint: `vec4 q = F(p * 3. + seed); float line = ridge(F(p * 2. + q.gba).g, .004), edge = pow(1. - max(0., dot(-V, n0)), 5.); c = vec3(0.);
      glow = vec3(.03, .06, .15) * line * smoothstep(.45, .8, N(p * 2. + time * .03).r) * .7 + vec3(.0002, .0003, .0007) + vec3(.02, .035, .075) * edge * (.3 + q.r);`,
  },
  // A mined-out moon.
  moon: {
    air: 0x9aa4b8,
    thick: 0,
    glow: 0,
    relief: 0.05,
    height:
      'return F(p * 3. + seed).r * .5 + pits(p, 2.2, .7) * .16 + pits(p + 5., 5., .6) * .08 + pits(p + 9., 11., .6) * .04 + pits(p + 3., 26., .55) * .018;',
    paint: `vec4 q = F(p * 3. + seed), m = F(p * 12.); c = mix(vec3(.04, .04, .043), vec3(.15, .146, .142), smoothstep(.36, .62, q.g * .6 + m.r * .4)); c = mix(c, vec3(.022, .023, .027), smoothstep(.53, .62, q.b) * .7);
      vec3 a = normalize(vec3(.35, .3, .88)); float d = length(p - a) + (q.r - .5) * .16; float cut = smoothstep(.17, .155, d); c = mix(c, vec3(.05, .041, .034) * (.45 + .6 * smoothstep(.3, .5, fract(d * 34.))) * (.6 + m.g), cut); vec3 s = p * 60.; glow = vec3(2.2, 1.1, .35) * cut * step(.93, H(floor(s)).x) * smoothstep(.3, .1, length(fract(s) - .5)) * (.25 + night);`,
  },
  market: { air: 0, thick: 0, glow: 0, relief: 0, height: '', paint: '' },
}
const extra: Partial<Record<Biome, string>> = {
  moon: craters,
  rust: `${flash} const vec3 eyes[3] = vec3[3](vec3(.5145, .1715, .8402), vec3(-.7071, -.5, .5), vec3(.1, .68, -.7264));
    vec3 whirl(vec3 p){ p = swirl(p, eyes[0], .5, 5. + sin(time * .02)); p = swirl(p, eyes[1], .36, -4.5); return swirl(p, eyes[2], .36, 4.5); }`,
  storm: `${flash} const vec3 eyes[4] = vec3[4](vec3(.4369, -.2621, .8605), vec3(-.6, .48, .64), vec3(.2, .5, -.8426), vec3(.96, .28, 0.));
    vec3 whirl(vec3 p){ p = swirl(p, eyes[0], .5, 6. + sin(time * .02)); p = swirl(p, eyes[1], .36, 5.); p = swirl(p, eyes[2], .36, 5.); return swirl(p, eyes[3], .36, -5.); }`,
}
const sphere = (size: number) => new T.SphereGeometry(size, 96, 64)
function surface(size: number, biome: Biome, seed: number) {
  const k = looks[biome]
  return new T.Mesh(
    sphere(size),
    new T.ShaderMaterial({
      uniforms: {
        air: { value: new T.Color(k.air) },
        sun: { value: sunWorld },
        seed: { value: seed },
        time: clock,
        lattice,
      },
      vertexShader:
        'varying vec3 o, n, w; void main(){ o = position; n = normalMatrix * normal; w = (modelViewMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * vec4(w, 1.); }',
      fragmentShader: `varying vec3 o, n, w; uniform vec3 air, sun; uniform mat3 normalMatrix; uniform float seed; ${noise} ${extra[biome] ?? ''}
        float height(vec3 p){ ${k.height} }
        void main(){ vec3 p = normalize(o), n0 = normalize(n), V = normalize(w), S = normalize((viewMatrix * vec4(sun, 0.)).xyz);
          float away = length(w), close = smoothstep(420., 90., away), g = dot(n0, S), night = smoothstep(.12, -.2, g), h = height(p);
          vec3 a = normalize(cross(p, vec3(.02, 1., .03))), b = cross(a, p); float e = mix(.012, .004, close); vec4 grit = N(p * 70.) * .6 + N(p * 190.) * .4;
          vec3 bump = (height(p + a * e) - h) * a + (height(p + b * e) - h) * b; bump += ((grit.r - .5) * a + (grit.g - .5) * b) * e * 1.6 * close;
          vec3 m = normalize(normalMatrix * normalize(p - bump * ${(k.relief * 7).toFixed(3)} / e));
          vec3 c = vec3(0.), glow = vec3(0.); vec4 cloud = vec4(0.); float gloss = 0.;
          { ${k.paint} }
          c *= 1. + (grit.b - .5) * .9 * close;
          float day = smoothstep(-.06, .22, g), lit = max(0., dot(m, S)) * day;
          vec3 tone = mix(vec3(1.25, .62, .38), vec3(1.), smoothstep(.0, .42, g)) * 2.5; // light reddens at the edge of night
          vec3 col = c * (lit * tone + .012); float spec = pow(max(0., dot(reflect(-S, normalize(mix(n0, m, .35))), -V)), 46.); col += tone * spec * gloss * .22 * day;
          col = mix(col, cloud.rgb * (max(0., mix(g, dot(m, S), .45)) * day * tone + .01), cloud.a); col += glow * (1. - cloud.a * .55);
          float side = 1. - max(0., dot(-V, n0)), rim = pow(side, 5.), veil = pow(side, 2.2);
          col = mix(col, air * air * .38 * day, veil * ${(biome === 'void' ? 0 : Math.min(0.6, k.thick * 7)).toFixed(3)} * day); col += air * rim * ${k.glow.toFixed(3)} * (1.15 * smoothstep(-.22, .5, g) + .012);
          gl_FragColor = vec4(col, 1.); }`,
    }),
  )
}
// Air seen edge-on, from the closest approach of each view ray to the world.
function halo(size: number, biome: Biome) {
  const k = looks[biome],
    m = new T.Mesh(
      new T.SphereGeometry(size * (1 + k.thick * 1.15), 64, 40),
      new T.ShaderMaterial({
        side: T.BackSide,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { air: { value: new T.Color(k.air) }, sun: { value: sunWorld }, time: clock, lattice },
        vertexShader:
          'varying vec3 w, c; void main(){ c = modelViewMatrix[3].xyz; w = (modelViewMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * vec4(w, 1.); }',
        fragmentShader: `varying vec3 w, c; uniform vec3 air, sun; ${noise}
          void main(){ vec3 V = normalize(w), S = normalize((viewMatrix * vec4(sun, 0.)).xyz), P = V * max(0., dot(c, V)) - c, D = normalize(P);
            float x = (length(P) / ${size.toFixed(2)} - 1.) / ${k.thick.toFixed(3)}, s = dot(D, S), end = smoothstep(1., .55, x);
            ${
              biome === 'void'
                ? `vec4 n = N(D * 5. + time * .02), q = N(D * 19. - time * .03); float beam = pow(max(0., dot(D, normalize(vec3(-.55, .8, .1)))), 30.);
            float line = exp(-abs(x - .012) * 70.), wide = exp(-max(0., x) * 5.5) * (.25 + n.r * .8 + q.g * .3); vec3 k = vec3(.75, .88, 1.15) * line * (2.2 + beam * 9.) + air * air * wide * (.2 + beam * .8);`
                : `float d = exp(-max(0., x) * 4.6); float back = pow(max(0., dot(V, S)), 5.); vec3 k = mix(air * air, air, d) * d * ${k.glow.toFixed(3)} * (smoothstep(-.4, .55, s) + back * 1.4 + .012);`
            }
            gl_FragColor = vec4(k * end, 1.); }`,
      }),
    )
  return m
}
function ring(size: number, a: number, b: number, color: number, tilt: [number, number]) {
  const m = new T.Mesh(
    new T.RingGeometry(size * a, size * b, 128, 1).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: { c: { value: new T.Color(color) }, sun: { value: sunWorld }, time: clock, lattice },
      vertexShader:
        'varying vec3 o, w, m; void main(){ o = position; m = modelViewMatrix[3].xyz; w = (modelViewMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * vec4(w, 1.); }',
      fragmentShader: `varying vec3 o, w, m; uniform vec3 c, sun; ${noise} void main(){ float r = length(o) / ${size.toFixed(1)}, u = (r - ${a.toFixed(2)}) / ${(b - a).toFixed(2)};
        vec3 S = normalize((viewMatrix * vec4(sun, 0.)).xyz), P = w - m; float t = dot(P, S), dark = t < 0. ? smoothstep(.97, 1.03, length(P - S * t) / ${size.toFixed(1)}) : 1.;
        float f = fwidth(r), k = N(vec3(r * 22., 0., 1.)).r * .5 + mix(.5, N(vec3(r * 71., 3., 1.)).g, smoothstep(.014, .004, f)) * .35 + mix(.5, N(vec3(r * 190., 5., 1.)).b, smoothstep(.005, .0015, f)) * .25; float clump = N(o * .9).r * .5 + N(o * .31).g * .5;
        float gap = smoothstep(.0, .03, abs(u - .62)) * smoothstep(0., .02, abs(u - .31)), d = smoothstep(.34, .78, k) * gap * smoothstep(0., .06, u) * smoothstep(1., .82, u);
        float near = smoothstep(260., 60., length(w)); d *= mix(1., .35 + clump * 1.1, near);
        float through = pow(max(0., dot(normalize(w), S)), 8.); gl_FragColor = vec4(c * (.3 + k * .9) * (1.15 + through * 2.5) * (dark + .012), d * .82); }`,
    }),
  )
  m.rotation.set(tilt[0], 0, tilt[1])
  return m
}
const m4 = new T.Matrix4(),
  e1 = new T.Euler(),
  q1 = new T.Quaternion(),
  v1 = new T.Vector3(),
  s1 = new T.Vector3()
const put = (m: T.InstancedMesh, i: number, x: number, y: number, z: number, turn: number, s: number) =>
  m.setMatrixAt(
    i,
    m4.compose(v1.set(x, y, z), q1.setFromEuler(e1.set(turn * 1.7, turn * 2.9, turn)), s1.setScalar(s)),
  )
// Loose pieces on a shared orbit. The whole belt turns as one object.
function belt(
  geo: T.BufferGeometry,
  mat: T.Material,
  n: number,
  a: number,
  b: number,
  tall: number,
  size: number,
) {
  const r = rng(n * 31 + Math.round(a)),
    m = new T.InstancedMesh(geo, mat, n)
  for (let i = 0; i < n; i++) {
    const t = r() * 6.283,
      d = a + (b - a) * r()
    put(m, i, Math.cos(t) * d, (r() - 0.5) * tall, Math.sin(t) * d, r() * 40, size * (0.25 + r() ** 4 * 1.6))
  }
  return m
}
function globe(p: Place, scrap: T.BufferGeometry, shard: T.BufferGeometry, mat: T.Material) {
  const g = new T.Group(),
    m = surface(p.size, p.biome, p.at[0] * 0.01),
    spin: T.Object3D[] = [m]
  g.add(m)
  if (looks[p.biome].thick) g.add(halo(p.size, p.biome))
  const orbit = (o: T.Object3D, tilt: [number, number]) => {
    const t = new T.Group()
    t.rotation.set(tilt[0], 0, tilt[1])
    t.add(o)
    g.add(t)
    spin.push(o)
  }
  const moon = (size: number, far: number, tilt: [number, number], at: number) => {
    const o = new T.Group(),
      q = surface(size, 'moon', size)
    q.position.set(Math.cos(at) * far, 0, Math.sin(at) * far)
    o.add(q)
    orbit(o, tilt)
  }
  const s = p.size
  if (p.biome === 'violet') g.add(ring(s, 1.42, 2.15, 0x6a7f8c, [0.42, 0.2]))
  if (p.biome === 'bones') {
    g.add(ring(s, 1.36, 2.3, 0xb89a6c, [0.3, -0.24]))
    orbit(belt(shard, mat, 70, s * 1.5, s * 2.2, 5, 2.4), [0.3, -0.24])
  }
  if (p.biome === 'rust') orbit(belt(scrap, mat, 150, s * 1.42, s * 1.8, 16, 2.6), [-0.24, 0.3])
  if (p.biome === 'void') orbit(belt(shard, mat, 90, s * 1.4, s * 2.3, 70, 5), [0.2, 0.5])
  if (p.biome === 'cinder') orbit(belt(shard, mat, 80, s * 1.35, s * 1.75, 22, 3.6), [0.5, 0.2])
  if (p.biome === 'frost') moon(11, s * 2.3, [0.3, 0.1], 2)
  if (p.biome === 'jungle') moon(8, s * 1.9, [-0.25, 0.2], 0.4)
  return { g, spin }
}
function station(p: Place, mat: T.Material) {
  const g = new T.Group(),
    turn = new T.Group(),
    c = new Clay(),
    r = rng(p.name.length * 991)
  const steel = { metal: 0.6, rough: 0.5 }
  if (p.kind === 'market') {
    // A ring city around a spindle.
    c.ring(0x7f8694, 0, 0, 0, 46, 5.4, { ...steel, rot: [Math.PI / 2, 0, 0] })
    c.ring(0xd9622b, 0, 5.2, 0, 46, 0.9, { rot: [Math.PI / 2, 0, 0], rough: 0.6 })
    c.ring(0xffc26a, 0, 0, 0, 51.6, 0.5, { rot: [Math.PI / 2, 0, 0], glow: 2.6 })
    c.tube(0x6a7180, 0, 0, 0, 15, 46, 15, { ...steel, sides: 16 })
    c.tube(0x8f96a4, 0, 25, 0, 8, 18, 8, { ...steel, sides: 12 })
    c.ball(0x5ce1ff, 0, 36, 0, 6, 6, 6, { glow: 2.2 })
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      c.limb(0x7f8694, [0, 0, 0], [Math.cos(a) * 46, 0, Math.sin(a) * 46], 2, 1.7, steel)
    }
    for (let i = 0; i < 70; i++) {
      const a = r() * 6.28,
        h = 3 + r() * 11,
        q = 43 + r() * 6
      c.box(
        [0x8b7f74, 0x6e7788, 0xa0907c, 0x586274][i % 4],
        Math.cos(a) * q,
        4 + h / 2,
        Math.sin(a) * q,
        2.4 + r() * 2.4,
        h,
        2.4 + r() * 2.4,
        { ...steel, rot: [0, -a, 0] },
      )
      c.box(
        [0xffc26a, 0x5ce1ff, 0xff6bd6, 0x74ff9c][i % 4],
        Math.cos(a) * (q + 1.9),
        3 + h * 0.7,
        Math.sin(a) * (q + 1.9),
        0.4,
        h * 0.35,
        1.4,
        { glow: 2.4, rot: [0, -a, 0] },
      )
    }
  } else {
    c.tube(0x8f96a4, 0, 0, 0, 9, 16, 9, { ...steel, sides: 14 })
    c.ring(0xd9622b, 0, 0, 0, 15, 1, { rot: [Math.PI / 2, 0, 0], rough: 0.6 })
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571
      c.limb(0x6a7180, [0, 0, 0], [Math.cos(a) * 15, 0, Math.sin(a) * 15], 0.8, 0.8, steel)
      c.tube(0xd8cfbb, Math.cos(a) * 15, 0, Math.sin(a) * 15, 6, 11, 6, { ...steel, sides: 14 })
      c.ring(0xffc26a, Math.cos(a) * 15, 3.4, Math.sin(a) * 15, 3.1, 0.24, {
        rot: [Math.PI / 2, 0, 0],
        glow: 2.6,
      })
    }
    c.box(0xffc26a, 0, 13, 0, 13, 4.4, 1, { glow: 1.7 })
    c.box(0x2b303a, 0, 13, 0, 12, 3.4, 1.3)
    // F U E L in blocks.
    const font = ['1110010011000100', '1010101010101010', '1110100011101000', '1000100010001110']
    font.forEach((l, i) =>
      [...l].forEach(
        (b, k) =>
          b === '1' &&
          [-1, 1].forEach((s) =>
            c.box(
              0xff8a3a,
              s * (-4.2 + i * 2.8 + (k % 4) * 0.55),
              14 - Math.floor(k / 4) * 0.65,
              s * 0.72,
              0.5,
              0.6,
              0.2,
              { glow: 3 },
            ),
          ),
      ),
    )
    c.limb(0x6a7180, [0, 8, 0], [0, 11, 0], 0.5, 0.5, steel)
  }
  solid(turn, c, mat, false)
  g.add(turn)
  return { g, spin: turn }
}
// ---- What is left of other crews ----
const steel = { metal: 0.55, rough: 0.6 },
  hullGrey = [0x3b3d41, 0x2b2e33, 0x46423c, 0x3b322c]
// A broken ship: a keel, bare ribs, plates that still hold on and an engine block with a bite out of it.
function carcass(seed: number, long: number, wide: number) {
  const c = new Clay(),
    r = rng(seed),
    half = long / 2,
    n = Math.round(long / (wide * 0.42)),
    bite = 0.42 + r() * 0.2
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1),
      z = -half + u * long * 0.82,
      w = wide * (0.55 + 0.45 * Math.sin(Math.min(1, u * 1.5) * 1.57)),
      torn = Math.abs(u - bite) < 0.11,
      step = (long * 0.82) / (n - 1)
    if (!torn) c.box(hullGrey[1], 0, -w * 0.32, z, w * 0.5, w * 0.16, step * 1.05, steel)
    for (let k = 0; k < 8; k++) {
      if (torn ? r() < 0.72 : r() < 0.08) continue
      const a = (k * Math.PI) / 4 + 0.39,
        x = Math.cos(a) * w * 0.5,
        y = Math.sin(a) * w * 0.36
      c.box(hullGrey[1], x, y, z, 0.05 * wide, w * 0.34, 0.06 * wide, { ...steel, rot: [0, 0, a] })
      if (r() < (torn ? 0.15 : 0.8))
        c.box(
          hullGrey[Math.floor(r() * 4)],
          x * 1.05,
          y * 1.05,
          z + step / 2,
          0.06 * wide,
          w * 0.36,
          step * 0.96,
          {
            ...steel,
            rot: [(r() - 0.5) * 0.06, torn ? r() - 0.5 : 0, a + (torn ? r() - 0.5 : 0)],
          },
        )
    }
  }
  const z = half * 0.72
  c.box(hullGrey[2], 0, 0, z, wide * 1.05, wide * 0.7, long * 0.2, { ...steel, bevel: wide * 0.05 })
  for (const s of [-1, 1]) {
    c.tube(0x23262c, s * wide * 0.3, 0, half * 0.97, wide * 0.42, long * 0.12, wide * 0.42, {
      ...steel,
      rot: [-Math.PI / 2, 0, 0],
      top: 0.34,
    })
    c.box(hullGrey[3], s * wide * 0.66, 0.1 * wide, z - long * 0.04, wide * 0.5, wide * 0.08, long * 0.16, {
      ...steel,
      rot: [0, s * 0.3, s * (r() - 0.3)],
    })
  }
  const t = -half * (0.3 + r() * 0.3)
  c.box(hullGrey[0], 0, wide * 0.5, t, wide * 0.34, wide * 0.4, wide * 0.62, { ...steel, bevel: 0.03 * wide })
  c.box(0x07080a, 0, wide * 0.58, t - wide * 0.32, wide * 0.28, wide * 0.08, 0.02 * wide, { rough: 0.2 })
  c.limb(
    hullGrey[1],
    [0, wide * 0.7, t],
    [wide * 0.14, wide * 1.3, t + wide * 0.2],
    0.02 * wide,
    0.01 * wide,
    {
      plain: true,
    },
  )
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.28,
      q = wide * (0.5 + r() * 0.5)
    c.box(
      hullGrey[i % 4],
      Math.cos(a) * q,
      Math.sin(a) * q,
      -half + bite * long * 0.82 + (r() - 0.5) * wide,
      wide * 0.2 * r(),
      wide * 0.3 * r(),
      0.04 * wide,
      {
        ...steel,
        rot: [r() * 6, r() * 6, 0],
      },
    )
  }
  return c
}
// A suit that was never brought home. Limbs float where they stopped.
function suit() {
  const o = { rough: 0.85, plain: true, sides: 6 },
    c = new Clay()
      .box(0xb4afa2, 0, 0, 0, 0.5, 0.66, 0.32, { rough: 0.85, bevel: 0.09 })
      .box(0x5f5a52, 0, 0.06, 0.25, 0.42, 0.54, 0.22, { rough: 0.7, bevel: 0.04 })
      .ball(0xb4afa2, 0, 0.55, 0, 0.42, 0.42, 0.42, { rough: 0.6 })
      .box(0x0b0d10, 0, 0.55, -0.15, 0.3, 0.22, 0.16, { rough: 0.12, metal: 0.4, bevel: 0.06 })
      .box(0xa8481f, 0, 0.1, -0.17, 0.4, 0.08, 0.02)
  for (const s of [-1, 1]) {
    c.limb(0xb4afa2, [s * 0.28, 0.24, 0], [s * 0.56, 0.38, -0.2], 0.1, 0.085, o)
    c.limb(0xb4afa2, [s * 0.56, 0.38, -0.2], [s * 0.6, 0.62 + s * 0.1, -0.44], 0.085, 0.07, o)
    c.limb(0xb4afa2, [s * 0.14, -0.32, 0], [s * 0.24, -0.72, -0.2 - s * 0.08], 0.12, 0.1, o)
    c.limb(0xb4afa2, [s * 0.24, -0.72, -0.2 - s * 0.08], [s * 0.26, -1.1, 0.06], 0.1, 0.09, o)
    c.box(0x33353a, s * 0.26, -1.16, 0.02, 0.17, 0.14, 0.3, { bevel: 0.04 })
  }
  // A cut tether.
  for (let i = 0; i < 6; i++)
    c.limb(
      0x8a7a50,
      [Math.sin(i * 1.1) * 0.2, -0.1 - i * 0.07, 0.3 + i * 0.3],
      [Math.sin((i + 1) * 1.1) * 0.2, -0.17 - i * 0.07, 0.6 + i * 0.3],
      0.02,
      0.02,
      o,
    )
  return c.build()
}
// Every small light out there in one draw. Kinds: 0 steady, 1 broken, 2 the beacon's call, 3 slow warning.
type Lamp = { at: [number, number, number]; color: number; size: number; kind: number }
function lamps(list: Lamp[]) {
  const g = new T.BufferGeometry(),
    c = new T.Color()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      list.flatMap((l) => l.at),
      3,
    ),
  )
  g.setAttribute(
    'tone',
    new T.Float32BufferAttribute(
      list.flatMap((l) => c.setHex(l.color).toArray()),
      3,
    ),
  )
  g.setAttribute(
    'kind',
    new T.Float32BufferAttribute(
      list.flatMap((l, i) => [l.size, l.kind, i * 1.7]),
      3,
    ),
  )
  const m = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { time: clock },
      vertexShader: `attribute vec3 tone, kind; varying vec3 c; uniform float time; float h(float x){ return fract(sin(x * 91.7) * 4375.5); }
        void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; float on = 1., t = time + kind.z;
          if (kind.y == 1.) { float k = floor(t * 11.); on = step(.35, h(floor(t * .45))) * step(.4, h(k)) * (.4 + .6 * h(k + 3.)); }
          if (kind.y == 2.) { float u = mod(time, 11.); on = (step(u, .22) + step(.55, u) * step(u, .77) + step(1.1, u) * step(u, 1.32) + step(2.2, u) * step(u, 3.4) + step(5.2, u) * step(u, 5.34)); }
          if (kind.y == 3.) on = pow(max(0., sin(t * .8)), 8.);
          c = tone * on; gl_PointSize = on < .02 ? 0. : clamp(projectionMatrix[1][1] * 420. * kind.x / max(1., -p.z), 5., 130.); }`,
      fragmentShader:
        'varying vec3 c; void main(){ float r = length(gl_PointCoord - .5) * 2.; float k = exp(-r * r * 26.) * 5. + pow(max(0., 1. - r), 3.) * .5; gl_FragColor = vec4(c * k, 1.); }',
    }),
  )
  m.frustumCulled = false
  return m
}
const grave = { x: 470, y: 250, z: -1010 }, // off the road from the bazaar to Cinder Nine
  hulk = { x: -640, y: 215, z: 40 },
  buoy = { x: -780, y: 330, z: 1040 },
  wheel = sunDir.clone().multiplyScalar(2300)

export type Cosmos = {
  root: T.Group
  sky: T.Mesh
  update: (dt: number, t: number, taken: number[]) => void
  worlds: Map<string, T.Group>
  omen: (dir?: T.Vector3) => void // call the far silhouette now, for tests and scripted scares
}
export function cosmos(): Cosmos {
  const root = new T.Group(),
    worlds = new Map<string, T.Group>(),
    spins: T.Object3D[] = [],
    mat = clayMaterial({ detail: 0.5 }),
    wreck = clayMaterial({ detail: 0.9, wear: 0.8 }),
    stone = clayMaterial({ flat: true, detail: 1.1 }),
    sky = dome()
  const shard = new Clay()
      .mesh(new T.ConeGeometry(0.5, 2.6, 5, 1), 0x2a2b31, 0, 0, 0, 1, 1, 0.5, { rough: 0.5 })
      .mesh(new T.ConeGeometry(0.4, 1.5, 4, 1), 0x3a3a40, 0.3, -0.4, 0.1, 1, 1, 0.6, {
        rough: 0.5,
        rot: [2.6, 0, 0.5],
      })
      .build(),
    scrap = new Clay()
      .box(0x5a4334, 0, 0, 0, 2, 0.12, 1.3, steel)
      .box(0x3f4248, 0.3, 0.3, 0.1, 0.3, 0.7, 1.7, { ...steel, rot: [0.4, 0, 0.5] })
      .box(0x6a4a30, -0.6, -0.2, 0.3, 0.9, 0.5, 0.5, steel)
      .limb(0x3f4248, [-1, 0.1, -0.5], [1.5, 0.4, 0.4], 0.07, 0.07, { plain: true })
      .build()
  for (const p of places) {
    const q = p.kind === 'market' || p.kind === 'fuel' ? station(p, mat) : globe(p, scrap, shard, stone)
    q.g.position.set(...p.at)
    root.add(q.g)
    worlds.set(p.id, q.g)
    spins.push(...[q.spin].flat())
  }
  // Five boulder shapes with pushed-in noise.
  for (let k = 0; k < 5; k++) {
    const r = rng(300 + k),
      geo = new T.IcosahedronGeometry(1, 5),
      P = geo.getAttribute('position')
    const dents = Array.from({ length: 14 }, () => new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize())
    const v = new T.Vector3()
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i)
      let s = 1
      dents.forEach((d, j) => (s -= Math.max(0, v.dot(d) - (j % 2 ? 0.72 : 0.86)) * (j % 2 ? 0.95 : 1.5)))
      s += (Math.sin(v.x * 7 + k) * Math.cos(v.y * 6) + Math.sin(v.z * 9)) * 0.035
      s += Math.sin(v.x * 23 + v.y * 17) * Math.sin(v.z * 21 + k) * 0.022
      v.multiplyScalar(s)
      P.setXYZ(i, v.x * (1 + k * 0.05), v.y * 0.82, v.z)
    }
    geo.computeVertexNormals()
    const c = new Clay()
    c.mesh(geo, [0x4a443e, 0x3c3b40, 0x554a3e, 0x35373d, 0x4b4342][k], 0, 0, 0, 1, 1, 1, { rough: 0.95 })
    const list = rocks.filter((o) => o.n === k),
      mesh = new T.InstancedMesh(c.build(), stone, list.length)
    list.forEach((o, i) =>
      mesh.setMatrixAt(
        i,
        m4.compose(v1.set(o.x, o.y, o.z), q1.setFromEuler(e1.set(o.x, o.y, o.z)), s1.setScalar(o.r)),
      ),
    )
    mesh.frustumCulled = false
    root.add(mesh)
  }
  const pod = new Clay()
    .tube(0xd9622b, 0, 0, 0, 1.8, 3.2, 1.8, { rough: 0.5, metal: 0.3 })
    .tube(0xd8cfbb, 0, 0, 0, 1.94, 0.9, 1.94, { rough: 0.5 })
    .ring(0x74ff9c, 0, 0, 0, 1.7, 0.12, { rot: [Math.PI / 2, 0, 0], glow: 3 })
    .build()
  const beam = new T.MeshBasicMaterial({
    color: 0x74ff9c,
    transparent: true,
    opacity: 0.2,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
    side: T.DoubleSide,
  })
  const cans = pods.map((p) => {
    const g = new T.Group()
    g.position.set(p.x, p.y, p.z)
    const m = new T.Mesh(pod, mat)
    g.add(m, new T.Mesh(new T.CylinderGeometry(0.4, 0.4, 60, 8, 1, true), beam))
    root.add(g)
    return g
  })
  // One great hulk, still turning. One of its lights has not understood yet.
  const giant = new T.Group()
  giant.position.set(hulk.x, hulk.y, hulk.z)
  giant.add(
    new T.Mesh(carcass(41, 150, 26).build(), wreck),
    lamps([
      { at: [4, 15.4, -37], color: 0xffd9a0, size: 9, kind: 1 },
      { at: [-9, -2, 52], color: 0xff3a22, size: 5, kind: 3 },
    ]),
  )
  root.add(giant)
  const r = rng(5150)
  for (let k = 0; k < 3; k++) {
    const n = 6,
      m = new T.InstancedMesh(carcass(70 + k, [34, 52, 78][k], [9, 11, 15][k]).build(), wreck, n)
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28,
        d = 40 + r() * 190
      put(
        m,
        i,
        grave.x + Math.cos(a) * d,
        grave.y + (r() - 0.5) * 150,
        grave.z + Math.sin(a) * d,
        r() * 40,
        0.8 + r() * 0.5,
      )
    }
    root.add(m)
  }
  const chaff = new T.InstancedMesh(scrap, wreck, 260)
  for (let i = 0; i < 260; i++) {
    const a = r() * 6.28,
      d = 250 * Math.sqrt(r())
    put(
      chaff,
      i,
      grave.x + Math.cos(a) * d,
      grave.y + (r() - 0.5) * 170,
      grave.z + Math.sin(a) * d,
      r() * 40,
      0.3 + r() ** 3 * 2.4,
    )
  }
  root.add(chaff)
  // Crew of those ships. A few drifted as far as the salvage pods.
  const lost = Array.from({ length: 34 }, (_, i) => {
      const p = i < 10 ? pods[i] : grave,
        d = i < 10 ? 7 : 24 + r() * 130,
        a = r() * 6.28
      return {
        x: p.x + Math.cos(a) * d,
        y: p.y + (r() - 0.5) * d * 0.9,
        z: p.z + Math.sin(a) * d,
        a: r() * 40,
        w: 0.02 + r() * 0.06,
      }
    }),
    crew = new T.InstancedMesh(suit(), mat, lost.length)
  crew.frustumCulled = false
  root.add(crew)
  // A wheel that was meant to hold a city. Nobody knows who built it, or who broke it.
  const arc = 84,
    R = 640,
    chord = (R * 6.2832) / arc,
    hoop = new T.Group(),
    block = (broken: boolean) => {
      const c = new Clay(),
        q = rng(broken ? 8 : 7)
      if (!broken) c.box(0x3b3d43, 0, 0, 0, chord * 1.02, 20, 62, { ...steel, bevel: 2 })
      else
        for (const [y, z] of [
          [8, 27],
          [8, -27],
          [-8, 27],
          [-8, -27],
        ])
          c.box(0x33353b, (q() - 0.5) * 14, y, z, chord * (0.6 + q() * 0.5), 3, 3.4, steel)
      for (let i = 0; i < (broken ? 7 : 22); i++)
        c.box(
          [0x2c2e34, 0x4a4844, 0x55483c][i % 3],
          (q() - 0.5) * chord * 0.9,
          q() < 0.5 ? 11 : -11,
          (q() - 0.5) * 52,
          3 + q() * 14,
          2 + q() * 11,
          3 + q() * 14,
          steel,
        )
      for (const z of [-32, 32]) c.box(0x2a2c31, 0, 0, z, chord, 7, 4, steel)
      return c.build()
    },
    gone = (i: number) => (i > 9 && i < 17) || i === 40 || i === 41 || i === 63,
    bare = (i: number) =>
      !gone(i) && (i === 8 || i === 9 || i === 17 || i === 18 || i % 11 === 5 || (i > 37 && i < 46)),
    slots = Array.from({ length: arc }, (_, i) => i)
  for (const broken of [false, true]) {
    const list = slots.filter((i) => !gone(i) && bare(i) === broken),
      m = new T.InstancedMesh(block(broken), wreck, list.length)
    list.forEach((i, n) => {
      const a = (i / arc) * 6.2832,
        slip = i > 17 && i < 23 ? (23 - i) * 9 : 0
      m.setMatrixAt(
        n,
        m4.compose(
          v1.set(Math.cos(a) * (R + slip), Math.sin(a) * (R + slip), slip * 0.6),
          q1.setFromEuler(e1.set(slip * 0.004, 0, a + Math.PI / 2 + slip * 0.003)),
          s1.setScalar(1),
        ),
      )
    })
    hoop.add(m)
  }
  hoop.add(
    lamps(
      [30, 31, 52, 70].map((i) => ({
        at: [Math.cos((i / arc) * 6.28) * (R - 14), Math.sin((i / arc) * 6.28) * (R - 14), 0],
        color: 0xff2a18,
        size: 16,
        kind: 3,
      })),
    ),
  )
  hoop.position.copy(wheel)
  hoop.lookAt(0, 0, 0)
  hoop.rotateX(0.3)
  hoop.rotateY(-0.42)
  root.add(hoop)
  // Four short, one long, one cut off. It has been calling for longer than the company has existed.
  const call = new T.Mesh(
    new Clay()
      .tube(0x6a5a44, 0, 0, 0, 3, 5, 3, steel)
      .tube(0x3a3d44, 0, 3.4, 0, 1.2, 3, 1.2, steel)
      .limb(0x3a3d44, [0, 4, 0], [0, 11, 0], 0.16, 0.08, { plain: true })
      .box(0x1d2a3c, 5.4, 0, 0, 7, 0.14, 2.6, steel)
      .box(0x1d2a3c, -4.1, -0.6, 0.3, 4, 0.14, 2.6, { ...steel, rot: [0.2, 0.3, 0.3] })
      .build(),
    wreck,
  )
  call.position.set(buoy.x, buoy.y, buoy.z)
  root.add(call, lamps([{ at: [buoy.x, buoy.y + 11.5, buoy.z], color: 0xbfe0ff, size: 13, kind: 2 }]))

  // The silhouette. It only ever arrives behind your back, and it leaves the same way.
  const spots = [
      vec(0.62, 0.3, -0.72),
      vec(-0.9, 0.12, 0.3),
      vec(0.9, -0.12, -0.3),
      vec(-0.62, 0.42, -0.62),
      vec(-0.5, -0.2, 0.85),
    ],
    omen = (sky.material as T.ShaderMaterial).uniforms.omen.value as T.Vector4,
    at = new T.Vector3(),
    eye = new T.Vector3()
  let seen = -1,
    rest = 50,
    watched = 0,
    here = 0,
    turn = 0
  sky.onBeforeRender = (_r, _s, camera) => {
    at.set(omen.x, omen.y, omen.z).applyQuaternion(sky.quaternion)
    seen = at.dot(camera.getWorldDirection(eye))
  }
  const summon = (dir = spots[turn++ % spots.length]) => {
    omen.set(dir.x, dir.y, dir.z, 0)
    rest = watched = here = 0
  }
  const haunt = (dt: number) => {
    if (rest > 0) {
      rest -= dt
      if (rest <= 0) summon()
      return
    }
    here += dt
    if (!watched && omen.w === 0) {
      // Wait one look at the new direction before deciding it is out of sight.
      if (here > 0.3 && seen < 0.3) omen.w = 1
      return
    }
    if (seen > 0.62) watched += dt
    if (watched > 11) omen.w = Math.max(0, omen.w - dt * 0.12)
    if (omen.w === 0 || (watched > 0.6 && seen < 0.25) || (here > 150 && seen < 0.25)) {
      omen.w = 0
      rest = 90 + Math.random() * 130
    }
  }
  return {
    root,
    sky,
    worlds,
    omen(dir) {
      summon(dir)
      omen.w = 1
    },
    update(dt, t, taken) {
      clock.value = t
      for (let i = 0; i < spins.length; i++) spins[i].rotation.y += dt * (i % 2 ? 0.009 : 0.012)
      if (sky.visible) haunt(dt)
      if (!root.visible) return
      giant.rotation.set(0.25 + Math.sin(t * 0.01) * 0.2, 2.3 + t * 0.005, 0.35)
      hoop.rotation.z += dt * 0.0015
      call.rotation.set(0.2, t * 0.1, 0.1)
      for (let i = 0; i < lost.length; i++) {
        const c = lost[i]
        put(crew, i, c.x, c.y, c.z, c.a + t * c.w, 1.15)
      }
      crew.instanceMatrix.needsUpdate = true
      for (let i = 0; i < cans.length; i++) {
        cans[i].visible = !taken[i]
        cans[i].children[0].rotation.set(t * 0.4 + i, t * 0.6, 0)
      }
    },
  }
}
