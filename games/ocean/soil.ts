// Ground cover seen from above the water: sand, mud, turf, rock and snow that blend by height and noise.
import * as T from 'three'
import { clamp } from '../common/net'
import { blend, skin } from './forge'
import { trodden } from './land'
import { isles, noise, zoneAt } from './world'

// Four tiling patterns in one picture: broad noise, fine noise, distance to the nearest crack, and grain.
let cloth: T.DataTexture | undefined
export function weave() {
  if (cloth) return cloth
  const n = 256,
    data = new Uint8Array(n * n * 4),
    hash = (x: number, y: number, s: number) => {
      const h = Math.imul(x + s * 57, 374761393) + Math.imul(y + s * 131, 668265263),
        k = Math.imul(h ^ (h >>> 13), 1274126177)
      return ((k ^ (k >>> 16)) >>> 0) / 4294967296
    },
    value = (x: number, y: number, f: number, s: number) => {
      const u = (x / n) * f,
        v = (y / n) * f,
        i = Math.floor(u),
        j = Math.floor(v),
        a = u - i,
        b = v - j,
        p = a * a * (3 - 2 * a),
        q = b * b * (3 - 2 * b),
        h = (k: number, l: number) => hash((i + k) % f, (j + l) % f, s)
      return (h(0, 0) * (1 - p) + h(1, 0) * p) * (1 - q) + (h(0, 1) * (1 - p) + h(1, 1) * p) * q
    },
    cells = 11
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let broad = 0,
        fine = 0
      for (let o = 0; o < 4; o++) {
        broad += value(x, y, 4 << o, o) / 2 ** o
        fine += value(x, y, 16 << o, o + 9) / 2 ** o
      }
      const u = (x / n) * cells,
        v = (y / n) * cells,
        i = Math.floor(u),
        j = Math.floor(v)
      let a = 9,
        b = 9
      for (let k = -1; k <= 1; k++)
        for (let l = -1; l <= 1; l++) {
          const ci = (i + k + cells) % cells,
            cj = (j + l + cells) % cells,
            d = Math.hypot(i + k + hash(ci, cj, 31) - u, j + l + hash(ci, cj, 32) - v)
          if (d < a) {
            b = a
            a = d
          } else if (d < b) b = d
        }
      const q = (y * n + x) * 4
      data[q] = clamp((broad / 1.875 - 0.5) * 1.7 + 0.5, 0, 1) * 255
      data[q + 1] = clamp((fine / 1.875 - 0.5) * 1.8 + 0.5, 0, 1) * 255
      data[q + 2] = clamp((b - a) * 1.6, 0, 1) * 255
      data[q + 3] = hash(x, y, 77) * 255
    }
  cloth = new T.DataTexture(data, n, n)
  cloth.wrapS = cloth.wrapT = T.RepeatWrapping
  cloth.magFilter = T.LinearFilter
  cloth.minFilter = T.LinearMipmapLinearFilter
  cloth.generateMipmaps = true
  cloth.anisotropy = 4
  cloth.needsUpdate = true
  return cloth
}
// Colour of the ground and its make-up: turf, mud, rock and snow. What is left is sand.
export type Patch = { color: number; turf: number; mud: number; rock: number; snow: number }
const out: Patch = { color: 0, turf: 0, mud: 0, rock: 0, snow: 0 }
export function patch(x: number, z: number, y: number, steep: number): Patch {
  const zone = zoneAt(x, z),
    n = noise(x * 0.09, z * 0.09),
    m = noise(x * 0.4, z * 0.4),
    broad = noise(x * 0.021 + 50, z * 0.021)
  out.turf = out.mud = out.rock = out.snow = 0
  if (zone === 'antarctica') {
    if (y > -1.2) {
      out.rock = clamp((steep - 0.62 + (n - 0.5) * 0.5) * 2.2, 0, 1)
      out.snow = 1 - out.rock
      out.color = blend(blend(0xd3e2ee, 0xf7fbff, n), 0x6c7178, out.rock)
    } else {
      out.rock = 0.7
      out.color = blend(blend(0x5f6e78, 0x87949a, n), 0x36424c, clamp(steep * 0.7, 0, 1))
    }
    return out
  }
  let c = blend(blend(0xdcc592, 0xefdcaf, m), 0xc2a874, clamp(-y / 60, 0, 1))
  if (zone === 'open') c = blend(c, 0x6a7688, 0.55)
  if (zone === 'fishing') c = blend(c, 0x8b8a68, 0.55)
  const isle = y > -3 && isles.find((i) => Math.hypot(i.x - x, i.z - z) < i.r * 1.4)
  if (isle && isle.look === 'volcano') {
    // Black sand, green slopes and a scorched cone.
    const high = clamp((y - 4) / 12, 0, 1)
    out.turf = y > 1.1 ? clamp(1.15 - high * 2 + n * 0.5 - steep * 0.3, 0, 1) : 0
    out.rock = Math.max(clamp(high * 1.3 + (steep - 0.7) * 0.8, 0, 1) * (1 - out.turf), 0)
    c = blend(
      blend(0x4d4845, 0x38332f, m),
      y > isle.top * 0.66 ? blend(0x6b3a2c, 0x8f4a32, m) : 0x3b3531,
      out.rock,
    )
    out.color = blend(c, blend(0x465a2b, 0x6b7f3c, n), out.turf)
    return out
  }
  const worn = y > 0.8 ? trodden(x, z) : 0
  if (zone === 'jungle') {
    // Silt under water, mud at the edge, dark litter and moss inland.
    c = blend(c, 0x6b5f42, y < 0.9 ? 0.82 : 0.45)
    out.mud = clamp(1.35 - Math.abs(y - 0.2) * 0.55, 0, 1)
    out.turf = clamp((y - 0.75) * 1.1, 0, 1)
    c = blend(
      c,
      blend(blend(0x47391f, 0x36401d, n), 0x52632a, clamp(broad * 1.5 - 0.4 + (m - 0.5) * 0.5, 0, 1)),
      out.turf,
    )
    out.rock = clamp((steep - 0.75) * 1.8, 0, 1)
    out.color = blend(c, 0x5b4c38, out.rock)
    return out
  }
  if (y > 1) {
    out.turf = clamp((y - 1.15 + (n - 0.35) * 1.3) * 0.9, 0, 1) * (1 - worn * 0.95)
    out.mud = worn * 0.7
    c = blend(c, blend(0x9a8260, 0xb19a75, m), worn)
    c = blend(
      c,
      blend(blend(0x50663a, 0x77834a, m * 0.6 + n * 0.4), 0x99915a, clamp(broad * 1.7 - 0.75, 0, 0.8)),
      out.turf,
    )
  } else if (y < -2) c = blend(c, 0x6b8f5c, clamp((n - 0.62) * 3.2, 0, 0.55))
  out.rock = clamp((steep - 0.6) * 2.2, 0, 1)
  out.color = blend(c, blend(0x7a6d5c, 0x5a564f, m), out.rock)
  return out
}
export function groundSkin(coarse = false) {
  const m = skin({ rough: 0.95, coarse }),
    base = m.onBeforeCompile,
    key = m.customProgramCacheKey
  m.customProgramCacheKey = () => 'soil' + key()
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r)
    s.uniforms.cloth = { value: weave() }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 soil; varying vec4 vSoil;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoil = soil;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D cloth; varying vec4 vSoil;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 at = vSea.xz;
        vec4 n1 = texture2D(cloth, at * .0071), n2 = texture2D(cloth, at * .047 + .31), n3 = texture2D(cloth, at * .26), n4 = texture2D(cloth, at * 1.13 + .17);
        float cliff = smoothstep(.84, .62, vUp.y);
        // Borders follow the noise, so no edge runs in a straight line between two corners of the grid.
        float ragged = (n2.r - .5) * .7 + (n3.g - .5) * .5;
        float turf = smoothstep(.32, .62, vSoil.x + ragged * (1. - abs(vSoil.x * 2. - 1.) * .55)), mud = smoothstep(.25, .75, vSoil.y + ragged * .6) * (1. - turf);
        float rock = smoothstep(.3, .6, max(vSoil.z, cliff * .9) + ragged * .7), snow = smoothstep(.3, .6, vSoil.w + ragged * .5) * (1. - rock);
        float sand = max(0., 1. - turf - mud - rock - snow), coarseness = .95, lift = 0.;
        vec3 soilTint = diffuseColor.rgb;
        {
          // Sand: wind ripples, grains and a few shells. Smooth and dark where the waves reach.
          float ripple = sin(dot(at, vec2(5.1, 2.7)) + n2.r * 11. + n1.r * 9.) * .5 + .5;
          float shells = smoothstep(.93, .99, n4.a) * smoothstep(.5, .75, n3.r);
          float wet = smoothstep(.62, .12, vSea.y + (n2.g - .5) * .5) * step(-.4, vSea.y);
          vec3 c = soilTint * (.86 + .16 * n3.g + .1 * n4.a + .08 * ripple * (1. - wet)) * (.9 + .2 * n1.g);
          c = mix(c, vec3(.82, .76, .66), shells * .6) * (1. - .42 * wet);
          diffuseColor.rgb = c; coarseness = mix(.94, .3, wet);
          lift = (ripple * .022 + n4.g * .012) * (1. - wet * .85);
        }
        if (mud > .01) {
          float pool = smoothstep(.42, .3, n2.r + n1.g * .25) * smoothstep(2.2, .7, vSea.y), crack = smoothstep(.2, .0, n3.b) * smoothstep(.45, .6, n1.r * .5 + n2.g * .5) * (1. - pool);
          vec3 c = soilTint * (.62 + .5 * n3.g + .14 * n4.g) * (1. - .3 * crack) * (1. - .5 * pool);
          c = mix(c, vec3(.17, .13, .08), .22);
          diffuseColor.rgb = mix(diffuseColor.rgb, c, mud); coarseness = mix(coarseness, mix(.72 + .2 * n3.g, .09, pool), mud);
          lift = mix(lift, (n3.g * .05 - crack * .012) * (1. - pool), mud);
        }
        if (turf > .01) {
          // Earth, roots and dead leaves between tufts of short green.
          float blades = n4.g * .6 + n4.a * .4, bare = smoothstep(.56, .78, n2.g * .55 + n3.r * .55);
          vec3 green = soilTint * (.52 + .78 * blades) * (.8 + .42 * n2.r) * vec3(1. + .14 * (n1.g - .5), 1., 1. - .1 * n3.r);
          vec3 earth = mix(vec3(.105, .072, .042), vec3(.2, .145, .085), n3.g) * (.75 + .5 * n4.g);
          float leaf = smoothstep(.1, .22, n4.b) * smoothstep(.62, .8, n3.a * .4 + n2.g * .8);
          earth = mix(earth, mix(vec3(.26, .14, .05), vec3(.34, .25, .09), n4.a), leaf * .7);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(green, earth, bare * .8), turf); coarseness = mix(coarseness, .96, turf);
          lift = mix(lift, blades * .045 * (1. - bare * .6) + n3.r * .05, turf);
        }
        if (rock > .01) {
          vec2 side = vec2(at.x + at.y * .7, vSea.y * 1.4);
          vec4 k1 = texture2D(cloth, mix(at, side, cliff) * .11), k2 = texture2D(cloth, mix(at, side, cliff) * .53);
          float strata = .5 + .5 * sin(vSea.y * 5.2 + k1.r * 7. + n1.r * 6.), split = smoothstep(.13, .01, k1.b) + .6 * smoothstep(.1, .01, k2.b);
          vec3 c = mix(vec3(dot(soilTint, vec3(.33))), soilTint, .7) * (.62 + .34 * strata + .34 * k2.g) * (1. - .5 * clamp(split, 0., 1.));
          c = mix(c, vec3(.2, .22, .09), smoothstep(.6, .8, k1.g) * smoothstep(.5, .9, vUp.y) * .55 * (1. - vSoil.w) * step(.05, turf + vSoil.x));
          diffuseColor.rgb = mix(diffuseColor.rgb, c, rock); coarseness = mix(coarseness, .82, rock);
          lift = mix(lift, strata * .09 + k2.g * .09 - split * .12, rock);
        }
        if (snow > .01) {
          // Wind carves low ridges. Hollows turn blue and old ice shines through.
          float ridge = texture2D(cloth, vec2(dot(at, vec2(.8, .6)) * .016, dot(at, vec2(-.6, .8)) * .083)).r, drift = smoothstep(.35, .8, ridge) + .25 * n3.r;
          float ice = smoothstep(.66, .78, n1.g * .7 + n2.r * .38) * .8, vein = smoothstep(.09, .01, n2.b) * ice;
          vec3 c = mix(vec3(.43, .55, .71), vec3(.76, .81, .87), clamp(drift + .1, 0., 1.)) * (.9 + .1 * n4.g);
          c = mix(c, mix(vec3(.26, .41, .52), vec3(.47, .61, .70), n3.r), ice) + vein * .22;
          float glitter = step(.988, n4.a) * (1. - smoothstep(6., 26., distance(vSea, eye)));
          diffuseColor.rgb = mix(diffuseColor.rgb, c + glitter * .9 * (1. - ice), snow); coarseness = mix(coarseness, mix(.72, .16, ice), snow);
          lift = mix(lift, (drift * .17 + n3.g * .03 + n4.g * .012) * (1. - ice * .8), snow);
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = coarseness;',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float clear = 1. - smoothstep(25., 95., distance(vSea, eye));
          if (clear > .01) {
            vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
            float det = dot(sx, r1), h = lift * clear;
            normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
          }
        }`,
      )
  }
  return m
}

// Rock with cracks and layers. Moss grows on top in the warm zones, snow settles there in the cold.
export function stoneSkin() {
  const m = skin({ rough: 0.86 }),
    base = m.onBeforeCompile,
    key = m.customProgramCacheKey
  m.customProgramCacheKey = () => 'stone' + key()
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r)
    s.uniforms.cloth = { value: weave() }
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D cloth;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 w3 = pow(abs(vUp), vec3(4.)); w3 /= w3.x + w3.y + w3.z;
        #define TRI(k) (texture2D(cloth, vSea.zy * k) * w3.x + texture2D(cloth, vSea.xz * k) * w3.y + texture2D(cloth, vSea.xy * k) * w3.z)
        vec4 s1 = TRI(.09), s2 = TRI(.43);
        float split = smoothstep(.1, .0, s1.b) + .5 * smoothstep(.09, .0, s2.b), layer = .5 + .5 * sin(vSea.y * 6. + s1.r * 8.);
        float lift = s2.g * .07 + s1.r * .08 + layer * .03 - split * .09, cap = 0.;
        diffuseColor.rgb *= (.55 + .42 * s2.g + .28 * s1.g + .12 * layer) * (1. - .5 * clamp(split, 0., 1.));
        float dry = smoothstep(.3, 1.2, vSea.y);
        if (vSea.z < -690.) {
          cap = smoothstep(.5, .66, vUp.y + (s2.g - .5) * .5) * dry;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .91, .97) * (.92 + .1 * s2.g), cap);
        } else {
          cap = smoothstep(.62, .95, vUp.y * .6 + s1.g * .7) * dry;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .155, .05) * (.55 + .9 * s2.g), cap * .8);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46, .45, .36), smoothstep(.7, .78, s2.r) * dry * (1. - cap) * .5);
        }
        // The tide leaves a dark wet band.
        diffuseColor.rgb *= 1. - .4 * smoothstep(.75, .25, vSea.y) * step(-.3, vSea.y);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float clear = 1. - smoothstep(20., 80., distance(vSea, eye));
          vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1), h = lift * clear * (1. - cap * .6);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
        }`,
      )
  }
  return m
}

