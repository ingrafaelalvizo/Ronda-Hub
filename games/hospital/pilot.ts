// Scripted crew for the tests and the bench. Both classes see only what a player sees.
import { backup, clueKeys, cond, dose, orderFor, type Need } from './data'
import { local, siteOf, sites, spots, stationOf, type P } from './map'
import { toward } from './nav'
import {
  along,
  bit,
  cellAt,
  cells,
  drift,
  examSpots,
  fidget,
  lengthOf,
  pendulum,
  reach,
  rhythm,
  stepOf,
  zoneOf,
  type Op,
  type Pt,
  type Sample,
} from './proc'
import { pack as packHand } from './proc'
import type { PatientView, View } from './sim'
import { pack as packStep } from './walk'

export class Pilot {
  x = 0
  y = -0.5
  down = false
  private wait = 0
  private beat = 0
  private lift = 0
  // `wobble` adds hand noise in field units.
  constructor(
    public wobble = 0,
    private want = { med: 0, dose: 1 },
  ) {}
  private to(p: Pt, speed: number) {
    const dx = p[0] - this.x,
      dy = p[1] - this.y,
      d = Math.hypot(dx, dy),
      k = d < speed / 60 ? 1 : speed / 60 / d
    this.x += dx * k
    this.y += dy * k
    return d
  }
  sample(o: Op, tool = 0): Sample {
    const s = stepOf(o)
    if (!s) return { x: this.x, y: this.y, b: 0, k: tool }
    const m = drift(o, o.t + 1 / 60),
      off = (p: Pt): Pt => [p[0] + m[0], p[1] + m[1]]
    this.wait = Math.max(0, this.wait - 1 / 60)
    let b = 0
    const click = (ready: boolean) => {
      if (ready && !this.down && !this.wait) {
        this.wait = 0.16
        this.down = true
      } else this.down = false
      return this.down ? bit.down : 0
    }
    if (o.swap > 0) this.down = false
    else if (o.gas < 0.4 && !(o.b & bit.gas)) b = bit.gas | (this.down ? bit.down : 0)
    else
      switch (s.kind) {
        case 'swab': {
          let k = o.a.findIndex((v) => !v)
          if (k < 0) k = 0
          // Boustrophedon sweep, with a small shake so the hand always moves.
          const p = cellAt(s, Math.min(cells - 1, k))
          this.to(off([p[0] + Math.sin(o.t * 22) * 0.04, p[1]]), 2.2)
          b = bit.down
          break
        }
        case 'trace': {
          const d = o.a[0] ?? 0,
            p = along(s.pts, Math.min(lengthOf(s.pts), d + (o.b & bit.down ? s.n / 60 + 0.004 : 0))),
            far = this.to(off(p), o.b & bit.down ? s.n * 1.6 : 1.8)
          if (far < reach(o, s) * 0.6) b = bit.down
          else if (o.b & bit.down && far < reach(o, s)) b = bit.down
          break
        }
        case 'dots': {
          const k = o.a.length ? o.a.findIndex((v) => !v) : 0
          b = click(this.to(off(s.pts[Math.max(0, k)]), 1.6) < 0.02)
          break
        }
        case 'hold':
          if (this.to(off(s.pts[0]), 0.9) < 0.05) b = bit.down
          break
        case 'extract': {
          if (!o.a[0]) {
            if (this.to(off([o.a[2] ?? s.pts[0][0], o.a[3] ?? s.pts[0][1]]), 1.2) < 0.02) b = bit.down
          } else {
            this.to(off(along(s.pts, o.a[1] + 0.03)), 0.55)
            b = bit.down
          }
          break
        }
        case 'suture': {
          const n = o.a[0] ?? 0,
            inn = s.pts[Math.min(s.pts.length - 2, n * 2)],
            out = s.pts[Math.min(s.pts.length - 1, n * 2 + 1)]
          if (!o.a[1]) {
            const d = this.to(off(inn), 1.3)
            b = d < 0.015 && !(o.b & bit.down) ? bit.down : 0
          } else b = this.to(off(out), 0.6) > 0.015 ? bit.down : 0
          break
        }
        case 'vein':
          b = click(this.to(off(s.pts[0]), 0.6) < 0.02 && (o.a[0] ?? 0) > 0.9)
          break
        case 'angle': {
          const mid = (s.pts[1][0] + s.pts[1][1]) / 2
          b = click(this.to([s.pts[0][0], s.pts[0][1] + (mid - 45) / 95], 0.6) < 0.01)
          break
        }
        case 'push': {
          const mid = (s.pts[1][0] + s.pts[1][1]) / 2,
            deep = o.a[0] ?? 0
          if (deep < mid - 0.02) this.y += Math.min(0.42 / 60, (mid - deep) / 1.25)
          b = bit.down
          break
        }
        case 'plunge':
          b = (o.a[1] ?? 0) < (s.pts[1][0] + s.pts[1][1]) / 2 ? bit.down : 0
          break
        case 'aim': {
          const d = this.to(s.pts[0], 1),
            plate = Math.hypot((o.a[0] ?? 9) - s.pts[0][0], (o.a[1] ?? 9) - s.pts[0][1])
          b = d < 0.01 && plate < 0.02 && o.b & bit.down ? 0 : bit.down
          break
        }
        case 'expose': {
          // Look ahead for a calm window.
          let sum = 0
          for (let q = 0; q < 10; q++) sum += fidget(o, o.t + (q / 10) * s.n)
          b = o.b & bit.down || sum / 10 < 0.4 ? bit.down : 0
          break
        }
        case 'film':
          b = click(this.to(s.pts[0], 1) < 0.01 && o.st > 0.6)
          break
        case 'align': {
          const [gap, side, , held] = [o.a[0] ?? s.pts[0][0], o.a[1] ?? s.pts[0][1], 0, o.a[3]]
          if (!held) {
            b = this.to([0.45, side], 1.2) < 0.02 ? bit.down : 0
            this.lift = 0
          } else {
            b = bit.down
            // Pull, line up, ease back.
            if (!this.lift && gap > 0.14) this.lift = 1
            if (this.lift === 1 && Math.abs(side) < 0.008) this.lift = 2
            const vx =
                this.lift === 0
                  ? 0.3
                  : this.lift === 2
                    ? -Math.min(0.25, Math.abs(gap) * 2) * Math.sign(gap)
                    : 0,
              vy = this.lift === 1 ? -Math.sign(side) * Math.min(0.3, Math.abs(side) * 4) : 0
            this.x += vx / 60
            this.y += vy / 60
          }
          break
        }
        case 'cpr':
          this.beat += 1 / 60
          if (this.beat > 0.545) this.beat -= 0.545
          b = this.beat < 0.1 ? bit.down : 0
          break
        case 'breath':
          b = (o.a[0] ?? 0) < (s.pts[1][0] + s.pts[1][1]) / 2 && !o.a[2] ? bit.down : 0
          break
        case 'shock':
          if ((o.a[0] ?? 0) < 1) b = bit.down
          else b = click(rhythm(o) === 1 && rhythm(o, o.t + 0.2) === 1)
          break
        case 'timing':
          b = click(Math.abs(pendulum(o) - zoneOf(o, s)) < s.r * 0.25 && o.st > 0.3)
          break
        case 'bottle':
          b = click(this.to(s.pts[this.want.med], 2) < 0.03)
          break
        case 'pour':
          if (o.a[0] === this.want.dose) b = o.b & bit.go ? 0 : bit.go
          else b = click(true)
          break
        case 'exam': {
          const spot =
            tool === 0
              ? examSpots.chest[s.pts[0][0]]
              : tool === 1
                ? examSpots.temp
                : tool === 2
                  ? examSpots.reflex[1]
                  : tool === 3
                    ? examSpots.eyes[(o.a[6] ?? 0) < 1 ? 0 : 1]
                    : Object.values(examSpots.touch)[
                        Math.min(6, [6, 7, 8, 9, 10, 11].filter((n) => (o.a[n] ?? 0) >= 1).length)
                      ]
          const d = this.to(off(spot), 1.8)
          if (tool === 2 || tool === 4) b = click(d < 0.02)
          else b = d < 0.03 ? bit.down : 0
        }
      }
    const n = this.wobble
    return {
      x: this.x + Math.sin(o.t * 37) * n,
      y: this.y + Math.sin(o.t * 29 + 1) * n,
      b,
      k: tool,
    }
  }
}

