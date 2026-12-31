// Moving machines. Each one reads its number from the predicted state of the chamber.
import * as T from 'three'
import type { Root, World } from '../common/stage'
import { label } from '../common/fx'
import { beam } from './beam'
import { at, movable, solidTile, test, vectors, type Chamber, type Part } from './format'
import { clock } from './hero'
import type { Box, Gate } from './move'
import { back, front, pool, signals } from './set'
import { ball, fuse, hoop, put, rod, slab } from './shapes'

const deep = front - back,
  mid = (front + back) / 2
export type Live = {
  state: number[]
  extra: number[]
  on: Record<string, boolean>
  machine: (Box | undefined)[]
  zone: number
}
export type Shown = {
  kind: string
  x: number
  y: number
  a: number
  flip: number
  lift: boolean
  power: number
  twin?: boolean
}
type Gadget = (s: number, live: Live, dt: number, t: number) => void
const lines = {
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  side: T.DoubleSide,
  vertexShader:
    'varying vec2 p; uniform vec2 size; void main(){ p = position.xy + size * .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
}
// Streaks that travel along `dir` inside a volume.
const stream = (w: number, h: number, dir: [number, number], color: number, speed: number, arrows: boolean) =>
  new T.ShaderMaterial({
    ...lines,
    uniforms: {
      clock,
      size: { value: new T.Vector2(w, h) },
      dir: { value: new T.Vector2(...dir) },
      tint: { value: new T.Color(color) },
      speed: { value: speed },
      power: { value: 0 },
      arrows: { value: arrows ? 1 : 0 },
    },
    fragmentShader: `varying vec2 p; uniform vec2 size, dir; uniform vec3 tint; uniform float clock, speed, power, arrows;
      float h(float n){ return fract(sin(n * 91.7) * 4375.5); }
      void main(){ vec2 side = vec2(-dir.y, dir.x); float a = dot(p, dir), b = dot(p, side); float lane = floor(b * 3.2), k = h(lane + 3.);
        float run = fract(a * .13 - clock * speed * (.05 + k * .05) + k * 7.); float streak = smoothstep(.62, .98, run) * smoothstep(1., .98, run) * smoothstep(.5, .12, abs(fract(b * 3.2) - .5));
        float chevron = 0.; if (arrows > .5) { float q = fract(a * .42 + abs(fract(b * .5) - .5) * .85 - clock * .55); chevron = smoothstep(.1, .0, abs(q - .5) - .05) * .22; }
        vec2 e = min(p, size - p); float rim = smoothstep(.14, 0., min(e.x, e.y)) * .5; float soft = smoothstep(0., .5, min(e.x, e.y));
        gl_FragColor = vec4(tint * (.055 + (streak * .8 + chevron) * soft + rim) * power, 1.); }`,
  })
