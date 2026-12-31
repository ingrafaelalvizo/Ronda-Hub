import * as T from 'three'
import { useState } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { Stage, type Root, type World } from '../common/stage'
import { clamp, distance, gap } from '../common/net'
import { Predictor } from '../common/predict'
import { storm, tideClock } from './forge'
import {
  bolts as strikes,
  exit,
  rocks,
  gale as galeAt,
  type Beacon,
  type Cache,
  type Point,
  type Swimmer,
} from './lagoon'
import { swim, wane, type Stroke } from './swim'
import { heave, seabed, surface } from './water'
import { decorate, flares } from './reef'
import { beacon, boat, crate, duck, supply } from './models'
import { Actor } from './actors'
import { wildlife } from './life'
import { shots } from './shots'
import Hud from './Hud'

function lagoon(w: World) {
  const wreck = w.opts.arena === 'wreck',
    walls = rocks(wreck),
    calm = wreck ? 0.3 : 0
  w.sky(0x9fe3f0, 400, 160, { top: 0x3f9fd8, ground: 0x2f8f98, clouds: 0 })
  w.light.position.set(-7, 12, 5)
  w.light.color.setHex(wreck ? 0xffd0a0 : 0xfff0d2)
  w.hemi.color.setHex(0xe8fbff)
  w.hemi.groundColor.setHex(0x3a8c94)
  w.shadowRadius = 32
  w.camera.fov = 46
  w.camera.near = 1
  w.camera.updateProjectionMatrix()
  w.shiftScale = 2.4
  w.padMap[7] = 'ShiftLeft'
  Object.assign(w.look, {
    ao: 0.6,
    aoRadius: 1.3,
    bloom: 0.5,
    saturation: 1.12,
    shafts: 0,
    vignette: 0.2,
    contrast: 1.08,
  })
  const floor = seabed(w, wreck),
    water = surface(w, floor),
    swirl = decorate(w, wreck, floor),
    life = wildlife(w, floor)
  const fx = shots(w),
    actors = new Map<string, Actor>()
  const names = (id: string) =>
    w.props.players.find((p) => p.id === id)?.name ?? (id === 'ai' ? 'Shark' : 'Bot')
  const guess = new Predictor<Swimmer, Stroke>(
    (p, o, dt) => {
      wane(p, dt)
      swim(p, o, dt, walls)
    },
    (p) => ({ ...p }),
    1 / 60,
    ['x', 'z'],
  )
  w.audio.music('ocean', 0.8)
  let zoom = 0,
    rest = 0,
    clock = 0,
    beat = 0,
    note = 0,
    pulse = 0,
    seen: unknown,
    song = 'ocean',
    height = 30,
    struck = -1
  const eye = new T.Vector3(),
    focus = new T.Vector3()
  w.onWheel = (d) => (zoom = clamp(zoom + d * 0.01, -4, 8))
  const latest = () => w.props.state.a.find((q: Swimmer) => q.id === w.id) as Swimmer | undefined
  w.onKey = (key) => {
    const p = latest()
    // The client reports the needle position it saw, and the server checks it.
    if (['Space', 'KeyQ', 'KeyE', 'KeyF'].includes(key))
      w.send({ type: 'key', key, n: p?.ring ? Math.min(1, p.ring + 0.04) : 0 })
  }
  function stroke(p: Swimmer): Stroke {
    if (w.props.paused) return { x: 0, z: 0, quiet: false, sprint: false }
    let x = w.steer,
      z = -w.throttle
    if (w.key('Mouse0') && !x && !z) {
      const q = w.floorPoint(w.mx, w.my)
      if (q) {
        const d = Math.hypot(q.x - p.x, q.z - p.z)
        if (d > 0.8) {
          x = ((q.x - p.x) / d) * Math.min(1, d / 3)
          z = ((q.z - p.z) / d) * Math.min(1, d / 3)
        }
      }
    }
    return { x, z, quiet: !!w.key('ShiftLeft', 'ShiftRight'), sprint: !!w.key('KeyC', 'Mouse2') }
  }
  const spin = new Map<string, T.Object3D>()
  const prop = (id: string, make: (g: Root) => T.Object3D | void) =>
    w.item(id, (g) => {
      const part = make(g)
      if (part) spin.set(id, part)
    })
  return (dt: number, now: number) => {
    const s = w.s,
      live = w.props.state,
      me = latest()
    if (!me) return
    const still = w.props.reducedMotion,
      t = still ? 0 : now
    clock = Math.abs(live.t - clock) > 0.4 ? live.t : clock + dt + (live.t - clock) * 0.04
    if (live !== seen) {
      seen = live
      guess.confirm(me, me.ack)
    }
    if (live.t >= 3 && !w.props.paused)
      for (rest += Math.min(dt, 0.1); rest >= 1 / 60; rest -= 1 / 60) {
        const o = stroke(guess.state ?? me),
          { seq } = guess.push(o)
        w.send({
          type: 'swim',
          n: seq - 10000,
          x: o.x,
          z: o.z,
          key: (o.quiet ? 'q' : '') + (o.sprint ? 's' : ''),
        })
      }
    guess.settle(dt)
    const mine = guess.view() ?? me,
      flying = me.lost || me.safe
    // Weather.
    const gale = galeAt(clock, live.boat),
      rough = Math.max(calm, gale)
    let bolt = 0
    strikes(live.boat).forEach((b, i) => {
      const age = clock - b
      if (age < 0 || age > 0.7) return
      bolt = still ? 0.15 : Math.max(0, 1 - age * 1.8) * (Math.sin(age * 40) > -0.3 ? 1 : 0.3)
      if (struck !== b) {
        struck = b
        w.audio.play('thunder')
        w.shake(0.25)
      }
    })
    storm.value = rough
    tideClock.value = t
    water.uniforms.flash.value = bolt * 0.5
    w.light.intensity = 3.5 - rough * 2.7 + bolt * 4
    w.hemi.intensity = 1.35 - rough * 0.55 + bolt
    w.scene.environmentIntensity = 0.55 - rough * 0.25
    w.look.saturation = 1.14 - gale * 0.2
    if (gale > 0.3 && !still)
      w.fx.emit(focus.x + (Math.random() - 0.5) * 6, 11, focus.z + 4, {
        sprite: 'spark',
        n: 7,
        color: 0xbfe0ee,
        size: 0.045,
        life: 0.45,
        speed: 30,
        dir: [0.2, -1, 0.05],
        spread: 0.02,
        area: 19,
        alpha: 0.4,
        stretch: 0.035,
      })
    if (gale > 0.3 && Math.random() < dt * 30)
      w.fx.burst('shock', focus.x + (Math.random() - 0.5) * 34, 0.2, focus.z + (Math.random() - 0.5) * 24, {
        size: 0.12,
        grow: 6,
        life: 0.4,
        alpha: 0.4,
        hdr: 1,
      })
    swirl(t)
    life(t, clock, dt, live.spook)
    // Actors.
    const seenIds = new Set<string>()
    for (const q of s.a as Swimmer[]) {
      const gone = q.lost || q.safe,
        id = q.id + Number(gone) + Number(q.shark)
      seenIds.add(id)
      let a = actors.get(id)
      if (!a) actors.set(id, (a = new Actor(w, q, names(q.id), gone)))
      const own = q.id === w.id,
        p = own ? mine : q
      a.root.position.y ||= 0
      const o = a.root,
        near = Math.hypot(o.position.x - p.x, o.position.z - p.z) < 9 && o.visible,
        k = own || !near ? 1 : 1 - Math.exp(-dt * 16)
      a.update(
        own ? { ...q, vx: mine.vx, vz: mine.vz, silent: mine.silent, sprint: mine.sprint } : q,
        o.position.x + (p.x - o.position.x) * k,
        o.position.z + (p.z - o.position.z) * k,
        o.rotation.y + gap(p.dir, o.rotation.y) * (near ? 1 - Math.exp(-dt * 18) : 1),
        dt,
        { t, rough, fear: own ? live.fear : 0, me: own, still },
      )
      if (q.dive && Math.random() < dt * 26)
        w.fx.burst(
          'foam',
          o.position.x + (Math.random() - 0.5) * 1.6,
          0.14,
          o.position.z + (Math.random() - 0.5) * 1.6,
          { n: 1, size: 0.3 },
        )
    }
    for (const [id, a] of actors) {
      if (seenIds.has(id)) continue
      a.hide()
      // A diver who became a gull does not come back in the same body soon.
      if (actors.size > 26) {
        a.dispose()
        actors.delete(id)
      }
    }
    fx.recoil = (id, power) => {
      for (const [k, a] of actors) if (k.startsWith(id)) a.jolt(power)
    }
    fx.update(dt)
    for (const b of live.bubbles as Point[])
      if (Math.random() < dt * 22)
        w.fx.burst('foam', b.x + (Math.random() - 0.5) * 2.4, 0.15, b.z + (Math.random() - 0.5) * 2.4, {
          n: 2,
          size: 0.34,
          life: 1.1,
        })
    const halo = w.item('halo', (g) => {
      w.part(g, 0xfff3c4, 0, 0, 0, 1, 1, 0.8, 'ring', { glow: 0.3, opacity: 0.3 }).rotation.x = Math.PI / 2
    })
    halo.position.set(mine.x, 0.2, mine.z)
    halo.scale.setScalar((me.shark ? 7 : flying ? 2.2 : 3.1) + Math.sin(t * 2.5) * 0.12)
    // Beacons, supplies and drifting things.
    ;(live.spots as Beacon[]).forEach((q, i) => {
      const done = q.done === 1
      if (live.boat && !done) return
      const id = 'spot' + i + done,
        g = prop(id, (g) => beacon(w, g, done))
      g.position.set(q.x, heave(q.x, q.z, t, rough) + 0.05, q.z)
      g.rotation.set(Math.sin(t * 1.1 + i) * 0.05, i, Math.cos(t * 0.9 + i) * 0.05)
      spin.get(id)!.scale.setScalar(done ? 0.56 : 0.42 + Math.max(0, Math.sin(t * 3.4 + i)) * 0.3)
      if (!done && Math.random() < dt * (0.7 + q.done * 5))
        w.fx.burst('sparks', q.x, 1.9, q.z, { n: 5, speed: 3 })
      if (done && Math.random() < dt * 0.9)
        w.fx.burst('shock', q.x, 3.3, q.z, { color: 0x7dffb0, size: 0.5, grow: 5, life: 1 })
    })
    for (const c of live.caches as Cache[])
      float(
        w.item('cache' + c.x, (g) => supply(w, g, c.kind === 'med')),
        c,
        0.1,
      )
    for (const c of live.parts as (Point & { id: number })[])
      float(
        w.item('crate' + c.id, (g) => crate(w, g)),
        c,
        0.12,
      )
    ;(live.ducks as Point[]).forEach((c, i) => {
      const g = w.item('duck' + i, (g) => duck(w, g))
      float(g, c, 0.1)
      g.rotation.y = t * 2.4
      g.scale.setScalar(1.15 + Math.sin(t * 16) * 0.07)
    })
    ;(live.snacks as Point[]).forEach((c, i) => {
      const g = w.item('snack' + i, (g) => {
        w.part(g, 0xffd65a, 0, 0, 0, 0.6, 0.9, 1.7, 'orb', { glow: 1.2 })
        w.part(g, 0xffd65a, 0, 0, -1, 0.2, 0.9, 0.7, 'cone', { glow: 1.2 })
        w.part(g, 0xfff2b0, 0, 0, 0, 5, 5, 2, 'ring', { glow: 1 }).rotation.x = Math.PI / 2
      })
      g.position.set(c.x, 0.7 + Math.abs(Math.sin(t * 2.2 + i)) * 1.5, c.z)
      g.rotation.y = t + i
    })
    function float(g: Root, c: Point, y: number) {
      g.position.set(c.x, heave(c.x, c.z, t, rough) + y + Math.sin(t * 2 + c.x) * 0.05, c.z)
      g.rotation.set(Math.sin(t * 1.3 + c.x) * 0.1, c.z + t * 0.12, Math.cos(t * 1.1 + c.z) * 0.1)
    }
    ;(live.noise as (Point & { r?: number })[]).forEach((n, i) => {
      for (const k of [0, 0.5]) {
        const g = w.item('echo' + i + k, (g) => {
          const m = w.part(g, 0xffd76a, 0, 0, 0, 1, 1, 3, 'ring', { glow: 1.3 })
          m.rotation.x = Math.PI / 2
        })
        const f = (now * 0.75 + k + i * 0.21) % 1
        g.position.set(n.x, 0.25, n.z)
        g.scale.setScalar(1 + f * (n.r ? 4 + n.r * 6 : 7))
        g.children[0].scale.z = 4 * (1 - f)
      }
    })
    if (wreck)
      for (const [i, q] of flares.entries()) {
        const g = w.item('flare' + i, (g) => {
          w.part(g, 0x2b3a4a, 0, 0, 0, 0.7, 0.3, 0.7, 'tube')
          w.part(g, 0xff4a34, 0, 0.4, 0, 0.22, 0.8, 0.22, 'tube')
          w.part(g, 0xff5a3c, 0, 0.9, 0, 0.42, 0.42, 0.42, 'orb', { glow: 5 })
        })
        float(g, q, 0.05)
        if (Math.hypot(q.x - focus.x, q.z - focus.z) < 30) {
          if (Math.random() < dt * 9)
            w.fx.burst('smoke', q.x, 1.3, q.z, { n: 1, color: 0xd8583c, to: 0x7c4a48, size: 0.6, alpha: 0.4 })
          if (Math.random() < dt * 20)
            w.fx.burst('sparks', q.x, 1, q.z, { n: 2, speed: 3.5, color: 0xff6a4a })
        }
      }
    if (live.boat) {
      const come = clamp((clock - live.boat) / 2.6, 0, 1),
        glide = (1 - come) ** 3
      const g = prop('rescue', (g) => boat(w, g))
      g.position.set(exit.x + glide * 46, heave(exit.x, exit.z, t, rough) * 1.3 - 0.15, exit.z - glide * 6)
      g.rotation.set(
        Math.sin(t * 1.2) * 0.04,
        -Math.PI / 2 + Math.sin(t * 0.5) * 0.06,
        Math.sin(t * 1.5) * 0.06,
      )
      spin.get('rescue')!.scale.setScalar(Math.sin(t * 9) > 0 ? 0.42 : 0.24)
      const ring = w.item('dock', (g) => {
        w.part(g, 0x8dffa8, 0, 0, 0, 8.9, 8.9, 5, 'ring', { glow: 1.6 }).rotation.x = Math.PI / 2
      })
      ring.position.set(exit.x, 0.2, exit.z)
      if (come < 1 && Math.random() < dt * 40)
        w.fx.burst('splash', g.position.x + 4, 0.2, g.position.z, { n: 8 })
    }
    // Camera leads the movement and tilts closer when quiet.
    const goal = flying ? 23 : me.shark ? 20.5 : mine.silent ? 16 : 17.5
    height = height + (goal + zoom - height) * (1 - Math.exp(-dt * 2.5))
    focus.lerp(
      new T.Vector3(clamp(mine.x + mine.vx * 0.22, -56, 56), 0, clamp(mine.z + mine.vz * 0.2, -49, 49)),
      eye.y ? 1 - Math.exp(-dt * 7) : 1,
    )
    if (distance(focus, mine) > 24) focus.set(mine.x, 0, mine.z)
    eye.set(focus.x, height, focus.z + height * 0.74)
    w.camera.position.copy(eye)
    w.camera.lookAt(focus.x, 0, focus.z - 0.6)
    w.focus = focus
    // Fear: vignette, heartbeat and the two-note theme.
    const fear = me.shark || flying ? 0 : live.fear
    pulse = Math.max(0, pulse - dt * 3.4)
    beat -= dt
    if (fear > 0.28 && live.t > 3 && beat < 0) {
      note ^= 1
      beat = (note ? 0.24 : 0.5) + (1 - fear) * 0.75
      w.audio.play('thud', { gain: 0.25 + fear * 0.55, rate: note ? 0.9 : 0.8 })
      w.sound(note ? 131 : 139, 0.3, 0.03 + fear * 0.05)
      if (fear > 0.55 && !still) pulse = fear
    }
    w.look.vignette = 0.2 + fear * 0.3 + pulse * 0.1 + (mine.silent ? 0.1 : 0) + (mine.dive ? 0.25 : 0)
    w.look.hurt = Math.max(0, w.look.hurt - dt * 1.6, me.bleed ? 0.28 + pulse * 0.1 : pulse * 0.14)
    w.look.rush = still
      ? 0
      : (w.look.rush +=
          ((mine.tired && mine.shark ? 0.75 : mine.boost ? 0.35 : mine.sprint ? 0.16 : 0) - w.look.rush) *
          Math.min(1, dt * 8))
    const deep = mine.silent || mine.dive ? 1 : 0,
      pace = Math.hypot(mine.vx, mine.vz)
    w.audio.loop('sea', 'sea', { gain: 0.1 + rough * 0.12, tone: deep ? 0.4 : 1 })
    w.audio.loop('swim', 'sea', {
      gain: flying ? 0 : clamp(pace / 14, 0, 0.8) * 0.22,
      tone: deep ? 0.6 : 2.2,
    })
    w.audio.loop('wind', 'wind', { gain: gale * 0.2 + (flying ? 0.07 : 0), tone: 1 })
    w.audio.loop('rain', 'rain', { gain: gale * 0.09, tone: deep ? 0.3 : 1 })
    if (live.boat)
      w.audio.loop('boat', 'engine', { gain: 0.12 * clamp(1 - distance(mine, exit) / 60, 0, 1), freq: 52 })
    const want = live.boat || gale > 0.4 ? 'battle' : 'ocean'
    if (want !== song) w.audio.music((song = want) as 'ocean', deep ? 0.5 : 0.85)
    w.audio.intensity = live.boat ? 0.9 : clamp(0.25 + fear * 0.6 + gale * 0.2, 0, 1)
  }
}
export default function Lagoon(p: GameProps) {
  const [world, set] = useState<World>()
  const [build] = useState(() => (w: World) => {
    queueMicrotask(() => set(w))
    return lagoon(w)
  })
  const me = p.state.a.find((q: Swimmer) => q.id === p.me.id) as Swimmer | undefined
  if (!me) return null
  return (
    <div className="arc reef">
      <Stage p={p} build={build} />
      <Hud s={p.state} me={me} audio={world?.audio} players={p.players} wreck={p.options.arena === 'wreck'} />
    </div>
  )
}
