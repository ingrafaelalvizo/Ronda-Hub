// HDR frame pipeline shared by the 3D games: MSAA scene pass, ambient occlusion, bloom, sun shafts,
// tone mapping and grading. Resolution adapts to the measured frame time.
import * as T from 'three'

import { readQuality, type Quality, type Tier } from './quality'
export { readQuality, type Quality, type Tier }

export const tiers = {
  low: { dpr: 0.8, samples: 0, ao: false, shafts: false, shadow: 1024, detail: false, density: 0.4 },
  medium: { dpr: 1, samples: 2, ao: false, shafts: true, shadow: 2048, detail: true, density: 0.7 },
  high: { dpr: 1.25, samples: 4, ao: true, shafts: true, shadow: 2048, detail: true, density: 1 },
  ultra: { dpr: 2, samples: 4, ao: true, shafts: true, shadow: 4096, detail: true, density: 1.3 },
} satisfies Record<Tier, object>

// Artistic controls. Games assign these once or animate them per frame.
export const defaultLook = {
  exposure: 1,
  saturation: 1.08,
  contrast: 1.06,
  shadows: new T.Color(0.97, 0.99, 1.05), // multiplies dark tones
  highlights: new T.Color(1.03, 1.0, 0.97), // multiplies bright tones
  bloom: 0.55,
  threshold: 1.0, // linear luminance where bloom begins
  ao: 0.85,
  aoRadius: 0.9, // world units
  aoFar: 140,
  shafts: 0.35,
  vignette: 0.24,
  grain: 0.012,
  aberration: 0, // 0..1, short hits and boosts
  rush: 0, // 0..1 radial blur for speed
  flash: new T.Color(1, 0.12, 0.08),
  hurt: 0, // 0..1 edge flash
  fade: 0, // 0..1 fade to black
}
export type Look = typeof defaultLook

const vertex = /* glsl */ `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`
const head = /* glsl */ `precision highp float; in vec2 vUv; out vec4 color;`
const luma = /* glsl */ `float luma(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }`

