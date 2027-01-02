// Draws the room from server snapshots. Your own hand and whatever it holds follow the mouse at once.
import * as T from 'three'
import type { Builder, Root, World } from '../common/stage'
import type { Sfx } from '../common/audio'
import { clamp, gap, inks } from '../common/net'
import { label } from '../common/fx'
import { faces, kinds, lines, room, tools, type Kind, type Topic } from './data'
import { links } from './doll'
import { Noodle, Norbert, type Mark } from './norbert'
import { Sign, open, scenes } from './rooms'
import { balloons, bee, cursor, modelOf, toy } from './toys'
import { Voice } from './voice'
import type { View } from './sim'

// What the scene and the interface share without a React render per frame.
export class Link {
  world?: World
  voice?: Voice
  tool = 'hand'
  bubble: HTMLDivElement | null = null
  numbers: HTMLDivElement | null = null
  event = (_: any) => {}
  private next = 0
  // Coin and damage numbers float up from the hit.
  number(text: string, x: number, y: number, tone = '', big = 1) {
    const host = this.numbers,
      w = this.world
    if (!host || !w) return
    const p = new T.Vector3(x, y, 0.6).project(w.camera),
      el = host.children[this.next++ % host.children.length] as HTMLElement
    el.textContent = text
    el.className = tone
    el.style.left = ((p.x + 1) / 2) * 100 + '%'
    el.style.top = ((1 - p.y) / 2) * 100 + '%'
    el.style.fontSize = clamp(17 * big, 15, 46) + 'px'
    el.style.animation = 'none'
    void el.offsetWidth
    el.style.animation = ''
  }
}
type HandArt = {
  g: Root
  tool: Root
  gun: Root
  made: string
  recoil: number
  last: number
  water?: Noodle
  bolt?: Noodle
}
type Anim = { t: number; life: number; run: (k: number, dt: number) => void; end?: () => void }
const nameOf = (i: number) => kinds[i]
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const hdr = (r: number, g: number, b: number) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) })

