// One physically based material for ships, characters, buildings and rooms. Geometry comes from Clay, with color and
// surface per vertex. Colors made with `slot` are looked up in a palette uniform, so hundreds of actors and ships share
// geometry and a compiled program while each keeps its own paint.
import * as T from 'three'
import { windClock } from '../common/render'
import { patina } from '../galaxykeepers/patina'

// Palette entry 1 to 10 with a brightness from 0.4 to 1.4, packed into an ordinary color.
export const slot = (n: number, shade = 1) =>
  0xff0000 | (Math.round((Math.min(1.4, Math.max(0.4, shade)) - 0.4) * 10) << 8) | n
// Ships use these entries. Characters use the order of `colorSlots` in look.ts, starting at 1.
export const hullSlot = { base: 1, second: 2, accent: 3, glow: 4 } as const

export type MatterOptions = {
  slots?: number[] // palette, entry 1 first
  panels?: number // size of hull plates in metres, 0 for none
  wear?: number // 0..1 chips, scratches and grime
  sun?: number // 0 for rooms: sunlight does not pass their walls
  rim?: number
  pattern?: number // index in `patterns`, recolors entry 1 with entry 2
  scale?: number // size of the painted pattern in metres
  flat?: boolean
  side?: T.Side
  opacity?: number
  sway?: number // wind, in metres at 1 m above the origin
  coat?: number // color that settles on upward faces: snow, moss, sand
  coatAmount?: number
  baked?: boolean // rooms: geometry brings a `light` attribute, multiplied by the `lamps` uniform
}
type Uniforms = {
  slots: { value: T.Color[] }
  panels: { value: number }
  wear: { value: number }
  sun: { value: number }
  rim: { value: number }
  pattern: { value: number }
  scale: { value: number }
  hurt: { value: number } // 0 clean, 1 burnt through
  flash: { value: number } // hit flash
  power: { value: number } // multiplies emissive surfaces
  tint: { value: T.Color }
  sway: { value: number }
  coat: { value: T.Color }
  coatAmount: { value: number }
  lamps: { value: T.Color } // color and strength of baked light
  heat: { value: number } // 0..1, surfaces with a negative glow turn red hot
  dissolve: { value: number } // 0 solid, 1 gone: teleports and holograms
}
export type Matter = T.MeshStandardMaterial & { userData: { u: Uniforms } }