// Painted or bare boards, sheet metal and plaster: seams, stains that run down, and dirt near the ground.
export function wallSkin() {
  const m = skin({ rough: 0.8, side: T.DoubleSide }),
    base = m.onBeforeCompile,
    key = m.customProgramCacheKey
  m.customProgramCacheKey = () => 'wall' + key()
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r)
    s.uniforms.cloth = { value: weave() }
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D cloth;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float flat1 = step(.75, abs(vUp.y)), across = dot(vSea.xz, normalize(vec2(-vUp.z, vUp.x) + 1e-4));
        vec2 face = mix(vec2(across, vSea.y), vSea.xz, flat1);
        vec4 b1 = texture2D(cloth, face * vec2(.9, .06)), b2 = texture2D(cloth, face * .21), b3 = texture2D(cloth, face * 1.3);
        // Roofs and decks are laid in courses, walls in upright boards.
        float pitched = smoothstep(.25, .4, abs(vUp.y)) * (1. - flat1), q = mix(face.x * 3.6, vSea.y * 4.5, pitched), board = floor(q);
        float crisp = 1. - smoothstep(.15, .6, fwidth(q)), seam = smoothstep(.09, .02, min(fract(q), 1. - fract(q))) * crisp;
        float shade = fract(sin(board * 12.9898) * 43758.5);
        float worn = smoothstep(.56, .74, b2.r * .6 + b3.g * .42), streak = smoothstep(.45, .8, b1.g) * (1. - flat1);
        diffuseColor.rgb *= (.84 + .16 * shade * crisp + .12 * b3.g) * (1. - .55 * seam) * (1. - .24 * streak);
        float grey = dot(diffuseColor.rgb, vec3(.3, .6, .1));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(grey), vec3(.3, .25, .19), .5), worn * .5 + .12);
        float lift = -seam * .02 + b3.g * .006;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float clear = 1. - smoothstep(18., 60., distance(vSea, eye));
          vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1), h = lift * clear;
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
        }`,
      )
  }
  return m
}
