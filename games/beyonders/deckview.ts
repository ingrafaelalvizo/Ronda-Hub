// The inside of a ship or station as meshes. Lives in ship space, so a moving ship can carry it.
import * as T from 'three'
import { Clay } from '../galaxykeepers/clay'
import { rng } from '../common/net'
import { stations, type DeckId, type HullId, type Paint, type Side } from './data'
import { cityProps } from './deckcity'
import { orb, shipProps, type Kit, type Screen } from './deckprops'
import { bake, Mask, shell, styles, type Bulb } from './deckshell'
import { decks, plans, sizeOf } from './decks'
import { matter, type Matter } from './matter'
import { stillShip } from './ship'

const all = { ...shipProps, ...cityProps }
type Built = {
  rooms: { g: T.BufferGeometry; name: string }[]
  holo?: T.BufferGeometry
  screens?: T.BufferGeometry
  bulbs: Bulb[]
}
const cache = new Map<DeckId, Built>()
const clock = { value: 0 }

// Somebody else's ship, standing in the hangar.
const parked = (k: Kit) => {
  const hull = (k.p.text ?? 'talon') as HullId,
    g = stillShip(
      hull,
      neutral[{ talon: 'republic', stiletto: 'separatist', raider: 'pirate' }[hull as string] ?? 'hunter'],
    )
  k.c.mesh(g, 0xffffff, 0, 0, 0)
  g.dispose()
}
// Building a station takes a moment, so the result stays. Everything in it is shared by all views of the deck.
function construct(id: DeckId): Built {
  const old = cache.get(id)
  if (old) return old
  const d = decks[id],
    plan = plans[id],
    st = styles[plan.theme],
    big = id in stations,
    s = shell(d, plan, big),
    holo = new Clay(),
    rand = rng(id.charCodeAt(0) * 977 + id.length),
    screens: Screen[] = []
  const at = new T.Matrix4(),
    local = new T.Matrix4(),
    v = new T.Vector3()
  for (const p of plan.props) {
    const draw = all[p.kind] ?? (p.kind === 'parked' ? parked : undefined)
    if (!draw) continue
    const q = sizeOf(p),
      y = p.y ?? 0,
      room = d.zones.findIndex((z) => Math.hypot(p.x - z.x, p.z - z.z) < (z.r ?? Math.max(z.w!, z.d!) / 2)),
      c = s.chunks[big ? Math.max(0, room) : 0].clay
    at.makeRotationY(p.yaw ?? 0).setPosition(p.x, y, p.z)
    const kit: Kit = {
      c,
      h: holo,
      st,
      theme: plan.theme,
      rand,
      p,
      w: q?.w ?? p.w ?? 1,
      d: q?.d ?? p.d ?? 1,
      tall: q?.h ?? p.h ?? 1,
      screen: (x, y, z, w, h, kind, o = {}) =>
        screens.push({
          m: at
            .clone()
            .multiply(
              local.makeRotationFromEuler(new T.Euler(o.rx ?? 0, o.ry ?? 0, 0, 'YXZ')).setPosition(x, y, z),
            ),
          w,
          h,
          kind,
          color: o.color ?? st.strip,
        }),
      bulb: (x, y, z, color, power, range) => {
        v.set(x, y, z).applyMatrix4(at)
        s.bulbs.push({ x: v.x, y: v.y, z: v.z, color, power, range })
      },
    }
    // Furniture gets coarse balls.
    for (const clay of [c, holo])
      clay.ball = (color, x, y2, z, w, h = w, d2 = w, o) => clay.mesh(orb, color, x, y2, z, w, h, d2, o)
    c.at(p.x, y, p.z, 0, p.yaw ?? 0, 0, () => holo.at(p.x, y, p.z, 0, p.yaw ?? 0, 0, () => draw(kit)))
  }
  // Ships are one mesh, stations one per room so that most of them can be culled.
  if (!big) {
    const one = s.chunks[0].clay
    for (const k of s.chunks.slice(1)) {
      if (k.clay.empty) continue
      const g = k.clay.build()
      one.mesh(g, 0xffffff, 0, 0, 0)
      g.dispose()
    }
    s.chunks.length = 1
  }
  const mask = new Mask(d, big)
  const out: Built = { rooms: [], bulbs: s.bulbs }
  for (const k of s.chunks) {
    if (k.clay.empty) continue
    const g = k.clay.build()
    bake(g, d, s.bulbs, st, mask)
    g.computeBoundingSphere()
    out.rooms.push({ g, name: k.name })
  }
  if (!holo.empty) out.holo = holo.build()
  if (screens.length) {
    const P: number[] = [],
      U: number[] = [],
      K: number[] = [],
      C: number[] = [],
      I: number[] = [],
      col = new T.Color()
    screens.forEach((q, i) => {
      col.setHex(q.color)
      for (const [x, y] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]) {
        v.set((x - 0.5) * q.w, (y - 0.5) * q.h, 0).applyMatrix4(q.m)
        P.push(v.x, v.y, v.z)
        U.push(x, y)
        K.push(q.kind, q.w / q.h, (i * 7.31) % 10)
        C.push(col.r, col.g, col.b)
      }
      I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
    })
    const g = (out.screens = new T.BufferGeometry())
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(U, 2))
    g.setAttribute('kind', new T.Float32BufferAttribute(K, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(C, 3))
    g.setIndex(I)
  }
  cache.set(id, out)
  return out
}

