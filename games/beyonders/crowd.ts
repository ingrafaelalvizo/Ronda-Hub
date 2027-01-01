// Everyone and everything on foot around the player: people, beasts, vehicles, shots, powers and shields.
import * as T from 'three'
import { label } from '../common/fx'
import { gap } from '../common/net'
import type { World } from '../common/stage'
import { Avatar, idle, type Act, type Pose } from './avatar'
import { beasts, vehicles, type Faction, type Kind, type Role, type Side, type Tool } from './data'
import { Beast } from './beasts'
import { Bolts } from './bolts'
import type { Terrain } from './field'
import type { Look } from './look'
import { npcLook } from './npc'
import { VehicleModel } from './vehicle'
import { F, acts, helds, seats, type ActorView, type CarView, type Fx, type View } from './wire'

export type Dress = { name: string; look: Look; tool: Tool; faction: Faction; role: Role }
export type Body = {
  id: string
  v: ActorView
  at: number
  pos: T.Vector3
  vel: T.Vector3
  yaw: number
  avatar?: Avatar
  beast?: Beast
  lite: boolean
  tag?: T.Sprite
  tagged: string
  talk?: { s: T.Sprite; left: number }
  kick: number
  hurt: number
  beam: number // teleport, 1 to 0
  actAt: number
  step: number
}
export type Wheel = {
  id: string
  v: CarView
  at: number
  pos: T.Vector3
  yaw: number
  model?: VehicleModel
  smoke: number
}
type Bolt3 = { line: T.Line<T.BufferGeometry, T.LineBasicMaterial>; left: number }
type Nade = { o: T.Mesh; v: T.Vector3; left: number }
const a = new T.Vector3(),
  b = new T.Vector3()