// Lamps that do not reach a pixel cost almost nothing there.
export const lampsInReach = T.ShaderChunk.lights_fragment_begin.replaceAll(
  'RE_Direct( directLight,',
  'if ( directLight.visible ) RE_Direct( directLight,',
)
export function matter(o: MatterOptions = {}): Matter {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    flatShading: !!o.flat,
    side: o.side ?? T.FrontSide,
    transparent: (o.opacity ?? 1) < 1,
    opacity: o.opacity ?? 1,
  }) as Matter
  const colors = Array.from({ length: 10 }, (_, i) => new T.Color(o.slots?.[i] ?? 0x888888))
  const u: Uniforms = {
    slots: { value: colors },
    panels: { value: o.panels ?? 0 },
    wear: { value: o.wear ?? 0.25 },
    sun: { value: o.sun ?? 1 },
    rim: { value: o.rim ?? 0 },
    pattern: { value: o.pattern ?? 0 },
    scale: { value: o.scale ?? 4 },
    hurt: { value: 0 },
    flash: { value: 0 },
    power: { value: 1 },
    tint: { value: new T.Color(0xffffff) },
    sway: { value: o.sway ?? 0 },
    coat: { value: new T.Color(o.coat ?? 0xffffff) },
    coatAmount: { value: o.coatAmount ?? 0 },
    lamps: { value: new T.Color(1, 1, 1) },
    heat: { value: 0 },
    dissolve: { value: 0 },
  }
  m.userData.u = u
  m.customProgramCacheKey = () => (o.baked ? 'matter-baked' : 'matter')
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { patina: { value: patina() }, wind: windClock })
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 surf; uniform float wind, sway;
        varying vec3 vSurf, vLocal, vFace, vWorldUp; varying float vShade; flat varying float vSlot;`,
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        // Ratios survive any darkening that sculpting bakes in.
        vSlot = 0.; vShade = 1.;
        if (color.r > .002) {
          vec2 k = color.gb / color.r / .000303527;
          if (k.x < 10.6 && k.y > .6 && k.y < 10.6) { vSlot = floor(k.y + .5); vShade = (.4 + .1 * floor(k.x + .5)) * color.r; }
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSurf = surf; vLocal = position; vFace = normal;
        mat4 place = modelMatrix;
        #ifdef USE_INSTANCING
          place = modelMatrix * instanceMatrix;
        #endif
        vWorldUp = mat3(place) * objectNormal;
        if (sway > 0.) {
          float lift = max(0., position.y);
          transformed.xz += vec2(sin(wind * 1.5 + place[3].x * .3), cos(wind * 1.2 + place[3].z * .3)) * sway * lift * lift;
        }`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSurf, vLocal, vFace, vWorldUp; varying float vShade; flat varying float vSlot;
        uniform vec3 slots[10], tint, coat; uniform sampler2D patina;
        uniform float panels, wear, sun, rim, pattern, scale, hurt, flash, power, heat, dissolve, coatAmount;
        float mRough, mMetal, mEmber;
        float mHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float motif(vec3 p){
          vec3 q = p / scale;
          if (pattern < 1.5) return step(.5, fract(q.z * .5)) * step(.3, abs(q.x));
          if (pattern < 2.5) return step(0., q.x);
          if (pattern < 3.5) return step(.5, fract(q.z * .6 - abs(q.x) * .6));
          if (pattern < 4.5) { vec4 a = texture2D(patina, q.xz * .11), b = texture2D(patina, q.zy * .17); return step(.5, a.r * .6 + b.r * .4); }
          return step(.5, fract((floor(q.x * 1.5) + floor(q.z * 1.5)) * .5));
        }`,
      )
      .replace(
        '#include <lights_fragment_begin>',
        lampsInReach.replace(
          'getDirectionalLightInfo( directionalLight, directLight );',
          '$& directLight.color *= sun;',
        ),
      )
      .replace(
        '#include <color_fragment>',
        `vec3 paint = vColor.rgb;
        if (vSlot > .5) {
          vec3 pick = slots[int(vSlot + .5) - 1];
          if (vSlot < 1.5 && pattern > .5) pick = mix(pick, slots[1], motif(vLocal));
          paint = pick * vShade;
        }
        diffuseColor.rgb = paint * tint;
        vec3 face = abs(vFace);
        vec2 plane = face.y > max(face.x, face.z) ? vLocal.xz : face.x > face.z ? vLocal.zy : vLocal.xy;
        float grain = panels > 0. ? .5 / max(1., panels) : .9;
        vec4 broad = texture2D(patina, plane * grain * .37), fine = texture2D(patina, plane.yx * grain * 1.31 + .37);
        float grime = broad.r * .62 + fine.r * .38, matte = step(vSurf.z, .01);
        mRough = vSurf.x; mMetal = vSurf.y; mEmber = 0.;
        diffuseColor.rgb *= 1. + (grime - .5) * (.25 + wear * .75) * matte;
        if (panels > 0. && PLATED) { // rock, cloth and leaves are rougher than any plate
          // Long plates in rows of uneven length and shift, running nose to tail, so the skin never reads as brickwork.
          vec2 run = face.y > max(face.x, face.z) ? plane.yx : plane;
          float row = floor(run.y / panels), shift = mHash(vec2(row, 7.));
          vec2 tile = vec2(panels * (1.8 + 4. * mHash(vec2(row, 3.))), panels), cellv = run / tile + vec2(shift * 9., 0.);
          vec2 edge = (.5 - abs(fract(cellv) - .5)) * tile;
          float near = min(edge.x, edge.y), fine1 = max(.004, panels * .009), width = max(fine1, fwidth(near) * .75), id = mHash(floor(cellv));
          float fade = 1. - smoothstep(panels * .25, panels * .9, fwidth(plane.x) + fwidth(plane.y));
          float seam = (1. - smoothstep(width, width * 2., near)) * fade * sqrt(fine1 / width);
          diffuseColor.rgb *= (1. + (id - .5) * .1 * fade - .16 * step(.86, id) * fade) * (1. - seam * .7 * matte);
          mRough += (id - .5) * .2 * fade;
          float sub = step(.66, id) * fade; // some plates carry finer hatches
          vec2 split = vec2(floor(tile.x / panels * 1.6) + 1., 2.);
          vec2 inner = (.5 - abs(fract(cellv * split) - .5)) * tile / split;
          float hatch = min(inner.x, inner.y), thin = max(fine1 * .6, fwidth(hatch) * .7);
          diffuseColor.rgb *= 1. - sub * .4 * sqrt(fine1 * .6 / thin) * (1. - smoothstep(thin, thin * 2., hatch)) * matte;
        }
        float chip = smoothstep(.66 - wear * .2, .72 - wear * .16, broad.g * .7 + fine.g * .3) * wear * matte;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * .35, vec3(.2, .2, .21), .5), chip * .8);
        diffuseColor.rgb += vec3(.12) * fine.a * wear * .5 * matte;
        diffuseColor.rgb *= 1. - smoothstep(.5, .9, broad.b) * wear * .4 * (1. - face.y) * matte;
        if (coatAmount > 0.) {
          float settle = smoothstep(.45, .8, normalize(vWorldUp).y + (grime - .5) * .9) * coatAmount * matte;
          diffuseColor.rgb = mix(diffuseColor.rgb, coat * (.8 + grime * .4), settle);
          mRough = mix(mRough, .92, settle); mMetal *= 1. - settle;
        }
        if (hurt > 0.) {
          float scar = hurt * .85;
          float burn = smoothstep(1. - scar * .85, 1.12 - scar * .7, broad.r * .55 + broad.g * .3 + fine.r * .25 + scar * .12);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .011, .012), burn * .93);
          mRough = mix(mRough, .95, burn); mMetal *= 1. - burn;
          mEmber = smoothstep(.12, 0., abs(burn - .5)) * smoothstep(.35, .9, hurt) * (.5 + .5 * fine.g);
        }
        if (dissolve > 0.) {
          float cut = mHash(floor(plane * 26.)) * .6 + fract(vLocal.y * .7) * .4;
          if (cut < dissolve) discard;
          mEmber += smoothstep(.14, 0., cut - dissolve) * 2.;
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = clamp(mRough + (grime - .5) * .3 + chip * .2, .05, 1.);',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        'float metalnessFactor = clamp(mMetal + chip * .3, 0., 1.);',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance = paint * max(0., vSurf.z) * power;
        if (heat > .01 && vSurf.z < -.01) {
          float h = clamp(heat * 1.25 * -vSurf.z + (grime - .5) * .25, 0., 1.);
          totalEmissiveRadiance += mix(vec3(.55, .012, .0), vec3(1.9, .3, .02), smoothstep(.4, 1.1, h)) * h * h;
        }
        totalEmissiveRadiance += (dissolve > 0. ? vec3(.3, .9, 1.8) : vec3(2.6, .6, .1)) * mEmber;
        float facing = 1. - abs(dot(normalize(vViewPosition), normal));
        totalEmissiveRadiance += vec3(.62, .78, 1.) * rim * facing * facing * facing;
        totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(1.5, .8, .6), flash);`,
      )
    // In rooms only the shell is plated, which the light attribute marks. Furniture is not.
    s.fragmentShader = s.fragmentShader.replace('PLATED', o.baked ? 'vLight.w > .5' : 'vSurf.x < .93')
    if (o.baked) {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 light; varying vec4 vLight;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = light;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vLight; uniform vec3 lamps;')
        .replace(
          'totalEmissiveRadiance += (dissolve',
          'totalEmissiveRadiance += diffuseColor.rgb * vLight.rgb * lamps * (1. - .35 * mMetal) * matte;\n$&',
        )
    }
  }
  return m
}
export function repaint(m: Matter, colors: number[]) {
  colors.forEach((c, i) => m.userData.u.slots.value[i]?.setHex(c))
}
