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
  type Side,
  type StationId,
  type Tool,
  type V3,
} from './data'
import { Cosmos, sunOf } from './cosmos'
import { Crowd, type Body } from './crowd'
import { areaAt, decks, zoneAt } from './decks'
import { DeckView } from './deckview'
import { Feet } from './feet'
import { boltColor } from './field'
import { Fleet, shotSpeed, type Craft } from './fleet'
import { specOf, type Quat } from './flight'
import { ground, prepare } from './ground'
import { GunFeel } from './gunfeel'
import { Helm } from './helm'
import { offers } from './offers'
import { Moods, areaOf } from './moods'
import { Overlay, type Blip, type Mark } from './overlay'
import { PlanetView } from './planetview'
import { actionOf, keyOf, prefs } from './prefs'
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
      moods = new Moods(w),
      fleet = new Fleet(w),
      crowd = new Crowd(w),
      helm = new Helm(),
      overlay = new Overlay(w.canvas.parentElement!),
      feel = new GunFeel()
    w.camera.add(feel.rig)
    link.first = prefs().startFirst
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
      stowed = false, // hidden on purpose, also in first person
      blocking = false,
      usingAt = 0,
      holding = '',
      wanted = false, // the use key is down and has not done anything yet
      reached = 0, // how far the server says the hold came
      longHold = false,
      lostAt = 0,
      offered = '',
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
      ventAt = -9,
      firedAt = -9,
      gunsAt = 0,
      frames = 0,
      hush = 1,
      deckSide: Side = 'free',
      aiming = false,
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
    // Hands can also hold a borrowed weapon, or nothing at all.
    const tool = (): Tool | null => (view?.me.ready ? view.me.tool : (link.profile?.gear.tool ?? 'rifle'))
    const gun = () => {
      const k = tool()
      return k && k !== 'saber' ? guns[k] : undefined
    }
    const typing = () => !!link.panel || w.props.paused
    const shake = (n: number) => w.shake(n * prefs().shake)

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
          shake(Math.min(0.5, 0.12 + e.n * 0.008))
          return w.sfx('thud', undefined, { gain: 0.5 })
        }
        case 'cooled':
          if (e.ok) {
            link.hot = 0
            ventAt = -9
          }
          return w.sfx(e.ok ? 'success' : 'error', undefined, { gain: 0.45, rate: e.ok ? 1.5 : 0.8 })
        case 'shove':
          feet?.shove(e.x, e.y, e.z)
          return shake(0.4)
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
      const set = prefs(),
        dy = set.invertY ? -e.movementY : e.movementY,
        k = set.sense * (w.camera.fov / set.fov) * (feet && feet.aim > 0.5 ? set.aimSense : 1)
      if (!view?.me.ready) return
      if (view.me.seat === 'pilot') helm.mouse(e.movementX, dy, set.sense)
      else if (view.me.seat?.startsWith('gun:')) {
        gunYaw -= e.movementX * 0.0022 * k
        gunPitch = clamp(gunPitch - dy * 0.0022 * k, -1.3, 1.3)
      } else if (feet) {
        feet.look(e.movementX, dy, k)
        feel.look(e.movementX * k, dy * k)
      }
    }
    w.onLook = undefined
    const startHold = (key: string, need: number) => {
      holding = key
      holdAt = now
      // Quick actions finish even when the key is only tapped.
      releaseAt = need < 0.35 ? 0.45 : 0
      wanted = false
      reached = 0
      longHold = need > 0.35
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
      if (me.dead !== undefined) return
      const act = actionOf(k)
      if (act === 'aid') {
        // Pressed a little early? The hold starts as soon as there is something to use.
        wanted = true
        if (link.prompt?.key && link.prompt.press !== 'H') startHold(link.prompt.key, link.prompt.need)
        return
      }
      if (act === 'map') return link.open('map')
      if (act === 'jobs') return (send({ type: 'board' }), link.open('jobs'))
      if (act === 'crew') return link.open('crew')
      if (act === 'kit') return link.open('kit')
      if (act === 'look' && !me.down) return link.open('wardrobe')
      if (act === 'help' || k === 'Slash') return link.open('help')
      if (act === 'view') {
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
      if (me.down > 0) return
      if (me.rest) {
        // Any wish to move gets you up again.
        if (act === 'sit' || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(k)) send({ type: 'stand' })
        return
      }
      if (act === 'beam' && me.place.startsWith('planet:')) return startHold('beamup', 2.2)
      if (act === 'beam' && !me.seat) return startHold('ride', 1.5)
      if (k === 'KeyC' && prefs().crouchToggle && feet) feet.sneak = !feet.sneak
      if (act === 'sit') {
        if (!feet?.ground) return
        const n = bench()
        bodyYaw = feet.yaw
        move(true)
        return send({ type: 'rest', at: n < 0 ? 'floor' : 'bench', n })
      }
      if (act === 'helmet') {
        w.sfx('servo', undefined, { gain: 0.5, rate: 1.9 })
        return send({ type: 'helmet', on: me.bare })
      }
      if (act === 'drop') {
        if (!me.tool) return
        move(true)
        w.sfx('thud', undefined, { gain: 0.3, rate: 1.6 })
        return send({ type: 'putdown' })
      }
      if (act === 'vent') {
        if (!gun() || (!me.vent && link.hot < 0.08)) return
        if (!me.vent) ventAt = now
        send({ type: 'vent' })
        return me.vent ? undefined : w.sfx('reload', undefined, { gain: 0.5 })
      }
      if (act === 'draw' || k === 'Digit1') {
        if (!me.tool) return
        // In first person the weapon stays in view between fights, until you hide it yourself.
        link.drawn = link.first ? stowed : !link.drawn
        stowed = !link.drawn
        calmAt = link.drawn ? 1e9 : 0
        send({ type: 'draw', on: link.drawn })
        return w.sfx(tool() === 'saber' ? (link.drawn ? 'power' : 'powerdown') : 'servo', undefined, {
          gain: 0.5,
          rate: 1.6,
        })
      }
      if (k === 'Mouse2' && prefs().aimToggle && gun()) aiming = !aiming
      if (act === 'power1' || act === 'power2') {
        const i = act === 'power1' ? 0 : 1,
          p = link.profile?.gear.powers[i]
        if (!p) return
        usingAt = now
        lastPower = i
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
      const emote = { Digit2: 'wave', Digit3: 'cheer', Digit4: 'dance', Digit5: 'hail' }[k]
      if (emote) send({ type: 'emote', e: emote })
    }
    w.onUp = (k) => {
      const act = actionOf(k)
      if (act === 'aid') wanted = false
      if (act === 'aid' || act === 'beam') endHold()
      if (act === 'power1') send({ type: 'power', i: 0, on: false })
      if (act === 'power2') send({ type: 'power', i: 1, on: false })
      if (k === 'Mouse2' && blocking) {
        blocking = false
        send({ type: 'block', on: false })
      }
    }
    w.onWheel = (d) => {
      if (link.preview) link.spin = clamp(link.spin * (d > 0 ? 1.1 : 0.9), 0.4, 1.6)
      else link.scope = clamp(link.scope + (d > 0 ? 0.1 : -0.1), -0.5, 0.8)
    }
    // The nearest free cushion, or -1 for the floor.
    function bench() {
      const seats = deck && !view!.me.place.startsWith('planet:') ? deck.plan.seats : undefined
      let best = -1,
        near = 2.1
      seats?.forEach((s, i) => {
        const d = Math.hypot(s.x - feet!.x, s.z - feet!.z)
        if (d >= near) return
        for (const p of crowd.bodies.values()) if (Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 0.5) return
        near = d
        best = i
      })
      return best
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
      link.pin = undefined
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
      aiming = false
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
      const held = tool(),
        key = JSON.stringify([p.look, held])
      if (key === worn) return
      worn = key
      body.id = crowd.me = view.me.id
      if (avatar) avatar.set(p.look, held)
      else {
        avatar = new Avatar(p.look, held)
        crowd.root.add(avatar.root)
        body.avatar = avatar
      }
      if (hands) hands.set(p.look, held)
      else {
        hands = new Hands(p.look, held)
        feel.rig.add(hands.root)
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
        down: me.down > 0 || me.dead !== undefined,
        dead: me.dead !== undefined,
        aid: me.aid?.[1] ?? 0,
        rest: me.rest ?? 'none',
        seatY: me.rest === 'bench' ? cushion() : undefined,
        bare: me.bare,
        empty: me.empty,
        heat: link.hot,
        held: (['none', 'choke', 'freeze', 'whip', 'cuffed'] as const)[me.held] ?? 'none',
        jet: f.jet,
      })
    }
    const cushion = () =>
      deck?.plan.seats?.find((s) => Math.hypot(s.x - feet!.x, s.z - feet!.z) < 0.4)?.y ?? 0.46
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
      if (me.vent || now - ventAt < 0.25) return 'reload'
      const g = link.profile?.gear.powers
      if (!g || !usingAt) return 'none'
      for (const [i, k] of [keyOf('power1'), keyOf('power2')].entries()) {
        const held = powers[g[i]].hold && w.keys.has(k) && me.energy > 2
        if (held) return acting[g[i]] ?? 'none'
      }
      if (t - usingAt < 0.6) {
        return acting[g[lastPower]] ?? 'none'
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
        if (p.v.f & F.dead) continue
        const tall = p.v.f & F.down ? 0.8 : (p.avatar?.height ?? p.beast) ? 2.2 : 1.8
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
      if (me.down > 0 || me.dead !== undefined || me.held || me.beam) return
      if (t === 'saber') {
        if (me.rest || !press || now - swingAt < 0.38 || blocking) return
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
      const g = gun()
      if (!press || !g || me.rest || now < shotAt || me.vent || now - ventAt < 0.25) return
      const fast = me.shield ? 1.35 : 1
      // Keeping the rhythm between frames makes automatic fire sound and feel even.
      shotAt = Math.max(shotAt + 1 / (g.rate * fast), now + 0.5 / (g.rate * fast))
      firedAt = now
      calmAt = now + 7
      link.drawn = true
      f.hush = 0.32
      bodyYaw = f.yaw
      const from = new T.Vector3(f.x, f.y + 1.4, f.z)
      if (f.first) hands?.muzzle(from)
      else avatar?.muzzle(from)
      if (!Number.isFinite(from.x) || from.distanceTo(b.set(f.x, f.y + 1.3, f.z)) > 1.9)
        from.set(f.x, f.y + 1.4, f.z)
      const { at } = sight(g.range)
      a.copy(at).sub(from).normalize()
      const dir = a.clone()
      move(true)
      send({
        type: 'fire',
        d: [r3(dir.x), r3(dir.y), r3(dir.z)],
        x: r2(from.x),
        y: r2(from.y),
        z: r2(from.z),
      })
      // Show the shot now. The server decides what it hits.
      const wide = g.spread * (f.aim > 0.5 ? 0.35 : 1)
      for (let i = 0; i < g.pellets; i++) {
        b.copy(dir)
        b.x += (Math.random() - 0.5) * wide * 2
        b.y += (Math.random() - 0.5) * wide * 2
        b.z += (Math.random() - 0.5) * wide * 2
        b.normalize()
        const far = f.terrain.ray(from.x, from.y, from.z, b.x, b.y, b.z, g.range)
        crowd.fx(['b', from.x, from.y, from.z, b.x, b.y, b.z, g.speed, far, glow(), me.id], true)
      }
      kick = 1
      feel.fire(g.heavy, f.aim, w.props.reducedMotion ? 0 : prefs().shake)
      link.hot += g.heat * (1 - 0.1 * (link.profile?.stats.stash ?? 0))
      shake(g.heavy * 0.07)
      if (link.hot >= 0.995) {
        link.hot = 1
        ventAt = now
        w.sfx('empty', undefined, { gain: 0.8, rate: 0.7 })
        w.sfx('reload', undefined, { gain: 0.6, rate: 0.7 })
      }
      void dt
    }
    const glow = () => boltColor[link.profile!.faction]
    // The gauge runs ahead of the server and drifts back to its number.
    function heat(dt: number, me: View['me']) {
      const g = gun()
      if (!g) return void (link.hot = 0)
      if (me.vent) link.hot = Math.min(link.hot, Math.max(0, me.hot))
      else if (now - firedAt > 0.45) link.hot = Math.max(0, link.hot - g.cool * dt)
      const off = me.hot - link.hot
      if (Math.abs(off) > 0.12 && now - firedAt > 0.3) link.hot += off * Math.min(1, dt * 8)
      // Hot metal steams.
      if ((me.vent || link.hot > 0.75) && Math.random() < dt * (me.vent ? 26 : 9)) {
        const at = f0
        if (feet!.first) hands?.muzzle(at)
        else avatar?.muzzle(at)
        if (Number.isFinite(at.x))
          w.fx.burst('smoke', at.x, at.y, at.z, { n: 1, size: 0.09, life: 0.7, speed: 0.4, dir: [0, 1, 0] })
      }
    }
    const f0 = new T.Vector3()
    // ---- Frames ----
    function onFoot(dt: number, t: number, v: View) {
      const me = v.me,
        f = feet!,
        p = link.profile
      if (!p) return
      dress()
      const gone = me.dead !== undefined,
        frozen = me.held > 0 || gone || !!me.beam || !!me.rest
      link.driver = false
      if (f.ride) {
        const c = crowd.wheels.get(f.ride.id),
          driver = c?.v.d === me.id
        link.driver = driver
        if (driver) {
          const quick = w.keys.has('ShiftLeft') && !typing()
          if (f.drive(dt, typing() ? 0 : w.steer, typing() ? 0 : w.throttle, quick)) {
            crashed = true
            shake(0.6)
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
        const aim =
          (prefs().aimToggle ? aiming : w.keys.has('Mouse2')) && !!gun() && !typing() && !frozen && !me.down
        f.aim += ((aim ? 1 : 0) - f.aim) * (1 - Math.exp(-dt * 19))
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
          me.down > 0,
        )
        if (me.held > 0 || gone || me.rest) {
          // The server moves people who cannot move themselves.
          f.x += (me.x - f.x) * Math.min(1, dt * 10)
          f.y += (me.y - f.y) * Math.min(1, dt * 10)
          f.z += (me.z - f.z) * Math.min(1, dt * 10)
        }
        steps(t, f)
      }
      if (!typing()) attack(dt, me)
      heat(dt, me)
      link.aim = f.aim
      link.yaw = f.yaw
      if (me.down > 0 && !wasDown) w.sfx('fail', undefined, { gain: 0.6 })
      wasDown = me.down > 0
      if (link.drawn) stowed = false
      if (link.drawn && now > calmAt && !blocking) {
        link.drawn = false
        send({ type: 'draw', on: false })
      }
      // The body faces the fight, or the way it walks.
      const fight = link.drawn || f.aim > 0.3 || (holding !== '' && me.hold !== undefined),
        want = f.ride ? f.ride.yaw : fight ? f.yaw : f.speed > 0.4 ? f.yaw + f.dir : bodyYaw
      bodyYaw += gap(want, bodyYaw) * (1 - Math.exp(-dt * (fight ? 20 : 11)))
      f.height = avatar?.height ?? 1.8
      f.first = (link.first || (tool() === 'sniper' && f.aim > 0.5)) && !me.down && !gone && !me.rest
      f.camera(
        dt,
        w.camera,
        tool() === 'saber' ? 'saber' : 'gun',
        1 + link.scope + (gone ? 0.5 : 0),
        w.props.reducedMotion,
      )
      feel.update(dt, {
        aim: f.aim,
        speed: f.speed,
        strafe: Math.sin(-f.dir),
        ground: f.ground,
        landed: f.landed,
        crouch: f.crouch,
        still: w.props.reducedMotion,
      })
      w.camera.rotation.x = clamp(w.camera.rotation.x + feel.pitch, -1.5, 1.5)
      w.camera.rotation.y += feel.yaw
      const zoom = gun()?.zoom ?? 1,
        run = f.speed > 7 ? 5 : 0
      // A wide setting only widens the hip view. Sights keep their magnification.
      const base = prefs().fov - (f.first ? 0 : 6)
      fov = lerp(
        fov,
        (f.ride ? base + Math.abs(f.ride.v) * 0.2 : base + run) / (1 + (zoom - 1) * f.aim),
        dt * 14,
      )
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
          hands.root.visible = f.first && !f.ride && f.aim < (tool() === 'sniper' ? 0.5 : 2)
          if (hands.root.visible) hands.pose({ ...look, drawn: !stowed }, dt, t)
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
        shake(clamp(f.landed / 60, 0, 0.35))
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
        const berth = !!(mine.v.f & S.docked),
          keys = typing() || berth ? none : w.keys
        if (berth)
          helm.take(mine.v.x, mine.v.y, mine.v.z, mine.v.q, [0, 0, 0], 0, v.cool?.fuel ?? helm.spec.fuel)
        const bang = helm.step(dt, keys, me.sector, mine.v.l, 1 - mine.v.h, fleet.crafts, mine.id, dead)
        if (bang > 30) {
          shake(0.7)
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
        if (world && link.pin) {
          const { x, z } = link.pin,
            d = Math.hypot(x - feet.x, z - feet.z)
          if (d < 12) link.pin = undefined
          else
            out.push({
              p: new T.Vector3(x, ground(world.id).height(x, z) + 4, z),
              kind: 'nav',
              color: '#ffe08a',
              text: 'Your mark',
              sub: km(d),
            })
        }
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
      } else if (feet && !me.beam && me.down <= 0 && me.dead === undefined && !me.rest) {
        if (!feet.ride || vehicles[feet.ride.kind].guns)
          overlay.cross(
            tool() === 'saber'
              ? 'saber'
              : gun() && (link.drawn || (link.first && !stowed))
                ? prefs().sight
                : 'none',
            clamp(feet.speed / 9 + kick * 0.5 - feet.aim * 0.6, 0, 1),
            clamp(1 - (t - link.hitAt) * 5, 0, 1),
            clamp(1 - (t - link.killAt) * 2.6, 0, 1),
            !!hot,
          )
        if (gun()) overlay.heat(link.hot, me.vent, t)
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
      // The first picture waits for its shaders, which compile in the background.
      if (++frames === 1) w.hold = true
      if (frames === 2) void w.pipe.prepare(w.scene, w.camera, w.scene).then(() => (w.hold = false))
      shade(true)
      w.audio.mix(prefs().master * prefs().effects, prefs().master * prefs().music)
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
      // Build the world below a little every frame, so beaming down does not stutter.
      if (!me.place.startsWith('planet:')) {
        const to = me.jump?.[0] ?? me.sector
        if (to) prepare(to, 2)
      }
      if (releaseAt && holding && now - holdAt > releaseAt && !w.keys.has(keyOf('aid'))) {
        releaseAt = 0
        endHold(true)
      }
      // Keep asking while the key is down. Lag, a bump or a step out of reach must not need a second press.
      if (holding && longHold) {
        if (me.hold?.[0] === holding) ((reached = me.hold[1]), (lostAt = now))
        else if (reached < 0.7 && now - Math.max(holdAt, lostAt) > 0.4 && offered === holding) {
          holdAt = now
          reached = 0
          send({ type: 'hold', key: holding, on: true })
        } else if (holding.startsWith('join:') && offered.startsWith('ship:')) {
          // Joined. The same press walks you up the ramp.
          startHold(offered, 0.5)
        } else if (
          reached < 0.7 &&
          offered &&
          offered !== holding &&
          now - Math.max(holdAt, lostAt) > 0.4 &&
          holding !== 'ride' &&
          holding !== 'beamup'
        ) {
          holding = ''
          wanted = true
        }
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
      if (world && place.startsWith('planet:') && world.view.ready < 1) link.beam = Math.max(link.beam, 0.999)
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
          crowd.items(v.items, dt)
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
          w.audio.loop('hull', 'jet', { gain: 0 })
          w.audio.loop('burn', 'rocket', { gain: 0 })
        }
        w.look.rush = lerp(w.look.rush, feet?.ride && Math.abs(feet.ride.v) > 40 ? 0.15 : 0, dt * 4)
      } else if (!place.startsWith('station:') && !mine) {
        // The ship has not arrived on this screen yet.
        link.beam = Math.max(link.beam, 0.6)
      } else {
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
            shake(0.8)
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
            shake(0.6)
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
            d = room(
              id,
              (deckSide = mine?.v.s ?? stations[station!].side) &&
                id + JSON.stringify(station ? '' : paint) + (mine?.v.s ?? ''),
              paint,
              {
                side: mine?.v.s ?? stations[station!].side,
              },
            )
          d.view.root.visible = true
          if (station) d.view.setBays(v.bays, (id) => fleet.fit(id), me.own)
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
          // Nothing outside is drawn while no window is in sight.
          outer.visible = d.view.outside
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
          w.audio.loop('hull', 'jet', { gain: mine ? 0.04 + mine.thr * 0.05 : 0, freq: 60 })
          w.audio.loop('burn', 'rocket', { gain: 0 })
        } else camera.far = 16000
        // Eye in sector coordinates for everything that lives out there.
        const eye = a.copy(camera.position).applyMatrix4(m4.copy(outer.matrixWorld).invert()).clone()
        fleet.eye.copy(eye)
        cosmos.update(dt, t, eye, mine?.vel ?? b.set(0, 0, 0), mine?.q ?? q.identity())
        w.sunDir = sunOf(me.sector).applyQuaternion(outer.quaternion)
        w.pipe.sun.copy(w.sunDir)
        crowd.root.visible = walking || cabin
        crowd.update(dt, t, camera.position)
        if (walking) crowd.items(v.items, dt)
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
      // The place decides colour, air and the sound underneath.
      const spot = world
        ? areaOf(world.id, feet?.x ?? 0, feet?.z ?? 0)
        : deck && feet && !seat
          ? areaAt(deck.plan, feet.x, feet.z) + ':' + deckSide
          : 'space:' + me.sector
      moods.set(spot, !!me.beam)
      moods.update(dt)
      link.area = spot
      hush += ((link.panel ? 0.45 : 1) - hush) * Math.min(1, dt * 5)
      w.audio.loop('bed-wind', 'wind', { gain: (world ? 0.14 : 0.04) * moods.wind * hush })
      w.audio.loop('bed-hum', 'hum', { gain: 0.07 * moods.hum * hush, freq: 52 })
      w.audio.loop('bed-fire', 'fire', { gain: 0.12 * moods.fire * hush })
      w.audio.loop('bed-rain', 'rain', { gain: 0.14 * moods.rain * hush })
      w.audio.loop('bed-work', 'jet', { gain: 0.05 * moods.machines * hush, freq: 44 })
      // Far guns: a war is always going on somewhere.
      if (moods.battle > 0.05 && t > gunsAt) {
        gunsAt = t + 0.35 + Math.random() * (3.5 - 2.6 * moods.battle)
        w.sfx(Math.random() < 0.3 ? 'blast' : 'laser', undefined, {
          gain: 0.07 * moods.battle * (0.5 + Math.random()) * hush,
          rate: 0.35 + Math.random() * 0.25,
        })
      }
      // Low health pulses red at the edge of the screen.
      const low =
        me.down > 0 || me.dead !== undefined
          ? 0.3
          : clamp(0.4 - me.hp / me.max, 0, 0.4) * (1 + 0.4 * Math.sin(t * 6))
      w.look.hurt = lerp(w.look.hurt, low + body.hurt * 0.35, dt * 10)
      w.look.saturation = lerp(w.look.saturation, me.dead !== undefined ? 0 : me.down > 0 ? 0.3 : 1.1, dt * 3)
      link.prompt = offers(v, feet, spots(v), crowd, fleet, link)
      offered = link.prompt?.key ?? ''
      if (wanted && !holding && !typing() && link.prompt?.key && link.prompt.press !== 'H')
        startHold(link.prompt.key, link.prompt.need)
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
