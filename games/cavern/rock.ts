// Rock, ice and water surfaces, plus the chunks that stream in around the caver.
import * as T from 'three'
import { looped } from './light'
import { noise, type Cave, type Crater } from './cave'
import { chunk, type Mesh } from './mesher'
import type { Ask } from './mesh.worker'

// Baked by bake/textures.ts: red and green hold the slope, blue the height. Each tile covers this many metres.
const skins = [
  [new URL('./art/lime.avif', import.meta.url), 3.6],
  [new URL('./art/flow.avif', import.meta.url), 3],
  [new URL('./art/mud.avif', import.meta.url), 2.6],
  [new URL('./art/ice.avif', import.meta.url), 4],
  [new URL('./art/slate.avif', import.meta.url), 3.2],
] as const
const S = 1024
// All surfaces share one texture array. The fourth channel is a slow, tileable noise for stains.
class Skins {
  texture: T.DataArrayTexture
  ready = false
  constructor() {
    const data = new Uint8Array(S * S * 4 * skins.length)
    this.texture = new T.DataArrayTexture(data, S, S, skins.length)
    Object.assign(this.texture, {
      wrapS: T.RepeatWrapping,
      wrapT: T.RepeatWrapping,
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      generateMipmaps: true,
      anisotropy: 2,
    })
    void this.load(data)
  }
  private async load(data: Uint8Array) {
    const stain = new Uint8Array(S * S)
    for (let y = 0; y < S; y += 4)
      for (let x = 0; x < S; x += 4) {
        const u = (x / S) * Math.PI * 2,
          v = (y / S) * Math.PI * 2
        let n = 0
        for (const [r, a] of [
          [0.7, 0.55],
          [1.9, 0.3],
          [5, 0.15],
        ])
          n += noise(Math.cos(u) * r + 9, Math.sin(u) * r + Math.cos(v) * r, Math.sin(v) * r + 31) * a
        const k = Math.max(0, Math.min(255, 128 + n * 190))
        for (let j = 0; j < 4; j++) stain.fill(k, (y + j) * S + x, (y + j) * S + x + 4)
      }
    await Promise.all(
      skins.map(async ([url], i) => {
        for (let go = 0; go < 3; go++)
          try {
            const res = await fetch(url)
            if (!res.ok) throw Error('Rock surface ' + res.status)
            const bmp = await createImageBitmap(await res.blob(), {
                colorSpaceConversion: 'none',
                premultiplyAlpha: 'none',
              }),
              c = document.createElement('canvas')
            c.width = c.height = S
            const g = c.getContext('2d', { willReadFrequently: true })!
            g.drawImage(bmp, 0, 0)
            bmp.close()
            const d = g.getImageData(0, 0, S, S).data,
              at = i * S * S * 4
            for (let k = 0; k < S * S; k++) d[k * 4 + 3] = stain[k]
            data.set(d, at)
            return
          } catch {
            await new Promise((r) => setTimeout(r, 400 * (go + 1)))
          }
        // Without the picture the wall stays smooth, which still plays.
        for (let k = 0; k < S * S; k++) data.set([128, 128, 128, stain[k]], (i * S * S + k) * 4)
      }),
    )
    this.texture.needsUpdate = true
    this.ready = true
  }
}
let shared: Skins | undefined
const art = () => (shared ??= new Skins())

export const clock = { value: 0 }
// People in the water: x, height of the feet, z and how hard they stir it.
export const stirs = { value: Array.from({ length: 6 }, () => new T.Vector4(0, -1e6, 0, 0)) }
// Light that the room throws back onto wet surfaces.
export const mirror = { value: new T.Color(0, 0, 0) }

