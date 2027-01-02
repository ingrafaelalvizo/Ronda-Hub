// Ships as the player sees them: motion between packets, shots, missiles, smoke, fire, torn parts and explosions.
import * as T from 'three'
import { Ribbon, type Emit, type Preset } from '../common/fx'
import type { Sfx } from '../common/audio'
import type { World } from '../common/stage'
import { hulls, type Fit, type HullId } from './data'
import { Bolts } from './bolts'
import { ShipModel } from './ship'
import { npcFit, gunOf } from './space'
import { S, type Fx, type ShipView } from './wire'

export type Craft = {
  id: string
  v: ShipView
  at: number // seconds when the last packet came
  pos: T.Vector3
  vel: T.Vector3
  q: T.Quaternion
  thr: number
  model?: ShipModel
  lite: boolean
  hit: number // shield flash
  lost: number
  puff: number
  trails: Ribbon[]
  seen: boolean
  leap: number // hyperspace stretch, counts down
  born: number
}
type Scrap = { o: T.Object3D; v: T.Vector3; spin: T.Vector3; left: number; puff: number }
type Rocket = { p: T.Vector3; d: T.Vector3; to: string; left: number; trail: Ribbon }
const shotColor = [0x6ec1ff, 0x8dff9a, 0xffb04a, 0xb98aff]
const sideShot = {
  republic: 0x59b0ff,
  separatist: 0xff3b2c,
  hunter: 0xffb43a,
  free: 0x7dffb0,
  pirate: 0xff7a2a,
}
const a = new T.Vector3(),
  b = new T.Vector3(),
  spot = new T.Vector3(),
  way = new T.Vector3(),
  q = new T.Quaternion()