type Send = (a: { type: string; key: string; id: string; n: number }) => void
const suits: Partial<Record<Need, string[]>> = {
  xray: ['xray'],
  toy: ['theatre'],
  appendix: ['theatre'],
  heart: ['theatre'],
  eye: ['theatre'],
  rest: ['ward'],
}
const fits = (p: PatientView, need = p.need as Need) =>
  (suits[need] ?? ['exam', 'resus']).includes(siteOf(p.site)?.kind ?? '')
// Plays a whole shift through the same messages as a person.
export class Doctor {
  keys: string[] = []
  private hand = new Pilot()
  private seq = 0
  private pause = 0
  private tool = 0
  private op = ''
  private stuck = 0
  private goal = ''
  constructor(
    readonly id: string,
    private send: Send,
    private claims: Map<string, string>,
    private slow = 1.2, // seconds of thought before each action
    private wobble = 0,
  ) {}
  private act(type: string, key = '') {
    this.send({ type, key, id: '', n: 0 })
  }
  private use(v: View, want: RegExp) {
    const p = v.me?.prompts.find((q) => want.test(q.text))
    if (!p) return false
    if (p.hold) this.keys = ['KeyE']
    if (!v.me?.hold) this.act('use', p.k)
    if (!p.hold) this.pause = this.slow
    return true
  }
  step(v: View) {
    this.keys = []
    this.pause = Math.max(0, this.pause - 1 / 60)
    if (!v.me || v.over) return
    if (v.run) return this.operate(v)
    this.op = ''
    if (this.pause) return this.walk(v, undefined)
    const mine = v.crew.find((c) => c.id === this.id)!
    const claim = (key: string) => {
      const by = this.claims.get(key)
      if (by && by !== this.id) return false
      for (const [k, w] of this.claims) if (w === this.id && k !== key) this.claims.delete(k)
      this.claims.set(key, this.id)
      if (this.goal !== key) {
        this.goal = key
        this.stuck = 0
      }
      return true
    }
    if (++this.stuck > 60 * 25) {
      this.stuck = 0
      this.claims.clear()
      this.act('use', 'Q')
    }
    const name = (p: PatientView) => p.name.split(' ')[0]
    const beside = (p: PatientView): P => {
      const s = siteOf(p.site)
      return s ? local(s, 0.9, 0) : p
    }
    const led = v.patients.find((p) => p.id === mine.lead)
    if (led) {
      const need = (led.need || 'rest') as Need
      const s = sites.find(
        (q) =>
          (suits[need] ?? ['exam', 'resus']).includes(q.kind) &&
          (!q.up || v.ups.includes(q.up)) &&
          !v.patients.some((p) => p.id !== led.id && p.site === q.id),
      )
      if (!s) return void this.use(v, /^Let go/)
      if (!this.use(v, /^Settle/)) this.walk(v, local(s, 1.2, 0.2))
      return
    }
    const free = v.patients.filter(
      (p) => !p.lead && !p.op && !p.well && p.stage !== 'leave' && p.stage !== 'roll',
    )
    if (mine.carry?.kind === 'med') {
      const med = mine.carry.med
      const p = free.find((q) => q.need === 'rx' && q.site && wanted(q).med === med)
      if (p && claim(p.id)) {
        if (!this.use(v, new RegExp('^Give'))) this.walk(v, beside(p))
        return
      }
    }
    const jobs: [boolean, string, P, RegExp][] = []
    for (const p of free) {
      const at = beside(p),
        who = name(p)
      if (p.arrest) jobs.push([true, p.id, at, /^Start CPR/])
      else if (p.asleep) jobs.push([true, p.id, at, /^Guide/])
      else if (p.trouble) jobs.push([true, p.id, at, /^(Cool|Give pain|Hold a|Raise)/])
      else if (p.need === 'rest' && fits(p))
        jobs.push([p.heal >= 1, p.id, at, new RegExp('^Discharge ' + who)])
      else if (p.need === 'rx' && p.site)
        jobs.push([
          mine.carry?.kind !== 'med',
          p.id,
          stationOf(this.id.length % 2 ? 'rx1' : 'rx2')!,
          /^Pick up/,
        ])
      else if (fits(p) && p.stage === 'site')
        jobs.push([
          p.site.startsWith('ward') || p.need === 'exam' || p.need === 'xray' || v.kits[zone(p.site)] > 0,
          p.id,
          at,
          new RegExp('(Review|Guide therapy|Inject|drip|Treat|Stitch|X-ray|bone|Operate).*' + who),
        ])
    }
    if (v.dark) jobs.push([true, 'gen', stationOf('gen')!, /^Restart/])
    if (v.broken) jobs.push([true, 'fix', spots.broken[v.broken as keyof typeof spots.broken], /^Repair/])
    for (const p of free)
      if ((p.stage === 'wait' || p.stage === 'site') && p.need && !fits(p) && !(p.need === 'rx' && p.site)) {
        const open = sites.some(
          (q) =>
            (suits[p.need as Need] ?? ['exam', 'resus']).includes(q.kind) &&
            (!q.up || v.ups.includes(q.up)) &&
            !v.patients.some((o) => o.site === q.id),
        )
        jobs.push([open, p.id, beside(p), new RegExp('^(Lead|Push) ' + name(p))])
      }
    if (mine.carry?.kind === 'box') {
      const low = v.kits.exam < 4 ? 'cartExam' : v.kits.ward < 4 ? 'cartWard' : 'cartTheatre'
      jobs.unshift([true, low, stationOf(low)!, /^Refill/])
    } else if (Math.min(v.kits.exam, v.kits.ward, v.kits.theatre) < 1 && !mine.carry)
      jobs.push([true, 'box', stationOf('box')!, /^Take a supply/])
    for (const p of v.patients)
      if (p.op && ['toy', 'appendix', 'heart', 'eye', 'cpr'].includes(p.op))
        jobs.push([true, 'aid' + p.id, beside(p), /^Assist/])
    for (const [ok, key, at, want] of jobs) {
      if (!ok || !claim(key)) continue
      if (!this.use(v, want)) this.walk(v, at)
      return
    }
    this.walk(v, undefined)
  }
  private walk(v: View, to?: P) {
    const b = v.me!.body
    let mx = 0,
      mz = 0,
      yaw = b.yaw
    if (to) {
      const way = toward(b, to) ?? to,
        d = Math.hypot(way.x - b.x, way.z - b.z)
      yaw = Math.atan2(-(to.x - b.x), -(to.z - b.z))
      if (d > 0.12) {
        const dir = Math.atan2(-(way.x - b.x), -(way.z - b.z)) - yaw
        mx = -Math.sin(dir)
        mz = Math.cos(dir)
      }
    }
    this.act('walk', packStep(++this.seq, { mx, mz, yaw, run: Math.hypot(b.vx, b.vz) > 2 }))
  }
  private operate(v: View) {
    const run = v.run!,
      p = v.patients.find((q) => q.id === run.patient)
    const key = run.key + run.op.kind + run.op.seed
    if (this.op !== key) {
      this.op = key
      this.pause = this.slow
      this.tool = 0
      const rx = v.patients.find((q) => q.need === 'rx' && this.claims.get(q.id) === this.id)
      this.hand = new Pilot(this.wobble, rx ? wanted(rx) : { med: 0, dose: 1 })
    }
    if (this.pause)
      return this.act('hand', packHand(++this.seq, { x: this.hand.x, y: this.hand.y, b: 0, k: this.tool }))
    if (run.doc !== this.id) {
      const b = run.op.gas < 0.4 ? 8 : 1
      return this.act(
        'hand',
        packHand(++this.seq, { x: Math.sin(v.t * 5) * 0.2, y: 0, b: run.op.b & 8 ? 1 : b, k: 0 }),
      )
    }
    if (run.op.kind === 'exam' && p) {
      if (p.check) this.tool = clueKeys.indexOf(p.check)
      if (p.known) {
        this.send({ type: 'order', key: orderFor(p.known), id: p.id, n: 0 })
        this.pause = this.slow
        return
      }
    }
    this.act('hand', packHand(++this.seq, this.hand.sample(run.op, this.tool)))
  }
}
const zone = (site: string) =>
  site.startsWith('exam') ? 'exam' : site.startsWith('theatre') ? 'theatre' : 'ward'
const wanted = (p: PatientView) => {
  const med = cond(p.known)?.med ?? 0
  return { med: p.allergy === med ? backup(med) : med, dose: dose(p.weight) }
}