// Lamps that do not reach a spot cost nothing there. Most of them are off most of the time.
const lean = looped(T.ShaderChunk.lights_fragment_begin).replace(
  /RE_Direct\(/g,
  'if (directLight.visible) RE_Direct(',
)

const noise2 = `
  float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1)), f.x), f.y); }`

// One shader for walls and for loose rock. Loose rock has no baked attributes, so it takes them from `loose`.
export function rockMaterial(loose?: { flow?: number; hue?: number; ice?: number; mine?: number }) {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 })
  m.customProgramCacheKey = () => 'cavern-rock' + !!loose
  m.onBeforeCompile = (s) => {
    s.uniforms.art = { value: art().texture }
    s.uniforms.clock = clock
    s.uniforms.mirror = mirror
    s.uniforms.sort = {
      value: new T.Vector4(loose?.flow ?? 0, loose?.hue ?? 0.4, loose?.ice ?? 0, loose?.mine ?? 0),
    }
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\n' +
          (loose ? 'uniform vec4 sort;' : 'attribute vec4 tint, kind, glow;') +
          ' varying vec4 vTint, vKind; varying vec3 vGlow, vAt, vFace;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n' +
          (loose
            ? `mat4 put = modelMatrix;
               #ifdef USE_INSTANCING
               put = put * instanceMatrix;
               #endif
               vTint = vec4(1., sort.z, sort.w, .25); vKind = vec4(sort.x, sort.y, 0., 0.); vGlow = vec3(0.); vAt = (put * vec4(position, 1.)).xyz; vFace = mat3(put) * (normal / vec3(dot(put[0].xyz, put[0].xyz), dot(put[1].xyz, put[1].xyz), dot(put[2].xyz, put[2].xyz)));`
            : 'vTint = tint; vKind = kind; vGlow = glow.rgb * glow.rgb * 1.62; vAt = position; vFace = normal;'),
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2DArray art; uniform float clock; uniform vec3 mirror; varying vec4 vTint, vKind; varying vec3 vGlow, vAt, vFace;
        vec3 gX, gY, gSlope; float gRough, gPool, gCave;
        ${noise2}
        // Triplanar. Returns height and stain, adds the slope.
        vec2 tri(float layer, float f, vec3 o, vec3 w, float k){
          vec3 p = vAt * f + o, dx = gX * f, dy = gY * f; vec2 r = vec2(0.);
          if (w.x > .01) { vec4 a = textureGrad(art, vec3(p.zy, layer), dx.zy, dy.zy); vec2 n = a.xy * 2. - 1.; gSlope.zy += n * (w.x * k); r += a.zw * w.x; }
          if (w.y > .01) { vec4 a = textureGrad(art, vec3(p.xz, layer), dx.xz, dy.xz); vec2 n = a.xy * 2. - 1.; gSlope.xz += n * (w.y * k); r += a.zw * w.y; }
          if (w.z > .01) { vec4 a = textureGrad(art, vec3(p.xy, layer), dx.xy, dy.xy); vec2 n = a.xy * 2. - 1.; gSlope.xy += n * (w.z * k); r += a.zw * w.z; }
          return r;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        gX = dFdx(vAt); gY = dFdy(vAt); gSlope = vec3(0.);
        vec3 face = normalize(vFace), w = pow(abs(face), vec3(5.)); w = max(vec3(0.), w / (w.x + w.y + w.z) - .1); w /= w.x + w.y + w.z;
        float ice = vTint.y, mine = vTint.z, hue = vKind.y, span = max(length(gX), length(gY)),
          fine = clamp(1.3 - span * 55., 0., 1.), down = smoothstep(60., 620., -vAt.y);
        // Broad forms first. They also carry the slow noise that stains and borders follow.
        vec2 big = tri(mine > .5 ? 4. : 0., .071, vec3(.3), w, ice > .5 ? .35 : ${loose ? '.3' : '.95'});
        float broad = big.y, floorish = smoothstep(.62, .86, face.y + (broad - .5) * .3) * (1. - ice) * ${loose ? '.35' : '1.'};
        float flow = vKind.x * (1. - ice) * (1. - mine) * (1. - floorish);
        vec2 stone = vec2(.5), veil = vec2(.5), silt = vec2(.5);
        vec3 keep = gSlope; 
        if (flow < .97 && floorish < .97) { stone = tri(ice > .5 ? 3. : mine > .5 ? 4. : 0., ice > .5 ? .25 : mine > .5 ? .31 : .278, vec3(0.), w, 1.9);
          if (span < .004) tri(ice > .5 ? 3. : mine > .5 ? 4. : 0., 4.7, vec3(.11), w, .9 * (1. - span * 250.) * (1. - ice * .7));
          if (fine > .01) stone.x = mix(stone.x, tri(ice > .5 ? 3. : mine > .5 ? 4. : 0., ice > .5 ? .9 : 1.13, vec3(.37), w, 1.15 * fine * (1. - ice * .6)).x, .35 * fine); }
        vec3 bare = gSlope - keep; gSlope = vec3(0.);
        flow = smoothstep(.36, .62, flow + (stone.x - .5) * .5 + (broad - .5) * .3) * step(.01, flow);
        if (flow > .01) { veil = tri(1., .333, vec3(0.), w, 2.); if (fine > .01) tri(1., 1.21, vec3(.21), w, .7 * fine); if (span < .004) tri(0., 4.7, vec3(.11), w, .6 * (1. - span * 250.)); }
        vec3 folds = gSlope; gSlope = vec3(0.);
        if (floorish > .01) { silt = tri(2., .385, vec3(0.), w, 1.5); if (fine > .01) tri(2., 1.3, vec3(.4), w, .8 * fine); }
        vec3 grit = gSlope;
        floorish = smoothstep(.3, .7, floorish + (silt.x - stone.x) * .35) * step(.01, floorish);
        gSlope = keep * (1. - flow * .35) + mix(mix(bare, folds, flow), grit, floorish);
        float high = mix(mix(stone.x, veil.x, flow), silt.x, floorish);
        // Stains run down the walls
        vec2 along = abs(face.x) > abs(face.z) ? vAt.zy : vAt.xy;
        float run = texture(art, vec3(along * vec2(.31, .035) + broad * .2, 0.)).a;

        // Limestone: blue grey when deep and wet, bone white where water scrubbed it, ochre where clay got in.
        vec3 pale = mix(vec3(.15,.17,.195), vec3(.44,.435,.41), smoothstep(.1, .48, hue)); pale = mix(pale, vec3(.4,.315,.215), smoothstep(.55, .95, hue));
        vec3 lime = mix(pale * vec3(.42,.38,.34), pale, smoothstep(.15, .72, stone.x));
        lime = mix(lime, vec3(.17,.115,.07), smoothstep(.58, .84, broad) * .5);
        lime *= mix(vec3(.5,.47,.45), vec3(1.), smoothstep(.3, .52, run));
        // Flowstone: layers of honey, cream and rust.
        float band = .5 + .5 * sin(veil.x * 9. + broad * 10. + run * 8.);
        vec3 calcite = mix(vec3(.28,.195,.11), vec3(.5,.395,.25), band); calcite = mix(calcite, vec3(.66,.6,.48), smoothstep(.42, .74, run) * .85);
        calcite = mix(calcite, calcite * mix(vec3(.72,.76,.82), vec3(1.12,.88,.66), smoothstep(.2, .85, hue)), .7);
        calcite *= mix(vec3(.34,.26,.19), vec3(1.), smoothstep(.1, .5, veil.x));
        vec3 coal = mix(vec3(.05,.045,.042), vec3(.21,.18,.155), smoothstep(.2, .85, stone.x)); coal = mix(coal, vec3(.26,.11,.04), smoothstep(.58, .85, broad) * .6 * smoothstep(.3, .6, run));
        vec3 frost = mix(vec3(.06,.16,.225), vec3(.36,.53,.61), smoothstep(.2, .8, stone.x * .45 + broad * .5)); frost = mix(frost, vec3(.31,.37,.41), smoothstep(.55, .95, face.y + (run - .5) * .5) * .8); frost = mix(frost, vec3(.13,.13,.13), smoothstep(.6, .8, broad) * .5 * smoothstep(.8, .2, face.y));
        vec3 clay = mix(vec3(.105,.072,.045), vec3(.235,.175,.115), silt.x); clay = mix(clay, pale * .62, smoothstep(.52, .8, silt.x) * .7); clay = mix(clay, coal * .8, mine * .8);
        vec3 body = mix(mix(lime, calcite, flow), coal, mine * (1. - floorish));
        body = mix(mix(body, clay, floorish), frost, ice);
        body *= mix(vec3(1.), vec3(.5,.52,.58), down);

        // Water: a film almost everywhere, silt below the old water line, puddles in the lows.
        float damp = vTint.w * (1. - ice), film = clamp(.42 + damp * .6 + (run - .5) * 1.5 + flow * .28 - mine * .3 - floorish * .15, 0., 1.);
        body = mix(body, clay * .9, damp * (1. - floorish) * .5 * smoothstep(.75, .3, high));
        body *= 1. - film * .3 * (1. - ice);
        gPool = vKind.w > .01 ? smoothstep(0., .09, vKind.w * (.5 + (broad - .5) * 1.4) - silt.x * .62) * smoothstep(.8, .93, face.y) * (1. - ice) : 0.;
        body = mix(body, body * vec3(.5,.47,.42), gPool);
        float green = vKind.z * smoothstep(.45, .75, high * .55 + run * .55 + vKind.z * .15) * (1. - gPool);
        body = mix(body, mix(vec3(.018,.03,.008), vec3(.085,.115,.035), stone.x * .5 + run * .6), green);
        gCave = mix(smoothstep(-.05, .42, high), 1., gPool);
        // Light dances where the water is close
        float shine = damp > .3 ? pow(1. - abs(n2(vAt.xz * 2.6 + vAt.y + clock * .32) + n2(vAt.zx * 3.1 - vAt.y - clock * .27) - 1.), 7.) * (damp - .3) : 0.;
        diffuseColor.rgb *= body * (.5 + .5 * gCave) * (.45 + .55 * vTint.x) * (1. + shine * .9);
        gRough = mix(mix(.72, .2, film) + (.5 - high) * .18, mix(.12 + stone.x * .2, .62, smoothstep(.6, .95, face.y) * smoothstep(.35, .6, run)), ice); gRough = mix(gRough, .9, green); gRough = clamp(gRough + (1. - fine) * .1, .13, 1.); gRough = mix(gRough, .05, gPool);`,
      )
      .replace('#include <lights_fragment_begin>', lean)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace(
        '#include <normal_fragment_maps>',
        `{ vec3 bump = gSlope - face * dot(gSlope, face);
           vec3 wn = normalize(face + bump * mix(1., .55, ice) * (1. - green * .4));
           wn = normalize(mix(wn, vec3(0., 1., 0.), gPool)); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance += diffuseColor.rgb * vGlow * 1.7 + ice * vec3(.002,.007,.011) * vTint.x + ice * vGlow * .1;
         { float fres = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 4.); vec3 back = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
           // A blurred memory of the walls around
           float seen = texture(art, vec3(back.xz / (abs(back.y) + .6) * .35 + vAt.xz * .04, 0.)).b; totalEmissiveRadiance += mirror * (fres * (1. - gRough) * (.3 + gPool * .5) * gCave * vTint.x * smoothstep(.1, .8, seen) * smoothstep(1., .2, back.y)); }`,
      )
      .replace(
        '#include <aomap_fragment>',
        '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vTint.x * vTint.x; reflectedLight.indirectSpecular *= vTint.x * vTint.x; reflectedLight.directSpecular *= gCave * (.3 + .7 * vTint.x);',
      )
  }
  return m
}

// Water with silt in it. `deep` holds the depth, how clear it is, and how fast it runs.
export function waterMaterial(kind: 'pool' | 'stream' | 'fall' = 'pool') {
  const pool = kind === 'pool',
    fall = kind === 'fall'
  const m = new T.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.06,
    metalness: 0,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
  })
  m.customProgramCacheKey = () => 'cavern-water-' + kind
  m.onBeforeCompile = (s) => {
    s.uniforms.clock = clock
    s.uniforms.stirs = stirs
    s.uniforms.mirror = mirror
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 deep; varying vec3 vAt, vDeep; varying vec2 vRun;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz; vRun = uv; vDeep = deep;',
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <lights_fragment_begin>', lean)
      .replace(
        '#include <common>',
        `#include <common>
        uniform float clock; uniform vec4 stirs[6]; uniform vec3 mirror; varying vec3 vAt, vDeep; varying vec2 vRun; float gFoam;
        ${noise2}
        float rings(vec2 p){ float h = 0.; for (int i = 0; i < 6; i++) { vec4 o = stirs[i]; if (o.w < .01 || abs(vAt.y - o.y) > 2.2) continue; float d = length(p - o.xz); if (d < 4.) h += sin(d * 17. - clock * 8.) * exp(-d * 1.15) * smoothstep(.1, .35, d) * o.w; } return h * .02; }
        float wave(vec2 p){ ${
          pool
            ? 'return (n2(p * 1.1 + clock * .2) * .5 + n2(p * 2.9 - clock * .31) * .24 + n2(p * 7.3 + vec2(clock * .5, -clock * .4)) * .085 + n2(p * 15. - clock * .8) * .03) * .055 + rings(p);'
            : fall
              ? 'return n2(vec2(p.x * 11., p.y * .9 - clock * 4.6)) * .55 + n2(vec2(p.x * 27., p.y * 2.1 - clock * 7.)) * .3 + n2(vec2(p.x * 60., p.y * 5. - clock * 9.)) * .15;'
              : 'vec2 q = vec2(p.x, p.y - clock * .95); return (n2(q * vec2(4.2, 2.1)) * .5 + n2(q * vec2(9.5, 5.) + 3. - clock * vec2(.3, .6)) * .28 + n2(vec2(p.x * 21., p.y * 9. - clock * 13.)) * .1) * (.11 + vDeep.z * .1);'
        } }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ vec2 q = ${pool ? 'vAt.xz' : 'vRun'}; float e = ${fall ? '.02' : '.012'}, a = wave(q), bx = wave(q + vec2(e, 0.)), by = wave(q + vec2(0., e)); vec2 g = vec2(a - bx, a - by) / e;
           float d = max(0., vDeep.x), far = clamp(1.25 - length(fwidth(vAt)) * 10., .15, 1.);
           ${
             pool
               ? 'g *= 1. + vDeep.z * 2.; vec3 wn = normalize(vec3(g.x * far, 1., g.y * far)); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); float foam = smoothstep(.05, .0, d) * .25 + vDeep.z * smoothstep(.45, .95, n2(q * 7. + clock * vec2(.9, -.6)) * .42 + n2(q * 19. - clock * 1.6) * .33 + n2(q * 47. + clock * 2.6) * .25 + vDeep.z * .28) * .8;'
               : fall
                 ? 'normal = normalize(normal + vec3(g.x * .05, 0., 0.)); float foam = smoothstep(.36, .72, a);'
                 : 'vec3 wn = normalize(normalize(vFaceW) + (vSideW * g.x + vDownW * g.y) * far); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); float foam = smoothstep(.6, .95, n2(vec2(q.x * 9., q.y * 1.7 - clock * 2.6)) * .5 + n2(vec2(q.x * 26., q.y * 6. - clock * 6.)) * .5 + vDeep.z * .42 - .1) * smoothstep(.12, .6, vDeep.z) * (.35 + .65 * n2(q * vec2(70., 40.) - vec2(0., clock * 28.)));'
           }
           vec3 murk = mix(vec3(.2,.165,.1), vec3(.135,.13,.08), smoothstep(.15, 1.1, d)); murk = mix(murk, vec3(.03,.045,.03), smoothstep(.9, 3., d)); murk = mix(murk, mix(vec3(.1,.27,.3), vec3(.01,.07,.1), smoothstep(.2, 2.4, d)), vDeep.y);
           murk *= .78 + n2(vAt.xz * .9 + clock * .05) * .44;
           float cover = ${fall ? 'mix(.16, .8, foam) * smoothstep(0., .2, vRun.x) * smoothstep(1., .8, vRun.x)' : '1. - exp(-d * mix(6.5, 1.3, vDeep.y))'}, fres = .02 + .98 * pow(1. - clamp(abs(dot(normalize(vViewPosition), normal)), 0., 1.), 5.);
           gFoam = foam; diffuseColor.rgb = mix(murk, vec3(.72,.74,.72), foam * ${fall ? '1.' : '.8'});
           diffuseColor.a = ${fall ? 'cover' : 'clamp(max(max(cover * .97, fres * .8), foam * .8) * smoothstep(-.02, .05, vDeep.x), 0., 1.)'};
           roughnessFactor = mix(.07, .7, foam);
           vec3 back = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
           totalEmissiveRadiance += mirror * fres * (1. - foam) * 1.9 * smoothstep(.18, .85, n2(back.xz / (abs(back.y) + .35) * 2.2 + vAt.xz * .12)); }`,
      )
    if (kind === 'stream') {
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec3 side; varying vec3 vFaceW, vSideW, vDownW;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvFaceW = normal; vSideW = side; vDownW = cross(side, normal);',
        )
      s.fragmentShader = s.fragmentShader.replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vFaceW, vSideW, vDownW;',
      )
    }
  }
  return m
}

// Ice over a lake, or snow over a hole. `deep` holds the edge fade, how snowy it is, and how cracked: above 1 only floes are left.
export function iceMaterial() {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, metalness: 0, transparent: true })
  m.customProgramCacheKey = () => 'cavern-sheet'
  m.onBeforeCompile = (s) => {
    s.uniforms.art = { value: art().texture }
    s.uniforms.mirror = mirror
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 deep; varying vec3 vAt, vDeep;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz; vDeep = deep;',
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2DArray art; uniform vec3 mirror; varying vec3 vAt, vDeep;
        ${noise2}
        // Distance to the nearest crack, and a number for the floe
        vec2 floe(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9., id = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y), c = o + .5 + (vec2(h2(i + o), h2(i + o + 7.3)) - .5) * .9 - f; float d = length(c); if (d < a) { b = a; a = d; id = h2(i + o + 3.1); } else if (d < b) b = d; } return vec2(b - a, id); }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ vec2 p = vAt.xz; vec4 t = texture(art, vec3(p * .25, 3.)), u = texture(art, vec3(p * .9 + .3, 3.)); float snow = smoothstep(.3, .7, vDeep.y + (t.a - .5) * 1.3);
           vec3 wn = normalize(vec3((t.x + u.x * .5 - .75) * (.5 + snow), 1., (t.y + u.y * .5 - .75) * (.5 + snow))); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz) * (gl_FrontFacing ? 1. : -1.);
           vec2 bend = p + (n2(p * 1.3) - .5) * .5, big = floe(bend * .62), small = floe(bend * 2.1 + 4.); float hurt = vDeep.z;
           float line = smoothstep(.035, .0, big.x) * smoothstep(.02, .3, hurt) + smoothstep(.05, .0, small.x) * smoothstep(.4, .85, hurt) * .8;
           line = clamp(line * smoothstep(0., .2, hurt * 1.5 - n2(p * .8)), 0., 1.);
           // Old cracks and trapped bubbles inside the ice
           float deepLine = smoothstep(.02, .0, floe(bend * .9 + 11.).x) * .35 + smoothstep(.75, .95, n2(p * 9.) * n2(p * 2.)) * .4;
           vec3 clear = mix(vec3(.035,.1,.125), vec3(.3,.46,.53), clamp(deepLine + t.b * .35, 0., 1.));
           diffuseColor.rgb = mix(mix(clear, vec3(.21,.25,.275) * (.75 + t.b * .5), snow), mix(vec3(.6,.7,.76), vec3(.03,.06,.075), snow), line);
           diffuseColor.a = mix(mix(.74, .98, snow), .95, line) * smoothstep(0., .9, vDeep.x + (t.a - .5) * .5);
           if (hurt > 1.) { if (big.x < .07 || big.y > .5) discard; }
           roughnessFactor = mix(.1 + t.b * .12, .75, max(snow, line));
           float fres = .02 + .98 * pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 5.); totalEmissiveRadiance += mirror * fres * (1. - snow) * 1.4 * n2(p * .6 + normal.xy * 5.); }`,
      )
  }
  return m
}