// Live displays and force fields, all in one additive draw.
const screenMaterial = (power: { value: number }) =>
  new T.ShaderMaterial({
    uniforms: { time: clock, power },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `attribute vec3 kind; attribute vec3 color; varying vec2 u; varying vec3 k, c;
      void main(){ u = uv; k = kind; c = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float time, power; varying vec2 u; varying vec3 k, c;
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float line(float d, float w){ float a = fwidth(d) + 1e-5; return 1. - smoothstep(w, w + a * 1.5, abs(d)); }
      void main(){
        vec2 p = u; float t = time + k.z * 3., a = 0.; vec2 m = (p - .5) * vec2(k.y, 1.); vec3 hue = c;
        if (k.x < .5) {
          vec2 g = vec2(p.x * 9. * k.y, p.y * 11.); float row = floor(g.y), l = .35 + .55 * h(vec2(row, floor(t * .25) + k.z));
          a = step(.3, fract(g.y)) * step(.08, p.x) * step(p.x, l) * step(.22, h(vec2(floor(g.x * 1.6), row + floor(t * .25)))) * .9;
          if (row > 8.5) { a = step(.25, fract(g.y)) * step(.06, p.x) * step(p.x, .6); hue = mix(c, vec3(1.), .4); }
          a *= step(1. - p.y, fract(t * .125) * 5.);
        } else if (k.x < 1.5) {
          float w = .5 + .2 * sin(p.x * 14. + t * 3.) * sin(p.x * 5. - t) + .1 * step(.86, fract(p.x * 1.5 - t * .4)) * sin(p.x * 90.);
          a = line(p.y - w, .012) + .18 * line(fract(p.x * 8.) - .5, .02) + .18 * line(fract(p.y * 5.) - .5, .02);
        } else if (k.x < 2.5) {
          float r = length(m), q = atan(m.y, m.x);
          a = line(r - .44, .008) + .6 * line(r - .3, .006) + .4 * line(r - .16, .005) + .25 * (line(m.x, .003) + line(m.y, .003)) * step(r, .46);
          a += step(r, .44) * pow(fract((q - t * .8) / 6.2832), 5.) * .55;
          for (int i = 0; i < 4; i++) { vec2 s = vec2(h(vec2(float(i), k.z)), h(vec2(k.z, float(i) + 3.))) - .5; a += smoothstep(.03, .012, length(m - s * .7)) * (.5 + .5 * sin(t * 2. + float(i))); }
        } else if (k.x < 3.5) {
          float n = floor(p.x * 12.), v = .2 + .6 * h(vec2(n, floor(t * 1.4))) * (.6 + .4 * sin(t + n));
          a = step(.18, fract(p.x * 12.)) * step(p.y, v) * step(.25, fract(p.y * 16.)); hue = mix(c, vec3(1., .5, .2), step(.66, p.y));
        } else if (k.x < 4.5) {
          vec2 q = vec2(p.x * k.y, p.y) * 9.; float e = min(min(p.x, 1. - p.x) * k.y, min(p.y, 1. - p.y));
          float w = sin(q.y * 2. + t * 1.5 + sin(q.x + t) * 1.2) * .5 + .5;
          a = .02 + .022 * pow(w, 4.) + .5 * exp(-e * 26.);
        } else {
          for (int i = 0; i < 16; i++) { float f = float(i); vec2 s = vec2(h(vec2(f, 1.7)), h(vec2(f, 5.1))) - .5; s.x *= k.y; s.x = sin(t * .15 + s.x * 9.) * .44 * k.y; s.y *= .82;
            a += smoothstep(.022, .008, length(m - s)) * 1.3 + .1 * line(length(m - s) - .035, .002); }
          float r = length(m / vec2(k.y * .48, .48)); a += .35 * line(length(m - vec2(0., .02)) - .13, .006) + smoothstep(.13, .05, length(m - vec2(0., .02))) * .5;
          a += .22 * line(length(m * vec2(1., 3.2)) - .3, .012) + .16 * line(length(m * vec2(1., 3.2)) - .48, .012); a *= smoothstep(1.15, .8, r);
        }
        if (k.x < 3.5) { a += .05; a *= .82 + .18 * sin(p.y * 260.); }
        a *= .93 + .07 * sin(time * 31. + k.z);
        gl_FragColor = vec4(hue * a * 1.5 * power, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
const holoMaterial = (power: { value: number }) =>
  new T.ShaderMaterial({
    uniforms: { time: clock, power },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `attribute vec3 color; varying vec3 c, n, e; varying float y;
      void main(){ c = color; vec4 m = modelViewMatrix * vec4(position, 1.); y = position.y; n = normalMatrix * normal; e = -m.xyz; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float time, power; varying vec3 c, n, e; varying float y;
      void main(){ float f = 1. - abs(dot(normalize(n), normalize(e))); float s = .72 + .28 * sin(y * 90. - time * 5.);
        gl_FragColor = vec4(c * (.16 + .8 * f * f) * s * (.94 + .06 * sin(time * 23.)) * power, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })

const neutral: Record<string, Paint> = {
  republic: {
    base: 0xe4e8ec,
    second: 0x6f7b88,
    accent: 0x2b62b8,
    glow: 0x58b4ff,
    pattern: 'plain',
    wear: 0.25,
    decal: 2,
  },
  separatist: {
    base: 0x4c4f56,
    second: 0x23252a,
    accent: 0xa3231d,
    glow: 0xff4a2a,
    pattern: 'plain',
    wear: 0.35,
    decal: 4,
  },
  hunter: {
    base: 0xa9a79c,
    second: 0x6d5a44,
    accent: 0xb5672c,
    glow: 0x6fc4ff,
    pattern: 'plain',
    wear: 0.6,
    decal: 3,
  },
  free: {
    base: 0xc9c2b2,
    second: 0x5f6a72,
    accent: 0xd08a2c,
    glow: 0xffb765,
    pattern: 'plain',
    wear: 0.45,
    decal: 1,
  },
  pirate: {
    base: 0x7a5a48,
    second: 0x3a3634,
    accent: 0xc8b12c,
    glow: 0xff7a2a,
    pattern: 'plain',
    wear: 0.85,
    decal: 8,
  },
}
const home: Partial<Record<DeckId, string>> = {
  concord: 'republic',
  synod: 'separatist',
  lantern: 'hunter',
  warden: 'republic',
  aurora: 'republic',
  scarab: 'separatist',
  harrow: 'separatist',
  nomad: 'hunter',
  corsair: 'hunter',
  hauler: 'free',
}

export class DeckView {
  root = new T.Group()
  // Where a player's ship stands in the hangar, if this is a station.
  readonly bay?: { at: T.Vector3; r: number; yaw: number }
  private skin: Matter
  private built: Built
  private glow = { value: 1 }
  private extra: { dispose(): void }[] = []
  private lamps: T.PointLight[] = []
  private model?: T.Object3D
  private base = new T.Color(1, 1, 1)
  private big: boolean
  constructor(
    readonly id: DeckId,
    paint?: Paint,
    o: { side?: Side } = {},
  ) {
    const plan = plans[id],
      st = styles[plan.theme],
      p = paint ?? neutral[o.side ?? home[id] ?? 'free']
    this.big = id in stations
    this.built = construct(id)
    this.skin = matter({
      slots: [p.base, p.second, p.accent, p.glow],
      panels: st.panels,
      wear: st.wear,
      sun: 0,
      baked: true,
    })
    for (const r of this.built.rooms) {
      const m = new T.Mesh(r.g, this.skin)
      m.name = r.name
      m.receiveShadow = false
      this.root.add(m)
    }
    for (const [g, make] of [
      [this.built.screens, screenMaterial],
      [this.built.holo, holoMaterial],
    ] as const) {
      if (!g) continue
      const mat = make(this.glow)
      this.extra.push(mat)
      const m = new T.Mesh(g, mat)
      m.renderOrder = 4
      this.root.add(m)
    }
    for (const q of plan.props)
      if (q.kind === 'yardholo') {
        const hull = id === 'concord' ? 'warden' : id === 'synod' ? 'scarab' : 'corsair',
          g = stillShip(hull, p, true),
          mat = holoMaterial(this.glow)
        g.center()
        g.computeBoundingSphere()
        this.extra.push(mat, g)
        this.model = new T.Mesh(g, mat)
        this.model.renderOrder = 5
        this.model.scale.setScalar(2.5 / g.boundingSphere!.radius)
        this.model.position.set(q.x, 2.5, q.z)
        this.root.add(this.model)
      }
    for (let i = 0; i < 4; i++) {
      const l = new T.PointLight(0xffffff, 0, 12, 1.6)
      this.lamps.push(l)
      this.root.add(l)
    }
    if (plan.bay)
      this.bay = { at: new T.Vector3(plan.bay.x, 0, plan.bay.z), r: plan.bay.r, yaw: plan.bay.yaw }
  }
  // `eye` is in deck space. Real lights follow it to the nearest lamps, for people and for shine on metal.
  update(dt: number, t: number, s: { power: number; alarm: number; hurt: number; eye: T.Vector3 }) {
    clock.value = t
    const u = this.skin.userData.u,
      sick = s.hurt > 0.35 ? (Math.sin(t * 31) * Math.sin(t * 7.3) > 1.25 - s.hurt ? 0.35 : 1) : 1,
      power = (0.14 + 0.86 * s.power) * sick,
      beat = s.alarm * (0.5 + 0.5 * Math.sin(t * 5))
    this.base.setRGB(1 + beat * 0.5, 1 - s.alarm * 0.45 - beat * 0.3, 1 - s.alarm * 0.5 - beat * 0.3)
    u.lamps.value.copy(this.base).multiplyScalar(power)
    u.power.value = (0.2 + 0.8 * s.power) * sick
    u.hurt.value = s.hurt * 0.55
    this.glow.value = Math.max(0.06, s.power) * sick
    const near = this.built.bulbs
      .map((b) => ({ b, d: Math.hypot(b.x - s.eye.x, (b.y - s.eye.y) * 0.5, b.z - s.eye.z) }))
      .sort((a, b) => a.d - b.d)
    const k = Math.min(1, dt * 5)
    this.lamps.forEach((l, i) => {
      const q = near[i]
      if (!q) return
      // A lamp moves while it is dark, so nothing pops.
      const want = new T.Vector3(q.b.x, Math.max(1.4, q.b.y - 0.25), q.b.z),
        far = l.position.distanceTo(want)
      const aim = far > 0.1 && l.intensity > 0.05 ? 0 : q.b.power * (this.big ? 9 : 3.2) * power
      l.intensity += (aim - l.intensity) * (far > 0.1 ? Math.min(1, k * 2.4) : k)
      if (far > 0.1 && l.intensity <= 0.06) l.position.copy(want)
      l.distance = q.b.range * 1.3
      l.color.setHex(q.b.color).multiply(this.base)
    })
    if (this.model) this.model.rotation.y = t * 0.35
  }
  dispose() {
    this.skin.dispose()
    for (const m of this.extra) m.dispose()
    for (const l of this.lamps) l.dispose()
    this.root.removeFromParent()
  }
}
// For tests and benches.
export const deckStats = (id: DeckId) => {
  const b = construct(id)
  return {
    tris: b.rooms.reduce((n, r) => n + r.g.index!.count / 3, 0),
    rooms: b.rooms.length,
    bulbs: b.bulbs.length,
  }
}
