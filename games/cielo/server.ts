import type { GameContext } from '../../packages/game-sdk'
import { clamp, match } from '../common/net'
import { above, dot, fly, forward, idle, lead, right, span, toward, unit, unpack } from './flight'
import { Jet, magazine, own, type Kind, type Rocket, type SkyFX } from './jet'
import { avoid, think, type Scene } from './pilot'
import {
  aircraft,
  archipelago,
  cargoAt,
  heightAt,
  inCloud,
  medal,
  missions,
  ring,
  solidHit,
  terrainHit,
  theatre,
  type Point,
} from './track'

export const MATCH = 180
export const OUTRO = 8
export const FREIGHT = 420
const GATE_CEILING = 60
const callsigns = [
  'Viper',
  'Mantis',
  'Comet',
  'Domino',
  'Gecko',
  'Tango',
  'Moth',
  'Rook',
  'Cobalt',
  'Jinx',
  'Lynx',
  'Dusty',
]
const missiles = {
  heat: { range: 480, cone: 0.92, time: 0.42, speed: 205, turn: 2.05, life: 5, hp: 46, wait: 9 },
  radar: { range: 950, cone: 0.965, time: 1.6, speed: 250, turn: 1.35, life: 8, hp: 60, wait: 15 },
  mini: { range: 420, cone: 0.8, time: 0, speed: 185, turn: 2.5, life: 3, hp: 12, wait: 0 },
  flak: { range: 0, cone: 0, time: 0, speed: 300, turn: 0, life: 1.35, hp: 48, wait: 0 },
}
type Bullet = Point & {
  dx: number
  dy: number
  dz: number
  life: number
  owner: string
  lag: number
  hp: number
}
type Save = { version: 1; best: Record<string, number>; legacy?: unknown }
export type Highlight = { id: string; name: string; title: string; text: string }

