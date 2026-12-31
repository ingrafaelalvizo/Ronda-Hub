import * as T from 'three'
import { label, Ribbon } from '../common/fx'
import { clamp } from '../common/net'
import type { Root, World } from '../common/stage'
import type { Swimmer } from './lagoon'
import { diver, gull, shark, type Diver, type Gull, type Shark } from './models'
import { heave } from './water'

const up = new T.Vector3(0, 1, 0)
const ease = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-dt * k))
export type Mood = { t: number; rough: number; fear: number; me: boolean; still: boolean }
export class Actor {
  root: Root
  private d?: Diver
  private s?: Shark
  private g?: Gull
  private wake: Ribbon[] = []
  private tag?: T.Sprite
  private phase = Math.random() * 6
  private pitch = 0
  private bank = 0
  private lift = 0
  private mouth = 0
  private last = 0
  private drip = 0
  private flash = 0
  private hurt = 0
  constructor(
    private w: World,
    private p: Swimmer,
    name: string,
    readonly flying: boolean,
  ) {
    this.root = w.group(w.scene)
    if (flying) this.g = gull(w, this.root, p.paint)
    else if (p.shark) this.s = shark(w, this.root)
    else this.d = diver(w, this.root, p.paint)
    if (p.id !== w.id) {
      this.tag = label(name, { size: 0.72, color: p.shark ? '#ffb4a8' : '#ffffff' })
      this.tag.position.y = p.shark ? 3.4 : 3
      this.root.add(this.tag)
    }
    if (!flying)
      for (const k of p.shark ? [-1, 1] : [0])
        this.wake.push(
          new Ribbon(w.scene, {
            color: 0xeffffc,
            width: k ? 0.75 : 1.3,
            life: k ? 1.5 : 1.1,
            max: 46,
            normal: up,
            alpha: k ? 0.5 : 0.36,
          }),
        )
  }
  // Recoil when bitten or stunned.
  jolt(power = 1) {
    this.hurt = power
    this.flash = 0.5 * power
  }
  update(p: Swimmer, x: number, z: number, dir: number, dt: number, m: Mood) {
    this.p = p
    const { root, w } = this,
      speed = Math.hypot(p.vx, p.vz)
    root.visible = true
    const turn = Math.atan2(Math.sin(dir - this.last), Math.cos(dir - this.last)) / Math.max(dt, 0.004)
    this.last = dir
    this.bank = ease(this.bank, clamp(turn, -5, 5), 7, dt)
    this.hurt = Math.max(0, this.hurt - dt * 2.2)
    this.flash = Math.max(0, this.flash - dt * 3)
    root.position.set(x, 0, z)
    root.rotation.y = dir
    const sea = heave(x, z, m.t, m.rough)
    if (this.d) this.dive(this.d, p, speed, dt, m, sea)
    if (this.s) this.stalk(this.s, p, speed, dt, m)
    if (this.g) this.soar(this.g, speed, dt, m)
    const under = !!p.dive || p.leap > 0 || this.flying
    this.wake.forEach((r, i) => {
      const s = this.s ? (i ? 0.7 : -0.7) : 0,
        back = this.s ? 0.2 : -0.7
      if (!under && speed > 1.5 && !p.silent)
        r.push(
          x + Math.cos(dir) * s + Math.sin(dir) * back,
          0.13 + sea * 0.6,
          z - Math.sin(dir) * s + Math.cos(dir) * back,
          m.t,
          clamp(speed / 9, 0.3, 1.6),
        )
      else r.lift()
      r.update(m.t, w.camera)
    })
    this.drip -= dt
    if (!under && speed > 5 && this.drip < 0 && !p.silent) {
      this.drip = 0.42 / speed + 0.03
      const b = p.shark ? 1.3 : -1.9
      w.fx.burst('foam', x + Math.sin(dir) * b, 0.16, z + Math.cos(dir) * b, {
        n: p.sprint || p.tired ? 3 : 1,
        size: p.shark ? 0.6 : 0.42,
        alpha: 0.5,
      })
      if (p.sprint || (p.shark && p.tired))
        w.fx.burst('splash', x - Math.sin(dir) * 1.8, 0.1, z - Math.cos(dir) * 1.8, {
          n: 4,
          speed: 3.4,
          size: 0.12,
        })
    }
  }
  private dive(d: Diver, p: Swimmer, speed: number, dt: number, m: Mood, sea: number) {
    const { t } = m,
      go = clamp(speed / 6, 0, 1),
      rate = p.sprint ? 13 : p.silent ? 4.4 : 5 + speed * 0.55
    this.phase += dt * (m.still ? 0 : rate)
    const k = this.phase,
      s = Math.sin(k),
      work = p.working >= 0,
      raft = p.raft > 0,
      down = p.bleed > 0
    // Upright when treading water, flat when swimming, on the back when hurt.
    const lean = down ? -1.62 : raft ? -0.95 : work ? -1.02 : -0.98 * (1 - go)
    this.pitch = ease(this.pitch, lean, down ? 5 : 8, dt)
    this.lift = ease(
      this.lift,
      raft ? 0.46 : down ? -0.55 : p.silent && go > 0.3 ? -0.62 : work ? -0.35 : go > 0.4 ? -0.02 : -0.5,
      7,
      dt,
    )
    d.body.rotation.set(
      this.pitch,
      0,
      -this.bank * 0.09 + (go > 0.3 && !p.silent ? s * 0.2 : Math.sin(t * 1.4 + p.paint) * 0.05),
      'YXZ',
    )
    d.root.position.y =
      sea + this.lift + Math.sin(t * 2.1 + p.paint) * 0.05 + Math.sin(this.hurt * 9) * this.hurt * 0.4
    d.head.rotation.set(
      -this.pitch * 0.92 - (go > 0.4 ? 0.42 : 0),
      go > 0.4 && !p.silent ? s * 0.32 : Math.sin(t * 0.9 + p.paint) * 0.4,
      0,
    )
    if (down) d.head.rotation.set(1.1, Math.sin(t * 3) * 0.5, 0)
    // Blink, and go wide-eyed when the shark is near.
    const blink = (t * 0.31 + p.paint * 0.37) % 1 < 0.035 ? 0.1 : 1
    d.eyes.scale.set(1 + m.fear * 0.25, down ? 0.35 : blink * (1 + m.fear * 0.45), 1)
    d.arms.forEach(([a, b], i) => {
      const side = i ? 1 : -1,
        q = k + (i ? Math.PI : 0)
      if (down) {
        a.rotation.set(-0.5 + Math.sin(t * 9 + i * 2) * 0.55, side * 1.3, 0)
        b.rotation.set(-0.7 + Math.sin(t * 9 + i) * 0.4, 0, 0)
      } else if (raft) {
        a.rotation.set(1.5 + Math.sin(q) * 0.7, side * (0.7 + Math.cos(q) * 0.35), 0)
        b.rotation.set(-0.5, 0, 0)
      } else if (work) {
        const hit = Math.max(0, Math.sin(t * 11 + i * 1.7))
        a.rotation.set(1.05 - hit * 0.55, side * 0.12 - side * 0.2, 0)
        b.rotation.set(-0.65 - hit * 0.75, -side * 0.25, 0)
      } else if (p.part >= 0) {
        a.rotation.set(0.35 - this.pitch * 0.8, side * 0.3, 0)
        b.rotation.set(-0.2, -side * 0.7, 0)
      } else if (go > 0.35 && !p.silent) {
        // Front crawl: a full circle with a high elbow on recovery.
        const c = q % (Math.PI * 2)
        a.rotation.set(-c, side * 0.16, 0)
        b.rotation.set(c > Math.PI * 0.1 && c < Math.PI ? 0.9 * Math.sin(c) : 0.12, 0, 0)
      } else {
        // Breaststroke when quiet, sculling when idle.
        const c = p.silent ? 0.5 + 0.5 * Math.sin(k) : 0.62 + 0.25 * Math.sin(t * 2.6 + i)
        a.rotation.set(0.15 + (1 - go) * 0.75, side * (0.25 + c * 1.25), 0)
        b.rotation.set(0, -side * (1 - c) * 0.9, 0)
      }
    })
    d.legs.forEach(([a, b], i) => {
      const q = (p.silent ? k * 0.8 : k * 1.7) + (i ? Math.PI : 0),
        big = raft ? 0.05 : p.sprint ? 0.42 : 0.3
      a.rotation.set(
        raft ? -1.25 : Math.sin(q) * big * (0.45 + go * 0.55) + (down ? 0.2 : 0),
        (i ? 1 : -1) * (raft ? -0.3 : -0.05),
        0,
      )
      b.rotation.set(raft ? 1.2 : Math.sin(q - 1.1) * big * 0.9 - 0.12, 0, 0)
    })
    d.raft.visible = raft
    if (raft) {
      d.raft.position.y = -0.42
      d.raft.rotation.z = Math.sin(t * 3) * 0.05 - this.bank * 0.04
    }
    d.box.visible = p.part >= 0
    if (p.part >= 0) d.box.position.set(0, 0.55 - this.lift * 0.6, 1.55)
    // Blinking protection after a bite.
    d.body.visible = !(p.rescue > 0 && !down && !m.still && Math.sin(t * 26) > 0.55)
  }
  private stalk(s: Shark, p: Swimmer, speed: number, dt: number, m: Mood) {
    const fast = p.tired > 0,
      air = p.leap > 0
    this.phase += dt * (m.still ? 0 : p.stun ? 1.5 : 2.6 + speed * (fast ? 0.75 : 0.62))
    const biting = p.bite > 0 && !fast ? 1 - Math.abs(p.bite - 0.2) / 0.2 : 0
    this.mouth = ease(
      this.mouth,
      air ? 1 : fast ? 0.75 : biting > 0 ? 0.25 + biting : p.stun ? 0.5 : 0.1 + 0.05 * Math.sin(m.t * 1.5),
      22,
      dt,
    )
    s.jaw.rotation.x = this.mouth * 0.85
    s.bend.set(
      this.phase,
      p.stun ? 0.1 : fast || air ? 0.62 : 0.3 + clamp(speed / 10, 0, 1) * 0.24,
      clamp(-this.bank * 0.2, -0.8, 0.8),
      this.flash,
    )
    const f = clamp(1 - p.leap / 0.85, 0, 1)
    const y = air ? Math.sin(f * Math.PI) * 4.6 - 0.4 : p.dive ? -2.5 : p.stun ? -0.2 : fast ? -0.35 : -0.55
    this.lift = air ? y : ease(this.lift, y, p.dive ? 4 : 6, dt)
    this.pitch = ease(
      this.pitch,
      air ? -0.95 * Math.cos(f * Math.PI) : p.dive > 2.7 ? 0.55 : biting > 0 ? -0.2 : 0,
      air ? 24 : 9,
      dt,
    )
    s.tilt.position.set(0, this.lift + Math.sin(m.t * 1.3) * 0.05, biting > 0 ? biting * 0.7 : 0)
    s.tilt.rotation.set(
      this.pitch,
      Math.sin(this.phase) * 0.06,
      (p.stun ? 2.5 + Math.sin(m.t * 5) * 0.25 : 0) -
        this.bank * 0.1 +
        Math.sin(this.hurt * 12) * this.hurt * 0.3,
      'YXZ',
    )
    s.fins.forEach((g, i) => {
      const side = i ? 1 : -1
      g.rotation.set(
        0.12,
        side * 0.1,
        side * (-0.28 + Math.sin(this.phase * 0.5) * 0.07 - this.bank * side * 0.09 + (air ? 0.5 : 0)),
      )
    })
    if (p.stun && Math.random() < dt * 9)
      this.w.fx.burst(
        'magic',
        s.root.position.x + (Math.random() - 0.5) * 3,
        1.2,
        s.root.position.z + (Math.random() - 0.5) * 3,
        { n: 1, color: [0xffe66b, 0xffffff], size: 0.5, speed: 1.4 },
      )
  }
  private soar(g: Gull, speed: number, dt: number, m: Mood) {
    this.phase += dt * (m.still ? 0 : speed > 9 ? 7 : 10)
    const flap = Math.sin(this.phase),
      glide = speed > 14 ? 0.45 : 1
    g.root.position.y = ease(g.root.position.y || 4, 4.3 + Math.sin(m.t * 1.7) * 0.25, 5, dt)
    g.root.position.y += flap * 0.03
    g.body.rotation.set(clamp(speed / 60, 0, 0.3), 0, -this.bank * 0.16, 'YXZ')
    g.head.rotation.set(0.3, Math.sin(m.t * 1.1) * 0.5, 0)
    g.wings.forEach(([a, b], i) => {
      const s = i ? 1 : -1
      a.rotation.z = s * (0.14 + flap * 0.62 * glide)
      b.rotation.z = s * (Math.sin(this.phase - 0.9) * 0.6 * glide - 0.15)
    })
  }
  hide() {
    this.root.visible = false
    for (const r of this.wake) {
      r.lift()
      r.mesh.visible = false
    }
  }
  dispose() {
    this.root.removeFromParent()
    this.root.traverse((o) => {
      if (o instanceof T.Mesh && !Object.values(this.w.shapes).includes(o.geometry)) o.geometry.dispose()
      if (o instanceof T.Sprite) {
        o.material.map?.dispose()
        o.material.dispose()
      }
    })
    this.wake.forEach((r) => r.dispose())
  }
}