type Slot = {
  x: number
  y: number
  z: number
  version: number
  state: 'none' | 'wait' | 'ready'
  stale: boolean
  mesh?: T.Mesh
}
export class Terrain {
  group = new T.Group()
  material: T.MeshStandardMaterial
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
    this.material = rockMaterial()
    scene.add(this.group)
    for (let x = -reach; x <= reach; x++)
      for (let y = -4; y <= 4; y++)
        for (let z = -reach; z <= reach; z++)
          if (Math.hypot(x, y * 1.15, z) <= reach + 0.3) this.order.push([x, y, z])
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
    g.setAttribute('kind', new T.BufferAttribute(mesh.kind, 4, true))
    g.setAttribute('glow', new T.BufferAttribute(mesh.glow, 4, true))
    g.setIndex(new T.BufferAttribute(mesh.index, 1))
    g.computeBoundingSphere()
    s.mesh = new T.Mesh(g, this.material)
    s.mesh.castShadow = s.mesh.receiveShadow = true
    s.mesh.matrixAutoUpdate = false
    this.group.add(s.mesh)
  }
  // The pieces of rock around a point, once all of them are there.
  around(x: number, y: number, z: number, r: number) {
    const out: T.Mesh[] = []
    for (let a = Math.floor((x - r) / chunk); a <= Math.floor((x + r) / chunk); a++)
      for (let b = Math.floor((y - r) / chunk); b <= Math.floor((y + r) / chunk); b++)
        for (let c = Math.floor((z - r) / chunk); c <= Math.floor((z + r) / chunk); c++) {
          const s = this.slots.get(`${a},${b},${c}`)
          if (!s || s.state !== 'ready' || s.stale) return
          if (s.mesh) out.push(s.mesh)
        }
    return out
  }
  private redo(x: number, y: number, z: number, r: number) {
    for (const s of this.slots.values())
      if (
        Math.abs((s.x + 0.5) * chunk - x) < r + chunk / 2 &&
        Math.abs((s.y + 0.5) * chunk - y) < r + chunk / 2 &&
        Math.abs((s.z + 0.5) * chunk - z) < r + chunk / 2
      ) {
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
  // The rock above stratum n closed. Chunks that reach up to it are drawn again.
  forget(n: number, y: number) {
    for (const o of this.workers) o.w.postMessage({ type: 'forget', n } satisfies Ask)
    for (const s of this.slots.values())
      if ((s.y + 1) * chunk > y) {
        s.version++
        s.stale = true
      }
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
    if (!art().ready) return false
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
    // The texture array is shared. It uploads again when another trip starts.
    art().texture.dispose()
    this.material.dispose()
  }
}
