import type { GameContext } from '../../packages/game-sdk'
import { match, clamp, gap, distance } from '../common/net'
import { board, moveCabin, nearestSeat, roles, seatPos, stand, stations, type Walker } from './cabin'
import { clearCabin } from './galley'
import { elevation } from './land'
import { destination, forecast, ports } from './plans'
import { forecastFor, systems, responsible, repairPoints } from './systems'
import { director, newRoster } from './director'
import { airframes } from './airline'
import { glideSlope, incidence, pathTarget, schoolDistance, touchdownFault, weatherAt } from './guidance'
export default (ctx: GameContext) =>
  match(ctx, (r) => {
    const route = r.options.route
    const school = route === 'final'
    const arrival = destination(r.options.destination)
    const length = Math.round(
      (route === 'express' || school ? 24600 : route === 'regional' ? 106000 : 56000) * ports[arrival].factor,
    )
    const save = ctx.load()
    const plan = forecastFor(r)
    const s = {
      ...newRoster(save),
      airlineOwner: ctx.ownerId,
      x: 0,
      school,
      y: school ? schoolDistance * glideSlope : 0,
      d: school ? length - schoolDistance : 0,
      length,
      v: school ? 89 : 0,
      power: 0,
      thrust: 0,
      yaw: 0,
      roll: 0,
      pitch: school ? incidence(89, 60, true) - glideSlope : 0,
      vertical: school ? -89 * glideSlope : 0,
      path: school ? -glideSlope : 0,
      guidance: school ? -glideSlope : 0,
      guided: false,
      rotated: false,
      handLanding: false,
      reverse: false,
      run: 0,
      retries: 0,
      retryReason: '',
      lift: 0,
      rotation: 60,
      gear: true,
      assist: true,
      flaps: true,
      lights: true,
      wingLights: true,
      beacon: true,
      sign: false,
      chimed: -5,
      fuel: 100,
      comfort: 100,
      radio: true,
      sensor: true,
      bus: true,
      alt: false,
      weather: plan.weather,
      destination: arrival,
      time: String(r.options.time ?? 'day'),
      rain: 0,
      wipers: false,
      wx: weatherAt(
        {
          weather: plan.weather,
          length,
          d: school ? length - schoolDistance : 0,
          v: 89,
          rain: 0,
          elapsed: 0,
        },
        school ? schoolDistance : length,
      ),
      ice: 0,
      antiIce: false,
      stick: 1,
      invert: false,
      cloud: forecast(plan.weather, 0, length).cloud,
      roles: {} as Record<string, string>,
      pilot: '',
      offer: '',
      log: 'Press T for takeoff thrust. The flight director will handle the climb.',
      logTime: 0,
      trim: 0,
      stabilise: false,
      quality: 0,
      phase: school ? 'Landing school' : 'Alba International',
      elapsed: 0,
      landed: false,
      wind: 0,
      incident: false,
      check: school,
      started: false,
      a: [] as Walker[],
      stall: false,
      gs: school ? 89 : 0,
      warning: '',
      manual: school ? -glideSlope : 0,
      brake: false,
      flight: route !== 'free',
      touch: 0,
      glide: school ? schoolDistance * glideSlope : 0,
      goal: school ? 89 : 0,
      weatherClock: 0,
    }
    const find = (id: string) => s.a.find((q) => q.id === id)
    const log = (text: string, id = '') => {
      s.logTime = s.elapsed
      s.log = id ? (ctx.players().find((q) => q.id === id)?.name || 'Crew') + ' · ' + text : text
      r.sound(520)
    }
    const crew = director(r, s, log, save)
    const alerts = systems(s, plan, log)
    let landed = 0,
      brakeUntil = 0,
      manualPowerUntil = 0,
      gearSelected = false,
      flapsSelected = false,
      weatherHeat = false,
      heatOverride = false,
      pilotFlare = false
    function release() {
      brakeUntil = manualPowerUntil = 0
      gearSelected = flapsSelected = false
      stick.until = 0
    }
    let stick = { x: 0, y: 0, until: 0 }

    const aim = () => s.length * (s.alt ? 0.65 : 1)
    const scores = () =>
      s.a.map(({ id }) => ({
        id,
        points: Math.round(
          (s.landed ? 380 + s.quality : 0) +
            s.comfort * 2 +
            s.fuel +
            Math.min(130, s.service * 14) +
            (s.readback ? 30 : 0) +
            s.resolved * repairPoints +
            Math.min(60, s.bestChain * 10) +
            (s.radio ? 40 : 0) +
            (s.landed && s.touch < 2.3 ? 90 : 0) +
            (s.landed && s.rotated ? 25 : 0) +
            (s.landed && s.handLanding ? 50 : 0),
        ),
        detail:
          (s.school ? 'Landing school · ' : '') +
          (s.landed ? s.medal + ' · ' + (s.alt ? 'Faro' : ports[arrival].name) : 'End of flight') +
          ' · ' +
          Math.round(s.comfort) +
          '% comfort · ' +
          s.service +
          ' served · ' +
          s.roles[id] +
          (s.earned ? ' · +' + s.earned + ' fleet credits' : ''),
      }))
    const permitted = (id: string, role: string) =>
      id === s.pilot || s.roles[id] === role || !Object.values(s.roles).includes(role)
    const station = (q: Walker, action: string) =>
      distance(
        q,
        stations.find((n) => n.action === action)!,
      ) < 2.05
    function active(id: string) {
      release()
      s.pilot = id
      s.offer = ''
      s.roles[id] = roles[0]
      const q = find(id)!
      stand(q)
      clearCabin(q)
      q.walk = q.exterior = false
    }
    function goAround(reason: string) {
      const guided = s.guided
      release()
      const back = s.school ? schoolDistance : 6700
      s.d = aim() - back
      s.x = s.yaw = s.roll = 0
      s.y = s.glide = back * glideSlope
      s.v = s.school ? 89 : 110
      s.gear = s.flaps = s.school
      s.power = s.thrust = 0.4
      s.path = s.manual = s.guidance = -glideSlope
      s.pitch = incidence(s.v, s.flaps ? 60 : 71, s.flaps) + s.path
      s.vertical = s.v * s.path
      s.assist = !guided
      s.stabilise = false
      pilotFlare = false
      s.trim = 0
      s.warning = ''
      s.phase = 'Approach'
      s.retries++
      s.retryReason = reason
      log(reason + ' · approach reset')
    }
    return {
      join(p, i) {
        s.roles[p.id] = roles[Math.min(5, i)]
        s.a.push(board(p.id, i, Boolean(s.pilot)))
        if (!s.pilot) active(p.id)
      },
      leave(id) {
        s.pitches = s.pitches.filter((v) => v.id !== id)
        delete s.roles[id]
        s.a = s.a.filter((q) => q.id !== id)
        if (id === s.pilot) {
          s.pilot = ''
          if (s.a.length) active(s.a[0].id)
          s.assist = true
          s.guided = false
          s.trim = 0
          s.stabilise = false
          s.offer = ''
          log('New captain · flight director active')
        }
        if (s.offer === id) s.offer = ''
      },
      action(id, a) {
        const q = find(id)
        if (s.landed && q && s.pilot === id && !q.walk && !q.exterior) {
          if (a.type === 'key' && a.key === 'KeyT' && s.v > 8) s.reverse = !s.reverse
          if (a.type === 'brake') brakeUntil = a.n > 0 ? r.time + 0.35 : 0
        }
        if (
          !q ||
          s.landed ||
          (r.time - q.actionAt < 0.08 &&
            !['view', 'key', 'radio', 'accept', 'throttle', 'yoke', 'brake'].includes(a.type))
        )
          return
        if (!['view', 'key', 'radio', 'accept', 'throttle', 'yoke', 'brake'].includes(a.type))
          q.actionAt = r.time
        const pilot = s.pilot === id
        if (q.exterior && a.type !== 'view') return
        crew.repair(q, a)
        if (a.type === 'role' && roles.slice(1).includes(a.key) && !pilot) s.roles[id] = a.key
        if (a.type === 'assign' && pilot && a.id !== id && find(a.id) && roles.slice(1).includes(a.key)) {
          s.roles[a.id] = a.key
          s.broadcast = (ctx.players().find((p) => p.id === a.id)?.name || 'Crew') + ' assigned to ' + a.key
          s.until = s.elapsed + 5
          r.sound(740)
        }
        if (a.type === 'offer' && pilot && a.id !== id && find(a.id)) {
          s.offer = a.id
          log('Offering control · waiting for confirmation', id)
        }
        if (a.type === 'accept' && s.offer === id) {
          s.roles[s.pilot] = roles[1]
          active(id)
          log('I have control', id)
        }
        if (a.type === 'view' && ['deck', 'jet', 'cabin'].includes(a.key)) {
          q.exterior = a.key === 'jet'
          q.walk = a.key === 'cabin'
          if (!q.walk) {
            stand(q)
            clearCabin(q)
          }
          if (pilot && (q.walk || q.exterior)) {
            release()
            if (s.started && s.v < 110) s.power = 1
            s.assist = true
            s.guided = false
            s.stabilise = false
            s.trim = 0
          }
        }
        if (a.type === 'seat' && q.walk && !q.cart && !q.stumble) {
          if (q.seat >= 0) stand(q)
          else {
            const seat = nearestSeat(q, s.a)
            if (seat >= 0) {
              const at = seatPos(seat)
              q.seat = seat
              q.x = at.x
              q.z = at.z
            }
          }
        }
        if (a.type === 'check' && !s.check && (!q.walk || station(q, 'check'))) {
          s.check = true
          log('Doors secured · ready for departure', id)
        }
        if (
          a.type === 'reset' &&
          (!s.bus || !s.sensor) &&
          (responsible(s, id, 'Engineer') || (q.walk && station(q, 'reset')))
        ) {
          q.fixes++
          s.bus = s.sensor = true
          log('Systems online · check the radio', id)
        }
        if (
          a.type === 'radio' &&
          (q.walk ? station(q, 'radio') : permitted(id, 'First officer')) &&
          (!s.radio || !s.bus)
        ) {
          s.radio = s.bus
          log(s.radio ? 'Tower contact confirmed' : 'Restore power first', id)
        }
        if (a.type === 'alt' && !s.school && permitted(id, 'Dispatch') && s.d < s.length * 0.65 - 6400) {
          s.alt = !s.alt
          s.flight = true
          log(s.alt ? 'Diverting to Faro' : 'Destination ' + ports[arrival].name, id)
        }
        if (a.type === 'weatherHeat' && s.roles[id] === 'Engineer' && !q.stumble && !s.antiIce) {
          s.antiIce = true
          log('Wing heaters on', id)
        }
        if (!pilot || s.landed || q.walk || q.exterior) return
        if (a.type === 'yoke') stick = { x: clamp(a.x, -1, 1), y: clamp(a.z, -1, 1), until: r.time + 0.26 }
        if (a.type === 'throttle') {
          s.power = clamp(a.n / 100, 0, 1)
          manualPowerUntil = r.time + 5
        }
        if (a.type === 'brake') brakeUntil = a.n > 0 ? r.time + 0.35 : 0
        if (a.type === 'handling') s.stick = clamp(a.n / 100, 0.5, 1.5)
        if (a.type === 'key' && a.key === 'KeyI') {
          weatherHeat = false
          heatOverride = s.antiIce && s.wx.name === 'Thunderstorm'
          s.antiIce = !s.antiIce
          log(s.antiIce ? 'Wing heaters on · ice melting' : 'Wing heaters off')
        }
        if (a.type === 'key') {
          if (a.key === 'KeyY' && s.started && s.flight && aim() - s.d < 7400 && s.y > 0)
            goAround('Go-around requested')
          if (a.key === 'KeyJ') {
            s.guided = !s.guided
            s.assist = !s.guided
            s.manual = s.y ? clamp(s.path, -0.15, 0.18) : 0
            s.trim = 0
            s.stabilise = false
            release()
            if (!s.started) s.power = s.school ? 0.36 : 1
            log(s.guided ? 'You fly · crew holds speed' : 'Flight director engaged')
          }
          if (a.key === 'KeyK') {
            s.wipers = !s.wipers
            log(s.wipers ? 'Windshield wipers on' : 'Windshield wipers parked')
          }
          if (a.key === 'invert') s.invert = !s.invert
          if (a.key === 'KeyR') {
            s.guided = false
            s.stabilise = !s.stabilise
            s.assist = false
            s.manual = 0
            s.trim = 0
            log(
              s.stabilise
                ? 'Level assist · release arrows to level'
                : 'Manual control · drag the horizon to steer',
            )
          }
          if (!s.assist && (a.key === 'BracketLeft' || a.key === 'BracketRight'))
            s.trim = clamp(s.trim + (a.key === 'BracketLeft' ? -1 : 1) * 0.008, -0.08, 0.08)
          if (a.key === 'KeyP') {
            s.guided = false
            s.assist = !s.assist
            s.stabilise = false
            s.trim = 0
            s.manual = s.pitch
            if (s.assist) release()
            log(s.assist ? 'Flight director engaged' : 'Manual control · arrows set bank and pitch')
          }
          if (a.key === 'KeyG' && s.y > 2) {
            s.gear = !s.gear
            gearSelected = true
          }
          if (a.key === 'KeyF') {
            s.flaps = !s.flaps
            flapsSelected = true
          }
          if (a.key === 'KeyL') s.lights = !s.lights
          if (a.key === 'wingLights') s.wingLights = !s.wingLights
          if (a.key === 'beacon') s.beacon = !s.beacon
          if (a.key === 'sign') {
            s.sign = !s.sign
            log(s.sign ? 'Seat belt sign on · mind the aisle' : 'Seat belt sign off')
          }
          if (a.key === 'chime' && s.elapsed - s.chimed > 3) {
            s.chimed = s.elapsed
            s.broadcast = s.sign ? 'Captain · Secure all seat belts' : 'Captain · Cabin crew, please check in'
            s.until = s.elapsed + 4
            r.sound(740)
          }
          if (a.key === 'KeyT') {
            s.power = s.school && !s.started ? 0.36 : s.power > 0.5 ? 0 : 1
            manualPowerUntil = r.time + 5
          }
          if (a.key === 'KeyH' && !s.flight) {
            s.flight = true
            log('Arrival clearance · ' + ports[arrival].name + ' runway 36')
          }
        }
      },
      step(dt) {
        if (!s.pilot) return
        for (const q of s.a) moveCabin(q, r.pad(q.id), dt, s.roll, s.bump)
        if (!s.landed) crew.cabinStep(dt)
        const p = r.pad(s.pilot)
        const captain = find(s.pilot)!
        const deck = !captain.walk && !captain.exterior
        const k = (v: string) => Number(deck && p.keys.includes(v))
        const yoke = deck && stick.until > r.time
        const turn =
          (yoke ? stick.x : 0) || k('ArrowRight') + k('KeyD') - k('ArrowLeft') - k('KeyA') || (deck ? p.x : 0)
        const manual =
            (yoke ? stick.y : 0) ||
            k('ArrowUp') - k('ArrowDown') ||
            (deck && !k('KeyW') && !k('KeyS') ? p.y : 0),
          rudder = k('KeyE') - k('KeyQ')
        s.brake = !!k('KeyB') || (deck && brakeUntil > r.time)
        const airframe = airframes[s.airline?.active ?? 0]
        if (s.landed) {
          if (s.v <= 8) s.reverse = false
          const reverse = s.reverse ? 2.35 : 0
          s.v = Math.max(0, s.v - dt * (2.8 + Number(s.brake) * 2.1 + reverse) * airframe.braking)
          s.gs = s.v
          s.run += s.v * dt
          s.d += s.v * dt
          s.thrust += ((s.reverse ? 0.69 : 0) - s.thrust) * dt * 1.4
          s.pitch *= Math.exp(-dt * 1.9)
          if (!s.v && (landed += dt) > 1.5) r.end(scores())
          return
        }
        const remain = aim() - s.d
        s.power = clamp(s.power + dt * (k('KeyW') - k('KeyS')) * 0.42, 0, 1)
        if (k('KeyW') || k('KeyS')) manualPowerUntil = r.time + 5
        if (s.power > 0.05) s.started = true
        if (!s.started) return
        s.elapsed += dt
        s.weatherClock += dt
        if (s.elapsed <= dt) {
          if (s.school) {
            s.thrust = s.power
            log('Landing school · follow the three-degree slope')
          } else log('Takeoff roll · hold the centreline')
        }
        const ground = s.y <= 0
        const high = route === 'regional' ? 1480 : route === 'free' ? 1100 : 610
        const final = s.flight && remain < high / glideSlope + 470
        const flare = final && remain < 400 && s.y < 24
        const conditions = forecast(s.weather, s.d / length, length)
        s.rain = conditions.rain
        s.cloud = conditions.cloud
        s.wx = weatherAt(s, s.flight ? remain : Infinity)
        const weatherCrew = s.support === 'weather' && s.elapsed >= s.readyAt
        if (weatherCrew && s.wx.name && !s.sign) s.sign = true
        if (s.wx.name !== 'Thunderstorm') heatOverride = false
        if (weatherCrew && s.wx.name === 'Thunderstorm' && !s.antiIce && !heatOverride) {
          weatherHeat = s.antiIce = true
          s.delegated++
          log('Relief crew · heaters on before the storm')
        }
        if (weatherHeat && (!weatherCrew || !s.wx.name) && !s.ice) {
          weatherHeat = s.antiIce = false
          log('Relief crew · ice clear, heaters off')
        }
        const icing = s.rain > 0.39 && s.y > 100
        const wasIce = s.ice
        s.ice = clamp(s.ice + dt * (s.antiIce ? -9 : icing ? 3 * s.rain : -1.35), 0, 100)
        if (s.ice >= 8 && wasIce < 8) log('Ice forming · I turns on wing heaters')
        if (wasIce > 0 && !s.ice && s.antiIce) log('Ice cleared · switch heaters off after the storm')
        const cross = s.weather === 'wind' || s.weather === 'storm'
        s.wind = cross
          ? (4 -
              s.wx.shear * 10 +
              s.rain * (6 + Math.sin(r.time * 1.1) * 3) +
              Math.sin(r.time * 0.42) * 2.6 +
              Math.sin(r.time * 1.3) * 0.7) *
            Math.min(1, s.y / 10)
          : 0
        s.glide = final ? Math.max(0, remain * glideSlope) : high
        const target = final ? clamp(67 + (remain - 1610) * 0.009, 67, 144) : 144
        s.goal = target + (weatherCrew && s.wx.name === 'Wind shear' ? 5 : 0)
        if (s.assist) {
          if (!gearSelected && s.y > 22 && !final) s.gear = false
          if (!flapsSelected && s.v > 94 && !final) s.flaps = false
          if (final && remain < 4400) {
            s.flaps = true
            s.gear = true
          }
        }
        if (s.assist || s.guided) {
          if (final && r.time >= manualPowerUntil) s.power = clamp(0.32 + (s.goal - s.v) * 0.055, 0, 1)
          else if (!final && r.time >= manualPowerUntil) {
            if (s.v > 146 && s.power > 0.77) s.power = 0.77
            if ((s.stall || ((!deck || s.guided) && !ground && s.v < 127)) && s.power < 0.77) s.power = 1
          }
        }
        if (!s.fuel) s.power = 0
        // Spool, induced drag from bank, increased drag with gear, flaps or spoilers.
        s.thrust += (s.power * (s.fire ? 0.79 : 1) - s.thrust) * dt * 0.86 * airframe.spool
        const cushion = clamp(1 - s.y / 22, 0, 1) * (ground ? 0 : 1)
        const drag =
          0.000184 * s.v * s.v +
          s.ice * 0.007 +
          0.23 -
          cushion * 0.12 +
          (s.flaps ? 0.39 : 0) +
          (s.gear ? 0.42 : 0) +
          Math.abs(s.roll) * 0.6 +
          (ground ? 0.11 : 0)
        s.v = clamp(
          s.v +
            dt *
              (s.thrust * 5.77 -
                drag -
                Math.sin(s.path) * 6.2 -
                (s.brake ? (ground ? 6.7 : 2.9) * airframe.braking : 0)),
          0,
          195,
        )
        s.rotation = ((s.flaps ? 60 : 71) + s.ice * 0.049) / Math.sqrt(Math.cos(s.roll))
        s.lift = clamp(Math.pow(s.v / s.rotation, 2) * (1 + 0.08 * cushion), 0, 1)
        s.stall = !ground && s.v < s.rotation * 0.93
        const alpha = incidence(s.v, s.rotation, s.flaps)
        let cmd = pathTarget(s.y, s.v, s.glide, final, flare)
        if (ground && s.v < s.rotation - 6) cmd = 0
        s.guidance = cmd
        // A centred stick targets level flight. Analogue axes have a soft centre
        // so tiny mouse movement or controller drift won't fight the director.
        const axis = (v: number) => {
          const t = clamp((Math.abs(v) - 0.055) / 0.945, 0, 1)
          return Math.sign(v) * clamp(t * (0.65 + 0.35 * t) * s.stick, 0, 1)
        }
        const stickY = axis(manual) * (s.invert ? -1 : 1)
        if (final && remain < 1200 && stickY && !s.assist) pilotFlare = true
        if (s.guided) {
          // Rate control on the yoke, then hold the selected flight path. The
          // finer final-approach gain lets keyboard pilots flare in short taps.
          const rate = final ? 0.035 : 0.11
          s.manual =
            ground && s.v < s.rotation - 3
              ? 0
              : clamp(s.manual + rate * stickY * dt, ground ? 0 : -0.15, 0.18)
        } else if (!s.assist) s.manual = (s.stabilise ? 0.135 : 0.245) * stickY
        const path = s.assist
          ? cmd * (1 - Math.abs(stickY)) + stickY * (final ? 0.145 : 0.19)
          : s.manual + s.trim
        const pitchTarget =
          ground && (s.v < s.rotation - 6 || path <= 0)
            ? 0
            : s.stall && s.assist
              ? -0.115
              : clamp(path + alpha, -0.24, 0.286)
        s.pitch += (pitchTarget - s.pitch) * dt * (s.assist && !stickY ? 1.37 : 2.65)
        s.path = ground ? Math.max(0, s.pitch - alpha) : s.pitch - alpha
        const intended =
          Math.atan2(-s.x, final ? 270 : 440) - Math.asin(clamp(s.wind / Math.max(s.v, 20), -0.4, 0.4))
        const bankLimit = flare ? clamp(s.y * 0.017, 0.032, 0.32) : 0.58
        const autoBank = clamp(gap(intended, s.yaw) * 3.2, -bankLimit, bankLimit)
        const stickX = axis(turn)
        const bank = ground
          ? 0
          : stickX
            ? stickX * (s.assist ? 0.49 : s.guided && final ? 0.24 : s.stabilise ? 0.36 : 0.67)
            : s.assist || (s.guided && !rudder)
              ? autoBank
              : 0
        s.roll += (bank - s.roll) * dt * (stickX || !s.assist ? 2.85 : 1.58)
        const steer = ground
          ? clamp(stickX + rudder + (s.assist ? gap(0, s.yaw) * 2 : 0), -1, 1) * 0.24 * Math.min(1, s.v / 10)
          : (9.81 * Math.tan(s.roll)) / Math.max(36, s.v) + rudder * 0.11
        // As the wings level, use the rudder to point the nose down the runway.
        const align =
          flare && (s.assist || s.guided) && !rudder && !stickX
            ? clamp(1 - s.y / 9, 0, 1) * gap(0, s.yaw) * 1.5
            : 0
        s.yaw += dt * (steer + align)
        s.gs = Math.max(0, s.v * Math.cos(s.path) - s.wx.headwind)
        s.x += (Math.sin(s.yaw) * s.gs + s.wind) * dt
        s.d += Math.cos(s.yaw) * s.gs * dt
        const sink = (1 - s.lift) * 28
        const gust = cross ? Math.sin(r.time * 1.4) * Math.min(1, s.y / 70) * (1.1 + 3.1 * s.rain) : 0
        const vz =
          Math.sin(s.path) * s.v * s.lift -
          sink +
          gust -
          s.wx.down +
          s.bump * 3.7 * Math.min(1, s.y / 90) +
          Math.max(0, -s.vertical) * cushion * 0.09
        s.vertical += (vz - s.vertical) * dt * 1.98
        if (ground && (s.v < s.rotation || s.vertical < 0)) s.vertical = 0
        s.y = clamp(s.y + s.vertical * dt, 0, 2600)
        s.warning = s.stall
          ? 'STALL · lower nose and add power'
          : s.y > 0 && s.brake
            ? 'Speed brakes extended'
            : final && !s.gear && remain < 3200
              ? 'Lower landing gear · G'
              : Math.abs(s.roll) > 0.68
                ? 'Steep bank'
                : s.v > 165
                  ? 'Overspeed · reduce throttle'
                  : ''
        if (!s.warning && s.ice >= 8 && !s.antiIce)
          s.warning = 'Ice ' + Math.round(s.ice) + '% · I for wing heaters'
        if (!s.warning && s.rain > 0.4 && !s.antiIce) s.warning = 'Storm cell · press I for anti-ice'
        if (!ground && Math.abs(s.x) > 530) {
          const floor = elevation(arrival, s.x, s.d)
          if (floor > 0 && s.y < floor + 85) s.warning = 'Terrain · climb or return to director with P'
          if (floor > 0 && s.y <= floor + 6) {
            s.comfort = Math.max(0, s.comfort - 12)
            goAround('Terrain escape')
            return
          }
        }
        if (!ground && s.y === 0) {
          const fault = touchdownFault(s, remain)
          if (!fault) {
            s.landed = true
            s.handLanding = !s.assist && pilotFlare
            s.warning = ''
            s.power = 0
            s.phase = 'Touchdown'
            s.touch = Math.abs(s.vertical)
            s.quality = Math.max(
              0,
              Math.round(
                100 - 7 * s.touch - 1.1 * Math.abs(s.x) - Math.abs(remain) * 0.035 - Math.abs(s.roll) * 85,
              ),
            )
            crew.finish(scores()[0].points)
            s.vertical = s.roll = s.yaw = s.path = 0
            log('Touchdown · ' + s.touch.toFixed(1) + ' m/s · automatic braking')
            return
          }
          if (!s.school) s.comfort = Math.max(0, s.comfort - 20)
          if (!s.fuel || !s.comfort) {
            r.end(scores())
            return
          }
          goAround(fault)
          return
        }
        if (ground && !s.y && (Math.abs(s.x) > 29 || s.d > 1380)) {
          s.d = s.x = s.v = s.yaw = s.thrust = s.gs = s.manual = s.pitch = s.path = s.trim = 0
          s.comfort = Math.max(0, s.comfort - 6)
          log('Runway excursion · takeoff reset')
        }
        s.fuel = Math.max(
          0,
          s.fuel -
            dt * (0.017 + s.thrust * 0.082 * airframe.burn + (s.antiIce ? 0.009 : 0) + (s.leak ? 0.008 : 0)),
        )
        if (ground && s.y > 0) {
          s.rotated = !s.assist
          log('Positive climb · C for exterior, C or click to return')
        }
        if (s.phase === 'Climb' && !final && s.y >= high - 15 && !s.incident)
          log('Cruising · explore the cabin with V')
        s.phase = !s.y
          ? s.v >= s.rotation
            ? 'Rotate'
            : 'Takeoff'
          : flare
            ? 'Flare'
            : final
              ? 'Approach'
              : s.y < high - 15
                ? 'Climb'
                : 'Cruise'
        if (!s.school) alerts(dt, aim())
        crew.tick(dt, s.d / aim())
        s.comfort = clamp(
          s.comfort - (s.ice * 0.002 + Math.abs(s.roll) * 0.28 + (s.stall ? 0.7 : 0)) * dt,
          0,
          100,
        )
        if (!s.check && s.y > 10) {
          s.comfort -= 3
          s.check = true
        }
        if (!s.flight && s.d > aim() + 750) {
          // Repeat the route at cruise until the captain actually requests arrival.
          s.d -= s.length
          log('Another pass · H to request arrival')
        } else if (s.d > aim() + 750 || Math.abs(s.x) > 16000 || s.d < -12000) goAround('Missed runway')
        if (s.elapsed > (route === 'regional' ? 1240 : route === 'free' ? 1500 : 630)) r.end(scores())
      },
      view: () => s,
      scores,
    }
  })