const aoShader =
  head +
  /* glsl */ `
uniform sampler2D depth; uniform mat4 proj, inverse; uniform vec2 texel; uniform float radius, far;
vec3 at(vec2 uv){ float d = texture(depth, uv).r; vec4 p = inverse * vec4(vec3(uv, d) * 2. - 1., 1.); return p.xyz / p.w; }
void main(){
  float z = texture(depth, vUv).r;
  if (z >= .99999) { color = vec4(1); return; }
  vec3 p = at(vUv);
  float fade = 1. - smoothstep(far * .5, far, -p.z);
  if (fade <= 0.) { color = vec4(1); return; }
  vec3 r = at(vUv + vec2(texel.x, 0)), l = at(vUv - vec2(texel.x, 0)), u = at(vUv + vec2(0, texel.y)), d = at(vUv - vec2(0, texel.y));
  vec3 dx = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l, dy = abs(u.z - p.z) < abs(p.z - d.z) ? u - p : p - d;
  vec3 n = normalize(cross(dx, dy));
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float screen = min(radius * proj[1][1] * .5 / -p.z, .18);
  float sum = 0.;
  const int count = 9;
  for (int i = 0; i < count; i++) {
    float f = (float(i) + .5) / float(count), a = (float(i) + noise) * 2.39996 + noise * 6.2831;
    vec2 off = vec2(cos(a) * proj[0][0] / proj[1][1], sin(a)) * screen * (.12 + f * .88);
    vec3 v = at(vUv + off) - p;
    float len = dot(v, v), cosine = max(0., dot(n, v) / sqrt(len + 1e-5) - .12);
    sum += cosine * (1. - smoothstep(radius * radius * .3, radius * radius * 2.2, len));
  }
  color = vec4(mix(1., clamp(1. - sum * 2.1 / float(count), 0., 1.), fade));
}`
const blurShader =
  head +
  /* glsl */ `
uniform sampler2D source, depth; uniform vec2 texel;
void main(){
  float sum = 0., total = 0., here = texture(depth, vUv).r;
  float scale = 900. / max(1e-4, 1. - here) * .00004;
  for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) {
    vec2 uv = vUv + (vec2(x, y) - .5) * texel;
    float w = exp(-abs(texture(depth, uv).r - here) * scale * 60.) + .001;
    sum += texture(source, uv).r * w; total += w;
  }
  color = vec4(sum / total);
}`
const brightShader =
  head +
  luma +
  /* glsl */ `
uniform sampler2D source; uniform vec2 texel; uniform float threshold;
vec3 tap(vec2 o){ vec3 c = min(texture(source, vUv + o * texel).rgb, vec3(24.)); return c / (1. + luma(c) * .35); }
void main(){
  vec3 c = tap(vec2(-1)) + tap(vec2(1,-1)) + tap(vec2(-1,1)) + tap(vec2(1));
  c *= .25;
  float l = luma(c), knee = threshold * .55, soft = clamp(l - threshold * .7 + knee, 0., 2. * knee);
  color = vec4(c * max(l - threshold * .7, soft * soft / (4. * knee + 1e-4)) / max(l, 1e-4), 1);
}`
const downShader =
  head +
  /* glsl */ `
uniform sampler2D source; uniform vec2 texel;
void main(){
  vec3 c = texture(source, vUv).rgb * 4.;
  c += texture(source, vUv + texel * vec2(1, 1)).rgb + texture(source, vUv + texel * vec2(-1, 1)).rgb;
  c += texture(source, vUv + texel * vec2(1, -1)).rgb + texture(source, vUv + texel * vec2(-1, -1)).rgb;
  color = vec4(c / 8., 1);
}`
const upShader =
  head +
  /* glsl */ `
uniform sampler2D source; uniform vec2 texel; uniform float weight;
void main(){
  vec3 c = vec3(0);
  c += texture(source, vUv + texel * vec2(-1, 0)).rgb * 2. + texture(source, vUv + texel * vec2(1, 0)).rgb * 2.;
  c += texture(source, vUv + texel * vec2(0, 1)).rgb * 2. + texture(source, vUv + texel * vec2(0, -1)).rgb * 2.;
  c += texture(source, vUv + texel * vec2(1)).rgb + texture(source, vUv - texel).rgb;
  c += texture(source, vUv + texel * vec2(1, -1)).rgb + texture(source, vUv + texel * vec2(-1, 1)).rgb;
  color = vec4(c / 12. * weight, 1);
}`
const shaftShader =
  head +
  luma +
  /* glsl */ `
uniform sampler2D source, depth; uniform vec2 sun; uniform float aspect;
void main(){
  vec2 dir = (sun - vUv) / 22.; float noise = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
  vec2 uv = vUv + dir * noise; vec3 sum = vec3(0); float w = 1.;
  for (int i = 0; i < 22; i++) {
    float sky = step(.99999, texture(depth, uv).r), near = 1. - smoothstep(0., .55, length((uv - sun) * vec2(aspect, 1)));
    sum += min(texture(source, uv).rgb, vec3(3.)) * sky * near * w; w *= .94; uv += dir;
  }
  color = vec4(sum / 14., 1);
}`
const finalShader =
  head +
  luma +
  /* glsl */ `
uniform sampler2D source, bloom, ao, shafts;
uniform vec2 texel; uniform vec3 shadows, highlights, flash;
uniform float exposure, saturation, contrast, bloomAmount, aoAmount, shaftAmount, vignette, grain, aberration, rush, hurt, fade, time, sharpen;
vec3 neutral(vec3 c){
  const float start = .8 - .04, desaturation = .15;
  float x = min(c.r, min(c.g, c.b)), offset = x < .08 ? x - 6.25 * x * x : .04;
  c -= offset;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < start) return c;
  float d = 1. - start, next = 1. - d * d / (peak + d - start);
  c *= next / peak;
  return mix(c, vec3(next), 1. - 1. / (desaturation * (peak - next) + 1.));
}
vec3 srgb(vec3 c){ return mix(1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, c * 12.92, vec3(lessThan(c, vec3(.0031308)))); }
void main(){
  vec2 from = vUv - .5; float edge = dot(from, from);
  vec3 c;
  if (rush > .003) {
    c = vec3(0); float total = 0.; float noise = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
    for (int i = 0; i < 8; i++) { float f = (float(i) + noise) / 8., w = 1.; c += texture(source, .5 + from * (1. - f * edge * rush * .28)).rgb * w; total += w; }
    c /= total;
  } else if (aberration > .003) {
    vec2 s = from * edge * aberration * .05;
    c = vec3(texture(source, vUv + s).r, texture(source, vUv).g, texture(source, vUv - s).b);
  } else {
    c = texture(source, vUv).rgb;
    if (sharpen > 0.) {
      vec3 n = texture(source, vUv + vec2(texel.x, 0)).rgb + texture(source, vUv - vec2(texel.x, 0)).rgb + texture(source, vUv + vec2(0, texel.y)).rgb + texture(source, vUv - vec2(0, texel.y)).rgb;
      c = max(vec3(0), c + clamp((c - n * .25) * sharpen, vec3(-.12), vec3(.12)));
    }
  }
  float shade = texture(ao, vUv).r;
  c *= mix(1., shade, aoAmount * (1. - smoothstep(.7, 1.8, luma(c))));
  c += texture(bloom, vUv).rgb * bloomAmount + texture(shafts, vUv).rgb * shaftAmount;
  c *= exposure * (1. - vignette * smoothstep(.12, .62, edge));
  float l = luma(c);
  c = max(vec3(0), mix(vec3(l), c, saturation));
  c *= mix(shadows, highlights, smoothstep(.02, .75, l));
  c = srgb(neutral(c));
  c = mix(c, c * c * (3. - 2. * c), (contrast - 1.) * 2.);
  c = mix(c, flash, hurt * smoothstep(.06, .5, edge) * .8);
  float n = fract(sin(dot(gl_FragCoord.xy + time * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5;
  c += n * (grain + .004);
  color = vec4(c * (1. - fade), 1);
}`
// A game can merge its own colour grading into the last pass: `code` changes `c`, which is sRGB there.
// Without one the last pass keeps the shader and the uniforms above.
export type Grade = { head: string; code: string; uniforms: Record<string, unknown> }
export const finalSource = (g?: Grade) =>
  g
    ? finalShader
        .replace('void main(){', () => g.head + '\nvoid main(){')
        .replace('  c = mix(c, flash, hurt', (m) => g.code + '\n' + m)
    : finalShader