function readSave(raw: unknown): Save {
  const doc = raw as Save | null | undefined
  if (doc && typeof doc === 'object' && doc.version === 1 && doc.best && typeof doc.best === 'object') {
    const best = Object.fromEntries(
      Object.entries(doc.best).filter(([k, v]) => /^[01]:\d$/.test(k) && Number.isFinite(v)),
    )
    return { version: 1, best, ...('legacy' in doc ? { legacy: doc.legacy } : {}) }
  }
  return { version: 1, best: {}, ...(raw ? { legacy: raw } : {}) }
}
const spawns = [false, true].map(() => undefined as { p: Point; heading: number }[] | undefined)
// Open sky facing the center, checked once per theater.
function openings(sunset: boolean) {
  return (spawns[+sunset] ??= Array.from({ length: 60 }, (_, i) => {
    const a = i * 2.399,
      d = sunset ? 250 + (i % 5) * 45 : 560 + (i % 6) * 90,
      p = { x: Math.sin(a) * d, y: 83, z: Math.cos(a) * d }
    return { p, heading: Math.atan2(-p.x, p.z) + 0.16 } // everyone keeps right and avoids a pile-up
  }).filter(({ p, heading }) => {
    // Hands off, a new pilot has eight safe seconds.
    for (let k = 0; k < 640; k += 12) {
      const q = { x: p.x + Math.sin(heading) * k, y: 83, z: p.z - Math.cos(heading) * k }
      if (heightAt(archipelago(sunset), q.x, q.z) > 62 || solidHit(sunset, q, 14)) return false
    }
    return true
  }))
}
export default (ctx: GameContext) =>
  match(ctx, (r) => {
    const a: Jet[] = [],
      rockets: Rocket[] = [],
      bullets: Bullet[] = [],
      events: SkyFX[] = []
    const sunset = r.options.arena === 'sunset',
      land = archipelago(sunset),
      place = theatre(sunset)
    const escort = r.options.mode === 'escort',
      solo = r.solo,
      teams = escort || solo || r.options.mode === 'teams'
    const save = readSave(ctx.load?.()),
      gone = new Map<string, Pick<Jet, 'score' | 'kills' | 'deaths' | 'assists' | 'team' | 'model'>>()
    let freight = FREIGHT,
      seq = 0,
      names = 0,
      over = 0,
      highlights: Highlight[] = [],
      joined = 0,
      cargoClock = 0,
      clock = 0
    const task = {
      n: 0,
      t: 0,
      done: false,
      value: 0,
      medal: 0,
      record: false,
      left: 0,
      note: '',
      timer: 0,
      spotted: 0,
      quiet: false,
    }
    const hostile = (j: Jet, q: Jet) => j !== q && (!teams || q.team !== j.team)
    const lifted = () => escort || (solo && task.n === 2)
    const cargo = () => {
      const p = cargoAt(cargoClock, sunset),
        q = cargoAt(cargoClock + 0.1, sunset)
      return { ...p, vx: (q.x - p.x) * 10, vy: (q.y - p.y) * 10, vz: (q.z - p.z) * 10 }
    }
    const scene: Scene = { t: 0, sunset, land, jets: a, rockets, cargo: null, hostile, peace: true }
    function fx(kind: Kind, id: string, p: Point, more: Partial<SkyFX> = {}) {
      events.push({
        n: ++seq,
        t: r.time,
        kind,
        id,
        x: Math.round(p.x),
        y: Math.round(p.y),
        z: Math.round(p.z),
        ...more,
      })
      if (events.length > 90) events.shift()
    }
    const find = (id: string) => a.find((j) => j.id === id)

    function spawn(j: Jet) {
      if (!solo && !r.time && a[0] === j) return j.place({ x: 0, y: 83, z: 423 }, 0, j.model)
      if (solo && !j.bot) {
        const gates = task.n === 0 ? place.course : task.n === 3 ? place.low : null
        const last = gates && j.gate > 0 ? gates[j.gate - 1] : null
        const start = last ? { x: last.x, y: Math.max(last.y, 50), z: last.z } : { x: 0, y: 83, z: 423 }
        const next = gates?.[Math.min(j.gate, gates.length - 1)] ?? ring(0)
        j.place(start, last ? Math.atan2(next.x - start.x, start.z - next.z) : 0, j.model)
        return
      }
      const list = openings(sunset),
        rivals = a.filter((q) => q !== j && !q.dead)
      const trainee = solo && task.n === 1 ? rivals.find((q) => !q.bot) : undefined
      let pick = list[0],
        best = -1e9
      for (const s of list) {
        let room = 400
        for (const q of rivals) room = Math.min(room, span(s.p, q) * (hostile(j, q) ? 1 : 3))
        // In gunnery practice prefer a safe opening near the trainee, so the
        // enlarged airspace doesn't turn a timed drill into a long transit.
        const side = trainee
          ? -Math.abs(span(s.p, trainee) - 500) * 0.25
          : teams && !solo
            ? (j.team ? -s.p.z : s.p.z) * 0.5
            : 0
        if (room + side > best) {
          best = room + side
          pick = s
        }
      }
      j.place(pick.p, pick.heading, j.model)
    }
    function addBot(team: number, skill: number, name = '', model = -1) {
      const j = new Jet({ x: 0, y: 83, z: 0 }, 0)
      j.id = 'bot-' + ++names
      j.name = name || callsigns[names % callsigns.length]
      j.bot = true
      j.team = team
      j.skill = skill
      j.model = model < 0 ? names % 3 : model
      a.push(j)
      spawn(j)
      return j
    }
    // Bots keep small rooms lively and leave when people arrive.
    function fill() {
      if (solo) return
      const humans = a.filter((j) => !j.bot)
      const sides = teams ? [0, 1] : [0]
      for (const t of sides) {
        const mine = humans.filter((j) => !teams || j.team === t).length,
          most = teams ? Math.max(3, ...sides.map((q) => humans.filter((j) => j.team === q).length)) : 6
        const bots = a.filter((j) => j.bot && (!teams || j.team === t))
        const want = clamp(most - mine, 0, 6)
        for (let i = bots.length; i < want; i++) addBot(t, 0.3 + ((names * 0.37) % 0.5))
        for (const b of bots.slice(want)) a.splice(a.indexOf(b), 1)
      }
    }
    function sees(j: Point, q: Point) {
      const length = span(j, q)
      if (inCloud(sunset, q)) return length < 90
      if (j.y > 200 && q.y > 200) return true
      for (let k = 14; k < length; k += 14) {
        const u = k / length
        if (
          terrainHit(land, { x: j.x + (q.x - j.x) * u, y: j.y + (q.y - j.y) * u, z: j.z + (q.z - j.z) * u })
        )
          return false
      }
      return true
    }
    function kill(j: Jet, source: Jet | null, how: string) {
      const credit =
        source ??
        [...j.hurt]
          .filter(([, v]) => r.time - v.t < 6)
          .map(([id]) => find(id))
          .find((q) => q && hostile(j, q)) ??
        null
      const tags = [how]
      j.dead = 3.11
      j.hp = 0
      j.deaths++
      j.by = credit?.id ?? ''
      j.target = ''
      j.gun = j.burn = false
      j.charge = j.threat = 0
      if (credit) {
        credit.kills++
        credit.streak++
        credit.best = Math.max(credit.best, credit.streak)
        credit.special = Math.min(100, credit.special + 25)
        let points = 100
        if (credit.nemesis === j.id) {
          points += 50
          tags.push('revenge')
          credit.nemesis = ''
        }
        if (credit.streak > 1) {
          points += 25 * Math.min(4, credit.streak - 1)
          tags.push('x' + credit.streak)
        }
        if (j.streak > 2) tags.push('shutdown')
        if (credit.y < 25) tags.push('low')
        credit.score += points
        credit.stats.far = Math.max(credit.stats.far, Math.round(span(j, credit)))
        j.nemesis = credit.id
        for (const [id, v] of j.hurt) {
          const q = find(id)
          if (!q || q === credit || r.time - v.t > 12 || v.hp < 12) continue
          q.assists++
          q.score += 40
          tags.push('+' + q.id)
        }
      }
      fx('down', j.id, j, {
        to: j.by,
        tags,
        tip: { x: Math.round(j.vx), y: Math.round(j.vy), z: Math.round(j.vz) },
      })
      if (solo && credit && !credit.bot) credit.hp = Math.min(100, credit.hp + 25)
      if (solo && !j.bot && [4, 5].includes(task.n)) finish(false)
    }
    function damage(j: Jet, source: Jet | null, hp: number, how: string) {
      if (j.dead || over || (source && j.shield > 0)) return
      if (solo && source?.bot) hp *= 0.45
      j.hp = Math.max(0, j.hp - hp * (how === 'crash' ? 1 : aircraft[j.model].armor))
      j.wound = j.hp < 35 ? 0.88 : 1
      if (source) {
        const old = j.hurt.get(source.id)
        j.hurt.set(source.id, { t: r.time, hp: (old?.hp ?? 0) + hp })
        source.stats.hits++
        source.special = Math.min(100, source.special + hp * 0.22)
      }
      if (how !== 'crash') fx('hit', source?.id ?? '', j, { to: j.id, v: Math.round(hp) })
      if (j.hp <= 0) kill(j, source, how)
    }
    function harmCargo(j: Jet | null, hp: number) {
      if (!lifted() || over || (j && j.team !== 1) || freight <= 0) return
      if (j?.bot) hp *= solo ? 0.3 : 0.4
      const was = freight
      freight = Math.max(0, freight - hp)
      if (j) j.score += Math.round(hp / 4)
      if (Math.ceil(was / 105) !== Math.ceil(freight / 105) || !freight)
        fx('cargo', j?.id ?? '', cargo(), { v: freight })
    }
    function fire(kind: Rocket['kind'], p: Point, d: Point, owner: string, lock: string) {
      if (rockets.length > 60) return
      const m = missiles[kind]
      rockets.push({
        n: ++seq,
        kind,
        x: p.x,
        y: p.y,
        z: p.z,
        dx: d.x,
        dy: d.y,
        dz: d.z,
        owner,
        lock,
        life: m.life,
        speed: m.speed * 0.55,
        lost: false,
      })
    }
    function launchMissile(j: Jet) {
      const q = find(j.target),
        kind = j.weapon
      if (!q || q.dead || j.scan < 1 || j.fired > 0 || !j.ammo[kind] || scene.peace) return
      j.ammo[kind]--
      if (j.reload[kind] <= 0) j.reload[kind] = missiles[kind].wait
      j.fired = j.bot ? 7 - j.skill * 3 : 0.7
      j.shield = 0
      const n = forward(j),
        u = above(j)
      fire(
        kind,
        { x: j.x + n.x * 5 - u.x * 1.4, y: j.y + n.y * 5 - u.y * 1.4, z: j.z + n.z * 5 - u.z * 1.4 },
        n,
        j.id,
        q.id,
      )
      fx('launch', j.id, j, { to: q.id, tags: [kind] })
    }
    function flare(j: Jet) {
      if (j.flare > 0) return
      j.flare = 6
      fx('flare', j.id, j)
      for (const m of rockets)
        if (m.lock === j.id && !m.lost && m.kind !== 'radar' && span(m, j) < 330) {
          m.life = -1
          j.stats.dodges++
          fx('dodge', j.id, m, { tip: { x: j.x - j.vx * 0.3, y: j.y - 14, z: j.z - j.vz * 0.3 } })
        }
    }
    function unleash(j: Jet) {
      if (j.special < 100 || scene.peace || j.charge > 0) return
      j.special = 0
      j.shield = 0
      const n = forward(j)
      if (j.model === 0) {
        const near = a
          .filter((q) => hostile(j, q) && !q.dead && span(j, q) < 460 && dot(n, toward(j, q)) > 0.72)
          .sort((p, q) => span(j, p) - span(j, q))
        const w = right(j)
        for (let i = 0; i < 6; i++) {
          const f = (i - 2.5) * 0.22
          fire(
            'mini',
            j,
            unit(n.x + w.x * f, n.y + 0.12, n.z + w.z * f),
            j.id,
            near[i % Math.max(1, near.length)]?.id ?? '',
          )
        }
      } else if (j.model === 1) j.charge = 0.65
      else {
        const q = find(j.target),
          d = q && dot(n, toward(j, q)) > 0.95 ? toward(j, lead(j, q, 300)) : n
        fire('flak', { x: j.x + n.x * 6, y: j.y + n.y * 6, z: j.z + n.z * 6 }, d, j.id, '')
      }
      fx('special', j.id, j, { v: j.model })
    }
    function rail(j: Jet) {
      const n = forward(j),
        q = find(j.target)
      const d = q && !q.dead && dot(n, toward(j, q)) > 0.996 ? toward(j, q) : n
      let far = 950
      for (let k = 20; k < far; k += 12) {
        const p = { x: j.x + d.x * k, y: j.y + d.y * k, z: j.z + d.z * k }
        if (p.y < 0 || terrainHit(land, p)) far = k
      }
      for (const v of a) {
        if (v.dead || !hostile(j, v)) continue
        const old = v.trail[Math.max(0, v.trail.length - 1 - Math.round(j.lag * 60))] ?? v,
          k = dot({ x: old.x - j.x, y: old.y - j.y, z: old.z - j.z }, d)
        if (k > 0 && k < far && span(old, { x: j.x + d.x * k, y: j.y + d.y * k, z: j.z + d.z * k }) < 9)
          damage(v, j, 72, 'rail')
      }
      const c = cargo()
      if (dot(d, toward(j, c)) > 0.993 && span(j, c) < far) harmCargo(j, 45)
      fx('rail', j.id, j, { tip: { x: j.x + d.x * far, y: j.y + d.y * far, z: j.z + d.z * far } })
    }
    function cannon(j: Jet) {
      if (j.cd > 0 || j.overheat || scene.peace) return
      const n = forward(j)
      let d = n
      const target = find(j.target)
      const marks = target ? [target, ...a] : a
      let near = j.bot ? 0.9994 : 0.9986
      // Rounds close to the lead point bend onto it.
      for (const q of marks) {
        if (q.dead || !hostile(j, q)) continue
        const old = j.lag ? (q.trail[Math.max(0, q.trail.length - 1 - Math.round(j.lag * 60))] ?? q) : q
        const aim = toward(j, lead(j, { ...old, vx: q.vx, vy: q.vy, vz: q.vz }, 850)),
          c = dot(n, aim)
        if (c > near) {
          near = c
          d = aim
        }
      }
      if (lifted() && j.team === 1 && d === n) {
        const aim = toward(j, lead(j, cargo(), 850))
        if (dot(n, aim) > 0.99) d = aim
      }
      const s = j.bot ? 0.011 * (1.3 - j.skill) : 0.003,
        wave = seq * 2.4 + j.x
      const v = unit(d.x + Math.sin(wave) * s, d.y + Math.cos(wave) * s, d.z + Math.sin(wave * 1.7) * s)
      bullets.push({
        x: j.x + n.x * 4,
        y: j.y + n.y * 4,
        z: j.z + n.z * 4,
        dx: v.x,
        dy: v.y,
        dz: v.z,
        life: 0.56,
        owner: j.id,
        lag: j.lag,
        hp: aircraft[j.model].gun * (j.bot ? 0.62 : 1),
      })
      j.cd += j.model === 2 ? 0.115 : 0.088
      j.shield = 0
      j.stats.shots++
      j.gun = true
      j.heat = Math.min(100, j.heat + 4.7)
      if (j.heat > 97) j.overheat = true
      seq++
    }
    function stepBullets(dt: number) {
      const c = lifted() ? cargo() : null
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i],
          j = find(b.owner),
          run = 850 * dt
        let spent = (b.life -= dt) <= 0 || !j
        for (const q of j ? a : []) {
          if (spent || q.dead || !hostile(j!, q)) continue
          const p = b.lag ? (q.trail[Math.max(0, q.trail.length - 1 - Math.round(b.lag * 60))] ?? q) : q
          const k = clamp((p.x - b.x) * b.dx + (p.y - b.y) * b.dy + (p.z - b.z) * b.dz, 0, run)
          if ((p.x - b.x - b.dx * k) ** 2 + (p.y - b.y - b.dy * k) ** 2 + (p.z - b.z - b.dz * k) ** 2 < 42) {
            if (q.rollTimer <= 0) damage(q, j!, b.hp, 'guns')
            spent = true
          }
        }
        if (!spent && c && j && span(b, c) < 24) {
          harmCargo(j, b.hp * 0.5)
          spent = true
        }
        b.x += b.dx * run
        b.y += b.dy * run
        b.z += b.dz * run
        if (spent || b.y < 0 || terrainHit(land, b)) bullets.splice(i, 1)
      }
    }
    function burst(m: Rocket, q: Jet | undefined) {
      const j = find(m.owner) ?? null
      if (q)
        damage(
          q,
          j,
          missiles[m.kind].hp * (j ? (j.bot ? 0.7 : 1) : 0.52),
          m.kind === 'mini' ? 'swarm' : 'missile',
        )
      fx('boom', m.owner, m, { tags: [m.kind] })
    }
    function stepRockets(dt: number) {
      for (let i = rockets.length - 1; i >= 0; i--) {
        const m = rockets[i]
        if (!m) continue
        const spec = missiles[m.kind],
          j = find(m.owner),
          q = find(m.lock)
        if (m.life < -0.5) {
          rockets.splice(i, 1)
          continue
        }
        m.life -= dt
        m.speed = Math.min(spec.speed, m.speed + dt * 260)
        if (m.kind === 'flak') {
          const near = a.some((v) => !v.dead && (!j || hostile(j, v)) && span(v, m) < 27)
          if (near || m.life <= 0 || m.y < 1 || terrainHit(land, m)) {
            rockets.splice(i, 1)
            fx('flak', m.owner, m)
            for (const v of [...a]) {
              const d = span(v, m)
              if (d < 52 && !v.dead && (!j || hostile(j, v)))
                damage(v, j ?? null, spec.hp * (1.15 - d / 75), 'flak')
            }
            for (const v of rockets) if (span(v, m) < 60) v.life = 0
            if (j && span(cargo(), m) < 60) harmCargo(j, 30)
            // Shot-down missiles are removed on the next pass.
            continue
          }
        }
        if (m.life <= 0 || m.y < 0 || terrainHit(land, m) || solidHit(sunset, m, 1)) {
          rockets.splice(i, 1)
          if (m.kind !== 'flak') burst(m, undefined)
          continue
        }
        let goal: Point | null = null
        if (q && !q.dead && !m.lost) {
          const d = span(m, q)
          if (d < 9) {
            rockets.splice(i, 1)
            burst(m, q)
            continue
          }
          if (q.rollTimer > 0.1 && d < 70) {
            m.lost = true
            q.stats.dodges++
            fx('dodge', q.id, q)
          }
          // The long missile needs its launcher to keep the target in view.
          if (m.kind === 'radar' && j && (j.dead || dot(forward(j), toward(j, q)) < 0.55 || !j.sight))
            m.lost = d > 120
          goal = lead(m, q, m.speed + 20)
          if (!q.threat || d < q.threat) {
            q.threat = Math.max(1, d)
            q.threatKind = m.kind
          }
        }
        if (goal) {
          const want = toward(m, goal),
            off = Math.acos(clamp(m.dx * want.x + m.dy * want.y + m.dz * want.z, -1, 1))
          const k = off < 1e-4 ? 0 : Math.min(1, (spec.turn * dt) / off),
            d = unit(m.dx + (want.x - m.dx) * k, m.dy + (want.y - m.dy) * k, m.dz + (want.z - m.dz) * k)
          m.dx = d.x
          m.dy = d.y
          m.dz = d.z
          if (off > 1.9) m.lost = true
        }
        m.x += m.dx * m.speed * dt
        m.y += m.dy * m.speed * dt
        m.z += m.dz * m.speed * dt
      }
    }
    function pickTarget(j: Jet, next = false) {
      const n = forward(j),
        list = a
          .filter((q) => hostile(j, q) && !q.dead && span(j, q) < 1000)
          .map((q) => ({ q, c: dot(n, toward(j, q)) - span(j, q) / 9000 }))
          .filter((v) => v.c > (next ? 0.2 : 0.86))
          .sort((p, q) => q.c - p.c)
      const at = list.findIndex((v) => v.q.id === j.target)
      const pick = next ? list[(at + 1) % Math.max(1, list.length)] : list[0]
      j.target = pick?.q.id ?? ''
      j.scan = 0
      j.sight = !!pick && sees(j, pick.q)
    }
    function track(j: Jet, dt: number, slot: boolean) {
      let q = find(j.target)
      const n = forward(j)
      if (!q || q.dead || !hostile(j, q) || span(j, q) > 1100 || dot(n, toward(j, q)) < 0.3) {
        if (slot || j.target) pickTarget(j)
        q = find(j.target)
      } else if (slot) {
        j.sight = sees(j, q)
        // Drift to the enemy in the crosshair when the old one is far off the nose.
        if (dot(n, toward(j, q)) < 0.8) pickTarget(j)
      }
      const m = missiles[j.weapon]
      if (q && j.sight && span(j, q) < m.range && dot(n, toward(j, q)) > m.cone)
        j.scan = Math.min(1, j.scan + dt / (m.time * (j.bot ? 1.7 : 1)))
      else j.scan = Math.max(0, j.scan - dt * 1.6)
      if (q && j.scan > 0.35) q.spiked = true
    }
    function control(j: Jet, dt: number, i: number) {
      if (j.bot) {
        const o = (clock + i) % 3 && j.orders ? j.orders : (j.orders = think(j, scene))
        // Bots hold their fire while people find the controls.
        if (over || (!solo && r.time < 9)) o.gun = o.fire = o.special = false
        j.stick = o.stick
        if (o.flare) flare(j)
        if (o.special) unleash(j)
        if (o.fire) {
          if (j.weapon === 'heat' && !j.ammo.heat) j.weapon = 'radar'
          launchMissile(j)
        } else if (!j.ammo.radar) j.weapon = 'heat'
        fly(j, j.stick, dt)
        j.gun = false
        if (o.gun) cannon(j)
        return
      }
      // One queued input per tick. A burst after a network stall is skipped, not replayed at speed.
      while (j.queue.length > 7) j.ack = j.queue.shift()!.seq
      const item = j.queue.shift()
      if (item) {
        j.stick = item.stick
        j.ack = item.seq
      } else {
        // Without flight packets the plain key packet still flies the jet.
        const { keys, x } = r.pad(j.id),
          on = (k: string) => +keys.includes(k)
        if (j.heard < 0)
          j.stick = {
            ...idle(),
            x,
            y: on('ArrowUp') - on('ArrowDown'),
            power: on('KeyW') - on('KeyS'),
            burn: !!on('ShiftLeft'),
            brake: !!on('KeyX'),
            roll: j.turn,
          }
        else if (r.time - j.heard > 0.5) j.stick = idle()
        else j.stick.roll = 0
        j.turn = 0
      }
      if (over || task.done)
        j.stick = { ...idle(), aim: avoid(scene, j, unit(forward(j).x, 0.05, forward(j).z)) }
      fly(j, j.stick, dt)
      j.gun = false
      const pad = r.pad(j.id)
      if (!over && (pad.keys.includes('Space') || pad.keys.includes('Mouse0'))) cannon(j)
      if (solo) guide(j)
      if (i === 0 && solo) mission(j, dt)
    }
    function guide(j: Jet) {
      const gates = task.n === 0 ? place.course : task.n === 3 ? place.low : null,
        g = gates?.[j.gate]
      if (!g || task.done || span(j, g) > g.r) return
      fx('gate', j.id, g, { v: j.gate })
      j.gate++
      j.score += 100
      j.boost = 100
      j.hp = Math.min(100, j.hp + 25)
      if (j.gate === gates!.length) finish(true)
    }
    // Light opposition for the gate run. Pilots can send it away.
    function raiders(on: boolean) {
      if (on) for (let i = 0; i < 3; i++) addBot(1, 0.08 + i * 0.05)
      else a.splice(0, a.length, ...a.filter((q) => !q.bot))
      task.quiet = !on
    }
    function begin(n: number) {
      Object.assign(task, {
        n,
        t: 0,
        done: false,
        value: 0,
        medal: 0,
        record: false,
        note: '',
        timer: 0,
        spotted: 0,
      })
      rockets.length = bullets.length = 0
      freight = FREIGHT
      cargoClock = 0
      for (let i = a.length - 1; i >= 0; i--) if (a[i].bot) a.splice(i, 1)
      for (const j of a) {
        j.gate = 0
        j.special = 60
        spawn(j)
      }
      task.left = n === 1 ? 6 : n === 5 ? 1 : 0
      if (!n) raiders(a.length === 1 && !task.quiet)
      if (n === 1) for (let i = 0; i < 2; i++) addBot(1, 0.1 + i * 0.1)
      if (n === 2) for (let i = 0; i < 2; i++) addBot(1, 0.25)
      if (n === 5) addBot(1, 0.95, 'Baroness', 1)
      for (const b of a) if (b.bot) b.shield = 1
    }
    function finish(won: boolean) {
      if (task.done) return
      const m = missions[task.n],
        pilot = a.find((j) => !j.bot)
      task.done = true
      task.value =
        task.n === 2
          ? Math.round((freight / FREIGHT) * 100)
          : task.n === 4
            ? Math.round(pilot?.hp ?? 0)
            : Math.round(task.t * 10) / 10
      task.medal = won ? medal(task.n, task.value) : 0
      rockets.length = 0
      if (!won) return
      const key = +sunset + ':' + task.n,
        old = save.best[key]
      task.record = old === undefined || (m.more ? task.value > old : task.value < old)
      if (task.record) {
        save.best[key] = task.value
        ctx.save?.(save)
      }
    }
    // A missile site on the water, in front of or beside the pilot.
    function site(j: Jet, k: number, kind: 'heat' | 'radar', d = 520) {
      const p = { x: j.x + Math.sin(k) * d, y: 0, z: j.z + Math.cos(k) * d }
      p.y = Math.max(4, heightAt(land, p.x, p.z) + 6)
      fire(kind, p, unit((j.x - p.x) * 0.4, d * 0.5, (j.z - p.z) * 0.4), 'sam', j.id)
      fx('launch', 'sam', p, { to: j.id, tags: [kind] })
    }
    function mission(j: Jet, dt: number) {
      if (task.done) return
      task.t += dt
      const bots = a.filter((q) => q.bot && !q.dead)
      if (task.n === 1 || task.n === 5) {
        const down = a.filter((q) => q.bot).reduce((n, q) => n + q.deaths, 0)
        task.left = Math.max(0, (task.n === 1 ? 6 : 1) - down)
        if (!task.left) finish(true)
      } else if (task.n === 2) {
        const want = task.t < 30 ? 2 : task.t < 60 ? 3 : 4
        if (a.filter((q) => q.bot).length < want) {
          addBot(1, 0.3)
          fx('wave', j.id, j)
        }
        if (freight <= 0) finish(false)
        else if (task.t >= 90) finish(true)
        for (const q of bots) if (q.mind.mode === 'hunt' && Math.floor(task.t) % 3 === 0) q.mind.mode = 'raid'
      } else if (task.n === 3) {
        const high = !j.dead && j.y > GATE_CEILING && j.y > heightAt(land, j.x, j.z) + 45 && task.t > 4
        task.spotted = clamp(task.spotted + (high ? dt * 0.8 : -dt * 0.5), 0, 1)
        task.timer -= dt
        if (task.spotted >= 1 && task.timer <= 0) {
          task.timer = 2.6
          site(j, j.heading + 2.4, 'heat', 420)
        }
      } else if (task.n === 4) {
        task.timer -= dt
        if (task.timer <= 0 && !j.dead) {
          task.timer = 3.5 - task.t * 0.026
          site(j, task.t * 2.4, Math.floor(task.t * 7) % 3 ? 'heat' : 'radar', 560)
        }
        if (task.t >= 60) finish(true)
      }
    }
    function stunts(j: Jet, from: Point) {
      if (j.stunt > 0) return
      for (const h of place.arches) {
        const nx = Math.sin(h.yaw),
          nz = Math.cos(h.yaw),
          before = (from.x - h.x) * nx + (from.z - h.z) * nz,
          now = (j.x - h.x) * nx + (j.z - h.z) * nz
        if (before * now > 0 || Math.abs(now) > 20) continue
        if (
          Math.hypot(j.x - h.x, j.y - h.base) > h.r * 1.3 ||
          Math.abs((j.x - h.x) * nz - (j.z - h.z) * nx) > h.r
        )
          continue
        j.stunt = 6
        j.score += 25
        j.stats.arches++
        j.boost = Math.min(100, j.boost + 40)
        fx('arch', j.id, j)
      }
    }
    function service(j: Jet) {
      if (j.depot > 0 || (j.hp > 95 && j.special >= 100)) return
      for (const d of place.depots)
        if (span(j, d) < d.r) {
          j.hp = Math.min(100, j.hp + 50)
          j.wound = 1
          j.ammo = { ...magazine }
          j.special = Math.min(100, j.special + 35)
          j.boost = 100
          j.depot = 25
          fx('depot', j.id, j)
        }
    }
    function awards() {
      const all = a.filter((j) => j.score || j.stats.shots),
        list: Highlight[] = []
      const best = (title: string, value: (j: Jet) => number, text: (n: number) => string, least = 1) => {
        const j = [...all].sort((p, q) => value(q) - value(p))[0]
        if (j && value(j) >= least && list.length < 5)
          list.push({ id: j.id, name: j.name, title, text: text(value(j)) })
      }
      best(
        'On fire',
        (j) => j.best,
        (n) => n + ' kills without going down',
        2,
      )
      best(
        'Long shot',
        (j) => j.stats.far,
        (n) => 'Kill from ' + n + ' m',
        250,
      )
      best(
        'Untouchable',
        (j) => j.stats.dodges,
        (n) => n + (n === 1 ? ' missile dodged' : ' missiles dodged'),
      )
      best(
        'Wave skimmer',
        (j) => Math.round(j.stats.low),
        (n) => n + ' s at wave height',
        4,
      )
      best(
        'Needle threader',
        (j) => j.stats.arches,
        (n) => n + (n === 1 ? ' arch flown through' : ' arches flown through'),
      )
      best(
        'Best wingman',
        (j) => j.assists,
        (n) => n + (n === 1 ? ' assist' : ' assists'),
      )
      best(
        'Sharpshooter',
        (j) => (j.stats.shots > 40 ? Math.round((j.stats.hits / j.stats.shots) * 100) : 0),
        (n) => n + '% of rounds on target',
        10,
      )
      return list
    }
    const tally = (t: number) => a.filter((j) => j.team === t).reduce((n, j) => n + j.score, 0)
    const winner = () =>
      escort ? (freight > 0 ? 0 : 1) : tally(0) === tally(1) ? -1 : tally(0) > tally(1) ? 0 : 1
    const scores = () =>
      a
        .filter((j) => !j.bot)
        .map((j) => ({
          id: j.id,
          points: solo
            ? missions.reduce((n, _, i) => {
                const v = save.best[+sunset + ':' + i]
                return n + (v === undefined ? 0 : medal(i, v) * 100)
              }, j.score)
            : j.score + (teams && j.team === winner() ? 500 : 0),
          detail: solo
            ? j.gate + ' gates · ' + j.kills + ' kills'
            : (teams ? (j.team ? 'Crimson' : 'Azure') + ' · ' : '') +
              j.kills +
              ' kills · ' +
              j.assists +
              ' assists',
        }))
    return {
      rate: 2,
      join(p) {
        const old = gone.get(p.id),
          j = new Jet({ x: 0, y: 83, z: 423 }, 0)
        const count = (t: number) => a.filter((q) => !q.bot && q.team === t).length
        j.id = p.id
        j.name = p.name.slice(0, 24)
        j.team = solo ? 0 : teams ? +(count(0) > count(1)) : joined % 2
        joined++
        if (old) Object.assign(j, old)
        gone.delete(p.id)
        // People come before bots so that list order stays stable.
        a.splice(a.filter((q) => !q.bot).length, 0, j)
        spawn(j)
        if (solo && a.length === 1) raiders(true)
        fill()
      },
      leave(id) {
        const i = a.findIndex((j) => j.id === id)
        if (i < 0) return
        const { score, kills, deaths, assists, team, model } = a[i]
        if (gone.size < 40) gone.set(id, { score, kills, deaths, assists, team, model })
        a.splice(i, 1)
        fill()
      },
      action(id, d) {
        const j = find(id)
        if (!j || j.bot) return
        if (d.type === 'fly') {
          const item = unpack(d.key)
          if (!item || item.seq <= j.ack || item.seq <= (j.queue.at(-1)?.seq ?? 0) || j.queue.length > 30)
            return
          j.queue.push(item)
          j.heard = r.time
          j.lag = d.x > 0 ? clamp(r.time - d.x, 0, 0.35) : 0
          return
        }
        if (
          d.type === 'model' &&
          Number.isInteger(d.n) &&
          d.n >= 0 &&
          d.n < 3 &&
          (r.time < 15 || j.dead || solo)
        ) {
          if (j.model !== d.n) j.special = Math.min(j.special, 45)
          j.model = d.n
        }
        if (solo && d.type === 'mission' && Number.isInteger(d.n) && missions[d.n]) return begin(d.n)
        if (solo && d.type === 'finish') return r.end(scores())
        if (d.type !== 'key' || j.dead || over || task.done) return
        if (d.key === 'KeyF') flare(j)
        if (d.key === 'KeyE') launchMissile(j)
        if (d.key === 'KeyG') unleash(j)
        if (d.key === 'KeyQ' || d.key === 'KeyR') j.turn = d.key === 'KeyR' ? 1 : -1
        if (d.key === 'KeyT') {
          if (solo && !task.n) raiders(!a.some((q) => q.bot))
          else pickTarget(j, true)
        }
        if (d.key === 'KeyC') {
          j.weapon = j.weapon === 'heat' ? 'radar' : 'heat'
          j.scan = 0
        }
      },
      step(dt) {
        clock++
        while (events.length && events[0].t < r.time - 0.4) events.shift()
        if (lifted() && !task.done) cargoClock += dt
        scene.t = r.time
        scene.peace = over > 0 || (solo && !task.n && task.t < 14)
        scene.cargo = lifted() && freight > 0 ? cargo() : null
        for (const j of a) j.spiked = false
        for (const [i, j] of [...a].entries()) {
          if (!a.includes(j)) continue
          if (j.dead) {
            j.queue.length = 0
            j.dead = Math.max(0, j.dead - dt)
            if (!j.dead && !(solo && task.done)) {
              if (solo && j.bot && task.n === 5) j.dead = 1
              else spawn(j)
              if (j.bot && !solo) {
                const top = Math.max(0, ...a.filter((q) => !q.bot).map((q) => q.kills - q.deaths))
                j.skill = clamp(0.3 + top * 0.07 + ((i * 0.31) % 0.3), 0.2, 0.92)
              }
            } else if (!j.dead) j.dead = 0.5
            if (i === 0 && solo && task.n < 4) mission(j, dt)
            continue
          }
          j.cd = Math.max(j.cd - dt, -dt)
          j.heat = Math.max(0, j.heat - dt * 27)
          if (j.heat < 40) j.overheat = false
          for (const k of ['shield', 'flare', 'fired', 'depot', 'stunt', 'rammed'] as const)
            j[k] = Math.max(0, j[k] - dt)
          for (const k of ['heat', 'radar'] as const)
            if (j.ammo[k] < magazine[k] && (j.reload[k] -= dt) <= 0) {
              j.ammo[k]++
              j.reload[k] = j.ammo[k] < magazine[k] ? missiles[k].wait : 0
            }
          j.special = Math.min(100, j.special + dt * 2.6)
          if (j.charge > 0 && (j.charge -= dt) <= 0) {
            j.charge = 0
            rail(j)
          }
          const from = { x: j.x, y: j.y, z: j.z }
          control(j, dt, i)
          j.threat = 0
          if (!a.includes(j)) continue
          j.trail.push({ x: j.x, y: j.y, z: j.z })
          if (j.trail.length > 24) j.trail.shift()
          if (j.y < 16 && !j.dead) j.stats.low += dt
          if (j.y < 1.4 || terrainHit(land, j) || solidHit(sunset, j)) {
            damage(j, null, 999, 'crash')
            if (over) spawn(j)
            continue
          }
          track(j, dt, (clock + i) % 6 === 0)
          stunts(j, from)
          service(j)
          if (escort && !j.team && freight > 0 && span(j, scene.cargo!) < 110)
            j.hp = Math.min(100, j.hp + dt * 5)
          for (const q of a)
            if (q !== j && !q.dead && !j.rammed && !q.rammed && hostile(j, q) && span(j, q) < 7.5) {
              j.rammed = q.rammed = 1
              fx('ram', j.id, j)
              damage(j, q, 55, 'ram')
              damage(q, j, 55, 'ram')
              break
            }
        }
        stepBullets(dt)
        stepRockets(dt)
        if (solo) {
          if (r.time > 1500) r.end(scores())
          return
        }
        if (over) {
          if ((over -= dt) <= 0) r.end(scores())
        } else if (r.time >= MATCH || (escort && freight <= 0)) {
          over = OUTRO
          rockets.length = bullets.length = 0
          highlights = awards()
        }
      },
      view: (id) => {
        const j = find(id)
        return {
          a,
          rockets: rockets.map((m) => ({
            n: m.n,
            kind: m.kind,
            x: Math.round(m.x * 10) / 10,
            y: Math.round(m.y * 10) / 10,
            z: Math.round(m.z * 10) / 10,
            dx: m.dx,
            dy: m.dy,
            dz: m.dz,
            owner: m.owner,
            lock: m.lost ? '' : m.lock,
          })),
          events,
          t: r.time,
          me: j ? own(j) : null,
          lock: j && j.scan >= 1 ? j.target : null,
          training: solo && !a.some((q) => q.bot),
          freight: Math.round(freight),
          cargo: lifted() ? cargoClock : -1,
          over: Math.max(0, over),
          highlights,
          winner: over && teams && !solo ? winner() : -1,
          sides: teams && !solo ? [tally(0), tally(1)] : null,
          task: solo ? { ...task, best: save.best } : null,
        }
      },
      scores,
    }
  })