export class Fleet {
  crafts = new Map<string, Craft>()
  fits = new Map<string, Fit>()
  root = new T.Group()
  bolts: Bolts
  mine?: string
  time = 0
  // Where the local pilot really is, ahead of the server.
  eye = new T.Vector3() // camera in sector coordinates
  private lens = new T.PerspectiveCamera()
  own?: { pos: T.Vector3; q: T.Quaternion; vel: T.Vector3; thr: number; boost: boolean }
  private scraps: Scrap[] = []
  private rockets = new Map<string, Rocket>()
  constructor(private w: World) {
    this.bolts = new Bolts(this.root, {
      hit: (p, d, by, go) => {
        for (const c of this.crafts.values()) {
          if (c.id === by) continue
          const r = hulls[c.v.k].radius * 0.62
          a.copy(c.pos).sub(p)
          const along = T.MathUtils.clamp(a.dot(d), 0, go)
          if (a.addScaledVector(d, -along).lengthSq() > r * r) continue
          b.copy(p).addScaledVector(d, along)
          const shield = c.v.e > 0.02
          if (b.distanceTo(this.eye) < 1500) {
            this.puff('flash', b.x, b.y, b.z, { size: shield ? 7 : 9, color: shield ? 0x7fc8ff : 0xffb060 })
            if (!shield)
              this.puff('sparks', b.x, b.y, b.z, { n: 9, size: 0.5, speed: 40, gravity: 0, life: 0.6 })
          }
          return true
        }
        return false
      },
    })
  }
  // The room stays still and space moves while the camera is inside a ship, so effects follow the sector.
  private puff(preset: Preset, x: number, y: number, z: number, o: Emit = {}) {
    const m = this.root.matrixWorld
    spot.set(x, y, z).applyMatrix4(m)
    if (o.dir) {
      way.set(...o.dir).transformDirection(m)
      o = { ...o, dir: [way.x, way.y, way.z] }
    }
    this.w.fx.burst(preset, spot.x, spot.y, spot.z, o)
  }
  private sfx(name: Sfx, at?: T.Vector3, o: { gain?: number; rate?: number; range?: number } = {}) {
    this.w.sfx(name, at ? spot.copy(at).applyMatrix4(this.root.matrixWorld) : undefined, o)
  }
  fitOf(v: ShipView): Fit {
    return this.fits.get(v.i) ?? npcFit(v.k, v.s, v.n, v.u)
  }
  fit(id: string) {
    return this.fits.get(id)
  }
  setFit(id: string, fit: Fit) {
    this.fits.set(id, fit)
    const c = this.crafts.get(id)
    if (!c?.model) return
    if (c.model.hull !== fit.hull) this.drop(c)
    else c.model.repaint(fit.paint)
  }
  private drop(c: Craft) {
    c.model?.dispose()
    c.model = undefined
    for (const t of c.trails) t.dispose()
    c.trails = []
  }
  sync(list: ShipView[], now: number, mine?: string) {
    this.mine = mine
    const seen = new Set<string>()
    for (const v of list) {
      seen.add(v.i)
      let c = this.crafts.get(v.i)
      if (c && c.v.k !== v.k) {
        this.drop(c)
        c = undefined
      }
      if (!c)
        this.crafts.set(
          v.i,
          (c = {
            id: v.i,
            v,
            at: now,
            pos: new T.Vector3(v.x, v.y, v.z),
            vel: new T.Vector3(...v.v),
            q: new T.Quaternion(...v.q),
            thr: v.t,
            lite: false,
            hit: 0,
            lost: v.l,
            puff: 0,
            trails: [],
            seen: true,
            leap: 0,
            born: now,
          }),
        )
      if (c.v !== v) {
        c.v = v
        c.at = now
        c.vel.set(...v.v)
        // Repaired parts come back without an event.
        c.lost &= v.l
      }
    }
    for (const [id, c] of this.crafts)
      if (!seen.has(id)) {
        this.drop(c)
        this.crafts.delete(id)
      }
  }
  private build(c: Craft, lite: boolean) {
    this.drop(c)
    c.lite = lite
    c.model = new ShipModel(c.v.k, this.fitOf(c.v).paint, { lite })
    c.model.root.position.copy(c.pos)
    c.model.root.quaternion.copy(c.q)
    this.root.add(c.model.root)
  }
  boom(p: T.Vector3, size: number) {
    const { x, y, z } = p
    this.puff('flash', x, y, z, { size: size * 5, life: 0.28, hdr: 9 })
    this.puff('fire', x, y, z, {
      n: 26,
      size: size * 1.1,
      grow: 2,
      life: 1.1,
      speed: size * 1.5,
      spread: 1,
      area: size * 0.5,
      gravity: 0,
      drag: 1.6,
    })
    this.puff('smoke', x, y, z, {
      n: 18,
      size: size * 1.2,
      grow: 2.6,
      life: 3,
      speed: size * 0.9,
      spread: 1,
      area: size * 0.6,
      gravity: 0,
      drag: 1,
      alpha: 0.5,
    })
    this.puff('sparks', x, y, z, {
      n: 46,
      size: size * 0.05,
      speed: size * 7,
      spread: 1,
      gravity: 0,
      life: 1.5,
      drag: 0.5,
    })
    this.puff('shock', x, y, z, { size: size * 1.4, grow: 9, life: 0.7, color: 0xffc890 })
    const d = p.distanceTo(this.eye)
    this.w.shake(T.MathUtils.clamp((size * 14) / (d + size * 6), 0, 0.8))
    this.sfx(size > 12 ? 'explosion' : 'blast', p, { range: 2600, gain: 1.2, rate: size > 30 ? 0.6 : 1 })
  }
  fx(l: Fx) {
    const { w } = this
    switch (l[0]) {
      case 'l': {
        const [, id, x, y, z, dx, dy, dz, speed, kind] = l,
          c = this.crafts.get(id)
        a.set(x, y, z)
        // My own shots leave the barrels on screen, not where the server saw them.
        if (c)
          a.add(
            b
              .copy(c.pos)
              .sub(b.set(c.v.x, c.v.y, c.v.z))
              .clampLength(0, 260),
          )
        if (c && id === this.mine && this.own) a.copy(this.nearestGun(c, a))
        const color = kind ? shotColor[kind] : sideShot[c?.v.s ?? 'free'],
          big = kind === 2 ? 1.7 : kind === 1 ? 0.7 : 1
        const scale = c && hulls[c.v.k].length > 300 ? 2.4 : 1
        this.bolts.add(a.x, a.y, a.z, dx, dy, dz, speed, 2300, color, id, 0.5 * big * scale, 17 * big * scale)
        this.sfx('laser', a, {
          range: 1300,
          gain: id === this.mine ? 0.5 : 0.7,
          rate: kind === 2 ? 0.55 : kind === 1 ? 1.5 : kind === 3 ? 0.75 : 1,
        })
        if (a.distanceTo(this.eye) < 500)
          this.puff('flash', a.x, a.y, a.z, { size: 2.4 * big, color, life: 0.07 })
        return
      }
      case 'm': {
        const c = this.crafts.get(l[2])
        if (!c) return
        const d = new T.Vector3(0, 0, -1).applyQuaternion(c.q)
        this.rockets.set(l[1], {
          p: c.pos.clone().addScaledVector(d, 8),
          d,
          to: l[3],
          left: 9,
          trail: new Ribbon(this.root, {
            color: 0xffc89a,
            width: 1.3,
            life: 1,
            add: true,
            hdr: 1.6,
            max: 70,
          }),
        })
        this.sfx('dash', c.pos, { range: 1500, gain: 1.2, rate: 0.7 })
        return
      }
      case 'i': {
        const c = this.crafts.get(l[1])
        if (!c) return
        if (l[2] === 0) c.hit = 1
        if (l[1] === this.mine) {
          w.shake(l[2] ? 0.34 : 0.16)
          this.sfx(l[2] ? 'clank' : 'hit', undefined, { gain: 0.5, rate: l[2] ? 0.7 : 0.6 })
        }
        return
      }
      case 'k': {
        const c = this.crafts.get(l[1])
        if (!c?.model) return
        const part = c.model.debris(l[2]),
          at = c.model.parts[l[2]]
        c.lost |= 1 << l[2]
        if (!at) return
        a.copy(at.at).applyQuaternion(c.q).add(c.pos)
        part.position.copy(a)
        part.quaternion.copy(c.q)
        const out = b.copy(at.at).applyQuaternion(c.q).normalize().multiplyScalar(14)
        this.toss(part, c.vel.clone().multiplyScalar(0.7).add(out), 9)
        this.boom(a, Math.min(16, hulls[c.v.k].radius * 0.4))
        if (l[1] === this.mine) this.sfx('crash')
        return
      }
      case 'e': {
        const c = this.crafts.get(l[1])
        if (!c) return
        const size = hulls[c.v.k].radius
        this.boom(c.pos, size * 0.9)
        if (c.model)
          for (let i = 0; i < c.model.parts.length; i++) {
            if (c.lost & (1 << i)) continue
            const part = c.model.debris(i)
            part.position.copy(c.model.parts[i].at).applyQuaternion(c.q).add(c.pos)
            part.quaternion.copy(c.q)
            this.toss(
              part,
              c.vel
                .clone()
                .multiplyScalar(0.5)
                .add(a.randomDirection().multiplyScalar(size * 2)),
              8,
            )
          }
        // Big hulls go up in a chain.
        if (size > 40)
          for (let i = 0; i < 7; i++)
            setTimeout(
              () =>
                this.boom(
                  c.pos
                    .clone()
                    .add(
                      new T.Vector3(
                        (Math.random() - 0.5) * size * 0.6,
                        (Math.random() - 0.5) * size * 0.4,
                        (Math.random() - 0.5) * size * 3,
                      ).applyQuaternion(c.q),
                    ),
                  size * 0.35,
                ),
              180 + i * 230,
            )
        return
      }
      case 'x':
        return this.boom(a.set(l[1], l[2], l[3]), l[4] * 0.5)
      case 'j': {
        const c = this.crafts.get(l[1])
        if (!c) return
        c.leap = 0.5
        this.puff('flash', c.pos.x, c.pos.y, c.pos.z, {
          size: hulls[c.v.k].radius * 5,
          color: 0x9fd4ff,
          life: 0.3,
        })
        this.sfx('whoosh', c.pos, { range: 2400, gain: 1.4, rate: l[2] ? 0.7 : 1.1 })
      }
    }
  }
  private nearestGun(c: Craft, from: T.Vector3) {
    const guns = c.model?.guns
    if (!guns?.length) return from
    let best = from.clone(),
      d = 1e9
    for (const g of guns) {
      const p = g.clone().applyQuaternion(c.q).add(c.pos),
        n = p.distanceToSquared(from)
      if (n < d) ((best = p), (d = n))
    }
    return best
  }
  private toss(o: T.Object3D, v: T.Vector3, left: number) {
    this.root.add(o)
    this.scraps.push({
      o,
      v,
      spin: new T.Vector3().randomDirection().multiplyScalar(1 + Math.random() * 2.4),
      left,
      puff: 0,
    })
  }
  update(dt: number, t: number, hideMine: boolean) {
    const { eye } = this
    this.lens.position.copy(eye)
    this.time = t
    for (const c of this.crafts.values()) {
      const { v } = c,
        h = hulls[v.k],
        mine = c.id === this.mine && !!this.own
      if (mine) {
        c.pos.copy(this.own!.pos)
        c.q.copy(this.own!.q)
        c.vel.copy(this.own!.vel)
        c.thr = this.own!.thr
      } else {
        const age = Math.min(0.4, t - c.at)
        a.set(v.x, v.y, v.z).addScaledVector(c.vel, age)
        c.pos.addScaledVector(c.vel, dt)
        if (c.pos.distanceToSquared(a) > 400 ** 2) c.pos.copy(a)
        else c.pos.lerp(a, 1 - Math.exp(-dt * 9))
        c.q.slerp(q.set(...v.q), 1 - Math.exp(-dt * 11))
        c.thr += (v.t - c.thr) * Math.min(1, dt * 6)
      }
      const d = c.pos.distanceTo(eye),
        // The simple model takes over when a ship is about a tenth of the screen wide.
        near = d < h.length * (c.lite ? 8 : 10) + 60,
        draw = d < 5200 + h.length * 14
      if (!draw) {
        if (c.model) this.drop(c)
        continue
      }
      if (!c.model || c.lite === near) this.build(c, !near)
      const m = c.model!,
        boost = mine ? (this.own!.boost ? 1 : 0) : v.f & S.boost ? 1 : 0
      m.shadow = d < 140 + h.length
      m.root.visible = !(c.id === this.mine && hideMine && h.deck === undefined)
      m.root.position.copy(c.pos)
      m.root.quaternion.copy(c.q)
      c.leap = Math.max(0, c.leap - dt)
      m.root.scale.set(1, 1, 1 + c.leap * 14)
      c.hit = Math.max(0, c.hit - dt * 2.6)
      const hurt = 1 - v.h,
        dead = !!(v.f & (S.disabled | S.dying))
      m.update(
        {
          thr: dead ? 0 : Math.max(0.06, c.thr),
          boost: dead ? 0 : boost,
          hurt,
          lost: c.lost,
          combat: !!(v.f & S.combat),
          landed: false,
          shieldHit: c.hit,
          turrets: v.r,
        },
        dt,
        t,
      )
      if (d < 1500) this.wounds(c, m, hurt, dead, dt, d)
      this.wake(c, m, boost, dead, d, t)
    }
    this.missiles(dt, t)
    this.bolts.update(dt)
    this.scraps = this.scraps.filter((s) => {
      s.left -= dt
      s.o.position.addScaledVector(s.v, dt)
      s.o.rotation.x += s.spin.x * dt
      s.o.rotation.y += s.spin.y * dt
      s.o.rotation.z += s.spin.z * dt
      if ((s.puff -= dt) < 0 && s.left > 3) {
        s.puff = 0.06
        const p = s.o.position
        this.puff('smoke', p.x, p.y, p.z, { n: 1, size: 2.4, life: 1.6, gravity: 0, alpha: 0.4 })
        if (Math.random() < 0.5) this.puff('fire', p.x, p.y, p.z, { n: 1, size: 1.6, gravity: 0 })
      }
      if (s.left < 1) s.o.scale.setScalar(Math.max(0.001, s.left))
      if (s.left > 0) return true
      s.o.removeFromParent()
      return false
    })
  }
  // Smoke first, then fire, then sparks from open wounds.
  private wounds(c: Craft, m: ShipModel, hurt: number, dead: boolean, dt: number, d: number) {
    const size = Math.min(14, hulls[c.v.k].radius * 0.28)
    if (hurt < 0.38 && !dead) return
    if ((c.puff -= dt) > 0) return
    c.puff = (dead ? 0.09 : 0.14 - hurt * 0.1) * (d > 500 ? 2 : 1)
    const parts = m.parts.filter((_, i) => c.lost & (1 << i)),
      from = parts.length
        ? parts[Math.floor(Math.random() * parts.length)].at
        : (m.engines[0] ?? a.set(0, 0, 0))
    b.copy(from).multiplyScalar(0.6).applyQuaternion(c.q).add(c.pos)
    const back = c.vel.length() > 40 ? c.vel.length() * 0.5 : 0,
      dir = c.vel.clone().normalize(),
      along: [number, number, number] = [dir.x, dir.y, dir.z]
    this.puff('smoke', b.x, b.y, b.z, {
      n: 1,
      size: size * 0.9,
      grow: 3,
      life: 1.7,
      speed: back,
      dir: along,
      spread: 0.06,
      gravity: 0,
      drag: 0.5,
      alpha: 0.5,
      color: hurt > 0.6 ? [0x1e1f22, 0x35363a] : [0x6d7278, 0x888d94],
    })
    if (hurt > 0.62 || dead)
      this.puff('fire', b.x, b.y, b.z, {
        n: 2,
        size: size * 0.7,
        life: 0.5,
        speed: back * 1.2,
        dir: along,
        spread: 0.1,
        gravity: 0,
        drag: 0.4,
      })
    if (Math.random() < (dead ? 0.3 : 0.12))
      this.puff('sparks', b.x, b.y, b.z, {
        n: 7,
        size: size * 0.06,
        speed: 18,
        gravity: 0,
        spread: 1,
        color: [0x9fd8ff, 0xffffff, 0xffe08a],
      })
  }
  private wake(c: Craft, m: ShipModel, boost: number, dead: boolean, d: number, t: number) {
    const on = d < 1100 && !c.lite && hulls[c.v.k].length < 100
    if (on && !c.trails.length) {
      const color = this.fitOf(c.v).paint.glow,
        list = m.engines.length > 3 ? [m.engines[0], m.engines[m.engines.length - 1]] : m.engines.slice(0, 2)
      c.trails = list.map(
        () =>
          new Ribbon(this.root, {
            color,
            width: Math.min(3, hulls[c.v.k].radius * 0.1),
            life: 0.55,
            add: true,
            hdr: 1.3,
            max: 40,
            alpha: 0.55,
          }),
      )
      c.trails.forEach((r, i) => (r.mesh.userData.at = list[i]))
    }
    if (!on && c.trails.length) {
      for (const r of c.trails) r.dispose()
      c.trails = []
    }
    const push = dead ? 0 : Math.max(0, c.thr - 0.5) * 0.9 + boost
    for (const r of c.trails) {
      a.copy(r.mesh.userData.at as T.Vector3)
        .applyQuaternion(c.q)
        .add(c.pos)
      r.push(a.x, a.y, a.z, t, push)
      r.update(t, this.lens)
    }
  }
  private missiles(dt: number, t: number) {
    for (const [id, r] of this.rockets) {
      const to = this.crafts.get(r.to)
      r.left -= dt
      if (to) r.d.lerp(a.copy(to.pos).sub(r.p).normalize(), Math.min(1, dt * 2.6)).normalize()
      r.p.addScaledVector(r.d, 420 * dt)
      r.trail.push(r.p.x, r.p.y, r.p.z, t)
      r.trail.update(t, this.lens)
      this.puff('flash', r.p.x, r.p.y, r.p.z, { size: 3, color: 0xffc27a, life: 0.06 })
      if (r.left < 0 || (to && r.p.distanceTo(to.pos) < hulls[to.v.k].radius * 0.7)) {
        r.trail.dispose()
        this.rockets.delete(id)
      }
    }
  }
  clear() {
    for (const c of this.crafts.values()) this.drop(c)
    this.crafts.clear()
    for (const r of this.rockets.values()) r.trail.dispose()
    this.rockets.clear()
    for (const s of this.scraps) s.o.removeFromParent()
    this.scraps = []
    this.bolts.clear()
  }
  // Keep ships out of sight while the crew is somewhere else.
  show(on: boolean) {
    this.root.visible = on
  }
}
export const shotSpeed = (f: Fit) => gunOf(['twin', 'rapid', 'heavy', 'ion'].indexOf(f.gun)).speed
export type { HullId }