export class Pipeline {
  look: Look = {
    ...defaultLook,
    shadows: defaultLook.shadows.clone(),
    highlights: defaultLook.highlights.clone(),
    flash: defaultLook.flash.clone(),
  }
  tier: Tier = 'high'
  sun = new T.Vector3(0, 1, 0) // world direction, used for shafts
  onTier?: (t: Tier) => void
  grade?: Grade
  private quality: Quality = 'auto'
  private scale = 1
  private main?: T.WebGLRenderTarget
  private occlusion: T.WebGLRenderTarget[] = []
  private mips: T.WebGLRenderTarget[] = []
  private rays?: T.WebGLRenderTarget
  private width = 0
  private height = 0
  private quad = new T.Mesh(new T.PlaneGeometry(2, 2))
  private flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private white: T.DataTexture
  private black: T.DataTexture
  private programs = new Map<string, T.ShaderMaterial>()
  private slow = 0
  private smooth = 0
  private average = 12
  private warm = 0
  constructor(readonly renderer: T.WebGLRenderer) {
    renderer.toneMapping = T.NoToneMapping
    renderer.info.autoReset = false
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    this.quad.frustumCulled = false
    const pixel = (v: number) => {
      const t = new T.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1)
      t.needsUpdate = true
      return t
    }
    this.white = pixel(255)
    this.black = pixel(0)
    this.setQuality(readQuality())
  }
  get spec() {
    return tiers[this.tier]
  }
  setQuality(q: Quality) {
    this.quality = q
    this.tier = q === 'auto' ? 'high' : q
    this.scale = 1
    this.average = 12
    this.warm = this.slow = this.smooth = 0
    this.release()
    this.onTier?.(this.tier)
  }
  resize(width: number, height: number) {
    this.width = width
    this.height = height
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.spec.dpr >= 1 ? this.spec.dpr : 1))
    this.renderer.setSize(width, height, false)
    this.release()
  }
  private release() {
    this.main?.depthTexture?.dispose()
    this.main?.dispose()
    this.main = undefined
    for (const r of [...this.occlusion, ...this.mips, ...(this.rays ? [this.rays] : [])]) r.dispose()
    this.occlusion = []
    this.mips = []
    this.rays = undefined
  }
  private allocate() {
    const ratio = Math.min(devicePixelRatio, this.spec.dpr) * this.scale
    const w = Math.max(2, Math.round(this.width * ratio)),
      h = Math.max(2, Math.round(this.height * ratio))
    const target = (w: number, h: number, options: T.RenderTargetOptions = {}) =>
      new T.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
        type: T.HalfFloatType,
        depthBuffer: false,
        generateMipmaps: false,
        ...options,
      })
    this.main = target(w, h, { depthBuffer: true, samples: this.spec.samples })
    this.main.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType)
    if (this.spec.ao)
      this.occlusion = [0, 1].map(() =>
        target(w >> 1, h >> 1, { type: T.UnsignedByteType, format: T.RedFormat }),
      )
    if (this.spec.shafts) this.rays = target(w >> 2, h >> 2)
    for (let i = 1; i <= 6 && h >> i > 4; i++) this.mips.push(target(w >> i, h >> i))
  }
  // A game can join mid-round before its first rendered frame, or warm
  // new scenery just after resize() released the previous render target.
  compile(roots: (T.Object3D | undefined)[], camera: T.Camera, scene: T.Scene) {
    if (!this.width || !this.height) return
    if (!this.main) this.allocate()
    const old = this.renderer.getRenderTarget()
    try {
      this.renderer.setRenderTarget(this.main!)
      for (const root of roots) if (root) this.renderer.compile(root, camera, scene)
    } finally {
      this.renderer.setRenderTarget(old)
    }
  }
  // The same without blocking the page. Resolves once everything can be drawn, or after `limit` ms.
  // Unlike compileAsync, this survives materials that are removed while it waits.
  async prepare(root: T.Object3D, camera: T.Camera, scene: T.Scene, limit = 12_000) {
    this.compile([root], camera, scene)
    const end = performance.now() + limit,
      programs = (this.renderer.info.programs ?? []) as unknown as { isReady?: () => boolean }[],
      left = new Set(programs)
    while (left.size && performance.now() < end) {
      await new Promise((next) => setTimeout(next, 25))
      for (const p of left) if (!programs.includes(p) || p.isReady?.() !== false) left.delete(p)
    }
  }
  private pass(
    name: string,
    shader: string,
    to: T.WebGLRenderTarget | null,
    uniforms: Record<string, unknown>,
    add = false,
  ) {
    let m = this.programs.get(name)
    if (!m) {
      m = new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        vertexShader: vertex,
        fragmentShader: shader,
        uniforms: Object.fromEntries(Object.keys(uniforms).map((k) => [k, { value: null }])),
        depthTest: false,
        depthWrite: false,
        blending: add ? T.AdditiveBlending : T.NoBlending,
        transparent: add,
      })
      // ShaderMaterial with GLSL3 already receives a precision header.
      m.fragmentShader = shader.replace('precision highp float;', '')
      this.programs.set(name, m)
    }
    for (const [k, v] of Object.entries(uniforms)) m.uniforms[k].value = v
    this.quad.material = m
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.quad, this.flat)
  }
  // Drop resolution first and effects second. Recover slowly to avoid oscillation.
  private adapt(dt: number) {
    if (this.quality !== 'auto' || document.hidden || dt > 0.25) return
    if ((this.warm += dt) < 2) return
    this.average += (dt * 1000 - this.average) * 0.05
    if (this.average > 18.5) {
      this.smooth = 0
      if ((this.slow += dt) > 1.2) {
        this.slow = 0
        this.warm = 1
        this.average = 14
        if (this.scale > 0.72) this.scale -= 0.14
        else if (this.tier !== 'low') {
          this.tier = this.tier === 'high' ? 'medium' : 'low'
          this.scale = 1
          this.onTier?.(this.tier)
        } else return
        this.release()
      }
    } else {
      this.slow = Math.max(0, this.slow - dt)
      if (this.average < 11 && this.scale < 1 && (this.smooth += dt) > 12) {
        this.smooth = 0
        this.warm = 1
        this.scale = Math.min(1, this.scale + 0.14)
        this.release()
      }
    }
  }
  render(scene: T.Scene, camera: T.PerspectiveCamera | T.OrthographicCamera, dt: number, time: number) {
    if (!this.width || !this.height) return
    this.adapt(dt)
    if (!this.main) this.allocate()
    const { renderer: r, look } = this,
      main = this.main!,
      depth = main.depthTexture
    r.info.reset()
    r.setRenderTarget(main)
    r.clear()
    r.render(scene, camera)
    const auto = r.autoClear,
      shadows = r.shadowMap.autoUpdate
    r.autoClear = false
    r.shadowMap.autoUpdate = false
    let shade: T.Texture = this.white,
      shaft: T.Texture = this.black
    const perspective = camera instanceof T.PerspectiveCamera
    if (this.occlusion.length && look.ao > 0 && perspective) {
      const [a, b] = this.occlusion,
        texel = new T.Vector2(1 / a.width, 1 / a.height)
      this.pass('ao', aoShader, a, {
        depth,
        proj: camera.projectionMatrix,
        inverse: camera.projectionMatrixInverse,
        texel,
        radius: look.aoRadius,
        far: look.aoFar,
      })
      this.pass('blur', blurShader, b, { source: a.texture, depth, texel })
      shade = b.texture
    }
    if (this.rays && look.shafts > 0 && perspective) {
      const p = this.sun.clone().normalize().multiplyScalar(1000).add(camera.position)
      const facing = p.clone().sub(camera.position).normalize().dot(camera.getWorldDirection(new T.Vector3()))
      if (facing > 0.1) {
        p.project(camera)
        this.pass('shaft', shaftShader, this.rays, {
          source: main.texture,
          depth,
          sun: new T.Vector2(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5),
          aspect: this.width / this.height,
        })
        shaft = this.rays.texture
      }
    }
    if (look.bloom > 0 && this.mips.length) {
      let source = main
      this.mips.forEach((m, i) => {
        const texel = new T.Vector2(1 / source.width, 1 / source.height)
        if (i)
          this.pass('down', downShader, m, {
            source: source.texture,
            texel,
          })
        else
          this.pass('bright', brightShader, m, { source: source.texture, texel, threshold: look.threshold })
        source = m
      })
      for (let i = this.mips.length - 1; i > 0; i--) {
        const m = this.mips[i]
        this.pass(
          'up',
          upShader,
          this.mips[i - 1],
          { source: m.texture, texel: new T.Vector2(1 / m.width, 1 / m.height), weight: 0.82 },
          true,
        )
      }
    }
    const { grade } = this,
      last = grade ? 'graded' : 'final'
    this.pass(last, this.programs.has(last) ? '' : finalSource(grade), null, {
      source: main.texture,
      bloom: this.mips[0]?.texture ?? this.black,
      ao: shade,
      shafts: shaft,
      texel: new T.Vector2(1 / main.width, 1 / main.height),
      shadows: look.shadows,
      highlights: look.highlights,
      flash: look.flash,
      exposure: look.exposure,
      saturation: look.saturation,
      contrast: look.contrast,
      bloomAmount: look.bloom * 0.3,
      aoAmount: look.ao,
      shaftAmount: look.shafts * T.MathUtils.smoothstep(this.shaftFade(camera), 0, 0.35),
      vignette: look.vignette,
      grain: look.grain,
      aberration: look.aberration,
      rush: look.rush,
      hurt: look.hurt,
      fade: look.fade,
      time: time % 17,
      sharpen: this.scale < 1 || this.spec.dpr < 1 ? 0.45 : 0.16,
      ...grade?.uniforms,
    })
    r.autoClear = auto
    r.shadowMap.autoUpdate = shadows
  }
  private shaftFade(camera: T.Camera) {
    return this.sun.clone().normalize().dot(camera.getWorldDirection(new T.Vector3())) - 0.1
  }
  stats() {
    const { render, memory, programs } = this.renderer.info
    return {
      tier: this.tier,
      scale: +this.scale.toFixed(2),
      size: this.main ? this.main.width + 'x' + this.main.height : '',
      calls: render.calls,
      triangles: render.triangles,
      geometries: memory.geometries,
      textures: memory.textures,
      programs: programs?.length,
    }
  }
  dispose() {
    this.release()
    this.programs.forEach((m) => m.dispose())
    this.quad.geometry.dispose()
    this.white.dispose()
    this.black.dispose()
  }
}

