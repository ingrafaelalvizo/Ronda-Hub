// Puts the world on screen: one sector of space, one place to walk in, one camera. React only draws menus and gauges.
import * as T from 'three'
import { clamp, gap } from '../common/net'
import type { Frame, World } from '../common/stage'
import { Avatar, Hands, type Pose } from './avatar'
import {
  guns,
  hulls,
  isForce,
  orbitGate,
  orbitRange,
  dockRange,
  planets,
  powers,
  stations,
  vehicles,
  type DeckId,
  type Deck,
  type PlanetId,
  type StationId,
  type Tool,
  type V3,
} from './data'
import { Cosmos, sunOf } from './cosmos'
import { Crowd, type Body } from './crowd'
import { decks, zoneAt } from './decks'
import { DeckView } from './deckview'
import { Feet } from './feet'
import { Fleet, shotSpeed, type Craft } from './fleet'
import { specOf, type Quat } from './flight'
import { ground } from './ground'
import { Helm } from './helm'
import { offers } from './offers'
import { Overlay, type Blip, type Mark } from './overlay'
import { PlanetView } from './planetview'
import { sector, stationOf } from './sector'
import { ShipModel } from './ship'
import type { Link } from './link'
import { F, S, type Event, type JobView, type View } from './wire'

const side: Record<string, string> = {
  republic: '#7fbdff',
  separatist: '#ff8276',
  hunter: '#f7c96b',
  free: '#d9e4ea',
  pirate: '#ff9a5e',
}
const a = new T.Vector3(),
  b = new T.Vector3(),
  q = new T.Quaternion(),
  m4 = new T.Matrix4()
const km = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1) + ' km' : Math.round(n) + ' m')