export const builder =
  (link: Link): Builder =>
  (w) => {
    link.world = w
    const { fx, audio } = w,
      voice = (link.voice = new Voice(w))
    w.camera.fov = 27
    w.camera.near = 1
    w.camera.far = 120
    w.shadowRadius = 11.5
    w.focus = V(0, 4.1, 0)
    w.shiftScale = 2.4
    w.look.aoRadius = 0.7
    w.look.vignette = 0.3
    w.look.threshold = 1.15
    const he = new Norbert(w),
      sign = new Sign(w)

    // Rooms.
    const built = new Map<string, { g: Root; run?: (dt: number, t: number) => void }>()
    let here = ''
    const enter = (id: string) => {
      if (here && !w.props.reducedMotion)
        animate(
          0.45,
          (k) => (w.look.fade = 1 - k),
          () => (w.look.fade = 0),
        )
      here = id
      const s = scenes[id]
      for (const [k, v] of built) v.g.visible = k === id
      if (!built.has(id)) {
        const g = w.group(w.scene)
        built.set(id, { g, run: open(id, w, g) || undefined })
      }
      w.sky(s.sky, 400, 120)
      w.light.color.setHex(s.light)
      w.light.intensity = s.power
      w.hemi.color.setHex(s.hemi[0])
      w.hemi.groundColor.setHex(s.hemi[1])
      w.hemi.intensity = s.hemi[2]
      w.look.exposure = s.exposure
      w.relight(...s.sun)
      audio.music(s.mood, 0.62)
    }

    // Snapshots.
    const snaps: View[] = []
    let offset = Infinity,
      now = 0
    const take = (v: View) => {
      if (snaps.at(-1) === v) return
      if (snaps.length && v.t < snaps.at(-1)!.t - 0.5) {
        snaps.length = 0
        offset = Infinity
      }
      snaps.push(v)
      offset = Math.min(offset, now - v.t)
      if (snaps.length > 14) snaps.shift()
    }
    const mine = { x: 0, y: 5, down: false, sent: 0, shift: V(), grab: -1, last: 0 }
    const art = new Map<string, HandArt>(),
      models = new Map<number, { kind: Kind; g: Root; key: string; rope?: T.Mesh; born: number }>(),
      spare = new Map<string, Root[]>(),
      anims: Anim[] = []
    const animate = (life: number, run: Anim['run'], end?: () => void) => anims.push({ t: 0, life, run, end })
    const string = new T.CylinderGeometry(0.018, 0.018, 1, 5),
      stringMat = new T.MeshStandardMaterial({ color: 0xfff6e6, roughness: 1 })
    const between = (m: T.Mesh, a: T.Vector3, b: T.Vector3) => {
      m.position.copy(a).lerp(b, 0.5)
      m.scale.y = a.distanceTo(b)
      m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())
    }
    // Stars around a dizzy head.
    const stars = [0, 1, 2, 3].map(() => w.mesh(w.scene, new T.OctahedronGeometry(0.13), hdr(3, 2.2, 0.5)))
    stars.forEach((s) => (s.castShadow = false))
    const bubbleAt = V()
    let quiet = 0,
      best = 0,
      shockwave = 0,
      bass = 0,
      spark = 0
    let view: View = w.s

    // Input.
    w.onKey = (k) => {
      if (k === 'Mouse2') return w.send({ type: 'side' })
      if (k === 'Mouse0') {
        mine.down = true
        hand()
      }
    }
    w.onUp = (k) => {
      if (k === 'Mouse0') {
        mine.down = false
        hand()
      }
    }
    const aim = () => {
      const ray = new T.Raycaster()
      ray.setFromCamera(new T.Vector2(w.mx, w.my), w.camera)
      const p = ray.ray.intersectPlane(new T.Plane(V(0, 0, 1), 0), V())
      if (!p) return
      mine.x = clamp(p.x, -room.w, room.w)
      mine.y = clamp(p.y, 0, room.h)
    }
    const hand = () => {
      if (w.props.spectating || (!w.mx && !w.my)) return
      aim()
      mine.sent = now
      w.send({
        type: 'hand',
        x: Math.round(mine.x * 100) / 100,
        z: Math.round(mine.y * 100) / 100,
        n: mine.down && !w.props.paused ? 1 : 0,
      })
    }

    // Events.
    const local = (part: number, x: number, y: number) => {
      const d = view.d,
        a = -(d[part * 3 + 2] ?? 0),
        dx = (x - d[part * 3]) / view.s,
        dy = (y - d[part * 3 + 1]) / view.s
      return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)] as const
    }
    const mark = (part: number, kind: Mark, x: number, y: number) => he.mark(part, kind, ...local(part, x, y))
    const at = (e: { x: number; y: number }) => ({ x: e.x, y: e.y, z: 0 })
    const fluff = (x: number, y: number, n: number) =>
      fx.emit(x, y, 0.5, {
        sprite: 'smoke',
        n,
        color: [0xffffff, 0xfff3e0],
        size: 0.2,
        grow: 1.5,
        life: 1.1,
        speed: 4,
        spread: 0.9,
        dir: [0, 1, 0.4],
        gravity: 3,
        drag: 2.4,
        alpha: 0.95,
      })
    const pow = (x: number, y: number, k: number) => {
      fx.emit(x, y, 0.8, {
        sprite: 'star',
        n: 1,
        color: 0xfff2b0,
        size: 0.9 * k,
        grow: 1.6,
        life: 0.16,
        speed: 0,
        add: 1,
        hdr: 2.2,
        spin: 2,
      })
      fx.emit(x, y, 0.8, {
        sprite: 'spark',
        n: Math.round(5 * k),
        color: [0xffffff, 0xffe08a],
        size: 0.07,
        life: 0.3,
        speed: 9 * k,
        spread: 1,
        drag: 3,
        add: 1,
        stretch: 0.04,
        hdr: 2.5,
      })
    }
    const blast = (x: number, y: number, r: number, kind: string) => {
      const big = kind === 'nuke',
        k = r / 4
      fx.emit(x, y, 0.5, {
        sprite: 'glow',
        n: 1,
        color: 0xfff0c0,
        size: r * 1.5,
        grow: 0.3,
        life: big ? 0.5 : 0.18,
        speed: 0,
        add: 1,
        hdr: big ? 5 : 3,
      })
      fx.emit(x, y, 0.4, {
        sprite: 'ring',
        n: 1,
        color: 0xffe9b8,
        size: r * 0.5,
        grow: 4.4,
        life: 0.34,
        speed: 0,
        add: 0.8,
        alpha: 0.9,
        hdr: 1.6,
      })
      fx.emit(x, y, 0.5, {
        sprite: 'flame',
        n: Math.round(20 * k),
        color: [0xffd21f, 0xff8a00, 0xff5a00],
        to: 0xb02a00,
        size: 1.25 * k,
        grow: 1.5,
        speed: 8 * k,
        spread: 1,
        drag: 4,
        life: 0.55,
        area: 0.4 * k,
        add: 0,
        alpha: 1,
        hdr: 1.7,
        spin: 2,
      })
      fx.burst('smoke', x, y, 0, {
        n: Math.round(12 * k),
        size: 1.1 * k,
        speed: 4.4 * k,
        spread: 1,
        life: 1.7,
      })
      fx.burst('sparks', x, y, 0.5, { n: Math.round(34 * k), speed: 15 * k, spread: 1, life: 0.8 })
      w.sfx(
        'explosion',
        { x, y, z: 0 },
        { gain: big ? 1.5 : 0.75 + k * 0.15, rate: big ? 0.55 : kind === 'sticky' ? 1.35 : 1, range: 90 },
      )
      w.shake(big ? 1 : 0.42 + k * 0.1)
      shockwave = Math.max(shockwave, big ? 1 : 0.35)
      if (big && !w.props.reducedMotion)
        animate(1.2, (q) => (w.look.exposure = scenes[here].exposure + (1 - q) ** 2 * 7))
    }
    const react = (e: any) => {
      const p = at(e)
      switch (e.type) {
        case 'hit': {
          const d = e.d as number,
            steady = ['fire', 'hose', 'zap', 'freeze', 'fan', 'bees', 'hole', 'shake'].includes(e.kind)
          quiet = 0
          if (e.c)
            link.number('+' + e.c, e.x, e.y + 0.5, e.by === w.id ? 'mine' : '', 0.85 + Math.min(1.6, d / 45))
          if (steady) {
            if (Math.random() < 0.4)
              he.talk = Math.max(he.talk, e.kind === 'fire' ? voice.scream() : voice.yelp(0.4))
            return
          }
          const k = clamp(d / 40, 0.25, 2)
          pow(e.x, e.y, 0.6 + k)
          if (d > 7) fluff(e.x, e.y, Math.min(16, Math.round(d / 6)))
          if (d > 11 && e.part !== undefined) mark(e.part, Math.random() < 0.5 ? 'bruise' : 'patch', e.x, e.y)
          if (d > 2) he.talk = Math.max(he.talk, voice.yelp(clamp(d / 50, 0.1, 1)))
          if (d > 12) w.shake(0.08 + k * 0.12)
          const s = (sounds as Record<string, Sfx>)[e.kind] ?? 'bump'
          w.sfx(s, p, { gain: 0.35 + k * 0.35, rate: 1.1 - k * 0.12 })
          if (d > 25) w.sfx('shopRubber', p, { gain: 0.8 })
          return
        }
        case 'coin':
          link.number(
            '+' + e.c,
            e.x,
            e.y + 0.4,
            e.kind === 'care' || e.kind === 'tickle' ? 'love' : 'mine',
            e.c > 40 ? 2 : 1,
          )
          audio.play(e.c > 20 ? 'cash' : 'coin', { gain: 0.35 })
          if (e.kind === 'tickle') he.talk = Math.max(he.talk, voice.giggle())
          if (e.kind === 'care')
            fx.emit(e.x, e.y, 0.9, {
              sprite: 'star',
              n: 8,
              color: [0xff8fc0, 0xffffff],
              size: 0.22,
              grow: 0.2,
              life: 0.9,
              speed: 2.2,
              spread: 0.8,
              dir: [0, 1, 0],
              gravity: -1,
              drag: 2,
              add: 0.8,
              hdr: 1.6,
            })
          return
        case 'say': {
          const text = (lines[e.k as Topic] as string[])?.[e.i]
          if (!text || !link.bubble) return
          link.bubble.textContent = text
          link.bubble.dataset.on = '1'
          link.bubble.classList.remove('pop')
          void link.bubble.offsetWidth
          link.bubble.classList.add('pop')
          he.talk = Math.max(he.talk, e.k === 'sleep' ? voice.snore() : voice.say(text))
          speech = 1.5 + text.length * 0.045
          return
        }
        case 'boom':
          return blast(e.x, e.y, Math.min(e.r, 9), e.kind)
        case 'thud': {
          const v = e.v / 20
          if (e.k === 'bowling' || e.k === 'anvil')
            w.sfx(e.k === 'anvil' ? 'shopSteel' : 'thud', p, { gain: 0.5 + v * 0.6 })
          else if (e.k === 'tennis') w.sfx('tap', p, { gain: 0.3 })
          else if (e.k === 'doll')
            w.sfx(here === 'castle' ? 'pop' : 'shopRubber', p, { gain: 0.25 + v * 0.5 })
          else if (e.k === 'bricks') w.sfx('wood', p, { gain: 0.5, rate: 0.7 })
          else if (e.k === 'bomb' || e.k === 'hammer') w.sfx('bump', p, { gain: 0.5 })
          if (v > 0.45 && e.y < 0.8) fx.burst('dust', e.x, 0.1, 0.5, { n: Math.round(5 * v), size: 0.4 })
          if (v > 0.5) w.shake(Math.min(0.3, v * 0.12) * (e.k === 'anvil' ? 2 : 1))
          return
        }
        case 'splat': {
          const red = e.kind === 'tomato'
          w.sfx('splash', p, { gain: 0.5, rate: red ? 1.5 : 1.1 })
          fx.emit(e.x, e.y, 0.5, {
            sprite: 'drop',
            n: 22,
            color: red ? [0xe23a2b, 0xff6b4a, 0xffc24a] : [0xffffff, 0xfff3dc],
            size: 0.17,
            life: 0.7,
            speed: 7,
            spread: 0.9,
            dir: [0, 0.6, 1],
            gravity: 15,
            stretch: 0.02,
            alpha: 1,
          })
          if (e.part >= 0) mark(e.part, red ? 'splat' : 'cream', e.x, e.y)
          return
        }
        case 'staple':
          w.sfx('snap', p, { gain: 0.5, rate: 1.2 })
          fx.emit(e.x, e.y, 0.4, {
            sprite: 'spark',
            n: 4,
            color: 0xe9f0ff,
            size: 0.05,
            life: 0.2,
            speed: 6,
            add: 1,
            hdr: 2,
          })
          if (e.part >= 0 && Math.random() < 0.6) mark(e.part, 'staple', e.x, e.y)
          kick(e.by, 0.5)
          tracer(e.by, e.x, e.y)
          return
        case 'shot':
          kick(e.by, e.kind === 'rocket' ? 1.6 : 1)
          audio.play(e.kind === 'rocket' ? 'blast' : e.kind === 'plunger' ? 'swipe' : 'pop', {
            gain: e.kind === 'rocket' ? 0.8 : 0.5,
            rate: e.kind === 'tennis' ? 0.7 : 1,
          })
          return
        case 'use':
          return use(e)
        case 'bolt': {
          lightning(V(e.x, e.y, 0.2), V(e.tx, e.ty, 0.3), 0.22, 0.09)
          w.sfx('blast', { x: e.tx, y: e.ty, z: 0 }, { gain: 0.9, rate: 1.7 })
          w.shake(0.3)
          fx.emit(e.tx, e.ty, 0.5, {
            sprite: 'glow',
            n: 1,
            color: 0xbfe6ff,
            size: 3,
            life: 0.16,
            speed: 0,
            add: 1,
            hdr: 3,
          })
          fx.burst('sparks', e.tx, e.ty, 0.5, { n: 20, color: [0xbfe6ff, 0xffffff], to: 0x5aa9ff })
          return
        }
        case 'pop':
          w.sfx('snap', p, { gain: 0.9, rate: e.b ? 0.8 : 1.3 })
          if (e.b)
            fx.emit(e.x, e.y, 0.4, {
              sprite: 'chip',
              n: 12,
              color: balloons,
              size: 0.13,
              life: 0.6,
              speed: 6,
              spread: 1,
              gravity: 9,
              spin: 9,
            })
          else {
            fx.emit(e.x, e.y, 0.5, {
              sprite: 'glow',
              n: 1,
              color: 0xfff0c0,
              size: 1.4,
              life: 0.1,
              speed: 0,
              add: 1,
              hdr: 4,
            })
            fx.burst('sparks', e.x, e.y, 0.5, { n: 14, spread: 1 })
          }
          return
        case 'squeak':
          return w.sfx('bubble', p, { gain: 0.7, rate: 1.8 })
        case 'puff':
          return fx.burst('dust', e.x, e.y, 0.3, { n: 7, size: 0.5, color: 0xffffff })
        case 'crash':
          w.sfx('crash', p, { gain: 1.2, rate: 0.7 })
          // Every key at once.
          ;[0.5, 0.63, 0.75, 1, 1.19, 1.5].forEach((rate) => audio.play('star', { gain: 0.5, rate, gap: 0 }))
          w.shake(0.7)
          fx.burst('dust', e.x, Math.max(0.3, e.y - 0.7), 0.6, { n: 22, size: 1, area: 2, speed: 4 })
          return
        case 'apart':
          quiet = 0
          link.number('+' + e.c, e.x, e.y + 1, 'mine', 2.6)
          w.sfx('pop', p, { gain: 1.2, rate: 0.6 })
          w.sfx('shopRubber', p, { gain: 1.2 })
          audio.play('success', { gain: 0.8 })
          fluff(e.x, e.y, 60)
          fx.burst('confetti', e.x, e.y + 0.5, 0.6, { n: 50 })
          w.shake(0.5)
          he.talk = voice.scream()
          return
        case 'rip':
          w.sfx('paper', p, { gain: 1.3, rate: 0.7 })
          w.sfx('pop', p, { gain: 1 })
          fluff(e.x, e.y, 22)
          link.number('POP!', e.x, e.y + 0.4, 'loud', 1.8)
          return
        case 'snap':
          w.sfx('snap', p, { gain: 0.8 })
          return fx.burst('magic', e.x, e.y, 0.5, { n: 8 })
        case 'mend':
          audio.play('shuffle', { gain: 0.8 })
          animate(1, (k) => {
            // Needle and thread circle him while the pieces fly home.
            const a = k * 16,
              r = 2.1 * (1 - k * 0.5)
            fx.emit(e.x + Math.cos(a) * r, 1.7 + Math.sin(a * 0.7) * 1.4, Math.sin(a) * 0.8 + 0.4, {
              sprite: 'star',
              n: 2,
              color: [0xffffff, 0xffe14d],
              size: 0.22,
              life: 0.5,
              speed: 0.4,
              add: 1,
              hdr: 2.2,
            })
          })
          return
        case 'whole':
          he.clean(true)
          w.sfx('powerup', p, { gain: 0.8 })
          return fx.burst('magic', e.x, 1.6, 0.6, { n: 26, speed: 5 })
        case 'frozen':
          w.sfx('glass', p, { gain: 0.8, rate: 0.8 })
          return fx.emit(e.x, e.y, 0.5, {
            sprite: 'chip',
            n: 16,
            color: [0xd8f4ff, 0x9fe3ff],
            size: 0.16,
            life: 0.7,
            speed: 4,
            spread: 1,
            gravity: 6,
            spin: 5,
          })
        case 'shatter':
          w.sfx('glass', p, { gain: 1.4 })
          w.sfx('crash', p, { gain: 0.5, rate: 1.6 })
          w.shake(0.35)
          return fx.emit(e.x, e.y, 0.5, {
            sprite: 'chip',
            n: 54,
            color: [0xd8f4ff, 0x9fe3ff, 0xffffff],
            size: 0.26,
            life: 1.1,
            speed: 9,
            spread: 1,
            gravity: 13,
            spin: 9,
            area: 1,
            hdr: 1.3,
          })
        case 'pancake':
          w.sfx('shopRubber', { x: e.x, y: 0, z: 0 }, { gain: 1.5, rate: 0.7 })
          return fluff(e.x, 0.4, 30)
        case 'grab':
          w.sfx('pick', p, { gain: 0.5 })
          he.talk = Math.max(he.talk, voice.yelp(0.2))
          return
        case 'jump':
          return w.sfx('jump', p, { gain: 0.5 })
        case 'revenge':
          return w.sfx('swipe', p, { gain: 0.8 })
        case 'bonk': {
          w.sfx('wood', p, { gain: 1.2, rate: 0.9 })
          pow(e.x, e.y, 1.4)
          link.number('BONK!', e.x, e.y + 0.5, 'loud', 1.8)
          if (e.who === w.id) w.shake(0.4)
          return
        }
        case 'size':
          return w.sfx('powerup', { x: view.d[3], y: 2, z: 0 }, { gain: 0.5, rate: e.s > 1 ? 0.6 : 1.5 })
        case 'dress':
          fx.burst('magic', view.d[0], view.d[1], 0.8, { n: 16 })
          return audio.play('success', { gain: 0.5 })
        case 'bought':
          return audio.play('cash', { gain: 0.8 })
        case 'go':
          return audio.play('go')
        case 'finale':
          audio.play('success')
          for (const x of [-6, 0, 6]) fx.burst('confetti', x, 8, 1, { n: 70 })
          return
      }
    }
    const use = (e: any) => {
      const p = at(e)
      switch (e.kind) {
        case 'glove': {
          const g = w.group(w.scene),
            s = e.side as number
          toy(w, g, 'glove')
          const coil = new Noodle(
            g,
            new T.MeshStandardMaterial({ color: 0xc9ced8, metalness: 0.8, roughness: 0.3 }),
            130,
            5,
          )
          g.scale.setScalar(1.25)
          g.rotation.y = s > 0 ? Math.PI : 0
          w.sfx('swipe', p, { gain: 0.7 })
          if (!e.hit) w.sfx('whoosh', p, { gain: 0.3 })
          animate(
            0.34,
            (k) => {
              const out = k < 0.28 ? 1 - (1 - k / 0.28) ** 3 : 1 - ((k - 0.28) / 0.72) ** 2
              g.position.set(e.x + s * (0.35 + (1 - out) * 4), e.y, 0.45)
              const far = 0.4 + out * 3.2
              coil.set(
                Array.from({ length: 66 }, (_, i) =>
                  V(-0.35 - (i / 65) * far, Math.cos(i * 1.05) * 0.2, Math.sin(i * 1.05) * 0.2),
                ),
                [0.045, 0.045],
              )
            },
            () => {
              g.removeFromParent()
              coil.mesh.geometry.dispose()
            },
          )
          return
        }
        case 'sew':
          he.clean()
          mark(e.part, 'patch', e.x, e.y)
          w.sfx('shopThread', p, { gain: 1 })
          return fx.burst('magic', e.x, e.y, 0.7, { n: 9 })
        case 'munch':
          he.talk = Math.max(he.talk, 0.7)
          ;[0, 0.14, 0.28].forEach((d) =>
            window.setTimeout(() => w.sfx('wood', p, { gain: 0.5, rate: 1.6 }), d * 1000),
          )
          return fx.emit(e.x, e.y - 0.2, 0.6, {
            sprite: 'chip',
            n: 14,
            color: [0xd9953f, 0x4a2410],
            size: 0.09,
            life: 0.7,
            speed: 3,
            spread: 0.8,
            gravity: 11,
            spin: 6,
          })
        case 'siren':
          ;[0, 0.55, 1.1].forEach((d) =>
            window.setTimeout(() => audio.play('error', { gain: 1.4, rate: 2.4 }), d * 1000),
          )
          return
        case 'drop':
          return audio.play('whoosh', { gain: 0.7, rate: 0.6 })
        case 'set':
        case 'stick':
          return w.sfx('place', p, { gain: 0.8 })
        case 'trigger':
        case 'click':
          return w.sfx('beep', p, { gain: 0.8, rate: 1.6 })
        case 'spring':
          w.sfx('jump', p, { gain: 1, rate: 1.3 })
          return fx.burst('dust', e.x, 0.3, 0.4, { n: 8 })
        case 'trap':
          w.sfx('snap', p, { gain: 1.4, rate: 0.6 })
          w.sfx('wood', p, { gain: 1.2 })
          return w.shake(0.35)
        case 'stamp':
          w.sfx('crash', p, { gain: 1, rate: 0.6 })
          w.shake(0.75)
          return [-1.7, 1.7].forEach((x) =>
            fx.burst('dust', e.x + x, 0.15, 0.8, { n: 12, size: 0.8, speed: 4, dir: [x, 0.5, 0] }),
          )
        case 'press':
          return audio.play('wrench', { gain: 0.7 })
        case 'plop':
          return w.sfx('plop', p, { gain: 1.3 })
        case 'slip':
          return w.sfx('swipe', p, { gain: 1, rate: 1.5 })
        case 'balloon':
          return w.sfx('bubble', p, { gain: 0.7 })
        case 'goat':
          voiceGoat()
          return
        case 'flip':
          audio.play('dash', { gain: 0.9, rate: 0.7 })
          return
        case 'slow':
          return audio.play('sonar', { gain: 0.8, rate: 0.6 })
        case 'size':
          lightning(V(e.x - 2, e.y + 1, 0.6), V(e.x, e.y, 0.4), 0.2, 0.05, hdr(0.8, 5, 1.8))
          return
        case 'hole':
          return audio.play('dash', { gain: 1, rate: 0.4 })
      }
    }
    const sounds = {
      glove: 'shopRubber',
      salmon: 'splash',
      hammer: 'bubble',
      bowling: 'thud',
      bricks: 'wood',
      anvil: 'clank',
      piano: 'crash',
      tennis: 'tap',
      stapler: 'tap',
      cactus: 'snap',
      wall: 'thud',
      plunger: 'plop',
      goat: 'thud',
      spinner: 'shopRubber',
      trap: 'wood',
      duck: 'bubble',
      banana: 'bump',
      press: 'crash',
      cloud: 'snap',
      pad: 'jump',
    } satisfies Record<string, Sfx>
    const voiceGoat = () => {
      const c = w.ctx
      if (!c || !w.props.volume) return
      const o = c.createOscillator(),
        l = c.createOscillator(),
        d = c.createGain(),
        f = c.createBiquadFilter(),
        g = c.createGain(),
        t = c.currentTime
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(330, t)
      o.frequency.linearRampToValueAtTime(260, t + 0.8)
      l.frequency.value = 17
      d.gain.value = 42
      f.type = 'bandpass'
      f.frequency.value = 1150
      f.Q.value = 2
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.3 * w.props.volume, t + 0.05)
      g.gain.linearRampToValueAtTime(0.0001, t + 0.85)
      l.connect(d).connect(o.frequency)
      o.connect(f).connect(g).connect(c.destination)
      o.start(t)
      l.start(t)
      o.stop(t + 0.9)
      l.stop(t + 0.9)
    }
    const kick = (id: string, k: number) => {
      const a = art.get(id)
      if (a) a.recoil = k
    }
    const perch = (h: View['h'][number]) =>
      V((h[6] as number) * (room.w - 0.7), 2.3 + ((h[1] as number) % 4) * 1.5, 0.25)
    const lightning = (a: T.Vector3, b: T.Vector3, life: number, r: number, mat: T.Material = blue) => {
      const n = new Noodle(w.scene, mat, 22, 5)
      n.mesh.castShadow = false
      const wild = () => {
        const s = a.distanceTo(b) * 0.09
        n.set(
          Array.from({ length: 9 }, (_, i) =>
            a
              .clone()
              .lerp(b, i / 8)
              .add(
                V((Math.random() - 0.5) * s * (i % 8 ? 1 : 0), (Math.random() - 0.5) * s * (i % 8 ? 1 : 0)),
              ),
          ),
          [r, r * 0.5],
        )
      }
      wild()
      animate(
        life,
        () => Math.random() < 0.4 && wild(),
        () => {
          n.mesh.removeFromParent()
          n.mesh.geometry.dispose()
        },
      )
    }
    const tracer = (id: string, x: number, y: number) => {
      const h = view.h.find((q) => q[0] === id)
      if (!h) return
      const a = perch(h),
        b = V(x, y, 0.2),
        m = new T.Mesh(string, hdr(4, 3.4, 2))
      w.scene.add(m)
      animate(
        0.07,
        (k) => between(m, a.clone().lerp(b, k * 0.6 + 0.1), a.clone().lerp(b, Math.min(1, k * 0.6 + 0.4))),
        () => m.removeFromParent(),
      )
    }
    const blue = hdr(1.6, 3.6, 8)
    let speech = 0
    const off = w.props.subscribe((e) => {
      if (!e || typeof e.type !== 'string') return
      react(e)
      link.event(e)
    })
    w.controller.signal.addEventListener('abort', () => {
      off()
      link.world = undefined
    })

    // --- props ---------------------------------------------------------------------------------
    const fetch = (p: number[], t: number) => {
      const id = p[0]
      let m = models.get(id)
      if (m) return m
      const kind = nameOf(p[1]),
        key = kind + (kind === 'balloon' || kind === 'key' ? p[5] : kind === 'goat' ? p[5] : ''),
        g = spare.get(key)?.pop() ?? new T.Group()
      if (!g.children.length) {
        if (kind === 'hole') hole(g)
        else if (kind === 'bees') swarm(g)
        else toy(w, g, kind, p[5])
      }
      g.visible = true
      w.scene.add(g)
      m = { kind, g, key, born: t }
      if (kind === 'balloon' || kind === 'plunger') {
        m.rope = new T.Mesh(string, stringMat)
        m.rope.visible = false
        w.scene.add(m.rope)
      }
      models.set(id, m)
      return m
    }
    const hole = (g: Root) => {
      const core = w.mesh(g, new T.SphereGeometry(0.75, 32, 24), new T.MeshBasicMaterial({ color: 0x020106 }))
      core.castShadow = false
      for (let i = 0; i < 4; i++) {
        const r = w.mesh(
          g,
          new T.TorusGeometry(0.95 + i * 0.28, 0.05 - i * 0.008, 8, 60),
          hdr(
            ...([
              [5, 2.6, 0.8],
              [4, 1, 2.4],
              [1.8, 1, 5],
              [0.8, 1.6, 4],
            ][i] as [number, number, number]),
          ),
        )
        r.castShadow = false
        r.rotation.x = 1.2
        r.userData.v = 2 + i
      }
    }
    const swarm = (g: Root) => {
      for (let i = 0; i < 12; i++) {
        const b = w.group(g)
        bee(w, b)
        b.scale.setScalar(1.25)
      }
    }
    const place = (p: number[], q: number[] | undefined, f: number, dt: number, t: number) => {
      const m = fetch(p, t),
        { g, kind } = m
      let x = p[2],
        y = p[3],
        a = p[4]
      if (q && Math.abs(q[2] - x) + Math.abs(q[3] - y) < 5) {
        x = q[2] + (x - q[2]) * f
        y = q[3] + (y - q[3]) * f
        a = q[4] + gap(a, q[4]) * f
      }
      if (mine.grab === 100 + p[0]) {
        x += mine.shift.x
        y += mine.shift.y
      }
      const n = p[5]
      g.position.set(
        x,
        y,
        kind === 'press'
          ? 0.1
          : kind === 'sticky'
            ? 0.55
            : kind === 'balloon'
              ? 0.3 + ((p[0] * 7) % 5) * 0.14
              : kind === 'cloud'
                ? 0.2
                : 0.1,
      )
      g.rotation.z = a
      // Toys pop into being.
      const age = t - m.born,
        pop = age < 0.22 ? 1 + Math.sin((age / 0.22) * Math.PI) * 0.25 - (1 - age / 0.22) * 0.6 : 1
      g.scale.setScalar(pop)
      if (m.rope) {
        m.rope.visible = p.length > 7
        if (p.length > 7)
          between(
            m.rope,
            kind === 'balloon'
              ? V(x + Math.sin(a) * 0.5, y - Math.cos(a) * 0.5, g.position.z)
              : V(x - Math.cos(a) * 0.5, y - Math.sin(a) * 0.5, 0.1),
            V(p[6], p[7], 0.3),
          )
      }
      switch (kind) {
        case 'bomb':
        case 'mine':
        case 'sticky':
          if (n < 0) {
            const hot = Math.sin(t * (10 + 24 / Math.max(0.2, -n))) > 0
            g.scale.setScalar(pop * (1 + (hot ? 0.08 : 0)))
            if (kind === 'bomb')
              fx.emit(x - Math.sin(a) * 0.62, y + Math.cos(a) * 0.62, 0.2, {
                sprite: 'spark',
                n: 1,
                color: [0xffe08a, 0xff9a3c],
                size: 0.06,
                life: 0.25,
                speed: 4,
                spread: 1,
                add: 1,
                stretch: 0.03,
                hdr: 4,
              })
            bass = Math.max(bass, 0.02)
          }
          break
        case 'crackers':
          fx.emit(x, y + 0.2, 0.2, {
            sprite: 'spark',
            n: 1,
            color: 0xffe08a,
            size: 0.05,
            life: 0.2,
            speed: 4,
            add: 1,
            hdr: 4,
          })
          break
        case 'rocket':
          fx.emit(x - Math.cos(a) * 0.5, y - Math.sin(a) * 0.5, 0.1, {
            sprite: 'flame',
            n: 1,
            color: 0xffc24a,
            to: 0xd12f10,
            size: 0.42,
            grow: 0.2,
            life: 0.2,
            speed: 1,
            add: 1,
            hdr: 3,
          })
          fx.emit(x - Math.cos(a) * 0.7, y - Math.sin(a) * 0.7, 0, {
            sprite: 'smoke',
            n: 1,
            color: 0xe8e8ee,
            size: 0.3,
            grow: 3,
            life: 0.8,
            speed: 0.4,
            alpha: 0.5,
          })
          bass = Math.max(bass, 0.16)
          break
        case 'nuke':
          if (spark > 1)
            fx.emit(x, y + 1.2, 0, {
              sprite: 'smoke',
              n: 1,
              color: 0xf0f0f4,
              size: 0.5,
              grow: 3,
              life: 1.2,
              speed: 0.6,
              alpha: 0.5,
            })
          break
        case 'trap': {
          const arm = g.userData.arm as Root
          arm.rotation.z += ((n > 0 ? 2.9 : 0) - arm.rotation.z) * Math.min(1, dt * 30)
          break
        }
        case 'pad': {
          const k = Math.max(0, n)
          ;(g.userData.top as Root).position.y = 0.3 + k * 0.75
          ;(g.userData.coils as Root).scale.y = 1 + k * 5
          break
        }
        case 'goat':
          g.rotation.y = n < 0 ? Math.PI : 0
          ;(g.userData.legs as Root[]).forEach(
            (l, i) => (l.rotation.z = Math.sin(t * 24 + (i % 2 ? 0 : Math.PI) + (i > 1 ? 0.5 : 0)) * 0.9),
          )
          if (spark > 1) fx.burst('dust', x - n * 0.7, 0.1, 0.3, { n: 1, size: 0.35 })
          break
        case 'cloud':
          g.scale.set(pop * (1 + Math.sin(t * 3) * 0.03), pop * (1 - Math.sin(t * 3) * 0.03), pop)
          for (let i = 0; i < 2; i++)
            fx.emit(x + (Math.random() - 0.5) * 2.6, y - 0.5, Math.random() * 0.6, {
              sprite: 'drop',
              n: 1,
              color: 0x9fd8ff,
              size: 0.06,
              life: (Math.sqrt(81 + 24 * Math.max(0.2, y - 0.6)) - 9) / 12,
              speed: 9,
              spread: 0.02,
              dir: [0, -1, 0],
              gravity: 12,
              stretch: 0.05,
              alpha: 0.8,
            })
          if (spark > 1)
            fx.emit(x + (Math.random() - 0.5) * 2.6, 0.08, 0.4, {
              sprite: 'drop',
              n: 2,
              color: 0xcfeeff,
              size: 0.06,
              life: 0.25,
              speed: 2,
              spread: 0.6,
              dir: [0, 1, 0],
              gravity: 9,
            })
          break
        case 'bees':
          g.rotation.z = 0
          g.children.forEach((b, i) => {
            const u = t * (4 + (i % 4)) + i * 2.1,
              r = 0.45 + (i % 5) * 0.16
            const bx = Math.cos(u) * r * 1.3,
              by = Math.sin(u * 1.37 + i) * r,
              bz = Math.sin(u * 0.9 + i * 2) * 0.7 + 0.3
            b.rotation.y = bx < b.position.x ? Math.PI : 0
            b.position.set(bx, by, bz)
            ;(b.userData.wing as Root).rotation.x = Math.sin(t * 90 + i) * 0.7
          })
          break
        case 'hole': {
          const k = Math.min(1, age * 1.6)
          g.scale.setScalar(k * (1 + Math.sin(t * 12) * 0.03))
          g.children.forEach((c, i) => i && (c.rotation.z = t * (c.userData.v as number)))
          for (let i = 0; i < 2; i++) {
            const u = Math.random() * 6.28,
              r = 3.4
            fx.emit(x + Math.cos(u) * r, y + Math.sin(u) * r, 0.3, {
              sprite: 'glow',
              n: 1,
              color: [0xffb35c, 0xff6fb0, 0x8b6bff],
              size: 0.11,
              grow: 0.3,
              life: 0.45,
              speed: 11,
              spread: 0.05,
              dir: [-Math.cos(u) - Math.sin(u) * 0.5, -Math.sin(u) + Math.cos(u) * 0.5, 0],
              add: 1,
              hdr: 3,
              stretch: 0.05,
            })
          }
          break
        }
      }
    }

    // --- hands ---------------------------------------------------------------------------------
    const drawHand = (
      h: View['h'][number],
      prev: View['h'][number] | undefined,
      f: number,
      dt: number,
      t: number,
    ) => {
      const [id, i, hx, hy, ti, down, side, stun, , grab, len] = h as [
          string,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
        ],
        me = id === w.id && !w.props.spectating
      let a = art.get(id)
      if (!a) {
        const g = w.group(w.scene)
        cursor(w, g, inks[i])
        const name = w.props.players.find((p) => p.id === id)?.name ?? ''
        if (!me && name) {
          const s = label(name.slice(0, 14), {
            color: '#fff',
            plate: '#' + inks[i].toString(16).padStart(6, '0') + 'e0',
            stroke: '',
            size: 0.42,
          })
          s.position.set(0, -0.75, 0)
          s.material.depthTest = false
          s.renderOrder = 9
          g.add(s)
        }
        a = { g, tool: w.group(w.scene), gun: w.group(w.scene), made: '', recoil: 0, last: 0 }
        art.set(id, a)
      }
      const pilot = view.pilot === id
      let x = hx,
        y = hy
      if (prev) {
        x = (prev[2] as number) + (x - (prev[2] as number)) * f
        y = (prev[3] as number) + (y - (prev[3] as number)) * f
      }
      if (me) {
        mine.grab = grab
        // What I hold catches up with the cursor at once. The offset fades after letting go.
        if (grab >= 0) mine.shift.set(clamp(mine.x - x, -2.5, 2.5), clamp(mine.y - y, -2.5, 2.5), 0)
        else mine.shift.multiplyScalar(Math.exp(-dt * 14))
        x = mine.x
        y = mine.y
      }
      const pressed = me ? mine.down : !!down,
        toolId = me && grab < 0 ? link.tool : (tools[ti]?.id ?? 'hand'),
        tool = tools.find((q) => q.id === toolId)!
      a.g.visible = !pilot
      a.tool.visible = a.gun.visible = false
      if (pilot) return
      const shut = pressed && (tool.use === 'hand' || tool.use === 'hold') && grab >= 0
      ;(a.g.userData.open as Root).visible = !shut
      ;(a.g.userData.shut as Root).visible = shut
      a.g.position.set(x, y - 0.12, 1.15)
      const wob = stun > 0 ? Math.sin(t * 30) * 0.5 : 0
      a.g.rotation.z = wob + (x - a.last) * -0.9
      a.last += (x - a.last) * Math.min(1, dt * 14)
      const press = (toolId === 'hand' || shut ? 1 : 0.78) * (pressed && !shut ? 0.86 : 1)
      a.g.scale.setScalar(a.g.scale.x + (press - a.g.scale.x) * 0.4)
      if (stun > 0) {
        if (spark > 1)
          fx.emit(x, y + 0.5, 1.2, {
            sprite: 'star',
            n: 1,
            color: 0xffe14d,
            size: 0.2,
            life: 0.5,
            speed: 2,
            add: 1,
            hdr: 2,
          })
        return
      }
      if (toolId === 'hand') return
      if (a.made !== toolId) {
        for (const g of [a.tool, a.gun]) {
          g.traverse(
            (o) =>
              o instanceof T.Mesh && !Object.values(w.shapes).includes(o.geometry) && o.geometry.dispose(),
          )
          g.clear()
        }
        a.made = toolId
        toy(w, tool.use === 'gun' ? a.gun : a.tool, modelOf[toolId] ?? toolId, 0)
        ;(tool.use === 'gun' ? a.gun : a.tool).traverse((o) => (o.castShadow = false))
      }
      a.recoil = Math.max(0, a.recoil - dt * 9)
      const cx = view.d[3],
        cy = view.d[4]
      if (tool.use === 'gun') {
        const p = perch(h),
          ang = Math.atan2(y - p.y, x - p.x),
          left = Math.cos(ang) < 0
        a.gun.visible = true
        a.gun.position.set(p.x - Math.cos(ang) * a.recoil * 0.3, p.y - Math.sin(ang) * a.recoil * 0.3, 0.3)
        a.gun.rotation.set(0, 0, ang)
        a.gun.scale.set(1.15, left ? -1.15 : 1.15, 1.15)
        if (toolId === 'hose') {
          a.water ??= (() => {
            const n = new Noodle(
              w.scene,
              new T.MeshStandardMaterial({
                color: 0x8fdcff,
                transparent: true,
                opacity: 0.72,
                roughness: 0.05,
                emissive: 0x2f8fd0,
                emissiveIntensity: 0.35,
              }),
              16,
              8,
            )
            n.mesh.castShadow = false
            return n
          })()
          a.water.mesh.visible = pressed
          if (pressed) {
            const from = p.clone().add(V(Math.cos(ang) * 0.6, Math.sin(ang) * 0.6)),
              far = Math.min(20, len || 8),
              to = p.clone().add(V(Math.cos(ang) * far, Math.sin(ang) * far))
            a.water.set(
              [
                from,
                from
                  .clone()
                  .lerp(to, 0.35)
                  .add(V(0, Math.sin(t * 30) * 0.05)),
                from
                  .clone()
                  .lerp(to, 0.7)
                  .add(V(0, Math.sin(t * 30 + 2) * 0.09)),
                to,
              ],
              [0.1, 0.13, 0.17, 0.26],
            )
            fx.emit(to.x, to.y, 0.4, {
              sprite: 'drop',
              n: 3,
              color: [0xe8faff, 0x9fdcff],
              size: 0.15,
              life: 0.5,
              speed: 6,
              spread: 0.7,
              dir: [-Math.cos(ang), 0.5, 0.5],
              gravity: 14,
              stretch: 0.02,
              alpha: 0.9,
            })
            fx.emit(to.x, to.y, 0.3, {
              sprite: 'smoke',
              n: 1,
              color: 0xffffff,
              size: 0.35,
              grow: 2,
              life: 0.4,
              speed: 2,
              alpha: 0.35,
            })
            streaming.hose = 1
          }
        }
      } else if (a.water) a.water.mesh.visible = false
      if (tool.use !== 'gun' && a.water) a.water.mesh.visible = false
      if (tool.use === 'stream') {
        const ang = Math.atan2(cy - y, cx - x),
          left = Math.cos(ang) < 0,
          c = Math.cos(ang),
          s = Math.sin(ang)
        a.tool.visible = true
        const wig = toolId === 'feather' && pressed ? Math.sin(t * 26) * 0.35 : 0
        a.tool.position.set(x - c * 0.55, y - s * 0.55, 1)
        a.tool.rotation.set(
          0,
          0,
          toolId === 'feather' ? 0.6 + wig : ang + (pressed ? Math.sin(t * 40) * 0.02 : 0),
        )
        a.tool.scale.set(1, left && toolId !== 'feather' ? -1 : 1, 1)
        if (pressed) stream(toolId, x + c * 0.35, y + s * 0.35, c, s, a, dt, t, len)
        else if (a.bolt) a.bolt.mesh.visible = false
      } else {
        if (a.bolt) a.bolt.mesh.visible = false
        if ((tool.use === 'hold' && grab < 0) || tool.use === 'place') {
          // The next toy waits beside the hand.
          const k =
            {
              press: 0.16,
              piano: 0.24,
              nuke: 0.28,
              spinner: 0.22,
              anvil: 0.42,
              trap: 0.3,
              pad: 0.4,
              goat: 0.42,
              cloud: 0.36,
              hammer: 0.5,
              salmon: 0.5,
            }[toolId] ?? 0.62
          a.tool.visible = true
          a.tool.position.set(x + side * 0.62, y + 0.42 + Math.sin(t * 3) * 0.04, 1.05)
          a.tool.rotation.set(0, Math.sin(t * 1.4) * 0.35, toolId === 'glove' && side > 0 ? Math.PI : 0)
          a.tool.scale.setScalar(k)
        }
      }
    }
    const streaming: Record<string, number> = {}
    const stream = (
      id: string,
      x: number,
      y: number,
      c: number,
      s: number,
      a: HandArt,
      dt: number,
      t: number,
      len: number,
    ) => {
      streaming[id] = 1
      const dir: [number, number, number] = [c, s, -0.1]
      if (id === 'fire') {
        fx.emit(x, y, 0.8, {
          sprite: 'flame',
          n: 3,
          color: [0xffc400, 0xff7a00],
          to: 0xd63c00,
          size: 0.36,
          grow: 3,
          life: 0.34,
          speed: 10,
          spread: 0.09,
          dir,
          gravity: -3,
          drag: 1.5,
          add: 0,
          alpha: 1,
          hdr: 1.5,
        })
        if (spark > 1)
          fx.emit(x + c * 2, y + s * 2, 0.5, {
            sprite: 'smoke',
            n: 1,
            color: 0x3a3a40,
            size: 0.5,
            grow: 2.5,
            life: 0.9,
            speed: 1.4,
            dir: [0, 1, 0],
            alpha: 0.35,
          })
      } else if (id === 'freeze') {
        fx.emit(x, y, 0.8, {
          sprite: 'smoke',
          n: 1,
          color: [0xd8f4ff, 0xa9e6ff],
          size: 0.3,
          grow: 3,
          life: 0.45,
          speed: 8,
          spread: 0.1,
          dir,
          drag: 1,
          alpha: 0.5,
        })
        fx.emit(x, y, 0.8, {
          sprite: 'star',
          n: 1,
          color: 0xe8faff,
          size: 0.16,
          life: 0.5,
          speed: 8,
          spread: 0.14,
          dir,
          add: 0.8,
          hdr: 1.8,
          spin: 4,
        })
      } else if (id === 'fan') {
        for (let i = 0; i < 2; i++)
          fx.emit(x + (Math.random() - 0.5) * 0.5, y + (Math.random() - 0.5) * 0.5, 0.7, {
            sprite: 'spark',
            n: 1,
            color: 0xffffff,
            size: 0.04,
            life: 0.3,
            speed: 15,
            spread: 0.12,
            dir,
            alpha: 0.6,
            stretch: 0.05,
          })
        if (spark > 1)
          fx.emit(x, y, 0.5, {
            sprite: 'chip',
            n: 1,
            color: [0x7cbf4a, 0xd98f3e],
            size: 0.12,
            life: 0.9,
            speed: 9,
            spread: 0.2,
            dir,
            gravity: 2,
            spin: 6,
          })
      } else if (id === 'zap') {
        a.bolt ??= (() => {
          const n = new Noodle(w.scene, blue, 22, 5)
          n.mesh.castShadow = false
          return n
        })()
        a.bolt.mesh.visible = true
        // Jump to the nearest part, or fizzle in the air.
        let nx = x + c * 1.4,
          ny = y + s * 1.4,
          near = 4
        for (let i = 0; i < 11; i++) {
          const d = Math.hypot(view.d[i * 3] - x, view.d[i * 3 + 1] - y)
          if (d < near) {
            near = d
            nx = view.d[i * 3]
            ny = view.d[i * 3 + 1]
          }
        }
        const from = V(x, y, 0.9),
          to = V(nx, ny, 0.3),
          amp = from.distanceTo(to) * 0.13
        a.bolt.set(
          Array.from({ length: 9 }, (_, i) =>
            from
              .clone()
              .lerp(to, i / 8)
              .add(i % 8 ? V((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp) : V()),
          ),
          [0.07, 0.045, 0.06],
        )
        fx.emit(nx, ny, 0.6, {
          sprite: 'spark',
          n: 2,
          color: 0xbfe6ff,
          size: 0.06,
          life: 0.22,
          speed: 8,
          add: 1,
          hdr: 4,
        })
        fx.emit(nx, ny, 0.6, {
          sprite: 'glow',
          n: 1,
          color: 0x6fb8ff,
          size: 1.1,
          life: 0.07,
          speed: 0,
          add: 1,
          hdr: 1.4,
        })
      }
    }

    enter((w.props.state as View).place ?? 'toys')
    let zoom = 0
    return (dt, t) => {
      now = t
      const latest = w.props.state as View
      if (!latest?.d) return
      take(latest)
      offset += dt * 0.004
      view = latest
      if (view.place !== here) enter(view.place)
      built.get(here)?.run?.(dt, t)
      spark = spark > 1 ? 0 : spark + dt * 16
      bass = 0
      for (const k in streaming) streaming[k] = 0

      // Two snapshots around the displayed moment.
      const when = t - offset - 0.055
      let n = snaps.length - 1
      while (n > 0 && snaps[n].t > when) n--
      const a = snaps[n],
        b = snaps[n + 1] ?? a,
        f = b === a ? 1 : clamp((when - a.t) / (b.t - a.t || 1), 0, 1)
      if (now - mine.sent > 0.032) hand()
      else aim()

      // Hands first, they decide how far my grip leads.
      const seen = new Set<string>()
      for (const h of b.h) {
        seen.add(h[0] as string)
        drawHand(
          h,
          a.h.find((q) => q[0] === h[0]),
          f,
          dt,
          t,
        )
      }
      for (const [id, q] of art)
        if (!seen.has(id)) {
          for (const g of [q.g, q.tool, q.gun, q.water?.mesh, q.bolt?.mesh]) g?.removeFromParent()
          art.delete(id)
        }

      // Norbert.
      const d = b.d.map((v, i) =>
        a.d.length === b.d.length
          ? i % 3 === 2
            ? a.d[i] + gap(v, a.d[i]) * f
            : Math.abs(v - a.d[i]) < 4
              ? a.d[i] + (v - a.d[i]) * f
              : v
          : v,
      )
      if (mine.grab < 100 && (mine.grab >= 0 || mine.shift.lengthSq() > 0.0004))
        pull(d, mine.grab >= 0 ? mine.grab : mine.last, b.off)
      if (mine.grab >= 0 && mine.grab < 100) mine.last = mine.grab
      // He watches the closest busy hand.
      let eye = V(mine.x, mine.y),
        far = Infinity
      for (const h of b.h) {
        if (h[0] === b.pilot) continue
        const x = h[0] === w.id ? mine.x : (h[2] as number),
          y = h[0] === w.id ? mine.y : (h[3] as number),
          q = Math.hypot(x - d[0], y - d[1]) - ((h[5] as number) ? 3 : 0)
        if (q < far) {
          far = q
          eye = V(x, y)
        }
      }
      if (b.pilot) {
        const h = b.h.find((q) => q[0] === b.pilot)
        if (h) eye = b.pilot === w.id ? V(mine.x, mine.y) : V(h[2] as number, h[3] as number)
      }
      he.dress(b.look)
      voice.pitch = b.s > 1 ? 0.62 : b.s < 1 ? 1.7 : 1
      if (b.slow) voice.pitch *= 0.6
      he.update(dt, t, {
        d,
        off: b.off,
        scale: b.s,
        squash: b.q,
        face: faces[b.f],
        hp: b.hp,
        st: b.st,
        look: eye,
      })
      he.root.updateMatrixWorld()
      mood(d, b, dt, t)

      // Loose objects.
      const live = new Set<number>()
      for (const p of b.p) {
        live.add(p[0])
        place(
          p,
          a.p.find((q) => q[0] === p[0]),
          f,
          dt,
          t,
        )
      }
      for (const [id, m] of models)
        if (!live.has(id)) {
          m.g.removeFromParent()
          m.rope?.removeFromParent()
          models.delete(id)
          const list = spare.get(m.key) ?? []
          if (list.length < 6) list.push(m.g)
          else
            m.g.traverse(
              (o) =>
                o instanceof T.Mesh && !Object.values(w.shapes).includes(o.geometry) && o.geometry.dispose(),
            )
          spare.set(m.key, list)
        }
      for (let i = anims.length - 1; i >= 0; i--) {
        const q = anims[i]
        q.t += dt
        q.run(Math.min(1, q.t / q.life), dt)
        if (q.t >= q.life) {
          anims.splice(i, 1)
          q.end?.()
        }
      }

      // Safety record.
      quiet += dt
      best = Math.max(best, quiet)
      sign.set(quiet, best)
      sign.group.visible = here !== 'moon' && here !== 'castle'

      // Sound bed.
      const loud = (k: string) => (streaming[k] ? 1 : 0)
      audio.loop('fire', 'fire', { gain: loud('fire') * 0.5 + (b.st[0] > 0 ? 0.14 : 0), freq: 90 })
      audio.loop('hose', 'rain', { gain: loud('hose') * 0.4, freq: 60 })
      audio.loop('zap', 'beam', { gain: loud('zap') * 0.34, freq: 110 + Math.random() * 60 })
      audio.loop('cold', 'wind', { gain: loud('freeze') * 0.5, freq: 200, tone: 2.6 })
      audio.loop('fan', 'propeller', { gain: loud('fan') * 0.3, freq: 92 })
      audio.loop('bass', 'rocket', { gain: bass, freq: 70 })
      const bees = b.p.find((p) => nameOf(p[1]) === 'bees')
      audio.loop('bees', 'servo', { gain: bees ? 0.1 : 0, freq: 205 + Math.sin(t * 9) * 24 })
      audio.loop('hole', 'hum', {
        gain: b.p.some((p) => nameOf(p[1]) === 'hole') ? 0.6 : 0,
        freq: 48 + Math.sin(t * 5) * 6,
      })
      audio.intensity = clamp(0.25 + b.combo / 40, 0.25, 0.95)

      // Camera: the whole room, a slight lean toward the cursor, a push-in for slow motion.
      const cam = w.camera,
        tall = Math.tan((cam.fov * Math.PI) / 360) * 2,
        // The shelf keeps its size in pixels, so small windows need more room below the floor.
        high = w.canvas.clientHeight || 700,
        fits = (9.6 * high) / Math.max(200, high - 142),
        need = Math.max(fits / tall, 17 / (tall * cam.aspect))
      shockwave = Math.max(0, shockwave - dt * 2.6)
      zoom += ((b.slow ? 1 : 0) - zoom) * (1 - Math.exp(-dt * 4))
      const px = w.props.reducedMotion ? 0 : w.mx,
        py = w.props.reducedMotion ? 0 : w.my
      const dist = (need + 1) * (1 - zoom * 0.2) - shockwave * 0.8
      const tx = d[3] * zoom * 0.5,
        ty = 9.35 - fits / 2 + (d[4] - 3.4) * zoom * 0.4
      cam.position.set(tx + px * 1.1, ty + 0.9 + py * 0.5, dist)
      cam.lookAt(tx, ty, 0)
      w.look.aberration = Math.min(1, shockwave * 0.6 + zoom * 0.1)
      w.look.saturation = 1.08 - zoom * 0.2
      w.look.vignette = 0.3 + zoom * 0.25

      // Speech bubble.
      const el = link.bubble
      if (el && el.dataset.on === '1') {
        speech -= dt
        if (speech <= 0) el.dataset.on = '0'
        bubbleAt.copy(he.at)
        bubbleAt.y = bubbleAt.y * b.q + 0.95 * b.s
        bubbleAt.project(cam)
        const half = (el.offsetWidth / 2 + 12) / (w.canvas.clientWidth || 1)
        el.style.left = clamp((bubbleAt.x + 1) / 2, half, 1 - half) * 100 + '%'
        el.style.top = clamp((1 - bubbleAt.y) / 2, 0.12, 0.8) * 100 + '%'
      }
    }

    // Drags a limb ahead of the server. Each joint further away follows less.
    function pull(d: number[], part: number, off: number) {
      const seen = new Map([[part, 1]]),
        queue = [part]
      while (queue.length) {
        const i = queue.shift()!,
          k = seen.get(i)!
        d[i * 3] += mine.shift.x * k
        d[i * 3 + 1] += mine.shift.y * k
        links.forEach(([q, c], n) => {
          if (off & (1 << n)) return
          const other = q === i ? c : c === i ? q : -1
          if (other < 0 || seen.has(other)) return
          seen.set(other, k * 0.8)
          queue.push(other)
        })
      }
    }
    // Fire, water, ice, stars and smoke that stay with him.
    function mood(d: number[], v: View, dt: number, t: number) {
      const [burn, wet, , frozen, soot] = v.st,
        any = () => {
          const i = Math.floor(Math.random() * 11)
          return [d[i * 3], d[i * 3 + 1] * v.q] as const
        }
      if (burn > 0)
        for (let i = 0; i < 2; i++) {
          const [x, y] = any()
          fx.emit(x, y, 0.45, {
            sprite: 'flame',
            n: 1,
            color: [0xffc400, 0xff7a00],
            to: 0xd63c00,
            size: 0.6,
            grow: 0.3,
            life: 0.45,
            speed: 2,
            spread: 0.3,
            dir: [0, 1, 0],
            gravity: -4,
            add: 0,
            alpha: 1,
            hdr: 1.5,
            area: 0.2,
          })
        }
      if (spark > 1) {
        const [x, y] = any()
        if (soot > 0.3)
          fx.emit(x, y, 0.3, {
            sprite: 'smoke',
            n: 1,
            color: 0x4a4a52,
            size: 0.3,
            grow: 3,
            life: 1.3,
            speed: 0.8,
            dir: [0, 1, 0],
            spread: 0.3,
            gravity: -0.8,
            alpha: 0.3 * soot,
          })
        if (wet > 0)
          fx.emit(x, y, 0.5, {
            sprite: 'drop',
            n: 1,
            color: 0x9fdcff,
            size: 0.09,
            life: 0.5,
            speed: 0.4,
            gravity: 12,
            stretch: 0.02,
          })
        if (frozen > 0)
          fx.emit(x, y, 0.9, {
            sprite: 'star',
            n: 1,
            color: 0xe8faff,
            size: 0.16,
            life: 0.5,
            speed: 0.3,
            add: 1,
            hdr: 2,
          })
        if (faces[v.f] === 'asleep')
          fx.emit(d[0] + 0.5, d[1] + 0.6, 0.6, {
            sprite: 'glow',
            n: 1,
            color: 0xbfd4ff,
            size: 0.14,
            life: 1.4,
            speed: 0.6,
            dir: [0.4, 1, 0],
            spread: 0.1,
            gravity: -0.3,
            alpha: 0.7,
          })
      }
      const giddy = ['dizzy', 'apart'].includes(faces[v.f])
      stars.forEach((s, i) => {
        s.visible = giddy
        const a = t * 4.4 + i * 1.571
        s.position.set(d[0] + Math.cos(a) * 0.85 * v.s, d[1] * v.q + 0.72 * v.s, Math.sin(a) * 0.6)
        s.rotation.y = t * 5
      })
      if (v.look.hat === 'propeller')
        he.root.traverse((o) => {
          if (o.userData.spin) o.rotation.y += dt * (4 + Math.min(40, Math.abs(d[1]) * 3))
        })
    }
  }