// Boxes and tubes carry an `inset` attribute. The vertex patch pulls edge vertices inward by a constant
// world distance, so every part gets a soft highlight along its edges at any scale and the same vertex count.
export function bevelBox() {
  const pos: number[] = [],
    norm: number[] = [],
    uv: number[] = [],
    inset: number[] = [],
    index: number[] = []
  const at = new Map<string, number>()
  for (let axis = 0; axis < 3; axis++)
    for (const s of [-1, 1])
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          const u = (axis + 1) % 3,
            v = (axis + 2) % 3
          const p = [0, 0, 0],
            n = [0, 0, 0],
            q = [0, 0, 0]
          p[axis] = s / 2
          p[u] = a / 2
          p[v] = b / 2
          n[axis] = s
          q[u] = -a
          q[v] = -b
          at.set([axis, p.map(Math.sign).join('')].join(':'), pos.length / 3)
          pos.push(...p)
          norm.push(...n)
          inset.push(...q)
          uv.push((a + 1) / 2, (b + 1) / 2)
        }
  const point = (axis: number, c: number[]) => at.get(axis + ':' + c.join(''))!
  const facing = (a: number, b: number, c: number, out: number[]) => {
    // Wind each triangle toward its outward direction. Insets separate otherwise coincident corners.
    const p = [a, b, c].map(
      (i) => new T.Vector3(...[0, 1, 2].map((k) => pos[i * 3 + k] + inset[i * 3 + k] * 0.1)),
    )
    const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]))
    index.push(a, ...(n.dot(new T.Vector3(...out)) > 0 ? [b, c] : [c, b]))
  }
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3,
      v = (axis + 2) % 3
    const corner = (s: number, a: number, b: number) => {
      const c = [0, 0, 0]
      c[axis] = s
      c[u] = a
      c[v] = b
      return c
    }
    for (const s of [-1, 1]) {
      const [a, b, c, d] = [corner(s, -1, -1), corner(s, 1, -1), corner(s, 1, 1), corner(s, -1, 1)].map((c) =>
        point(axis, c),
      )
      const out = [0, 0, 0]
      out[axis] = s
      facing(a, b, c, out)
      facing(a, c, d, out)
    }
    // The four edges running along this axis.
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const lo = corner(-1, a, b),
          hi = corner(1, a, b),
          out = corner(0, a, b)
        facing(point(u, lo), point(v, lo), point(u, hi), out)
        facing(point(v, lo), point(v, hi), point(u, hi), out)
      }
  }
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1]) {
        const c = [x, y, z]
        facing(point(0, c), point(1, c), point(2, c), c)
      }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(norm, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('inset', new T.Float32BufferAttribute(inset, 3))
  g.setIndex(index)
  return g
}
export function bevelTube(sides = 24, top = 0.5) {
  const pos: number[] = [],
    norm: number[] = [],
    uv: number[] = [],
    inset: number[] = [],
    index: number[] = []
  const slope = (0.5 - top) / 1
  // Rings from bottom cap to top cap: cap edge, side edge, side edge, cap edge.
  const rings = [
    { y: -0.5, r: 0.5, n: 0, ny: -1, side: false },
    { y: -0.5, r: 0.5, n: 1, ny: slope, side: true },
    { y: 0.5, r: top, n: 1, ny: slope, side: true },
    { y: 0.5, r: top, n: 0, ny: 1, side: false },
  ]
  for (const ring of rings)
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a)
      pos.push(c * ring.r, ring.y, s * ring.r)
      norm.push(c * ring.n, ring.ny, s * ring.n)
      uv.push(i / sides, ring.y + 0.5)
      if (ring.side) inset.push(0, -Math.sign(ring.y), 0)
      else inset.push(-c, 0, -s)
    }
  const w = sides + 1
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < sides; i++) {
      const a = k * w + i
      index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1)
    }
  for (const [k, y] of [
    [0, -0.5],
    [3, 0.5],
  ]) {
    const mid = pos.length / 3
    pos.push(0, y, 0)
    norm.push(0, Math.sign(y), 0)
    uv.push(0.5, 0.5)
    inset.push(0, 0, 0)
    for (let i = 0; i < sides; i++) {
      const a = k * w + i
      if (y > 0) index.push(mid, a + 1, a)
      else index.push(mid, a, a + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(norm, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('inset', new T.Float32BufferAttribute(inset, 3))
  g.setIndex(index)
  return g
}
const scaleCode = /* glsl */ `
  #ifdef USE_INSTANCING
    mat4 partMatrix = modelMatrix * instanceMatrix;
  #else
    mat4 partMatrix = modelMatrix;
  #endif
  vec3 partScale = vec3(length(partMatrix[0].xyz), length(partMatrix[1].xyz), length(partMatrix[2].xyz));`
const insetCode = /* glsl */ `
  #ifdef BEVEL
    transformed += inset * min(BEVEL, .3 * min(partScale.x, min(partScale.y, partScale.z))) / max(partScale, vec3(1e-4));
  #endif`

export type Surface = {
  rough?: number
  metal?: number
  glow?: number // emissive strength using the base color
  flat?: boolean
  bevel?: number // world units
  detail?: number // procedural grain and wear, 0..1
  sway?: number // wind movement in world units at the top of a part
  opacity?: number
}
export const windClock = { value: 0 }
// Physically based material with constant-width bevels, procedural wear and optional wind.
export function surface(color: number, o: Surface = {}, detail = true) {
  const m = new T.MeshStandardMaterial({
    color,
    roughness: o.rough ?? 0.72,
    metalness: o.metal ?? 0,
    flatShading: o.flat ?? false,
    transparent: (o.opacity ?? 1) < 1,
    opacity: o.opacity ?? 1,
  })
  if (o.glow) {
    m.emissive.setHex(color)
    m.emissiveIntensity = o.glow
  }
  patch(m, o, detail)
  return m
}
export function patch(m: T.Material, o: Surface = {}, detail = true) {
  const bevel = o.bevel ?? 0.035,
    amount = detail ? (o.detail ?? 0.35) : 0
  m.defines = {
    ...m.defines,
    ...(bevel ? { BEVEL: bevel.toFixed(4) } : {}),
    ...(amount ? { WEAR: amount.toFixed(3) } : {}),
    ...(o.sway ? { SWAY: o.sway.toFixed(3) } : {}),
  }
  m.customProgramCacheKey = () => ['part', bevel, amount, o.sway || 0].join('/')
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = windClock
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        #ifdef BEVEL
          attribute vec3 inset;
        #endif
        #ifdef WEAR
          varying vec3 vPart;
        #endif
        uniform float wind;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${scaleCode}
        ${insetCode}
        #ifdef WEAR
          vPart = position * partScale + partMatrix[3].xyz * .37;
        #endif
        #ifdef SWAY
          float lift = clamp(position.y + .5, 0., 1.);
          vec3 root = partMatrix[3].xyz;
          float gust = sin(wind * 1.7 + root.x * .21 + root.z * .17) + .5 * sin(wind * 4.1 + root.x * .9 + root.z * .7);
          transformed.xz += vec2(gust, gust * .6) * SWAY * lift * lift / max(partScale.xz, vec2(1e-4));
        #endif`,
      )
    if (!amount) return
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPart;
        float partHash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float partNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(partHash(i), partHash(i + vec3(1,0,0)), f.x), mix(partHash(i + vec3(0,1,0)), partHash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(partHash(i + vec3(0,0,1)), partHash(i + vec3(1,0,1)), f.x), mix(partHash(i + vec3(0,1,1)), partHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wearFade = 1. / (1. + dot(fwidth(vPart), vec3(1.)) * 6.);
        float wear = (partNoise(vPart * 1.3) * .65 + partNoise(vPart * 7.) * .35 * wearFade - .5) * WEAR;
        diffuseColor.rgb *= 1. + wear * .42;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + wear * .45, .04, 1.);`,
      )
  }
  return m
}
// Shadow pass counterpart so bevels do not shadow themselves.
export function depthPatch(bevel = 0.035) {
  const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  m.defines = { ...m.defines, BEVEL: bevel.toFixed(4) }
  m.customProgramCacheKey = () => 'part-depth/' + bevel
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 inset;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + scaleCode + insetCode)
  }
  return m
}

export type SkyLook = {
  top?: number
  horizon?: number
  ground?: number
  sun?: number // color, 0 disables the disc
  size?: number
  clouds?: number // 0..1 coverage
  stars?: number // 0..1
  glow?: number
  haze?: number // exponent of the horizon band
}
const skyVertex = /* glsl */ `out vec3 dir; uniform mat4 cameraWorld, projectionInverse;
void main(){ vec4 v = projectionInverse * vec4(position.xy, 1., 1.); dir = (cameraWorld * vec4(v.xyz / v.w, 0.)).xyz; gl_Position = vec4(position.xy, 1., 1.); }`
const skyFragment = /* glsl */ `
in vec3 dir; out vec4 color;
uniform vec3 top, horizon, ground, sunColor, sunDir; uniform float size, clouds, stars, glow, haze, time;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
void main(){
  vec3 d = normalize(dir); float y = d.y, s = max(0., dot(d, sunDir));
  vec3 c = mix(horizon, top, pow(clamp(y, 0., 1.), haze));
  c = mix(c, ground, smoothstep(0., -.22, y));
  c += sunColor * (pow(s, 6.) * .16 + pow(s, 48.) * .3) * glow * smoothstep(-.12, .06, y);
  if (stars > 0. && y > 0.) {
    vec2 g = d.xz / (d.y + .35) * 90.; vec2 cell = floor(g); float h = hash(cell);
    float twinkle = .6 + .4 * sin(time * 2. + h * 60.);
    c += vec3(.8, .9, 1.) * step(.975, h) * smoothstep(.42, .0, length(fract(g) - .5)) * stars * twinkle * smoothstep(0., .25, y) * 1.6;
  }
  c += sunColor * smoothstep(cos(size), cos(size * .82), s) * 5. * step(-.02, y);
  if (clouds > 0. && y > .015) {
    vec2 p = d.xz / (y + .12) * 1.35 + time * .006;
    float n = fbm(p + fbm(p * .7) * .6), shape = smoothstep(1. - clouds * .62, 1.18 - clouds * .35, n + .22);
    float light = clamp(.5 + (n - fbm(p + sunDir.xz * .22)) * 2.4, 0., 1.);
    vec3 cloud = mix(mix(horizon, top, .35) * .82, vec3(1.) * (.55 + luminance(horizon) * .7) + sunColor * .12, light);
    c = mix(c, cloud, shape * smoothstep(.015, .16, y) * .92);
  }
  color = vec4(c, 1.);
}`
export class Sky {
  mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  uniforms = {
    top: { value: new T.Color() },
    horizon: { value: new T.Color() },
    ground: { value: new T.Color() },
    sunColor: { value: new T.Color() },
    sunDir: { value: new T.Vector3(0, 1, 0) },
    size: { value: 0.045 },
    clouds: { value: 0 },
    stars: { value: 0 },
    glow: { value: 1 },
    haze: { value: 0.55 },
    time: { value: 0 },
    cameraWorld: { value: new T.Matrix4() },
    projectionInverse: { value: new T.Matrix4() },
  }
  private env?: T.WebGLRenderTarget
  constructor(readonly scene: T.Scene) {
    this.mesh = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        uniforms: this.uniforms,
        vertexShader: skyVertex,
        fragmentShader: '#include <common>\n' + skyFragment,
        depthWrite: false,
        depthTest: true,
        depthFunc: T.LessEqualDepth,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 900 // after opaque geometry, behind everything
    this.mesh.name = 'sky'
    this.mesh.onBeforeRender = (_r, _s, camera) => {
      this.uniforms.cameraWorld.value.copy(camera.matrixWorld)
      this.uniforms.projectionInverse.value.copy((camera as T.PerspectiveCamera).projectionMatrixInverse)
    }
    scene.add(this.mesh)
  }
  set(base: number, o: SkyLook = {}) {
    const u = this.uniforms,
      horizon = new T.Color(o.horizon ?? base)
    u.horizon.value.copy(horizon)
    if (o.top === undefined) {
      const hsl = { h: 0, s: 0, l: 0 }
      horizon.getHSL(hsl, T.SRGBColorSpace)
      const cool = hsl.h < 0.17 || hsl.h > 0.85
      u.top.value.setHSL(
        cool ? 0.6 : hsl.h + 0.02,
        cool ? 0.42 : Math.min(1, hsl.s * 1.02),
        hsl.l * (cool ? 0.72 : 0.68),
        T.SRGBColorSpace,
      )
    } else u.top.value.setHex(o.top)
    if (o.ground === undefined) u.ground.value.copy(horizon).multiplyScalar(0.5)
    else u.ground.value.setHex(o.ground)
    u.sunColor.value.setHex(o.sun ?? 0xffecc4)
    u.size.value = o.size ?? 0.045
    u.clouds.value = o.clouds ?? 0
    u.stars.value = o.stars ?? 0
    u.glow.value = o.glow ?? 1
    u.haze.value = o.haze ?? 0.55
  }
  // Image based light from the current gradient. Call again after a large lighting change.
  bake(renderer: T.WebGLRenderer) {
    const scene = new T.Scene(),
      pmrem = new T.PMREMGenerator(renderer)
    const { top, horizon, ground, sunColor, sunDir } = this.uniforms
    const geometry = new T.SphereGeometry(10, 32, 24),
      material = new T.ShaderMaterial({
        side: T.BackSide,
        uniforms: { top, horizon, ground, sunColor, sunDir },
        vertexShader:
          'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec3 d; uniform vec3 top, horizon, ground, sunColor, sunDir;
          void main(){ vec3 v = normalize(d); vec3 c = mix(horizon, top, pow(max(v.y, 0.), .55)); c = mix(c, ground, smoothstep(.02, -.25, v.y));
          c += sunColor * pow(max(0., dot(v, sunDir)), 24.) * 2.2; gl_FragColor = vec4(c, 1.); }`,
      })
    scene.add(new T.Mesh(geometry, material))
    this.env?.dispose()
    this.env = pmrem.fromScene(scene, 0.03)
    this.scene.environment = this.env.texture
    geometry.dispose()
    material.dispose()
    pmrem.dispose()
  }
  dispose() {
    this.env?.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