export class Gadgets {
  group: Root
  list: { p: Part; run: Gadget }[] = []
  private own: { dispose: () => void }[] = []
  private metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.45 })
  private crate: Record<string, T.InstancedMesh> = {}
  private rays: { core: T.InstancedMesh; glow: T.InstancedMesh }
  private ropes: T.Mesh[] = []
  private kinds: string[]
  private orbs: T.InstancedMesh
  private halo: T.InstancedMesh
  constructor(
    readonly w: World,
    readonly c: Chamber,
  ) {
    this.group = w.group(w.scene)
    this.own.push(this.metal)
    this.kinds = c.parts.filter((p) => movable.includes(p.k)).map((p) => p.k)
    c.parts.forEach((p, i) => {
      const run = this.build(p, i)
      if (run) this.list.push({ p, run })
    })
    this.wires()
    this.crates()
    const beamGlow = new T.MeshBasicMaterial({
      color: new T.Color(2.4, 0.16, 0.1),
      transparent: true,
      opacity: 0.32,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
    this.rays = {
      core: this.pool(rod(0.035, 1, 8), new T.MeshBasicMaterial({ color: new T.Color(6, 1.6, 1.2) }), 40),
      glow: this.pool(rod(0.13, 1, 12), beamGlow, 40),
    }
    this.orbs = this.pool(
      ball(0.2, 20, 14),
      new T.MeshBasicMaterial({ color: new T.Color(3.4, 2.9, 1.2) }),
      16,
    )
    this.halo = this.pool(
      ball(0.33, 18, 12),
      new T.MeshBasicMaterial({
        color: new T.Color(1.4, 0.9, 0.2),
        transparent: true,
        opacity: 0.35,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
      16,
    )
  }
  private pool(g: T.BufferGeometry, m: T.Material, n: number) {
    const o = new T.InstancedMesh(g, m, n)
    o.frustumCulled = false
    o.count = 0
    this.group.add(o)
    this.own.push(g, m)
    return o
  }
  private solid(parent: Root, list: T.BufferGeometry[], material: T.Material = this.metal) {
    const m = new T.Mesh(fuse(list), material)
    m.castShadow = m.receiveShadow = material === this.metal
    parent.add(m)
    this.own.push(m.geometry)
    return m
  }
  // A light with its own brightness.
  private lamp(parent: Root, list: T.BufferGeometry[], color: number) {
    const material = new T.MeshBasicMaterial({ color })
    this.own.push(material)
    const base = new T.Color(color),
      mesh = this.solid(parent, list, material)
    return {
      mesh,
      set: (v: number, other?: number) =>
        (other !== undefined ? material.color.setHex(other) : material.color.copy(base)).multiplyScalar(v),
    }
  }
  private sheet(w: number, h: number, x: number, y: number, z: number, m: T.Material) {
    const g = new T.PlaneGeometry(w, h),
      o = new T.Mesh(g, m)
    o.position.set(x, y, z)
    o.renderOrder = 8
    this.group.add(o)
    this.own.push(g, m)
    return o
  }
  private open(p: Part): [number, number] {
    // The free side of a wall housing.
    const free = ([dx, dy]: [number, number]) =>
      p.x + dx > 0 &&
      p.y + dy > 0 &&
      p.x + dx < this.c.w &&
      p.y + dy < this.c.h &&
      !solidTile[at(this.c, p.x + dx, p.y + dy)]
    return Object.values(vectors).find(free) ?? [0, 1]
  }
  private build(p: Part, i: number): Gadget | undefined {
    const { w } = this,
      g = w.group(this.group),
      color = signals[p.to ?? ''] ?? 0xffffff,
      s = w.terrain
    if (p.k === 'plate') {
      const wide = p.w!,
        x = p.x + wide / 2
      w.part(s, 0x222a3a, x, p.y + 0.03, mid + 0.35, wide + 0.12, 0.08, 1.9, 'box', {
        metal: 0.6,
        rough: 0.4,
      })
      const top = this.solid(g, [put(slab(wide - 0.08, 0.14, 1.6, 0.05), 0xdfe4ee)]),
        ring = this.lamp(g, [put(slab(wide - 0.02, 0.045, 1.68, 0.02, 1), 0xffffff)], color)
      if (p.n! > 1) {
        const tag = label('×' + p.n, { size: 0.42, color: '#ffffff' })
        tag.position.set(x, p.y + 1.5, back + 0.4)
        g.add(tag)
      }
      let down = 0
      return (v, _l, dt) => {
        down += (v - down) * (1 - Math.exp(-dt * 24))
        top.position.set(x, p.y + 0.1 - down * 0.075, mid + 0.35)
        ring.mesh.position.set(x, p.y + 0.075, mid + 0.35)
        ring.set(0.7 + v * 2)
      }
    }
    if (p.k === 'lever' || p.k === 'timer') {
      const x = p.x + 0.5,
        timer = p.k === 'timer'
      this.solid(g, [
        put(slab(0.62, timer ? 0.72 : 0.3, 0.5, 0.08), 0x39445c, {
          at: [x, p.y + (timer ? 0.36 : 0.15), -0.75],
        }),
        put(slab(0.72, 0.1, 0.62, 0.04), 0x8a96ad, { at: [x, p.y + 0.05, -0.75] }),
      ])
      const arm = w.group(g, x, p.y + (timer ? 0.74 : 0.28), -0.75)
      if (!timer) this.solid(arm, [put(rod(0.045, 0.72, 12), 0xd5dbe6, { at: [0, 0.36, 0] })])
      const tip = this.lamp(
        arm,
        [
          timer
            ? put(ball(0.21), 0xffffff, { size: [1, 0.55, 1] })
            : put(ball(0.13), 0xffffff, { at: [0, 0.76, 0] }),
        ],
        color,
      )
      const ticks = timer
        ? Array.from({ length: 8 }, (_, k) => {
            const a = ((k + 0.5) / 8) * Math.PI * 2
            return this.lamp(
              g,
              [
                put(slab(0.07, 0.17, 0.05, 0.02, 1), 0xffffff, {
                  at: [x + Math.sin(a) * 0.52, p.y + 1.75 + Math.cos(a) * 0.52, back + 0.12],
                  turn: [0, 0, -a],
                }),
              ],
              color,
            )
          })
        : []
      let lean = -1
      return (v, _l, dt, t) => {
        if (timer) {
          tip.set(v > 0 ? 2.8 : 1 + Math.sin(t * 3) * 0.25)
          arm.position.y = p.y + (v > 0 ? 0.68 : 0.74)
          ticks.forEach((k, n) => k.set(v / p.t! > n / 8 ? 2.4 : 0.14))
          return
        }
        lean += ((v ? 1 : -1) - lean) * (1 - Math.exp(-dt * 14))
        arm.rotation.z = -lean * 0.62
        tip.set(v ? 2.8 : 0.8)
      }
    }
    if (p.k === 'door') {
      const flat = p.w! > p.h!,
        long = flat ? p.w! : p.h!,
        x = p.x + p.w! / 2,
        y = p.y + p.h! / 2
      const stripes = Array.from({ length: Math.floor(long) }, (_, k) =>
        put(slab(0.46, 0.12, 0.03, 0.01, 1), 0xf0a93b, {
          at: [0, -long / 2 + 0.5 + k, front - 0.05],
          turn: [0, 0, 0.6],
        }),
      )
      const leaf = this.solid(g, [
        put(slab(0.4, long - 0.02, deep - 0.1, 0.06), 0xb7c0d1, { at: [0, 0, mid] }),
        put(slab(0.48, 0.16, deep - 0.06, 0.05), 0x59657c, { at: [0, -long / 2 + 0.09, mid] }),
        put(slab(0.48, 0.16, deep - 0.06, 0.05), 0x59657c, { at: [0, long / 2 - 0.09, mid] }),
        ...stripes,
      ])
      const names = [...new Set((p.if ?? '').match(/[a-j]/g) ?? [])]
      const seam = this.lamp(
        g,
        [put(slab(0.09, long - 0.7, 0.03, 0.01, 1), 0xffffff, { at: [0, 0, front - 0.03] })],
        signals[names[0]] ?? 0xffffff,
      )
      if (flat) leaf.rotation.z = seam.mesh.rotation.z = Math.PI / 2
      // One status light per signal.
      const lights = names.map((k, n) => ({
        want: !(p.if ?? '').includes('!' + k),
        k,
        l: this.lamp(
          g,
          [
            put(slab(0.26, 0.26, 0.08, 0.04), 0xffffff, {
              at: [x + (n - (names.length - 1) / 2) * 0.42, p.y + p.h! + 0.42, front + 0.06],
            }),
          ],
          signals[k],
        ),
      }))
      for (const l of lights)
        w.part(
          s,
          0x0e121b,
          (l.l.mesh.geometry.computeBoundingBox(), l.l.mesh.geometry.boundingBox!.min.x) + 0.13,
          p.y + p.h! + 0.42,
          front + 0.03,
          0.36,
          0.36,
          0.08,
          'box',
          { rough: 0.5 },
        )
      return (v, live) => {
        const ease = v * v * (3 - 2 * v)
        leaf.position.set(flat ? x + ease * long : x, flat ? y : y + ease * (long - 0.12), 0)
        seam.mesh.position.copy(leaf.position)
        seam.set(v > 0.02 ? 2.6 : 0.9)
        for (const l of lights) l.l.set(!!live.on[l.k] === l.want ? 2.7 : 0.12)
      }
    }
    if (p.k === 'lift') {
      const wide = p.w!,
        rail = Math.hypot(p.dx!, p.dy!),
        turn = Math.atan2(p.dy!, p.dx!)
      const track = this.solid(g, [
        put(slab(rail, 0.12, 0.1, 0.03, 1), 0x4a5670, { at: [0, 0, -1.95] }),
        ...[-1, 1].map((k) =>
          put(rod(0.16, 0.16, 16), 0x8a96ad, { at: [(k * rail) / 2, 0, -1.92], turn: [Math.PI / 2, 0, 0] }),
        ),
      ])
      track.rotation.z = turn
      track.position.set(p.x + wide / 2 + p.dx! / 2, p.y + 0.75 + p.dy! / 2, 0)
      const deck = this.solid(g, [
        put(slab(wide, 0.36, deep - 0.5, 0.08), 0x7d8aa3, { at: [0, 0.07, mid + 0.1] }),
        put(slab(wide - 0.5, 0.2, deep - 1, 0.06), 0x343f55, { at: [0, -0.17, mid + 0.1] }),
        ...[-1, 1].map((k) =>
          put(slab(0.3, 0.38, deep - 0.46, 0.05), 0xf0a93b, { at: [k * (wide / 2 - 0.17), 0.07, mid + 0.1] }),
        ),
      ])
      const under = this.lamp(
        g,
        [
          put(slab(wide - 0.9, 0.05, 0.9, 0.02, 1), 0xffffff, { at: [0, -0.29, mid + 0.1] }),
          put(slab(wide - 0.8, 0.05, 0.03, 0.01, 1), 0xffffff, { at: [0, 0.09, front - 0.14] }),
        ],
        0x7fe3ff,
      )
      const shine = pool(g, 0x59d8ff, 0, 0, mid + 0.6, wide * 1.4, 1.6, 0.28)
      return (_v, live, _dt, t) => {
        const m = live.machine[i]!
        deck.position.set(m.x, m.y, 0)
        under.mesh.position.copy(deck.position)
        shine.position.set(m.x, m.y - 0.75, mid + 0.6)
        const on = test(p.if, live.on)
        under.set(on ? 2.1 + Math.sin(t * 5) * 0.3 : 0.4)
      }
    }
    if (p.k === 'crusher') {
      const wide = p.w!
      const head = this.solid(g, [
        put(slab(wide - 0.06, 0.78, deep - 0.4, 0.07), 0x66728a, { at: [0, 0.1, mid + 0.1] }),
        put(slab(wide, 0.24, deep - 0.32, 0.05), 0xe9a233, { at: [0, -0.36, mid + 0.1] }),
        ...Array.from({ length: wide * 2 }, (_, k) =>
          put(slab(0.16, 0.25, 0.03, 0.01, 1), 0x1a1d24, {
            at: [-wide / 2 + 0.25 + k * 0.5, -0.36, front - 0.12],
            turn: [0, 0, 0.5],
          }),
        ),
        ...[-1, 1].map((k) => put(rod(0.17, 16, 16), 0x9aa6bd, { at: [k * wide * 0.24, 8.4, mid + 0.1] })),
      ])
      w.part(s, 0x2d3649, p.x + wide / 2, p.y + 1.2, mid, wide + 0.5, 0.5, deep, 'box', { metal: 0.5 })
      const eye = this.lamp(
        g,
        [put(slab(wide - 0.7, 0.09, 0.03, 0.02, 1), 0xffffff, { at: [0, 0.14, front - 0.19] })],
        0xff4a3a,
      )
      return (_v, live) => {
        const m = live.machine[i]!,
          soon = p.t! * 0.5 - live.extra[i]
        head.position.set(m.x, m.y + (soon > 0 && soon < 0.45 ? Math.sin(soon * 70) * 0.035 : 0), 0)
        eye.mesh.position.copy(head.position)
        eye.set(soon > 0 && soon < 0.45 ? 4 : 1)
      }
    }
    if (p.k === 'belt') {
      const n = p.w!
      const m = new T.ShaderMaterial({
        uniforms: { shift: { value: 0 }, tint: { value: new T.Color(0xffb347) } },
        vertexShader:
          'varying vec3 p, nn; void main(){ p = (modelMatrix * vec4(position, 1.)).xyz; nn = normal; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
        fragmentShader: `varying vec3 p, nn; uniform float shift; uniform vec3 tint; void main(){ float a = p.x - shift, k = nn.y > .5 ? abs(p.z + .8) * .55 : abs(p.y - floor(p.y) - .5) * .8;
          float q = fract((a - k) * .8); float mark = smoothstep(.06, .0, abs(q - .5) - .12); float groove = .8 + .2 * step(.12, fract(a * 4.)); vec3 c = mix(vec3(.05, .058, .075) * groove, tint * .85, mark * .8); gl_FragColor = vec4(c, 1.); }`,
      })
      this.own.push(m)
      const o = this.solid(g, [put(slab(n, 0.94, deep + 0.1, 0.1, 2), 0xffffff)], m)
      o.position.set(p.x + n / 2, p.y + 0.52, mid + 0.05)
      for (const x of [0, n])
        w.part(s, 0x8a96ad, p.x + x, p.y + 0.5, mid + 0.08, 0.5, deep + 0.2, 0.5, 'tube', {
          metal: 0.6,
        }).rotation.x = Math.PI / 2
      return (_v, live, dt) => {
        m.uniforms.shift.value = (m.uniforms.shift.value + dt * p.s! * (test(p.if, live.on) ? 1 : -1)) % 1000
      }
    }
    if (p.k === 'field') {
      const dir = vectors[p.d!],
        tint = { up: 0x4fb4ff, down: 0x4fb4ff, left: 0xff7ac3, right: 0xff7ac3 }[p.d!]
      const m = stream(p.w!, p.h!, dir, tint, 6, true)
      this.sheet(p.w!, p.h!, p.x + p.w! / 2, p.y + p.h! / 2, back + 0.2, m)
      const f = stream(p.w!, p.h!, dir, tint, 8, false)
      this.sheet(p.w!, p.h!, p.x + p.w! / 2, p.y + p.h! / 2, 0.55, f)
      this.emitters(p, dir, tint, g)
      let on = 0
      return (_v, live, dt) => {
        on += ((test(p.if, live.on) ? 1 : 0) - on) * (1 - Math.exp(-dt * 9))
        m.uniforms.power.value = 0.03 + on * 0.55
        f.uniforms.power.value = on * 0.4
      }
    }
    if (p.k === 'fan') {
      const [dx, dy] = vectors[p.d!],
        across = dx ? p.h! : p.w!
      const cx = p.x + p.w! / 2 - (dx * p.w!) / 2,
        cy = p.y + p.h! / 2 - (dy * p.h!) / 2
      const base = w.group(g, cx + dx * 0.08, cy + dy * 0.08, mid + 0.2)
      base.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx, dy, 0))
      const size = Math.min(across / 2, 1.45)
      this.solid(base, [
        put(hoop(size, 0.13, 36), 0x8a96ad, { turn: [Math.PI / 2, 0, 0], at: [0, 0.05, 0] }),
        put(rod(0.24, 0.2, 18), 0xd9dfea, { at: [0, 0.08, 0] }),
      ])
      const blades = this.solid(
        base,
        Array.from({ length: 5 }, (_, k) =>
          put(slab(size * 0.8, 0.05, 0.42, 0.02, 1), 0xe6ebf4, {
            at: [Math.cos((k / 5) * 6.283) * size * 0.5, 0.08, Math.sin((k / 5) * 6.283) * size * 0.5],
            turn: [0.45, (-k / 5) * 6.283, 0],
          }),
        ),
      )
      const m = stream(p.w!, p.h!, [dx, dy], 0xd7f4ff, p.s! * 1.4, false)
      this.sheet(p.w!, p.h!, p.x + p.w! / 2, p.y + p.h! / 2, -1.2, m)
      let on = 0
      return (_v, live, dt) => {
        on += ((test(p.if, live.on) ? 1 : 0) - on) * (1 - Math.exp(-dt * 3))
        blades.rotation.y += dt * on * 24
        m.uniforms.power.value = on * 0.8
      }
    }
    if (p.k === 'laser' || p.k === 'orb') {
      const [dx, dy] = vectors[p.d!],
        o = w.group(g, p.x + 0.5, p.y + 0.5, 0)
      o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx, dy, 0))
      w.part(s, 0x2b3448, p.x + 0.5, p.y + 0.5, mid, 1, 1, deep, 'box', { metal: 0.5 })
      const red = p.k === 'laser'
      this.solid(o, [
        put(rod(0.42, 0.24, 24, 0.32), 0x8a96ad, { at: [0, 0.56, 0] }),
        put(hoop(red ? 0.22 : 0.33, 0.06, 26), 0xd9dfea, { at: [0, 0.68, 0], turn: [Math.PI / 2, 0, 0] }),
      ])
      const lens = this.lamp(
        o,
        [put(ball(red ? 0.15 : 0.25), 0xffffff, { at: [0, 0.62, 0], size: [1, 0.5, 1] })],
        red ? 0xff3b2e : 0xffd24a,
      )
      return (_v, live) =>
        lens.set(!test(p.if, live.on) ? 0.15 : red ? 3 : 0.8 + Math.max(0, 1 - live.extra[i]) * 3.4)
    }
    if (p.k === 'sensor' || p.k === 'catcher') {
      const [dx, dy] = this.open(p),
        o = w.group(g, p.x + 0.5, p.y + 0.5, 0)
      o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx, dy, 0))
      w.part(s, 0x2b3448, p.x + 0.5, p.y + 0.5, mid, 1, 1, deep, 'box', { metal: 0.5 })
      const cup = p.k === 'catcher'
      this.solid(o, [
        put(rod(cup ? 0.36 : 0.44, 0.26, 26, cup ? 0.48 : 0.34), 0xd9dfea, { at: [0, 0.54, 0] }),
        put(hoop(cup ? 0.45 : 0.3, 0.05, 28), 0x4a5670, { at: [0, 0.67, 0], turn: [Math.PI / 2, 0, 0] }),
      ])
      const lens = this.lamp(o, [put(ball(0.27), 0xffffff, { at: [0, 0.62, 0], size: [1, 0.42, 1] })], color)
      let heat = 0
      return (v, _l, dt, t) => {
        heat += ((v > 0 ? 1 : 0) - heat) * (1 - Math.exp(-dt * 10))
        lens.set(0.35 + Math.sin(t * 2.4) * 0.12 + heat * 3)
      }
    }
    if (p.k === 'exit') {
      const x = p.x + p.w! / 2,
        y = p.y,
        h = p.h! + 0.9
      this.solid(g, [
        put(slab(0.34, h, 1.3, 0.12), 0xe9edf5, { at: [p.x - 0.12, y + h / 2, -0.95] }),
        put(slab(0.34, h, 1.3, 0.12), 0xe9edf5, { at: [p.x + p.w! + 0.12, y + h / 2, -0.95] }),
        put(slab(p.w! + 0.9, 0.42, 1.5, 0.14), 0xe9edf5, { at: [x, y + h + 0.08, -0.95] }),
        put(slab(p.w! + 0.5, 0.1, 1.9, 0.04), 0x59657c, { at: [x, y + 0.04, -0.7] }),
      ])
      const line = this.lamp(
        g,
        [
          put(slab(0.07, h - 0.5, 0.03, 0.02, 1), 0xffffff, { at: [p.x - 0.12, y + h / 2, -0.28] }),
          put(slab(0.07, h - 0.5, 0.03, 0.02, 1), 0xffffff, { at: [p.x + p.w! + 0.12, y + h / 2, -0.28] }),
          put(slab(p.w! + 0.3, 0.07, 0.03, 0.02, 1), 0xffffff, { at: [x, y + h + 0.08, -0.18] }),
        ],
        0x7dffb2,
      )
      const m = new T.ShaderMaterial({
        ...lines,
        uniforms: { clock, size: { value: new T.Vector2(p.w!, h) } },
        fragmentShader: `varying vec2 p; uniform vec2 size; uniform float clock; void main(){ vec2 u = p / size; float a = smoothstep(0., .35, u.x) * smoothstep(1., .65, u.x);
          float s = .7 + .3 * sin(p.y * 13. - clock * 5.); float rise = pow(1. - u.y, 1.4); gl_FragColor = vec4(vec3(.32, 1., .62) * (rise * .95 + .16) * a * s, 1.); }`,
      })
      this.sheet(p.w!, h, x, y + h / 2, -0.9, m)
      pool(g, 0x5dffa0, x, y + 1.2, back + 0.14, p.w! * 3.6, 6, 0.38)
      const sign = label('EXIT', {
        color: '#0e2a1b',
        stroke: '',
        size: 0.3,
        font: "800 60px 'Barlow Condensed',sans-serif",
      })
      sign.position.set(x, y + h + 0.09, -0.1)
      g.add(sign)
      return (_v, _l, _dt, t) => line.set(1.8 + Math.sin(t * 3) * 0.5)
    }
    if (p.k === 'check') {
      const x = p.x + 0.5
      this.solid(g, [
        put(rod(0.42, 0.1, 28, 0.36), 0x8a96ad, { at: [x, p.y + 0.05, -1.35] }),
        put(rod(0.03, 1.5, 10), 0xd9dfea, { at: [x, p.y + 0.8, -1.35] }),
      ])
      const flag = this.lamp(
        g,
        [put(slab(0.72, 0.42, 0.05, 0.03, 2), 0xffffff, { at: [0.4, 0, 0] })],
        0x5dffa0,
      )
      flag.mesh.position.set(x, p.y + 0.55, -1.35)
      let rise = 0
      return (v, _l, dt, t) => {
        rise += (v - rise) * (1 - Math.exp(-dt * 7))
        flag.mesh.position.y = p.y + 0.45 + rise * 0.88
        flag.mesh.rotation.y = Math.sin(t * 2.6 + p.x) * 0.32 * rise
        flag.set(0.12 + rise * 1.7)
      }
    }
    if (p.k === 'crew') {
      const x = p.x + 0.5
      this.solid(g, [
        put(rod(0.62, 0.09, 36, 0.56), 0x3a465e, { at: [x, p.y + 0.045, 0] }),
        put(rod(0.5, 0.05, 36), 0xdfe4ee, { at: [x, p.y + 0.09, 0] }),
      ])
      const ring = this.lamp(
          g,
          [put(hoop(0.56, 0.035), 0xffffff, { at: [x, p.y + 0.11, 0], turn: [Math.PI / 2, 0, 0] })],
          0xffd35c,
        ),
        light = pool(g, 0xffd35c, x, p.y + 0.8, -0.3, 1.9, 2.4, 0)
      return (v, _l, _d, t) => {
        const on = [0, 0.7 + Math.sin(t * 3 + p.x) * 0.25, 2.4, 1.3][Math.round(v)] ?? 0
        ring.set(0.1 + on, v > 2.5 ? 0x7cf07a : undefined)
        light.material.color.setHex(v > 2.5 ? 0x7cf07a : 0xffd35c)
        light.material.opacity = on * 0.17
      }
    }
    if (p.k === 'duck') {
      const o = w.group(g, p.x + 0.5, p.y + 0.4, 0)
      this.solid(o, [
        put(ball(0.27), 0xffd02e, { size: [1, 0.78, 1.2] }),
        put(ball(0.19), 0xffd02e, { at: [0, 0.3, 0.14] }),
        put(ball(0.1), 0xffd02e, { at: [0, 0.1, -0.32], size: [0.8, 0.8, 1.3] }),
        put(ball(0.09), 0xff7a1e, { at: [0, 0.27, 0.34], size: [1.1, 0.42, 1.1] }),
        ...[-1, 1].map((k) => put(ball(0.035, 10, 8), 0x14161c, { at: [k * 0.1, 0.35, 0.29] })),
        ...[-1, 1].map((k) =>
          put(ball(0.14), 0xf2b81c, { at: [k * 0.24, 0.03, -0.03], size: [0.4, 0.7, 1.15] }),
        ),
      ])
      const shine = pool(g, 0xffd95c, p.x + 0.5, p.y + 0.5, -0.6, 2.4, 2.4, 0.4)
      return (v, _l, _dt, t) => {
        o.visible = shine.visible = !v
        o.position.y = p.y + 0.46 + Math.sin(t * 2.2) * 0.09
        o.rotation.y = t * 1.3
      }
    }
    if (p.k === 'scrub') {
      const m = stream(p.w!, p.h!, [0, 1], 0x8ff5ff, 14, false)
      m.uniforms.power.value = 1.4
      this.sheet(p.w!, p.h!, p.x + p.w! / 2, p.y + p.h! / 2, 0.1, m)
      return
    }
    if (p.k === 'sign' && p.say) {
      const tag = label(p.say, { size: 0.55, color: '#eaf4ff', stroke: '#0b1220cc' })
      tag.position.set(p.x + 0.5, p.y + 0.5, back + 0.5)
      g.add(tag)
      return
    }
    if (p.k === 'base') {
      const m = this.zone(p, bases[p.n! % 4])
      return () => void (m.uniforms.power.value = 1)
    }
    if (p.k === 'crown') {
      const m = this.zone(p, 0xffe07a),
        shine = pool(g, 0xffd95c, p.x + p.w! / 2, p.y + p.h! / 2, back + 0.3, p.w! * 1.7, p.h! * 2, 0.5)
      return (_v, live, dt) => {
        const on = live.zone === i ? 1 : 0
        m.uniforms.power.value += (on * 1.5 - m.uniforms.power.value) * (1 - Math.exp(-dt * 6))
        shine.visible = m.uniforms.power.value > 0.05
      }
    }
  }
  private zone(p: Part, color: number) {
    const m = stream(p.w!, p.h!, [0, 1], color, 3, false)
    m.uniforms.power.value = 1
    this.sheet(p.w!, p.h!, p.x + p.w! / 2, p.y + p.h! / 2, 0.2, m)
    return m
  }
  private emitters(p: Part, [dx, dy]: [number, number], color: number, g: Root) {
    // Rails along the edges a field starts from.
    const list: T.BufferGeometry[] = [],
      n = dx ? p.h! : p.w!
    for (let k = 0; k < n; k++) {
      const x = dx ? p.x + (dx > 0 ? 0.06 : p.w! - 0.06) : p.x + k + 0.5,
        y = dx ? p.y + k + 0.5 : p.y + (dy > 0 ? 0.06 : p.h! - 0.06)
      list.push(put(slab(dx ? 0.07 : 0.62, dx ? 0.62 : 0.07, 0.16, 0.03, 1), 0xffffff, { at: [x, y, -1.6] }))
    }
    const l = this.lamp(g, list, color)
    l.set(1.7)
  }
  // Dotted lines on the wall connect every switch to what it drives.
  private wires() {
    const { parts } = this.c
    parts.forEach((p, i) => {
      if (!p.to) return
      const list: T.BufferGeometry[] = []
      const from = [p.x + (p.w ?? 1) / 2, p.y + 0.5]
      parts.forEach((q, n) => {
        if (!q.if?.includes(p.to!)) return
        const to = [q.x + (q.w ?? 1) / 2, q.y + Math.min(q.h ?? 1, 4) / 2],
          lane = Math.max(from[1], q.y) + 1.1 + (n % 3) * 0.36
        const corners = [from, [from[0], lane], [to[0], lane], to]
        for (let k = 0; k < 3; k++) {
          const [a, b] = [corners[k], corners[k + 1]],
            l = Math.hypot(b[0] - a[0], b[1] - a[1])
          for (let d = 0; d < l; d += 0.42)
            list.push(
              put(new T.PlaneGeometry(0.17, 0.17), 0xffffff, {
                at: [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l, back + 0.05],
              }),
            )
        }
      })
      if (!list.length) return
      const l = this.lamp(this.group, list, signals[p.to])
      this.list.push({ p, run: (_v, live) => l.set(live.state[i] > 0 ? 1.9 : 0.24) })
    })
  }
  private crates() {
    const n = Math.max(1, this.kinds.length * 2)
    const corner = [-1, 1].flatMap((x) =>
      [-1, 1].flatMap((y) =>
        [-1, 1].map((z) => put(slab(0.3, 0.3, 0.3, 0.05), 0xe4e8f0, { at: [x * 0.31, y * 0.31, z * 0.31] })),
      ),
    )
    this.crate.cube = this.pool(
      fuse([
        put(slab(0.8, 0.8, 0.8, 0.06), 0x5d6981),
        ...corner,
        ...[0, Math.PI / 2, Math.PI].map((a) =>
          put(hoop(0.21, 0.035, 26), 0xc4ccda, {
            at: [Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4],
            turn: [0, a, 0],
          }),
        ),
      ]),
      this.metal,
      n,
    )
    this.crate.core = this.pool(
      fuse([
        put(rod(0.17, 0.83, 24), 0xffffff, { turn: [Math.PI / 2, 0, 0] }),
        put(rod(0.17, 0.83, 24), 0xffffff, { turn: [0, 0, Math.PI / 2] }),
      ]),
      new T.MeshBasicMaterial(),
      n,
    )
    this.crate.frame = this.pool(
      fuse([
        ...[-1, 1].flatMap((x) =>
          [-1, 1].map((y) => put(slab(0.14, 0.14, 0.9, 0.04), 0xd3d9e5, { at: [x * 0.38, y * 0.38, 0] })),
        ),
        ...[-1, 1].flatMap((z) =>
          [-1, 1].flatMap((k) => [
            put(slab(0.86, 0.11, 0.11, 0.03), 0xd3d9e5, { at: [0, k * 0.38, z * 0.38] }),
            put(slab(0.11, 0.86, 0.11, 0.03), 0xd3d9e5, { at: [k * 0.38, 0, z * 0.38] }),
          ]),
        ),
      ]),
      this.metal,
      n,
    )
    const mirror = new T.MeshStandardMaterial({
      color: 0xeafcff,
      roughness: 0.03,
      metalness: 1,
      emissive: 0x7feaff,
      emissiveIntensity: 0.55,
    })
    this.crate.mirror = this.pool(slab(1.12, 0.06, 0.76, 0.02), mirror, n)
    this.crate.ball = this.pool(
      fuse([
        put(ball(0.33, 26, 18), 0xff5d4d),
        put(hoop(0.325, 0.035, 34), 0xffffff),
        put(hoop(0.325, 0.035, 34), 0xffffff, { turn: [0, Math.PI / 2, 0] }),
      ]),
      rough,
      n,
    )
    for (const k of ['cube', 'frame', 'ball']) this.crate[k].castShadow = this.crate[k].receiveShadow = true
    this.c.parts.forEach((p) => {
      if (p.k !== 'hang') return
      const m = this.solid(this.group, [put(rod(0.03, 1, 8), 0xaab4c8)])
      this.ropes.push(m)
      m.userData.top = [p.x + 0.5, p.y + 0.5 + p.h!]
    })
  }
  drawCrates(list: Shown[], t: number) {
    const n = { cube: 0, frame: 0, ball: 0 }
    let hung = 0
    list.forEach((c, i) => {
      const { kind } = c
      turn.setFromAxisAngle(axis, c.a)
      where.set(c.x, c.y, 0)
      m4.compose(where, turn, one)
      if (kind === 'ball') this.crate.ball.setMatrixAt(n.ball++, m4)
      else if (kind === 'mirror') {
        this.crate.frame.setMatrixAt(n.frame, m4)
        turn.setFromAxisAngle(axis, c.flip === 1 ? Math.PI / 4 : -Math.PI / 4)
        this.crate.mirror.setMatrixAt(n.frame++, m4.compose(where, turn, one))
      } else {
        this.crate.cube.setMatrixAt(n.cube, m4)
        this.crate.core.setMatrixAt(n.cube, m4)
        const glow = c.power ? 3 : 1.15 + Math.sin(t * 2 + i) * 0.2
        this.crate.core.setColorAt(n.cube++, tone.setHex(c.power || 0x53d4ff).multiplyScalar(glow))
      }
      if (kind === 'hang' && !c.twin) {
        const rope = this.ropes[hung++],
          [x, y] = rope.userData.top as [number, number],
          l = Math.hypot(x - c.x, y - c.y)
        rope.visible = !c.lift && l < 9 && !c.twin
        rope.position.set((x + c.x) / 2, (y + c.y) / 2, 0)
        rope.scale.y = l
        rope.rotation.z = Math.atan2(y - c.y, x - c.x) - Math.PI / 2
      }
    })
    const set = (o: T.InstancedMesh, count: number) => {
      o.count = count
      o.visible = count > 0
      o.instanceMatrix.needsUpdate = true
      if (o.instanceColor) o.instanceColor.needsUpdate = true
    }
    set(this.crate.cube, n.cube)
    set(this.crate.core, n.cube)
    set(this.crate.frame, n.frame)
    set(this.crate.mirror, n.frame)
    set(this.crate.ball, n.ball)
  }
  // Trace and draw every active laser. Returns the points where light ends.
  drawBeams(
    live: Live,
    gates: Gate[],
    boxes: Box[],
    crates: Parameters<typeof beam>[7],
    actors: Parameters<typeof beam>[8],
    t: number,
  ) {
    const ends: [number, number][] = [],
      { core, glow } = this.rays
    let n = 0
    for (const p of this.c.parts) {
      if (p.k !== 'laser' || !test(p.if, live.on)) continue
      const [dx, dy] = vectors[p.d!],
        { path } = beam(this.c, p.x + 0.5, p.y + 0.5, dx, dy, gates, boxes, crates, actors)
      for (let i = 2; i < path.length; i += 2) {
        const [x0, y0, x1, y1] = path.slice(i - 2, i + 2)
        if (![x0, y0, x1, y1].every(Number.isFinite) || n >= 40) continue
        const l = Math.hypot(x1 - x0, y1 - y0)
        if (l < 0.01) continue
        turn.setFromAxisAngle(axis, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2)
        where.set((x0 + x1) / 2, (y0 + y1) / 2, 0)
        const wide = 1 + Math.sin(t * 40 + n) * 0.12
        core.setMatrixAt(n, m4.compose(where, turn, size.set(wide, l, wide)))
        glow.setMatrixAt(n++, m4.compose(where, turn, size.set(wide, l, wide)))
      }
      const [x, y] = path.slice(-2)
      if (Number.isFinite(x + y)) ends.push([x, y])
    }
    for (const o of [core, glow]) {
      o.count = n
      o.visible = n > 0
      o.instanceMatrix.needsUpdate = true
    }
    return ends
  }
  drawOrbs(list: { x: number; y: number }[], t: number) {
    list.slice(0, 16).forEach((o, i) => {
      where.set(o.x, o.y, 0)
      this.orbs.setMatrixAt(
        i,
        m4.compose(where, turn.identity(), size.setScalar(1 + Math.sin(t * 19 + i) * 0.07)),
      )
      this.halo.setMatrixAt(i, m4.compose(where, turn, size.setScalar(1.1 + Math.sin(t * 11 + i) * 0.16)))
    })
    for (const o of [this.orbs, this.halo]) {
      o.count = Math.min(16, list.length)
      o.visible = o.count > 0
      o.instanceMatrix.needsUpdate = true
    }
  }
  update(live: Live, dt: number, t: number) {
    for (const { p, run } of this.list) run(live.state[this.c.parts.indexOf(p)] ?? 0, live, dt, t)
  }
  dispose() {
    this.group.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose()
        if (o.material !== rough) for (const m of [o.material].flat()) m.dispose()
      }
      if (o instanceof T.Sprite) {
        o.material.map?.dispose()
        o.material.dispose()
      }
    })
    for (const o of this.own) o.dispose()
    this.group.removeFromParent()
  }
}
export const bases = [0xff6b4a, 0x3fd0ff, 0xffd23f, 0xa678ff]
const rough = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05 })
const axis = new T.Vector3(0, 0, 1),
  one = new T.Vector3(1, 1, 1),
  size = new T.Vector3(1, 1, 1),
  where = new T.Vector3(),
  turn = new T.Quaternion(),
  m4 = new T.Matrix4(),
  tone = new T.Color()