export const build =
  (link: Link) =>
  (w: World): Frame => {
    const outer = new T.Group(),
      cosmos = new Cosmos(w),
      fleet = new Fleet(w),
      crowd = new Crowd(w),
      helm = new Helm(),
      overlay = new Overlay(w.canvas.parentElement!)
    outer.add(cosmos.root, fleet.root)
    w.scene.add(outer)
    w.controller.signal.addEventListener('abort', () => overlay.dispose())
    w.camera.rotation.order = 'YXZ'
    w.sky(0x05070c, 4e5, 3e5)
    w.skybox.mesh.visible = false

    let view: View | undefined,
      place = '',
      tp = -1,
      feet: Feet | undefined,
      deck: { id: DeckId; key: string; view: DeckView; plan: Deck } | undefined,
      world: { id: PlanetId; view: PlanetView } | undefined,
      avatar: Avatar | undefined,
      hands: Hands | undefined,
      worn = '',
      seated = '',
      sent = 0,
      now = 0,
      shotAt = 0,
      swings = 0,
      swingAt = 0,
      kick = 0,
      calmAt = 0,
      blocking = false,
      usingAt = 0,
      holding = '',
      holdAt = 0,
      releaseAt = 0,
      bodyYaw = 0,
      stepAt = 0,
      orbit = 0.6,
      show: { key: string; model: ShipModel } | undefined,
      mood = '',
      battle = 0,
      tunnelAt = 0,
      lastSeat: string | undefined,
      fov = 62,
      pips: { pip?: T.Vector3; on?: string } = {},
      gunYaw = 0,
      gunPitch = 0,
      wasDown = false,
      lit = ''
    const body: Body = crowd.fresh(
      {
        i: '',
        k: 'player',
        s: 'free',
        n: 0,
        x: 0,
        y: 0,
        z: 0,
        a: 0,
        p: 0,
        v: 0,
        m: 0,
        f: 0,
        c: 0,
        t: 9,
        h: 1,
        g: 0,
        e: 0,
        w: null,
      },
      0,
    )
    crowd.mine = body
    const send = (d: Record<string, unknown>) => w.send(d)
    const tool = (): Tool => link.profile?.gear.tool ?? 'rifle'
    const typing = () => !!link.panel || w.props.paused

    // ---- Events ----
    const stop = w.props.subscribe((e: Event) => {
      if (!e || typeof e !== 'object') return
      switch (e.type) {
        case 'fx': {
          if (!view) return
          const here = view.me.place
          for (const l of e.l) {
            if (e.place.startsWith('space:')) {
              if (e.place === 'space:' + view.me.sector && here.startsWith('ship:')) fleet.fx(l)
            } else if (e.place === here) {
              if (l[0] === 't' && l[1] === view.me.id && l[2] === 1) crowd.column(body.pos)
              else crowd.fx(l)
            }
          }
          return
        }
        case 'look':
          return crowd.setLook(e.id, e)
        case 'fit':
          return fleet.setFit(e.id, e.fit)
        case 'profile':
          link.profile = e.profile
          return link.tell()
        case 'hit':
          if (e.kill) {
            link.killAt = now
            w.sfx('kill', undefined, { gain: 0.5 })
          } else {
            link.hitAt = now
            w.sfx('hit', undefined, { gain: 0.35 })
          }
          return
        case 'hurt': {
          const yaw = feet ? feet.yaw : 0
          link.hurts.push({ a: Math.atan2(e.x - body.pos.x, e.z - body.pos.z) + Math.PI - yaw, t: now })
          if (link.hurts.length > 6) link.hurts.shift()
          body.hurt = 1
          w.shake(Math.min(0.5, 0.12 + e.n * 0.008))
          return w.sfx('thud', undefined, { gain: 0.5 })
        }
        case 'shove':
          feet?.shove(e.x, e.y, e.z)
          return w.shake(0.4)
      }
    })
    w.controller.signal.addEventListener('abort', stop)
    send({ type: 'hello' })

    // ---- Input ----
    w.onMove = (e) => {
      if (typing() || document.pointerLockElement !== w.canvas) {
        if (link.preview && e.buttons) orbit -= e.movementX * 0.008
        return
      }
      const k = link.sense * (w.camera.fov / 62)
      if (!view?.me.ready) return
      if (view.me.seat === 'pilot') helm.mouse(e.movementX, e.movementY, link.sense)
      else if (view.me.seat?.startsWith('gun:')) {
        gunYaw -= e.movementX * 0.0022 * k
        gunPitch = clamp(gunPitch - e.movementY * 0.0022 * k, -1.3, 1.3)
      } else feet?.look(e.movementX, e.movementY, k)
    }
    w.onLook = undefined
    const startHold = (key: string, need: number) => {
      holding = key
      holdAt = now
      // Quick actions finish even when the key is only tapped.
      releaseAt = need < 0.35 ? 0.45 : 0
      send({ type: 'hold', key, on: true })
    }
    const endHold = (force = false) => {
      if (!holding) return
      if (!force && releaseAt && now - holdAt < releaseAt) return
      holding = ''
      send({ type: 'hold', key: 'x', on: false })
    }
    w.onKey = (k) => {
      if (!view?.me.ready || typing()) return
      const me = view.me,
        pilot = me.seat === 'pilot'
      if (k === 'KeyE' && link.prompt && link.prompt.press !== 'H')
        return startHold(link.prompt.key, link.prompt.need)
      if (k === 'KeyM') return link.open('map')
      if (k === 'KeyJ') return (send({ type: 'board' }), link.open('jobs'))
      if (k === 'KeyP') return link.open('crew')
      if (k === 'KeyU') return link.open('wardrobe')
      if (k === 'F1' || k === 'Slash') return link.open('help')
      if (k === 'KeyV') {
        if (me.seat && me.place.startsWith('ship:')) link.cockpit = !link.cockpit
        else link.first = !link.first
        return link.tell()
      }
      if (pilot) {
        if (helm.key(k, now)) w.sfx('whoosh', undefined, { gain: 0.6, rate: 1.3 })
        if (k === 'KeyZ') {
          if (helm.course) helm.course = undefined
          else autopilot()
          return
        }
        if (k === 'KeyF') return send({ type: 'stand' })
        if (k === 'KeyR') return send({ type: 'repair' })
        if (k === 'KeyH') {
          const id = link.target
          if (id) {
            w.sfx('beep')
            send({ type: 'hail', ship: id })
          }
          return
        }
        if (k === 'KeyT') return lock()
        if (k === 'Mouse2') {
          if (!view.cool?.lock) lock()
          else if (view.cool.lockT >= 1) send({ type: 'missile' })
          return
        }
        if (k === 'KeyX' && me.jump) return send({ type: 'nojump' })
        return
      }
      if (me.seat?.startsWith('gun:')) {
        if (k === 'KeyF') send({ type: 'stand' })
        return
      }
      if (me.seat) {
        if (k === 'KeyF') send({ type: 'stand' })
        return
      }
      if (k === 'KeyH' && me.place.startsWith('planet:')) return startHold('beamup', 2.2)
      if (k === 'KeyR') {
        send({ type: 'reload' })
        return w.sfx('reload', undefined, { gain: 0.5 })
      }
      if (k === 'KeyX') {
        link.drawn = !link.drawn
        calmAt = link.drawn ? 1e9 : 0
        send({ type: 'draw', on: link.drawn })
        return w.sfx(tool() === 'saber' ? (link.drawn ? 'power' : 'powerdown') : 'servo', undefined, {
          gain: 0.5,
          rate: 1.6,
        })
      }
      if (k === 'KeyQ' || k === 'KeyG') {
        const i = k === 'KeyQ' ? 0 : 1,
          p = link.profile?.gear.powers[i]
        if (!p) return
        usingAt = now
        calmAt = now + 3
        move(true)
        if (!powers[p].hold && (me.cool[i] > 0 || me.energy < powers[p].cost))
          return w.sfx('empty', undefined, { gain: 0.5 })
        return send({ type: 'power', i, on: true })
      }
      if (k === 'Mouse2' && tool() === 'saber') {
        blocking = true
        link.drawn = true
        send({ type: 'block', on: true })
      }
      const emote = { Digit1: 'wave', Digit2: 'cheer', Digit3: 'dance', Digit4: 'hail' }[k]
      if (emote) send({ type: 'emote', e: emote })
    }
    w.onUp = (k) => {
      if (k === 'KeyE' || k === 'KeyH') endHold()
      if (k === 'KeyQ') send({ type: 'power', i: 0, on: false })
      if (k === 'KeyG') send({ type: 'power', i: 1, on: false })
      if (k === 'Mouse2' && blocking) {
        blocking = false
        send({ type: 'block', on: false })
      }
    }
    w.onWheel = (d) => {
      if (link.preview) link.spin = clamp(link.spin * (d > 0 ? 1.1 : 0.9), 0.4, 1.6)
      else link.scope = clamp(link.scope + (d > 0 ? 0.1 : -0.1), -0.5, 0.8)
    }
    function lock() {
      const me = view!.me,
        list = [...fleet.crafts.values()].filter((c) => c.id !== me.ship && !(c.v.f & (S.dying | S.parked)))
      a.copy(helm.aim)
      let best: Craft | undefined,
        top = -2
      for (const c of list) {
        b.copy(c.pos).sub(a.set(helm.f.x, helm.f.y, helm.f.z))
        const d = b.length()
        if (d > 4200) continue
        const s =
          b.normalize().dot(helm.aim) * 2 +
          (c.v.f & S.hostile ? 0.35 : 0) +
          (c.v.f & S.target ? 0.4 : 0) -
          d / 9000 -
          (c.id === view!.cool?.lock ? 0.5 : 0)
        if (s > top) ((top = s), (best = c))
      }
      if (!best) return w.sfx('empty')
      w.sfx('beep', undefined, { gain: 0.7 })
      send({ type: 'lock', ship: best.id })
    }
    // Where the tracked job or the map wants the ship to go.
    function goal(): { at: V3; near: number; name: string; planet: PlanetId } | undefined {
      if (!view) return
      if (link.course) return link.course
      const j = tracked(view),
        s = j?.steps[j.now]
      if (!s?.at) return
      const [kind, id] = s.at.place.split(':'),
        planet = s.at.sector
      if (kind === 'station')
        return {
          at: stations[id as StationId].at,
          near: dockRange * 0.7,
          name: stations[id as StationId].name,
          planet,
        }
      if (kind === 'planet')
        return { at: orbitGate, near: orbitRange * 0.5, name: planets[planet].name + ' orbit', planet }
      if (kind === 'ship') {
        const c = fleet.crafts.get(id)
        return {
          at: c ? (c.pos.toArray() as V3) : [s.at.x, s.at.y, s.at.z],
          near: 420,
          name: 'Target',
          planet,
        }
      }
      return { at: [s.at.x, s.at.y, s.at.z], near: 360, name: 'Objective', planet }
    }
    function autopilot() {
      const g = goal()
      if (!g) return w.props.notify('Track a job or set a course on the map first')
      if (g.planet !== view!.me.sector) {
        send({ type: 'jump', to: g.planet })
        return w.sfx('power')
      }
      helm.course = { at: g.at, near: g.near, name: g.name }
      w.sfx('notify')
    }
    // ---- Places ----
    function leavePlanet() {
      world?.view.dispose()
      world = undefined
    }
    function openPlanet(id: PlanetId) {
      if (world?.id === id) return world
      leavePlanet()
      lit = ''
      w.skybox.mesh.visible = true
      world = { id, view: new PlanetView(w, ground(id)) }
      return world
    }
    function room(
      id: DeckId,
      key: string,
      paint: ConstructorParameters<typeof DeckView>[1],
      s: ConstructorParameters<typeof DeckView>[2],
    ) {
      if (deck?.key === key) return deck
      deck?.view.dispose()
      deck = { id, key, view: new DeckView(id, paint, s), plan: decks[id] }
      w.scene.add(deck.view.root)
      return deck
    }
    function arrive(v: View) {
      const [kind, id] = v.me.place.split(':')
      crowd.clear()
      w.fx.clear()
      endHold(true)
      link.prompt = undefined
      if (kind === 'planet') {
        openPlanet(id as PlanetId)
        feet = new Feet({ planet: id as PlanetId })
      } else {
        leavePlanet()
        w.skybox.mesh.visible = false
        cosmos.enter(v.me.sector)
        cosmos.light()
        lit = 'space' + v.me.sector
        if (kind === 'station') feet = new Feet({ deck: decks[id as StationId] })
        else {
          const h = v.s.find((s) => s.i === id)?.k
          feet = h && hulls[h].deck ? new Feet({ deck: decks[hulls[h].deck!] }) : undefined
        }
      }
      crowd.terrain = feet?.terrain
      link.drawn = false
      calmAt = 0
      lastSeat = undefined
      link.tell()
    }
    function land(v: View) {
      const me = v.me
      if (feet) {
        const snap = feet.ground
        feet.put(me.x, me.y, me.z, me.yaw)
        feet.ground = snap
        feet.ride = undefined
        const c = me.seat ? v.c.find((c) => c.i === me.seat) : undefined
        if (c)
          feet.ride = { id: c.i, kind: c.k, x: c.x, y: c.y, z: c.z, yaw: c.a, v: c.v, w: 0, vy: 0, lean: 0 }
        if (c && lastSeat !== me.seat) feet.yaw = c.a
        body.pos.set(feet.x, feet.y, feet.z)
        bodyYaw = feet.yaw
      }
      const s = me.ship ? v.s.find((s) => s.i === me.ship) : undefined
      if (s && me.seat === 'pilot') {
        const fit = fleet.fitOf(s)
        helm.hull = s.k
        helm.spec = specOf(fit)
        helm.take(s.x, s.y, s.z, s.q, s.v, s.t, v.cool?.fuel ?? helm.spec.fuel)
      }
      lastSeat = me.seat
    }
    // ---- My own body ----
    function dress() {
      const p = link.profile
      if (!p || !view) return
      const key = JSON.stringify([p.look, p.gear.tool])
      if (key === worn) return
      worn = key
      body.id = crowd.me = view.me.id
      if (avatar) avatar.set(p.look, p.gear.tool)
      else {
        avatar = new Avatar(p.look, p.gear.tool)
        crowd.root.add(avatar.root)
        body.avatar = avatar
      }
      if (hands) hands.set(p.look, p.gear.tool)
      else {
        hands = new Hands(p.look, p.gear.tool)
        w.camera.add(hands.root)
      }
    }
    function pose(me: View['me'], t: number): Pose {
      const f = feet!,
        act = body.v
      const facing = gap(f.yaw + f.dir, bodyYaw)
      return crowd.poseOf(body, t, {
        speed: f.ride ? 0 : f.speed,
        dx: -Math.sin(facing),
        dz: -Math.cos(facing),
        air: !f.ground && !f.ride,
        vy: f.vy,
        crouch: f.crouch,
        pitch: link.drawn || f.aim > 0.3 ? f.pitch : f.pitch * 0.4,
        drawn: link.drawn,
        act: blocking
          ? 'block'
          : t - swingAt < 0.42
            ? (('swing' + swings) as 'swing1')
            : act.t < 0
              ? 'none'
              : mineAct(me, t),
        actT: blocking ? 1 : t - swingAt < 0.42 ? t - swingAt : t - (usingAt || holdAt),
        aim: f.aim > 0.3,
        kick,
        sit: f.ride ? (f.ride.kind === 'bike' ? 'bike' : 'chair') : 'none',
        down: me.down > 0,
        held: (['none', 'choke', 'freeze', 'whip', 'cuffed'] as const)[me.held] ?? 'none',
        jet: f.jet,
      })
    }
    const acting: Record<string, Pose['act']> = {
      push: 'push',
      freeze: 'freeze',
      lightning: 'lightning',
      choke: 'choke',
      grenade: 'throw',
      rocket: 'rocket',
      flame: 'flame',
      whip: 'whip',
      stim: 'stim',
      nanites: 'stim',
      scan: 'stim',
    }
    function mineAct(me: View['me'], t: number): Pose['act'] {
      if (me.beam) return 'beam'
      if (holding && me.hold) return holding === 'beamup' ? 'hail' : 'interact'
      if (me.reload > 0) return 'reload'
      const g = link.profile?.gear.powers
      if (!g || !usingAt) return 'none'
      for (const [i, k] of (['KeyQ', 'KeyG'] as const).entries()) {
        const held = powers[g[i]].hold && w.keys.has(k) && me.energy > 2
        if (held) return acting[g[i]] ?? 'none'
      }
      if (t - usingAt < 0.6) {
        const i = w.keys.has('KeyG') ? 1 : w.keys.has('KeyQ') ? 0 : lastPower
        return acting[g[i]] ?? 'none'
      }
      return 'none'
    }
    let lastPower: 0 | 1 = 0
    function move(force = false) {
      const me = view!.me,
        f = feet
      if (!f || (!force && now - sent < 0.03)) return
      sent = now
      if (f.ride) {
        const r = f.ride
        send({
          type: 'drive',
          x: r2(r.x),
          y: r2(r.y),
          z: r2(r.z),
          yaw: r3(r.yaw),
          s: r2(r.v),
          w: r3(r.w),
          hit: crashed,
          look: r3(f.yaw),
          pitch: r3(f.pitch),
          tp: me.tp,
        })
        crashed = false
        return
      }
      const flags =
          (f.ground ? 0 : F.air) |
          (f.crouch ? F.crouch : 0) |
          (f.aim > 0.3 ? F.aim : 0) |
          (f.jet ? F.jet : 0),
        fight = link.drawn || force || f.aim > 0.3
      send({
        type: 'move',
        x: r2(f.x),
        y: r2(f.y),
        z: r2(f.z),
        yaw: r3(fight ? f.yaw : bodyYaw),
        pitch: r3(f.pitch),
        f: flags,
        s: r2(f.speed),
        m: r3(gap(f.yaw + f.dir, fight ? f.yaw : bodyYaw)),
        tp: me.tp,
      })
    }
    const r2 = (n: number) => Math.round(n * 100) / 100,
      r3 = (n: number) => Math.round(n * 1000) / 1000
    let crashed = false
    // First thing under the crosshair: a wall, a person or the end of the gun's reach.
    function sight(far: number) {
      const c = w.camera,
        d = a.set(0, 0, -1).applyQuaternion(c.quaternion).clone(),
        o = c.position
      let reach = feet!.terrain.ray(o.x, o.y, o.z, d.x, d.y, d.z, far),
        on: Body | undefined
      const own = Math.hypot(o.x - feet!.x, o.y - feet!.y - 1.5, o.z - feet!.z)
      for (const p of crowd.bodies.values()) {
        if (p.v.f & F.down) continue
        const tall = (p.avatar?.height ?? p.beast) ? 2.2 : 1.8
        b.copy(p.pos).sub(o)
        const k = b.x * d.x + b.z * d.z,
          flat = d.x * d.x + d.z * d.z,
          s = k / Math.max(1e-4, flat)
        if (s < own || s > reach) continue
        if (Math.hypot(b.x - d.x * s, b.z - d.z * s) > 0.42) continue
        const y = d.y * s - b.y
        if (y < 0 || y > tall) continue
        reach = s
        on = p
      }
      return { at: o.clone().addScaledVector(d, Math.max(reach, own + 1.5)), on }
    }
    function attack(dt: number, me: View['me']) {
      const f = feet!,
        t = tool(),
        press = w.keys.has('Mouse0')
      if (f.ride) {
        const c = crowd.wheels.get(f.ride.id)
        if (!press || !vehicles[f.ride.kind].guns || !c) return
        calmAt = now + 2
        if (now < shotAt) return
        shotAt = now + (f.ride.kind === 'tank' ? 1.5 : 0.16)
        const { at } = sight(240)
        a.copy(at)
          .sub(b.set(f.ride.x, f.ride.y + (f.ride.kind === 'tank' ? 2.2 : 0.9), f.ride.z))
          .normalize()
        return send({ type: 'fire', d: [r3(a.x), r3(a.y), r3(a.z)], x: f.ride.x, y: f.ride.y, z: f.ride.z })
      }
      if (me.down > 0 || me.held || me.beam) return
      if (t === 'saber') {
        if (!press || now - swingAt < 0.38 || blocking) return
        swings = now - swingAt < 0.9 ? (swings % 3) + 1 : 1
        swingAt = now
        calmAt = now + 7
        link.drawn = true
        bodyYaw = f.yaw
        move(true)
        send({ type: 'swing', n: swings })
        w.sfx('swipe', undefined, { gain: 0.8, rate: 0.55 + swings * 0.1 })
        w.sfx('servo', undefined, { gain: 0.35, rate: 0.5 })
        // Each cut carries the body forward.
        if (f.ground) f.shove(-Math.sin(f.yaw) * 4.5, 0, -Math.cos(f.yaw) * 4.5)
        return
      }
      if (!press) return
      const g = guns[t]
      if (now < shotAt || me.reload > 0) return
      if (me.mag <= 0) {
        shotAt = now + 0.35
        w.sfx('empty')
        return send({ type: 'reload' })
      }
      shotAt = now + 1 / (g.rate * (me.shield ? 1.35 : 1))
      calmAt = now + 7
      link.drawn = true
      bodyYaw = f.yaw
      const from = new T.Vector3(f.x, f.y + 1.4, f.z)
      if (f.first) hands?.muzzle(from)
      else avatar?.muzzle(from)
      if (!Number.isFinite(from.x) || from.distanceTo(b.set(f.x, f.y + 1.3, f.z)) > 1.9)
        from.set(f.x, f.y + 1.4, f.z)
      const { at } = sight(g.range)
      a.copy(at).sub(from).normalize()
      move(true)
      send({ type: 'fire', d: [r3(a.x), r3(a.y), r3(a.z)], x: r2(from.x), y: r2(from.y), z: r2(from.z) })
      kick = 1
      f.pitch += g.heavy * 0.012
      f.yaw += (Math.random() - 0.5) * g.heavy * 0.008
      w.shake(g.heavy * 0.12)
      void dt
    }
    // ---- Frames ----
    function onFoot(dt: number, t: number, v: View) {
      const me = v.me,
        f = feet!,
        p = link.profile
      if (!p) return
      dress()
      const frozen = me.held > 0 || me.down > 0 || !!me.beam || (blocking && false)
      link.driver = false
      if (f.ride) {
        const c = crowd.wheels.get(f.ride.id),
          driver = c?.v.d === me.id
        link.driver = driver
        if (driver) {
          const quick = w.keys.has('ShiftLeft') && !typing()
          if (f.drive(dt, typing() ? 0 : w.steer, typing() ? 0 : w.throttle, quick)) {
            crashed = true
            w.shake(0.6)
            w.sfx('crash')
          }
          if (c)
            crowd.roll(c, dt, t, w.camera.position, {
              pos: a.set(f.ride.x, f.ride.y, f.ride.z),
              yaw: f.ride.yaw,
              v: f.ride.v,
              w: f.ride.w,
              lean: f.ride.lean,
              boost: quick,
            })
        } else if (c) {
          Object.assign(f.ride, { x: c.pos.x, y: c.pos.y, z: c.pos.z, yaw: c.yaw, v: c.v.v, w: c.v.w })
          f.x = c.pos.x
          f.y = c.pos.y
          f.z = c.pos.z
        }
        const top = vehicles[f.ride.kind].speed
        w.audio.loop('car', f.ride.kind === 'tank' ? 'engine' : 'electric', {
          gain: 0.16 + Math.abs(f.ride.v / top) * 0.22,
          freq: 60 + Math.abs(f.ride.v) * 4,
        })
      } else {
        w.audio.loop('car', 'electric', { gain: 0 })
        const aim = w.keys.has('Mouse2') && tool() !== 'saber' && !typing() && !frozen
        f.aim += ((aim ? 1 : 0) - f.aim) * Math.min(1, dt * 12)
        if (aim) ((calmAt = Math.max(calmAt, now + 1)), (link.drawn = true))
        const still = typing() || frozen
        f.step(
          dt,
          still ? none : w.keys,
          still ? 0 : w.steer,
          still ? 0 : w.throttle,
          p.role,
          me.energy,
          still,
          blocking ? 0.55 : 1,
        )
        if (me.held > 0 || me.down > 0) {
          // The server moves people who cannot move themselves.
          f.x += (me.x - f.x) * Math.min(1, dt * 10)
          f.y += (me.y - f.y) * Math.min(1, dt * 10)
          f.z += (me.z - f.z) * Math.min(1, dt * 10)
        }
        steps(t, f)
      }
      if (!typing()) attack(dt, me)
      if (me.down > 0 && !wasDown) w.sfx('fail', undefined, { gain: 0.6 })
      wasDown = me.down > 0
      if (link.drawn && now > calmAt && !blocking) {
        link.drawn = false
        send({ type: 'draw', on: false })
      }
      // The body faces the fight, or the way it walks.
      const fight = link.drawn || f.aim > 0.3 || (holding !== '' && me.hold !== undefined),
        want = f.ride ? f.ride.yaw : fight ? f.yaw : f.speed > 0.4 ? f.yaw + f.dir : bodyYaw
      bodyYaw += gap(want, bodyYaw) * (1 - Math.exp(-dt * (fight ? 20 : 11)))
      f.height = avatar?.height ?? 1.8
      f.first = link.first || (tool() === 'sniper' && f.aim > 0.5)
      f.camera(dt, w.camera, tool() === 'saber' ? 'saber' : 'gun', 1 + link.scope, w.props.reducedMotion)
      const zoom = tool() === 'saber' ? 1 : guns[tool() as 'rifle'].zoom,
        run = f.speed > 7 ? 5 : 0
      fov = lerp(fov, (f.ride ? 64 + Math.abs(f.ride.v) * 0.2 : 62 + run) / (1 + (zoom - 1) * f.aim), dt * 9)
      if (avatar) {
        const see = !f.first || !!f.ride
        kick = Math.max(0, kick - dt * 8)
        body.pos.set(f.x, f.y, f.z)
        body.yaw = bodyYaw
        body.hurt = Math.max(0, body.hurt - dt * 4)
        body.beam = Math.max(0, body.beam - dt * 0.9)
        avatar.root.visible = see
        avatar.root.position.copy(body.pos)
        avatar.root.rotation.set(0, bodyYaw, 0)
        const c = f.ride ? crowd.wheels.get(f.ride.id) : undefined
        if (c?.model) {
          const s = c.model.seats[link.driver ? 0 : Math.min(1, c.model.seats.length - 1)]
          c.model.root.updateWorldMatrix(true, false)
          if (s) avatar.root.position.copy(s).applyMatrix4(c.model.root.matrixWorld)
          avatar.root.quaternion.copy(c.model.root.quaternion)
          // Tanks close their hatch.
          if (f.ride!.kind === 'tank') avatar.root.visible = false
        }
        const look = pose(me, t)
        if (see) avatar.pose(look, dt, t)
        avatar.material.userData.u.flash.value = body.hurt * 0.05
        avatar.material.userData.u.dissolve.value = me.beam
          ? clamp(me.beam[1] < 0.55 ? me.beam[1] * 2 : (1 - me.beam[1]) * 2.2, 0, 1)
          : 0
        if (hands) {
          hands.root.visible = f.first && !f.ride && me.down <= 0 && f.aim < (tool() === 'sniper' ? 0.5 : 2)
          if (hands.root.visible) hands.pose({ ...look, drawn: true }, dt, t)
        }
      }
      // Saber hum and jetpack.
      w.audio.loop('saber', 'beam', {
        gain: link.drawn && tool() === 'saber' ? 0.06 + clamp(1 - (t - swingAt) * 3, 0, 1) * 0.12 : 0,
        freq: 92 + clamp(1 - (t - swingAt) * 3, 0, 1) * 50,
      })
      w.audio.loop('pack', 'rocket', { gain: f.jet ? 0.3 : 0, freq: 70 })
      if (f.jet)
        w.fx.burst('fire', f.x - Math.sin(bodyYaw) * -0.25, f.y + 0.9, f.z - Math.cos(bodyYaw) * -0.25, {
          n: 2,
          size: 0.22,
          dir: [0, -1, 0],
          speed: 5,
          life: 0.25,
        })
      move()
    }
    const none = new Set<string>()
    const lerp = (x: number, y: number, k: number) => x + (y - x) * Math.min(1, k)
    function steps(t: number, f: Feet) {
      const hard = !view!.me.place.startsWith('planet:')
      if (f.leapt) {
        w.sfx('jump', undefined, {
          gain: isForce(link.profile!.role) ? 0.9 : 0.5,
          rate: isForce(link.profile!.role) ? 0.6 : 1,
        })
        if (!hard) w.fx.burst('dust', f.x, f.y + 0.1, f.z, { n: isForce(link.profile!.role) ? 16 : 5 })
      }
      if (f.landed > 3) {
        w.sfx('land', undefined, { gain: clamp(f.landed / 20, 0.2, 1) })
        w.shake(clamp(f.landed / 60, 0, 0.35))
        if (!hard) w.fx.burst('dust', f.x, f.y + 0.1, f.z, { n: Math.round(f.landed), speed: f.landed * 0.2 })
      }
      if (!f.ground || f.speed < 0.8) return
      stepAt += (f.speed * (t - (steps0 || t))) / (f.speed > 6 ? 2.7 : 1.8)
      if (stepAt > 1) {
        stepAt = 0
        w.sfx(
          hard
            ? 'stepMetal'
            : view!.me.sector === 'solace' || view!.me.sector === 'veyra'
              ? 'stepGrass'
              : 'step',
          undefined,
          { gain: 0.3 + f.speed * 0.03 },
        )
      }
    }
    let steps0 = 0
    function atHelm(dt: number, t: number, v: View, mine: Craft) {
      const me = v.me,
        h = hulls[mine.v.k],
        dead = !!(mine.v.f & (S.disabled | S.dying)),
        stage = me.jump?.[1]
      link.driver = true
      if (stage !== 1) {
        const keys = typing() ? none : w.keys,
          bang = helm.step(dt, keys, me.sector, mine.v.l, 1 - mine.v.h, fleet.crafts, mine.id, dead)
        if (bang > 30) {
          w.shake(0.7)
          w.sfx('crash')
          w.fx.burst('sparks', helm.f.x, helm.f.y, helm.f.z, { n: 30, size: 0.4, speed: 40, gravity: 0 })
        }
      }
      const f = helm.f
      fleet.own = {
        pos: a.set(f.x, f.y, f.z).clone(),
        q: q.set(...f.q).clone(),
        vel: b.set(f.vx, f.vy, f.vz).clone(),
        thr: f.thr,
        boost: helm.boost,
      }
      link.speed = b.length()
      link.boost = helm.boost
      link.auto = helm.course?.name ?? ''
      // Engines, louder and higher with the throttle.
      const small = h.length < 25
      w.audio.loop('hull', 'jet', {
        gain: (link.cockpit ? 0.1 : 0.15) * (0.35 + f.thr * 0.6 + (helm.boost ? 0.6 : 0)),
        freq: (small ? 92 : 58) + f.thr * 46 + (helm.boost ? 60 : 0),
      })
      w.audio.loop('burn', 'rocket', { gain: helm.boost ? 0.24 : 0, freq: 52 })
      fov = lerp(fov, 66 + (helm.boost ? 16 : 0) + (me.jump && !stage ? me.jump[2] * 14 : 0), dt * 4)
      w.look.rush = lerp(
        w.look.rush,
        w.props.reducedMotion ? 0 : helm.boost ? 0.35 : stage === 1 ? 0.25 : 0,
        dt * 5,
      )
      if (now - sent > 0.03) {
        sent = now
        const fire = w.keys.has('Mouse0') && !typing() && !dead
        send({
          type: 'fly',
          x: r2(f.x),
          y: r2(f.y),
          z: r2(f.z),
          q: f.q.map((n) => Math.round(n * 1e5) / 1e5),
          v: [r2(f.vx), r2(f.vy), r2(f.vz)],
          t: r2(f.thr),
          fuel: r2(f.fuel),
          r: f.roll !== 0,
          b: helm.boost,
          f: fire,
          d: [r3(helm.aim.x), r3(helm.aim.y), r3(helm.aim.z)],
          hit: r2(helm.knock),
          tp: me.tp,
        })
        helm.knock = 0
      }
    }
    function atGun(dt: number, v: View, mine: Craft) {
      link.driver = false
      fleet.own = undefined
      const n = +(v.me.seat!.slice(4) || 0)
      a.copy(mine.model?.turretAt[n] ?? new T.Vector3(0, 3, 0))
      const up = a.y >= 0 ? 1 : -1
      a.y += up * 1.6
      a.applyQuaternion(mine.q).add(mine.pos)
      q.setFromEuler(new T.Euler(gunPitch, gunYaw, 0, 'YXZ'))
      w.camera.quaternion.copy(mine.q).multiply(q)
      b.set(0, 0.5, 2.4).applyQuaternion(w.camera.quaternion)
      w.camera.position.copy(a).add(b)
      fov = lerp(fov, w.keys.has('Mouse2') ? 34 : 68, dt * 8)
      link.speed = mine.vel.length()
      // Aim along the crosshair, helped onto the lead point of whoever is there.
      const d = a.set(0, 0, -1).applyQuaternion(w.camera.quaternion).clone()
      helm.f.x = w.camera.position.x
      helm.f.y = w.camera.position.y
      helm.f.z = w.camera.position.z
      const old = { ...helm.stick }
      helm.stick.x = helm.stick.y = 0
      pips = helm.target(w.camera, w.camera.aspect, w.camera.fov, fleet.crafts, mine.id, 1500, v.cool?.lock)
      helm.stick.x = old.x
      helm.stick.y = old.y
      const aim = pips.pip ? helm.aim : d
      if (now - sent > 0.04) {
        sent = now
        send({ type: 'turret', d: [r3(aim.x), r3(aim.y), r3(aim.z)], f: w.keys.has('Mouse0') && !typing() })
      }
    }
    function title(dt: number, t: number) {
      // Behind the character screen: drifting over Solace.
      cosmos.enter('solace')
      if (lit !== 'title') {
        lit = 'title'
        cosmos.light()
      }
      outer.position.set(0, 0, 0)
      outer.quaternion.identity()
      const c = w.camera
      c.near = 1
      c.far = 16000
      c.position.set(3200 + Math.sin(t * 0.02) * 900, 560, -2900 + Math.cos(t * 0.02) * 300)
      c.up.set(0, 1, 0)
      c.lookAt(3000, 220, -5200)
      c.fov = 50
      c.updateProjectionMatrix()
      fleet.show(false)
      crowd.root.visible = false
      cosmos.update(dt, t, c.position, b.set(0, 0, -40), c.quaternion)
      overlay.begin(w.canvas.clientWidth, w.canvas.clientHeight)
      w.focus = c.position.clone()
      w.shadowRadius = 300
      music('space')
    }
    function music(m: string, level = 0.8) {
      if (mood === m) return
      mood = m
      w.audio.music(m as 'space', level)
    }
    function garage(dt: number, t: number) {
      // Shipyard: the chosen ship on its own in the dark.
      const fit = link.preview!,
        key = fit.hull
      if (show?.key !== key) {
        show?.model.dispose()
        show = { key, model: new ShipModel(fit.hull, fit.paint) }
        w.scene.add(show.model.root)
      }
      show.model.repaint(fit.paint)
      const h = hulls[fit.hull]
      orbit += dt * 0.12
      show.model.root.visible = true
      show.model.root.position.set(0, 2000, 0)
      show.model.update(
        {
          thr: 0.25,
          boost: 0,
          hurt: 0,
          lost: 0,
          combat: Math.sin(t * 0.5) > 0.4,
          landed: false,
          shieldHit: 0,
        },
        dt,
        t,
      )
      const c = w.camera,
        d = h.length * 1.5 * (link.spin + 0.45)
      c.near = 0.3
      c.far = 16000
      c.fov = 42
      // Shifted aside, so the menu does not cover the ship.
      c.position.set(Math.sin(orbit) * d, 2000 + d * 0.3, Math.cos(orbit) * d)
      c.lookAt(0, 2000, 0)
      a.set(1, 0, 0)
        .applyQuaternion(c.quaternion)
        .multiplyScalar(d * 0.16)
      c.position.sub(a)
      c.updateProjectionMatrix()
      w.focus = new T.Vector3(0, 2000, 0)
      w.shadowRadius = h.length
      overlay.begin(w.canvas.clientWidth, w.canvas.clientHeight)
    }
    // ---- Marks ----
    function marks(v: View, mine: Craft | undefined) {
      const out: Mark[] = [],
        blips: Blip[] = [],
        me = v.me
      if (mine && me.seat && me.jump?.[1] !== 1) {
        const m = outer.matrixWorld,
          put = (x: number, y: number, z: number) => new T.Vector3(x, y, z).applyMatrix4(m),
          from = mine.pos,
          inv = q.copy(mine.q).invert(),
          reach = 3200
        const blip = (p: T.Vector3, color: string, big = false) => {
          a.copy(p).sub(from).applyQuaternion(inv)
          const l = Math.hypot(a.x, a.z) || 1,
            k = Math.min(1, l / reach)
          blips.push({ x: (a.x / l) * k, y: (a.z / l) * k, up: a.y / reach, color, big })
        }
        const st = stationOf(me.sector)
        if (st) {
          const s = stations[st],
            p = a.set(...s.at).clone()
          out.push({
            p: put(...s.at),
            kind: 'nav',
            color: side[s.side],
            text: s.name,
            sub: km(p.distanceTo(from)),
          })
          blip(p, side[s.side], true)
        }
        const gateAt = new T.Vector3(...orbitGate)
        out.push({
          p: put(...orbitGate),
          kind: 'nav',
          color: '#8ff0ff',
          text: planets[me.sector].name + ' orbit',
          sub: km(gateAt.distanceTo(from)),
        })
        blip(gateAt, '#8ff0ff', true)
        for (const s of sector(me.sector).signals) {
          const p = new T.Vector3(...s.at),
            d = p.distanceTo(from)
          if (d < 2600)
            out.push({
              p: put(...s.at),
              kind: 'nav',
              color: '#d9b8ff',
              text: d < 900 ? s.name : 'Unknown signal',
              sub: km(d),
              faint: true,
            })
        }
        link.target = undefined
        let near = 0.9
        for (const c of fleet.crafts.values()) {
          if (c === mine || c.v.f & S.parked) continue
          const d = c.pos.distanceTo(from),
            foe = !!(c.v.f & S.hostile),
            h = hulls[c.v.k],
            locked = v.cool?.lock === c.id,
            color = foe ? '#ff6f5c' : side[c.v.s],
            looked = a.copy(c.pos).sub(from).normalize().dot(helm.aim)
          if (d < 1900 && looked > near && !c.v.o) {
            near = looked
            link.target = c.id
          }
          blip(c.pos, color, h.length > 150)
          if (d > 5200 && !(c.v.f & S.target)) continue
          const show = locked || foe || c.v.f & (S.target | S.held | S.disabled) || d < 1100
          if (!show) continue
          const state =
            c.v.f & S.disabled
              ? 'Drifting'
              : c.v.f & S.held
                ? 'Holding'
                : c.v.f & S.inspected
                  ? 'Cleared'
                  : ''
          out.push({
            p: put(c.pos.x, c.pos.y, c.pos.z),
            kind: locked ? 'lock' : foe ? 'foe' : 'ship',
            color: c.v.f & S.target ? '#ffd25a' : color,
            size: h.radius,
            text: c.v.u,
            sub: [state, km(d)].filter(Boolean).join(' · '),
            hp: locked || (foe && d < 1600) || c.v.h < 0.98 ? c.v.h : undefined,
            shield: c.v.e,
            lockT: v.cool?.lockT,
            edge: locked || (foe && d < 1500) || !!(c.v.f & S.target),
            faint: !locked && !foe && !state && d > 700,
          })
        }
        if (v.cool?.lock) link.target = v.cool.lock
        if (pips.pip) out.push({ p: put(pips.pip.x, pips.pip.y, pips.pip.z), kind: 'lead', color: '#ffe08a' })
        const g = goal()
        if (g && g.planet === me.sector)
          out.push({
            p: put(...g.at),
            kind: 'job',
            color: '#ffd25a',
            text: g.name,
            sub: km(Math.hypot(g.at[0] - from.x, g.at[1] - from.y, g.at[2] - from.z)),
            edge: true,
          })
      } else if (feet && !me.seat?.startsWith('gun')) {
        const j = tracked(v),
          s = j?.steps[j.now]
        if (s?.at && s.at.place === me.place) {
          const y = feet.terrain.floor(s.at.x, s.at.z, 900),
            p = new T.Vector3(s.at.x, y + 2.6, s.at.z)
          out.push({
            p,
            kind: 'job',
            color: '#ffd25a',
            text: s.at.town ? townName(s.at.town) : undefined,
            sub: km(p.distanceTo(w.camera.position)),
            edge: true,
          })
        }
        for (const p of v.crew)
          if (p.id !== me.id && p.place === me.place) {
            const o = crowd.bodies.get(p.id)
            if (o && o.v.f & F.down)
              out.push({
                p: a
                  .copy(o.pos)
                  .setY(o.pos.y + 1)
                  .clone(),
                kind: 'mate',
                color: '#ff6f5c',
                text: p.name + ' needs help',
                size: 0.8,
                edge: true,
              })
          }
        for (const o of crowd.bodies.values())
          if (
            o.v.f & F.target &&
            !(o.v.f & F.captive) &&
            (o.v.k !== 'citizen' || s?.at?.place === me.place || o.pos.distanceTo(w.camera.position) < 16)
          )
            out.push({
              p: a
                .copy(o.pos)
                .setY(o.pos.y + 2.2)
                .clone(),
              kind: 'job',
              color: '#ffd25a',
              sub: km(o.pos.distanceTo(w.camera.position)),
              faint: false,
            })
          else if (o.v.f & F.mark)
            out.push({
              p: a
                .copy(o.pos)
                .setY(o.pos.y + 1)
                .clone(),
              kind: 'foe',
              color: '#7fffd8',
              size: 1,
            })
        if (world) {
          const g = ground(world.id)
          for (const t of g.towns) {
            const d = Math.hypot(t.x - feet.x, t.z - feet.z),
              tv = v.towns.find((o) => o.id === t.id)
            if (d > 130)
              out.push({
                p: new T.Vector3(t.x, g.height(t.x, t.z) + 26, t.z),
                kind: 'town',
                color: side[tv?.side ?? 'free'],
                text: t.name,
                sub: km(d),
                faint: d > 900,
              })
            const r = 420
            const rx = (t.x - feet.x) / r,
              rz = (t.z - feet.z) / r,
              c = Math.cos(feet.yaw),
              n = Math.sin(feet.yaw),
              x = rx * c - rz * n,
              z = rx * n + rz * c,
              l = Math.hypot(x, z)
            blips.push({
              x: x / Math.max(1, l),
              y: z / Math.max(1, l),
              up: 0,
              color: side[tv?.side ?? 'free'],
              big: true,
            })
          }
          for (const o of crowd.bodies.values()) {
            const r = 420,
              rx = (o.pos.x - feet.x) / r,
              rz = (o.pos.z - feet.z) / r,
              c = Math.cos(feet.yaw),
              n = Math.sin(feet.yaw)
            if (o.v.f & (F.hostile | F.mark) || o.v.k === 'player')
              blips.push({
                x: rx * c - rz * n,
                y: rx * n + rz * c,
                up: 0,
                color: o.v.f & F.hostile ? '#ff6f5c' : '#9fe6ff',
              })
          }
        }
        if (link.prompt?.key.startsWith('spot:')) {
          const s = spots(v).find((o) => 'spot:' + o.id === link.prompt!.key)
          if (s && s.kind !== 'pad')
            out.push({ p: new T.Vector3(s.x, (s.y ?? feet.y) + 1.35, s.z), kind: 'spot', color: '#eaf7ff' })
        }
      }
      return { out, blips }
    }
    const spots = (v: View) => {
      const [kind, id] = v.me.place.split(':')
      if (kind === 'planet') return ground(id as PlanetId).spots
      if (kind === 'station') return decks[id as StationId].spots
      const h = v.s.find((s) => s.i === id)?.k
      return h && hulls[h].deck ? decks[hulls[h].deck!].spots : []
    }
    function gauge(v: View, mine: Craft | undefined, t: number) {
      overlay.begin(w.canvas.clientWidth, w.canvas.clientHeight)
      if (link.panel || w.props.paused) return
      const { out, blips } = marks(v, mine)
      w.camera.updateMatrixWorld()
      overlay.scope(tool() === 'sniper' && feet && !v.me.seat ? feet.aim : 0)
      overlay.marks(out, w.camera)
      const me = v.me
      if (mine && me.seat && me.jump?.[1] !== 1) {
        overlay.flight(
          me.seat === 'pilot' ? helm.stick.x : 0,
          me.seat === 'pilot' ? helm.stick.y : 0,
          !!pips.on,
          helm.boost,
        )
        overlay.radar(blips, '3.2 km')
      } else if (feet && !me.beam && me.down <= 0) {
        if (!feet.ride || vehicles[feet.ride.kind].guns)
          overlay.cross(
            tool() === 'saber' ? 'saber' : link.drawn ? 'gun' : 'dot',
            clamp(feet.speed / 9 + kick * 0.6 - feet.aim * 0.5, 0, 1),
            clamp(1 - (t - link.hitAt) * 5, 0, 1),
            clamp(1 - (t - link.killAt) * 2.6, 0, 1),
            !!hot,
          )
        if (world) overlay.radar(blips, '420 m')
      }
      overlay.hurts(
        link.hurts
          .filter((h) => t - h.t < 1.1)
          .map((h) => ({ a: h.a + Math.PI / 2, k: 1 - (t - h.t) / 1.1 })),
      )
    }
    let hot: Body | undefined
    // ---- Every frame ----
    // Rooms bake their own light, so the sun only needs shadows outdoors.
    const shade = (on: boolean) => {
      w.light.shadow.intensity = on ? 1 : 0
      w.renderer.shadowMap.autoUpdate = on
    }
    return (dt, t) => {
      now = t
      shade(true)
      const v = w.props.state as View
      w.pointer = !link.panel && !!v?.me?.ready
      if (!v?.me?.ready || !link.profile) {
        view = undefined
        place = ''
        title(dt, t)
        link.ready = true
        return
      }
      const me = v.me
      if (releaseAt && holding && now - holdAt > releaseAt && !w.keys.has('KeyE')) {
        releaseAt = 0
        endHold(true)
      }
      if (v !== view) {
        view = v
        fleet.sync(v.s, t, me.ship)
        // The place only changes once the light covers the screen.
        if (me.place !== place) {
          place = me.place
          arrive(v)
          crowd.sync(v, t)
          tp = -1
        } else crowd.sync(v, t)
        if (me.tp !== tp) {
          tp = me.tp
          land(v)
        }
        link.auto = helm.course?.name ?? ''
      }
      if (helm.course && me.seat !== 'pilot') helm.course = undefined
      if (w.keys.has('KeyQ')) lastPower = 0
      if (w.keys.has('KeyG')) lastPower = 1
      // Prepare the next world under the light, where a long frame does not show.
      if (me.beam) {
        const k = me.beam[1]
        link.beam = k < 0.45 ? clamp(k / 0.4, 0, 1) ** 1.6 : clamp((1 - k) / 0.32, 0, 1)
        if (k > 0.4 && me.beam[0].startsWith('planet:') && world?.id !== me.beam[0].slice(7))
          openPlanet(me.beam[0].slice(7) as PlanetId)
      } else link.beam = Math.max(0, link.beam - dt * 2.4)
      if (world && place.startsWith('planet:') && !world.view.ready) link.beam = Math.max(link.beam, 0.999)
      const space = !place.startsWith('planet:'),
        mine = place.startsWith('ship:') ? fleet.crafts.get(me.ship ?? '') : undefined,
        seat = me.seat,
        camera = w.camera
      if (seat !== seated) {
        seated = seat ?? ''
        gunYaw = gunPitch = 0
        link.tell()
      }
      if (link.preview && space) {
        outer.visible = false
        crowd.root.visible = false
        if (deck) deck.view.root.visible = false
        garage(dt, t)
        outer.visible = true
        cosmos.update(dt, t, b.set(0, 0, 0).clone(), a.set(0, 0, 0), q.identity())
        fleet.show(false)
        cosmos.show(true)
        return
      }
      if (show) {
        show.model.dispose()
        show = undefined
      }
      outer.visible = space
      if (!space) {
        if (world) {
          fleet.own = undefined
          crowd.root.visible = true
          if (deck) (deck.view.dispose(), (deck = undefined))
          onFoot(dt, t, v)
          steps0 = t
          camera.near = 0.06
          camera.far = 4000
          w.focus = a.set(feet!.x, feet!.y, feet!.z).clone()
          w.shadowRadius = 62
          crowd.update(dt, t, camera.position, feet!.ride?.id)
          world.view.update(dt, t, camera.position)
          for (const o of v.towns) if (o.id.startsWith(world.id)) world.view.banner(o.id, o.side)
          const foes = v.a.some((o) => o.f & F.hostile && Math.hypot(o.x - me.x, o.z - me.z) < 60)
          battle = foes ? Math.min(6, battle + dt * 3) : Math.max(0, battle - dt)
          music(
            battle > 1
              ? 'battle'
              : {
                  solace: 'cozy',
                  kharat: 'wastes',
                  veyra: 'medieval',
                  nerith: 'ocean',
                  morrow: 'wastes',
                  hyoth: 'space',
                }[world.id],
            battle > 1 ? 0.7 : 0.6,
          )
          for (const [id, kind, gain] of [
            [
              'air',
              'wind',
              { solace: 0.05, kharat: 0.12, veyra: 0.05, nerith: 0.12, morrow: 0.09, hyoth: 0.16 }[world.id],
            ],
            ['wet', 'rain', world.id === 'nerith' ? 0.14 : 0],
            ['lava', 'fire', world.id === 'morrow' ? 0.1 : 0],
          ] as const)
            w.audio.loop(id, kind, { gain })
          w.audio.loop('hull', 'jet', { gain: 0 })
          w.audio.loop('burn', 'rocket', { gain: 0 })
          w.audio.loop('room', 'hum', { gain: 0 })
        }
        w.look.rush = lerp(w.look.rush, feet?.ride && Math.abs(feet.ride.v) > 40 ? 0.15 : 0, dt * 4)
      } else if (!place.startsWith('station:') && !mine) {
        // The ship has not arrived on this screen yet.
        link.beam = Math.max(link.beam, 0.6)
      } else {
        for (const [id, kind] of [
          ['air', 'wind'],
          ['wet', 'rain'],
          ['lava', 'fire'],
        ] as const)
          w.audio.loop(id, kind, { gain: 0 })
        cosmos.enter(me.sector)
        const key = 'space' + me.sector
        // The next planet may already hold the lights while the beam covers the screen.
        if (world && !me.beam) leavePlanet()
        if (lit !== key && !world) {
          lit = key
          cosmos.light()
        }
        const h = mine ? hulls[mine.v.k] : undefined,
          station = place.startsWith('station:') ? (place.slice(8) as StationId) : undefined,
          walking = !seat && !!feet,
          cabin = !!mine && !!h?.deck && seat === 'pilot' && link.cockpit,
          inside = walking || cabin,
          jump = me.jump
        // Hyperspace
        cosmos.warp = jump?.[1] === 0 ? lerp(cosmos.warp, jump[2], dt * 10) : 0
        if (jump?.[1] === 1) {
          if (!tunnelAt) {
            tunnelAt = t
            w.sfx('blast', undefined, { rate: 0.5, gain: 0.8 })
            w.sfx('whoosh', undefined, { rate: 0.5, gain: 1.2 })
            w.shake(0.8)
            link.beam = 0.9
            helm.course = undefined
            link.course = undefined
          }
          cosmos.tunnel = Math.min(1, (t - tunnelAt) * 3)
          if (t - tunnelAt > 0.5) cosmos.prepare(jump[0])
          w.look.aberration = 0.35
        } else {
          if (tunnelAt) {
            tunnelAt = 0
            link.beam = 0.9
            w.shake(0.6)
            w.sfx('whoosh', undefined, { rate: 0.7, gain: 1.2 })
          }
          cosmos.tunnel = 0
          w.look.aberration = lerp(w.look.aberration, cosmos.warp * 0.3, dt * 6)
        }
        w.audio.loop('warp', 'jet', {
          gain: jump ? (jump[1] ? 0.3 : jump[2] * 0.3) : 0,
          freq: jump?.[1] ? 46 : 40 + (jump?.[2] ?? 0) * 190,
        })
        // Ships first: everything else hangs on where mine is.
        if (mine && seat === 'pilot') atHelm(dt, t, v, mine)
        else fleet.own = undefined
        fleet.show(!station)
        cosmos.root.visible = true
        if (station) fleet.eye.set(...stations[station].at)
        fleet.update(dt, t, !!mine && !h?.deck && link.cockpit && seat === 'pilot')
        if (inside) {
          // The room stands still and space turns around it.
          if (mine) m4.compose(mine.pos, mine.q, one).invert()
          else
            m4.makeTranslation(
              -stations[station!].at[0],
              -stations[station!].at[1],
              -stations[station!].at[2],
            )
          m4.decompose(outer.position, outer.quaternion, outer.scale)
        } else {
          outer.position.set(0, 0, 0)
          outer.quaternion.identity()
          outer.scale.set(1, 1, 1)
        }
        outer.updateMatrixWorld(true)
        mine?.model?.show(!inside)
        if (inside) shade(false)
        if (cosmos.station) cosmos.station.root.visible = !station
        if (inside) {
          const paint = mine
              ? fleet.fitOf(mine.v).paint
              : fleet.fitOf({ i: '', k: 'hauler', s: 'free', n: 0, u: '' } as Craft['v']).paint,
            id = station ?? h!.deck!,
            d = room(id, id + JSON.stringify(station ? '' : paint) + (mine?.v.s ?? ''), paint, {
              side: mine?.v.s ?? stations[station!].side,
            })
          d.view.root.visible = true
          if (walking) onFoot(dt, t, v)
          else {
            const s = d.plan.spots.find((o) => o.kind === 'pilot')!
            camera.position.set(s.x, 1.28, s.z + 0.1)
            camera.rotation.set(-0.02 - helm.stick.y * 0.1, (s.yaw ?? 0) - helm.stick.x * 0.14, 0, 'YXZ')
          }
          d.view.update(dt, t, {
            power: mine && mine.v.f & S.disabled ? 0.15 : 1,
            alarm: mine && mine.v.h < 0.35 ? 1 : 0,
            hurt: mine ? 1 - mine.v.h : 0,
            eye: camera.position,
          })
          camera.near = 0.06
          w.focus = camera.position.clone().setY(0)
          w.shadowRadius = 24
          link.aboard = zoneAt(d.plan, feet?.x ?? 0, feet?.z ?? 0)?.name ?? ''
        } else {
          if (deck) deck.view.root.visible = false
          link.aboard = ''
          if (seat === 'pilot' && mine) {
            if (link.cockpit) {
              const c = mine.model!.cockpit()
              if (!c.parent) mine.model!.root.parent?.add(c)
              c.visible = true
              c.position.copy(mine.pos)
              c.quaternion.copy(mine.q)
              camera.position.copy(mine.model!.eye).applyQuaternion(mine.q).add(mine.pos)
              q.setFromEuler(new T.Euler(-helm.stick.y * 0.08, -helm.stick.x * 0.12, 0, 'YXZ'))
              camera.quaternion.copy(mine.q).multiply(q)
              camera.near = 0.05
            } else {
              const c = mine.model?.cockpit
              if (c && cockpitOn) mine.model!.cockpit().visible = false
              helm.chase(dt, camera, clamp(1 + link.scope, 0.7, 1.8))
              camera.near = 0.6
            }
            cockpitOn = link.cockpit
          } else if (seat && mine) {
            atGun(dt, v, mine)
            camera.near = 0.3
          }
          w.focus = mine ? mine.pos.clone() : camera.position.clone()
          w.shadowRadius = (h?.length ?? 30) * 1.1
        }
        if (walking) {
          steps0 = t
          w.audio.loop('room', 'hum', { gain: 0.05, freq: 62 })
          w.audio.loop('hull', 'jet', { gain: mine ? 0.04 + mine.thr * 0.05 : 0, freq: 60 })
          w.audio.loop('burn', 'rocket', { gain: 0 })
        } else w.audio.loop('room', 'hum', { gain: 0 })
        camera.far = 16000
        // Eye in sector coordinates for everything that lives out there.
        const eye = a.copy(camera.position).applyMatrix4(m4.copy(outer.matrixWorld).invert()).clone()
        fleet.eye.copy(eye)
        cosmos.update(dt, t, eye, mine?.vel ?? b.set(0, 0, 0), mine?.q ?? q.identity())
        w.sunDir = sunOf(me.sector).applyQuaternion(outer.quaternion)
        w.pipe.sun.copy(w.sunDir)
        crowd.root.visible = walking || cabin
        crowd.update(dt, t, camera.position)
        if (avatar && !walking) avatar.root.visible = false
        if (hands && !walking) hands.root.visible = false
        if (seat === 'pilot' && mine) {
          camera.fov = fov
          const save = camera.position.clone(),
            turn = camera.quaternion.clone()
          if (cabin) {
            camera.position.copy(eye)
            camera.quaternion.premultiply(mine.q)
          }
          pips = helm.target(
            camera,
            camera.aspect,
            camera.fov,
            fleet.crafts,
            mine.id,
            shotSpeed(fleet.fitOf(mine.v)),
            v.cool?.lock,
          )
          camera.position.copy(save)
          camera.quaternion.copy(turn)
        } else if (!seat) pips = {}
        const foes =
          mine &&
          v.s.some(
            (s) => s.f & S.hostile && Math.hypot(s.x - mine.pos.x, s.y - mine.pos.y, s.z - mine.pos.z) < 2200,
          )
        battle = foes ? Math.min(6, battle + dt * 3) : Math.max(0, battle - dt)
        music(battle > 1 ? 'battle' : station === 'lantern' ? 'lofi' : 'space', battle > 1 ? 0.75 : 0.7)
      }
      camera.fov = fov
      camera.updateProjectionMatrix()
      // Low health pulses red at the edge of the screen.
      const low = me.down > 0 ? 0.7 : clamp(0.4 - me.hp / me.max, 0, 0.4) * (1 + 0.4 * Math.sin(t * 6))
      w.look.hurt = lerp(w.look.hurt, low + body.hurt * 0.35, dt * 10)
      w.look.saturation = lerp(w.look.saturation, me.down > 0 ? 0.25 : 1.1, dt * 3)
      link.prompt = offers(v, feet, spots(v), crowd, fleet, link)
      hot = feet && !seat && link.drawn ? sight(90).on : undefined
      if (hot && !(hot.v.f & F.hostile)) hot = undefined
      if (!w.props.paused) gauge(v, mine, t)
      link.ready = true
    }
  }
let cockpitOn = false
const one = new T.Vector3(1, 1, 1)
export const tracked = (v: View): JobView | undefined => v.jobs.find((j) => j.id === v.me.track) ?? v.jobs[0]
export const townName = (id: string) => {
  const [p, i] = id.split(':')
  return planets[p as PlanetId]?.towns[+i] ?? 'Town'
}
export type { Quat }