const ink: Record<Side, string> = {
  republic: '#9fd0ff',
  separatist: '#ff9a8c',
  hunter: '#ffd083',
  free: '#dfe9df',
  pirate: '#ffab7a',
}
const human = (k: Kind) => !beasts[k]
function domeMaterial() {
  return new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, tint: { value: new T.Color(0x59b8ff) } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader:
      'varying vec3 p, n, e; void main(){ p = position; vec4 v = modelViewMatrix * vec4(position, 1.); e = -v.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * v; }',
    fragmentShader: `varying vec3 p, n, e; uniform float time; uniform vec3 tint;
      float hex(vec2 q){ q *= vec2(1., 1.1547); vec2 g = vec2(.5, 0.); vec2 a = fract(q + .5) - .5, b = fract(q + vec2(.0, .5)) - .5; return min(length(a), length(b)); }
      void main(){ float rim = pow(1. - abs(dot(normalize(n), normalize(e))), 2.4); float c = smoothstep(.34, .46, hex(vec2(atan(p.x, p.z) * 5., p.y * 7.)));
        gl_FragColor = vec4(tint * (rim * 1.3 + c * .22 * (.6 + .4 * sin(time * 3. + p.y * 9.)) + .03), 1.); }`,
  })
}
export class Crowd {
  root = new T.Group()
  bodies = new Map<string, Body>()
  wheels = new Map<string, Wheel>()
  looks = new Map<string, Dress>()
  bolts: Bolts
  terrain?: Terrain
  me = ''
  mine?: Body // the local player's own body
  private domes: T.Mesh<T.BufferGeometry, T.ShaderMaterial>[] = []
  private arcs: Bolt3[] = []
  private nades: Nade[] = []
  private beams: { m: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; left: number }[] = []
  private budget = 0
  constructor(private w: World) {
    w.scene.add(this.root)
    this.bolts = new Bolts(this.root, {
      most: 260,
      hit: (p, d, by, go) => {
        for (const o of this.bodies.values()) {
          if (o.id === by || o.v.f & F.down) continue
          const tall = beasts[o.v.k]?.height ?? 1.8,
            r = (beasts[o.v.k]?.radius ?? 0.34) + 0.12
          a.copy(o.pos).sub(p)
          const k = T.MathUtils.clamp(a.x * d.x + a.z * d.z, 0, go)
          if (Math.hypot(a.x - d.x * k, a.z - d.z * k) > r) continue
          const y = p.y + d.y * k - o.pos.y
          if (y > -0.1 && y < tall) return true
        }
        return false
      },
      end: (p, d, c) => this.spark(p.x - d.x * 0.1, p.y - d.y * 0.1, p.z - d.z * 0.1, 0, c.getHex()),
    })
  }
  setLook(id: string, d: Dress) {
    this.looks.set(id, d)
    const o = this.bodies.get(id) ?? (this.mine?.id === id ? this.mine : undefined)
    if (o?.avatar) o.avatar.set(d.look, d.tool)
  }
  private dress(v: ActorView): { look: Look; tool: Tool | null } {
    if (v.k === 'player') {
      const d = this.looks.get(v.i)
      if (d) return { look: d.look, tool: v.w ?? d.tool }
    }
    const n = npcLook(v.k, v.n, v.s)
    return { look: n.look, tool: v.w }
  }
  private strip(o: Body) {
    o.avatar?.root.removeFromParent()
    o.avatar?.dispose()
    o.beast?.root.removeFromParent()
    o.beast?.dispose()
    o.avatar = o.beast = undefined
  }
  private remove(o: Body) {
    this.strip(o)
    for (const s of [o.tag, o.talk?.s])
      if (s) (s.removeFromParent(), s.material.map?.dispose(), s.material.dispose())
  }
  fresh(v: ActorView, now: number): Body {
    return {
      id: v.i,
      v,
      at: now,
      pos: new T.Vector3(v.x, v.y, v.z),
      vel: new T.Vector3(),
      yaw: v.a,
      lite: false,
      tagged: '',
      kick: 0,
      hurt: 0,
      beam: 0,
      actAt: now - v.t,
      step: 0,
    }
  }
  sync(view: View, now: number) {
    const seen = new Set<string>()
    for (const v of view.a) {
      seen.add(v.i)
      const o = this.bodies.get(v.i)
      if (!o || o.v.k !== v.k) {
        if (o) this.remove(o)
        this.bodies.set(v.i, this.fresh(v, now))
        continue
      }
      if (o.v === v) continue
      const dt = Math.max(0.03, now - o.at)
      a.set((v.x - o.v.x) / dt, (v.y - o.v.y) / dt, (v.z - o.v.z) / dt)
      if (a.lengthSq() > 3600) a.set(0, 0, 0)
      o.vel.lerp(a, 0.6)
      if (v.h < o.v.h - 0.005) o.hurt = 1
      if (v.c !== o.v.c || v.t < o.v.t) o.actAt = now - v.t
      if (v.w !== o.v.w && o.avatar) this.strip(o)
      o.v = v
      o.at = now
    }
    for (const [id, o] of this.bodies) if (!seen.has(id)) (this.remove(o), this.bodies.delete(id))
    const cars = new Set<string>()
    for (const v of view.c) {
      cars.add(v.i)
      const c = this.wheels.get(v.i)
      if (!c)
        this.wheels.set(v.i, { id: v.i, v, at: now, pos: new T.Vector3(v.x, v.y, v.z), yaw: v.a, smoke: 0 })
      else if (c.v !== v) ((c.v = v), (c.at = now))
    }
    for (const [id, c] of this.wheels)
      if (!cars.has(id)) {
        if (c.v.h < 0.2) this.boom(c.pos.x, c.pos.y, c.pos.z, 5)
        c.model?.dispose()
        this.wheels.delete(id)
      }
    const orbs = view.orb ?? []
    while (this.domes.length < orbs.length) {
      const m = new T.Mesh(new T.SphereGeometry(1, 40, 20, 0, 6.2832, 0, 1.75), domeMaterial())
      m.renderOrder = 30
      this.root.add(m)
      this.domes.push(m)
    }
    this.domes.forEach((m, i) => {
      const o = orbs[i]
      m.visible = !!o
      if (!o) return void m.scale.setScalar(0.1)
      m.position.set(o.x, o.y, o.z)
      m.scale.setScalar(m.scale.x + (o.r - m.scale.x) * 0.35)
    })
  }
  spark(x: number, y: number, z: number, kind: number, color = 0xffc070) {
    const { fx } = this.w
    fx.burst('flash', x, y, z, {
      size: kind === 3 ? 1.2 : 0.7,
      life: 0.09,
      color: kind === 3 ? 0x8fd0ff : 0xffc890,
    })
    if (kind === 1)
      return fx.burst('sparks', x, y, z, { n: 6, size: 0.035, speed: 3, color: [0xff9a6a, 0xffd0a0] })
    fx.burst('sparks', x, y, z, {
      n: kind === 2 ? 14 : 8,
      size: 0.04,
      speed: 5,
      color: kind === 3 ? [0xaee0ff, 0xffffff] : [color, 0xffe0a0],
      hdr: 2,
    })
    if (!kind) fx.burst('smoke', x, y, z, { n: 2, size: 0.16, life: 0.7, speed: 0.5, alpha: 0.4 })
  }
  boom(x: number, y: number, z: number, r: number) {
    const { w } = this
    w.fx.burst('flash', x, y + 0.5, z, { size: r * 2.4, hdr: 8, life: 0.2 })
    w.fx.burst('fire', x, y + 0.3, z, {
      n: 22,
      size: r * 0.42,
      grow: 1.6,
      speed: r * 1.6,
      spread: 0.9,
      life: 0.7,
      area: r * 0.3,
    })
    w.fx.burst('smoke', x, y + 0.5, z, {
      n: 14,
      size: r * 0.5,
      speed: r * 0.8,
      life: 2.4,
      spread: 0.8,
      area: r * 0.3,
    })
    w.fx.burst('sparks', x, y + 0.5, z, { n: 34, size: 0.07, speed: r * 3.4, floor: y })
    w.fx.burst('shock', x, y + 0.3, z, { size: r * 0.5, grow: 5, life: 0.35 })
    w.sfx('explosion', { x, y, z }, { range: 260, gain: 1.1 })
    w.shake(Math.min(0.7, (r * 2.2) / (1 + w.camera.position.distanceTo(a.set(x, y, z)))))
  }
  private find(id: string) {
    return this.bodies.get(id) ?? (this.mine?.id === id ? this.mine : undefined)
  }
  hand(o: Body, out: T.Vector3) {
    if (o.avatar) return o.avatar.hand(-1, out)
    return out.copy(o.pos).setY(o.pos.y + 1.3)
  }
  fx(l: Fx) {
    const { w } = this,
      { fx } = w
    switch (l[0]) {
      case 'b': {
        const [, x, y, z, dx, dy, dz, speed, left, color, by] = l,
          o = this.find(by)
        a.set(x, y, z)
        if (o?.avatar && !o.v.car && o.avatar.muzzle(b).distanceTo(a) < 2.5) a.copy(b)
        // The barrel and the eye differ, so bend the shot back onto its true line.
        b.set(x + dx * left - a.x, y + dy * left - a.y, z + dz * left - a.z)
        this.bolts.add(
          a.x,
          a.y,
          a.z,
          b.x,
          b.y,
          b.z,
          speed,
          left,
          color,
          by,
          speed > 200 ? 0.09 : 0.065,
          speed > 200 ? 5 : 1.7,
        )
        if (o) o.kick = 1
        fx.burst('flash', a.x, a.y, a.z, { size: 0.55, color, life: 0.06, hdr: 4 })
        w.sfx(speed > 200 ? 'rifle' : 'laser', a, {
          range: 190,
          gain: by === this.me ? 0.5 : 0.75,
          rate: speed > 200 ? 1.2 : speed < 100 ? 0.75 : 1.05,
        })
        return
      }
      case 'h':
        this.spark(l[1], l[2], l[3], l[4])
        return w.sfx('hit', { x: l[1], y: l[2], z: l[3] }, { range: 50, gain: 0.4 })
      case 'x':
        return this.boom(l[1], l[2], l[3], l[4])
      case 'd':
        fx.burst('flash', l[1], l[2], l[3], { size: 1.5, color: 0xffffff, life: 0.1, hdr: 7 })
        fx.burst('sparks', l[1], l[2], l[3], { n: 20, size: 0.04, speed: 6, color: [0xffffff, 0xffe9b0] })
        return w.sfx('clank', { x: l[1], y: l[2], z: l[3] }, { range: 70, rate: 1.7, gain: 0.9 })
      case 'g': {
        const o = new T.Mesh(w.shapes.orb, w.mat(0x2b3036, 'orb', { metal: 0.7, rough: 0.3 }))
        o.scale.setScalar(0.17)
        o.position.set(l[1], l[2], l[3])
        o.castShadow = true
        this.root.add(o)
        this.nades.push({ o, v: new T.Vector3(l[4], l[5], l[6]), left: 2.4 })
        return
      }
      case 'r': {
        const to = this.find(l[4])
        a.set(l[1], l[2], l[3])
        b.copy(to?.pos ?? a.clone().add(new T.Vector3(0, 0, -30)))
        b.y += 1
        const far = a.distanceTo(b)
        this.bolts.add(a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z, 46, far, 0xffa04a, '', 0.16, 1.4)
        return w.sfx('dash', a, { range: 120, rate: 0.8 })
      }
      case 's':
        return this.say(l[1], l[2])
      case 't': {
        const o = this.find(l[1])
        if (o) ((o.beam = 1), this.column(o.pos))
        return
      }
      case 'p':
        return this.power(l)
    }
  }
  say(id: string, text: string) {
    const o = this.find(id)
    if (!o) return
    if (o.talk) (o.talk.s.removeFromParent(), o.talk.s.material.map?.dispose(), o.talk.s.material.dispose())
    const s = label(text, {
      size: 0.24,
      plate: '#0b131ce0',
      stroke: '',
      color: '#f2f7fb',
      font: "600 44px 'Outfit Variable','Nunito Sans Variable',sans-serif",
    })
    this.root.add(s)
    o.talk = { s, left: 2 + text.length * 0.06 }
  }
  // Column of light for people who beam in or out.
  column(at: T.Vector3) {
    const m = new T.Mesh(
      new T.CylinderGeometry(0.75, 0.75, 1, 28, 1, true).translate(0, 0.5, 0),
      new T.ShaderMaterial({
        uniforms: { k: { value: 0 }, time: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        vertexShader:
          'varying vec2 u; varying vec3 n, e; void main(){ u = uv; vec4 v = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -v.xyz; gl_Position = projectionMatrix * v; }',
        fragmentShader: `varying vec2 u; varying vec3 n, e; uniform float k, time; void main(){ float s = .5 + .5 * sin(u.x * 75.4 + sin(u.y * 30. + time * 9.) * 2.); float f = abs(dot(normalize(n), normalize(e)));
          gl_FragColor = vec4(vec3(.5, 1.1, 1.8) * (s * .7 + .35) * f * k * (1. - u.y * .85), 1.); }`,
      }),
    )
    m.position.copy(at)
    m.scale.set(1, 60, 1)
    m.renderOrder = 42
    this.root.add(m)
    this.beams.push({ m, left: 1.4 })
    this.w.fx.burst('magic', at.x, at.y + 1, at.z, {
      n: 34,
      area: 0.7,
      color: [0x9fe6ff, 0xffffff],
      dir: [0, 1, 0],
      spread: 0.2,
      speed: 5,
    })
    this.w.sfx('portal', at, { range: 70, gain: 0.8 })
  }
  private zap(from: T.Vector3, to: T.Vector3, color: number, life = 0.09, wild = 0.35) {
    const n = 12,
      p = new Float32Array(n * 3),
      far = from.distanceTo(to)
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1),
        j = Math.sin(k * Math.PI) * wild * Math.min(1, far / 4)
      p[i * 3] = from.x + (to.x - from.x) * k + (Math.random() - 0.5) * 2 * j
      p[i * 3 + 1] = from.y + (to.y - from.y) * k + (Math.random() - 0.5) * 2 * j
      p[i * 3 + 2] = from.z + (to.z - from.z) * k + (Math.random() - 0.5) * 2 * j
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(p, 3))
    const line = new T.Line(
      g,
      new T.LineBasicMaterial({
        color: new T.Color(color).multiplyScalar(6),
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    )
    line.frustumCulled = false
    line.renderOrder = 41
    this.root.add(line)
    this.arcs.push({ line, left: life })
  }
  private power(l: Extract<Fx, ['p', ...unknown[]]>) {
    const [, id, p, x, y, z] = l,
      { w } = this,
      { fx } = w,
      o = this.find(id),
      from = new T.Vector3(),
      to = new T.Vector3(x, y, z)
    if (o) this.hand(o, from)
    else from.copy(to)
    const d = b.copy(to).sub(from).normalize(),
      dir: [number, number, number] = [d.x, d.y, d.z]
    switch (p) {
      case 'push':
        for (let i = 0; i < 3; i++)
          fx.burst('shock', from.x + d.x * i * 1.4, from.y + d.y * i, from.z + d.z * i * 1.4, {
            size: 0.7 + i * 0.5,
            grow: 5,
            life: 0.34 + i * 0.05,
            color: 0xbfe4ff,
            hdr: 1.2,
          })
        fx.burst('dust', from.x, from.y - 0.6, from.z, {
          n: 26,
          speed: 15,
          dir,
          spread: 0.3,
          life: 0.7,
          size: 0.6,
          drag: 2,
        })
        return w.sfx('blast', from, { range: 90, rate: 0.55, gain: 0.9 })
      case 'freeze':
        fx.burst('magic', x, y + 1, z, {
          n: 40,
          area: 0.9,
          speed: 0.8,
          color: [0x9fe0ff, 0xffffff],
          life: 1.6,
        })
        fx.burst('shock', x, y + 1, z, { size: 1.6, grow: 1.5, color: 0x7fc8ff, life: 0.5 })
        return w.sfx('glass', to, { range: 70, rate: 0.6 })
      case 'lightning':
        for (let i = 0; i < 4; i++)
          this.zap(
            from,
            a.set(x + (Math.random() - 0.5) * 0.7, y + 0.4 + Math.random(), z + (Math.random() - 0.5) * 0.7),
            i % 2 ? 0xb39aff : 0x8fb4ff,
            0.1,
            0.55,
          )
        fx.burst('flash', x, y + 1, z, { size: 1.1, color: 0x9a8cff, life: 0.1 })
        fx.burst('sparks', x, y + 1, z, { n: 8, color: [0xc9b8ff, 0xffffff], size: 0.035, speed: 5 })
        return w.sfx('relay', from, { range: 80, gain: 0.8, rate: 0.5 + Math.random() * 0.4 })
      case 'choke':
        fx.burst('dust', x, y + 0.1, z, { n: 3, speed: 1.4, size: 0.3 })
        fx.burst('magic', x, y + 1.5, z, {
          n: 3,
          area: 0.25,
          speed: 0.4,
          color: [0xff5a5a, 0x6a1a2a],
          size: 0.12,
        })
        return
      case 'stim':
      case 'nanites':
        fx.burst('magic', o?.pos.x ?? x, (o?.pos.y ?? y) + 1, o?.pos.z ?? z, {
          n: 30,
          area: 0.6,
          color: p === 'stim' ? [0x8dffb0, 0xffffff] : [0xffb08a, 0xff6a4a],
          dir: [0, 1, 0],
          spread: 0.3,
          speed: 2.4,
        })
        return w.sfx('powerup', from, { range: 50, gain: 0.7 })
      case 'overcharge':
        fx.burst('embers', o?.pos.x ?? x, (o?.pos.y ?? y) + 1, o?.pos.z ?? z, { n: 26, area: 0.5 })
        return w.sfx('power', from, { range: 50, rate: 1.5 })
      case 'scan':
      case 'emp': {
        const at = o?.pos ?? to
        for (let i = 0; i < 3; i++)
          fx.burst('shock', at.x, at.y + 0.6 + i * 0.4, at.z, {
            size: 1.6,
            grow: p === 'emp' ? 9 : 26,
            life: p === 'emp' ? 0.5 : 1,
            color: p === 'emp' ? 0x8fb8ff : 0x7fffd8,
          })
        if (p === 'emp')
          for (let i = 0; i < 9; i++)
            this.zap(
              a
                .copy(at)
                .setY(at.y + 1)
                .clone(),
              at
                .clone()
                .add(
                  new T.Vector3((Math.random() - 0.5) * 17, Math.random() * 2, (Math.random() - 0.5) * 17),
                ),
              0x8fb8ff,
              0.22,
              0.8,
            )
        return w.sfx(p === 'emp' ? 'powerdown' : 'sonar', at, { range: 120 })
      }
      case 'flame':
        fx.burst('fire', from.x, from.y, from.z, {
          n: 12,
          dir,
          spread: 0.13,
          speed: 13,
          life: 0.55,
          size: 0.3,
          grow: 4,
          gravity: -1,
          drag: 1.4,
        })
        fx.burst('smoke', from.x + d.x * 4, from.y + d.y * 4, from.z + d.z * 4, { n: 1, size: 0.6, life: 1 })
        return w.sfx('steam', from, { range: 60, gain: 0.5, rate: 0.6 })
      case 'whip':
        this.zap(from, to.setY(y + 1), 0xffc87a, 0.35, 0.12)
        return w.sfx('swipe', from, { range: 50 })
      case 'shield':
      case 'sentry':
      case 'decoy':
        fx.burst('magic', x, y + 0.6, z, {
          n: 24,
          area: 0.7,
          color: p === 'decoy' ? [0x7fffe0, 0xffffff] : [0x7fc8ff, 0xffffff],
        })
        return w.sfx('power', to, { range: 60, rate: 1.3 })
      default:
    }
  }
  poseOf(o: Body, t: number, over: Partial<Pose> = {}): Pose {
    const { v } = o
    return {
      ...idle,
      speed: v.v,
      dx: -Math.sin(v.m),
      dz: -Math.cos(v.m),
      air: !!(v.f & F.air),
      vy: o.vel.y,
      crouch: !!(v.f & F.crouch),
      pitch: v.p,
      drawn: !!(v.f & F.drawn),
      act: acts[v.c] as Act,
      actT: t - o.actAt,
      aim: !!(v.f & F.aim),
      kick: o.kick,
      sit: seats[v.e] ?? 'none',
      down: !!(v.f & F.down),
      held: helds[v.g] ?? 'none',
      jet: !!(v.f & F.jet),
      hurt: o.hurt,
      ...over,
    }
  }
  update(dt: number, t: number, eye: T.Vector3, skip?: string) {
    this.budget = 2
    for (const o of this.bodies.values()) this.animate(o, dt, t, eye)
    for (const c of this.wheels.values()) if (c.id !== skip) this.roll(c, dt, t, eye)
    this.bolts.update(dt)
    for (const m of this.domes) m.material.uniforms.time.value = t
    this.arcs = this.arcs.filter((l) => {
      l.line.visible = Math.random() > 0.2
      if ((l.left -= dt) > 0) return true
      l.line.removeFromParent()
      l.line.geometry.dispose()
      l.line.material.dispose()
      return false
    })
    this.beams = this.beams.filter((o) => {
      o.left -= dt
      const k = Math.sin(Math.max(0, o.left / 1.4) * Math.PI)
      o.m.material.uniforms.k.value = k * 1.6
      o.m.material.uniforms.time.value = t
      o.m.scale.x = o.m.scale.z = 0.5 + k * 0.6
      if (o.left > 0) return true
      o.m.removeFromParent()
      o.m.geometry.dispose()
      o.m.material.dispose()
      return false
    })
    this.nades = this.nades.filter((n) => {
      n.left -= dt
      n.v.y -= 16 * dt
      const p = n.o.position
      p.addScaledVector(n.v, dt)
      const floor = this.terrain?.floor(p.x, p.z, p.y + 0.5) ?? 0
      if (p.y < floor + 0.09) {
        p.y = floor + 0.09
        n.v.multiplyScalar(0.5)
        n.v.y = Math.abs(n.v.y)
      }
      if (Math.sin(t * 30) > 0.6)
        this.w.fx.burst('flash', p.x, p.y, p.z, { size: 0.3, color: 0xff5a3a, life: 0.05 })
      if (n.left > 0) return true
      n.o.removeFromParent()
      return false
    })
  }
  private animate(o: Body, dt: number, t: number, eye: T.Vector3) {
    const { v } = o,
      age = Math.min(0.18, t - o.at),
      k = 1 - Math.exp(-dt * 12)
    a.set(v.x + o.vel.x * age, v.y + (v.f & F.air ? o.vel.y * age : 0), v.z + o.vel.z * age)
    if (o.pos.distanceToSquared(a) > 144) o.pos.copy(a)
    else o.pos.lerp(a, k)
    o.yaw += gap(v.a, o.yaw) * k
    o.kick = Math.max(0, o.kick - dt * 7)
    o.hurt = Math.max(0, o.hurt - dt * 4)
    o.beam = Math.max(0, o.beam - dt * 0.9)
    const d = o.pos.distanceTo(eye),
      c = v.car ? this.wheels.get(v.car) : undefined
    if (human(v.k)) {
      const near = d < (o.lite ? 24 : 32)
      if ((!o.avatar || o.lite === near) && this.budget > 0) {
        this.budget--
        const old = o.avatar
        o.lite = !near
        const w = this.dress(v)
        o.avatar = new Avatar(w.look, w.tool, { lite: o.lite })
        this.root.add(o.avatar.root)
        old?.root.removeFromParent()
        old?.dispose()
      }
      const m = o.avatar
      if (m) {
        m.root.visible = d < 260
        m.root.position.copy(o.pos)
        m.root.rotation.set(0, o.yaw, 0)
        if (c?.model) this.seat(m.root, c, v)
        // Far crowds move at a lower rate.
        o.step += dt
        const rate = d < 30 ? 0 : d < 70 ? 1 / 30 : 1 / 12
        if (m.root.visible && o.step >= rate) {
          m.pose(this.poseOf(o, t), o.step, t)
          o.step = 0
        }
        const u = m.material.userData.u
        u.dissolve.value = o.beam > 0 ? (o.beam > 0.5 ? (1 - o.beam) * 2 : o.beam * 2) * 0.9 : 0
        u.flash.value = o.hurt
        if (v.f & F.stun && Math.random() < dt * 16)
          this.zap(
            a
              .copy(o.pos)
              .setY(o.pos.y + 0.3)
              .clone(),
            b
              .copy(o.pos)
              .setY(o.pos.y + 1.7)
              .clone(),
            0x8fb8ff,
            0.07,
            0.4,
          )
      }
    } else {
      if (!o.beast && this.budget > 0) {
        this.budget--
        o.beast = new Beast(v.k, v.n)
        this.root.add(o.beast.root)
      }
      if (o.beast) {
        o.beast.root.visible = d < (v.k === 'worm' ? 420 : 280)
        o.beast.root.position.copy(o.pos)
        o.beast.root.rotation.y = o.yaw
        if (o.beast.root.visible)
          o.beast.pose(
            {
              speed: v.v,
              attack: v.c ? Math.max(0, 1 - (t - o.actAt) * 1.6) : 0,
              down: !!(v.f & F.down),
              hurt: o.hurt,
              t,
            },
            dt,
          )
      }
    }
    this.tags(o, d, dt)
  }
  private seat(root: T.Object3D, c: Wheel, v: ActorView) {
    const n = c.v.d === v.i ? 0 : 1,
      s = c.model!.seats[Math.min(n, c.model!.seats.length - 1)]
    if (!s) return
    c.model!.root.updateWorldMatrix(true, false)
    root.position.copy(s).applyMatrix4(c.model!.root.matrixWorld)
    root.quaternion.copy(c.model!.root.quaternion)
    if (c.v.k === 'tank') root.visible = false
  }
  private tags(o: Body, d: number, dt: number) {
    const { v } = o,
      tall = (beasts[v.k]?.height ?? o.avatar?.height ?? 1.8) + 0.34,
      named = v.u && (v.k === 'player' || v.f & F.target || d < 9)
    const key = named ? v.u + v.s : ''
    if (key !== o.tagged) {
      o.tagged = key
      if (o.tag) (o.tag.removeFromParent(), o.tag.material.map?.dispose(), o.tag.material.dispose())
      o.tag = key ? label(v.u!, { size: 0.25, color: ink[v.s] }) : undefined
      if (o.tag) this.root.add(o.tag)
    }
    if (o.tag) {
      o.tag.visible = d < (v.k === 'player' ? 200 : 26) && !o.talk
      o.tag.position.set(o.pos.x, o.pos.y + tall, o.pos.z)
      const k = Math.max(0.4, d / 11)
      const base = (o.tag.userData.size ??= o.tag.scale.clone()) as T.Vector3
      o.tag.scale.set(base.x * k, base.y * k, 1)
    }
    if (o.talk) {
      o.talk.left -= dt
      const s = o.talk.s,
        k = Math.max(0.5, d / 9)
      const base = (s.userData.size ??= s.scale.clone()) as T.Vector3
      s.visible = d < 34
      s.position.set(o.pos.x, o.pos.y + tall + 0.12 * k, o.pos.z)
      s.scale.set(base.x * k, base.y * k, 1)
      s.material.opacity = Math.min(1, o.talk.left * 2)
      if (o.talk.left <= 0) {
        s.removeFromParent()
        s.material.map?.dispose()
        s.material.dispose()
        o.talk = undefined
      }
    }
  }
  roll(
    c: Wheel,
    dt: number,
    t: number,
    eye: T.Vector3,
    own?: { pos: T.Vector3; yaw: number; v: number; w: number; lean: number; boost: boolean },
  ) {
    const { v } = c
    if (own) {
      c.pos.copy(own.pos)
      c.yaw = own.yaw
    } else {
      const age = Math.min(0.25, t - c.at)
      a.set(v.x - Math.sin(v.a) * v.v * age, v.y, v.z - Math.cos(v.a) * v.v * age)
      if (c.pos.distanceToSquared(a) > 400) c.pos.copy(a)
      else c.pos.lerp(a, 1 - Math.exp(-dt * 11))
      c.yaw += gap(v.a + v.w * age, c.yaw) * (1 - Math.exp(-dt * 10))
    }
    const d = c.pos.distanceTo(eye)
    if (!c.model) {
      if (d > 240 || this.budget <= 0) return
      this.budget--
      c.model = new VehicleModel(v.k, v.n)
      this.root.add(c.model.root)
    }
    const m = c.model,
      speed = own?.v ?? v.v
    m.root.visible = d < 300
    if (!m.root.visible) return
    m.root.position.copy(c.pos)
    // Lie along the slope.
    const f = this.terrain
    let nose = 0,
      lean = own?.lean ?? v.w * 0.16
    if (f && d < 120) {
      const r = vehicles[v.k].radius,
        s = Math.sin(c.yaw),
        k = Math.cos(c.yaw),
        h = (x: number, z: number) => f.floor(c.pos.x + x, c.pos.z + z, c.pos.y + 1)
      nose = Math.atan2(h(-s * r, -k * r) - h(s * r, k * r), r * 2) * 0.8
      lean += Math.atan2(h(k * r, -s * r) - h(-k * r, s * r), r * 2) * 0.5
    }
    m.root.rotation.set(nose, c.yaw, lean, 'YXZ')
    m.update(
      {
        speed,
        turn: own?.w ?? v.w,
        boost: (own?.boost ?? speed > vehicles[v.k].speed * 1.1) ? 1 : 0,
        hurt: 1 - v.h,
      },
      dt,
      t,
    )
    const { fx } = this.w
    if (Math.abs(speed) > 9 && Math.random() < dt * 22)
      fx.burst(
        'dust',
        c.pos.x + Math.sin(c.yaw) * 1.6,
        c.pos.y - vehicles[v.k].hover * 0.8,
        c.pos.z + Math.cos(c.yaw) * 1.6,
        { n: 2, size: 0.8, speed: 2 },
      )
    if (v.h < 0.45 && (c.smoke -= dt) < 0) {
      c.smoke = 0.08
      fx.burst('smoke', c.pos.x, c.pos.y + 0.6, c.pos.z, { n: 1, size: 0.6 })
      if (v.h < 0.2) fx.burst('fire', c.pos.x, c.pos.y + 0.5, c.pos.z, { n: 2, size: 0.5 })
    }
  }
  clear() {
    for (const o of this.bodies.values()) this.remove(o)
    this.bodies.clear()
    for (const c of this.wheels.values()) c.model?.dispose()
    for (const c of this.wheels.values()) c.model?.root.removeFromParent()
    this.wheels.clear()
    for (const l of this.arcs) l.line.removeFromParent()
    for (const n of this.nades) n.o.removeFromParent()
    for (const o of this.beams) o.m.removeFromParent()
    for (const m of this.domes) m.visible = false
    this.arcs = []
    this.nades = []
    this.beams = []
    this.bolts.clear()
  }
}
