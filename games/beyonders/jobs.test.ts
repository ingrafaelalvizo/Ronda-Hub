// Plays every kind of job to the end with the actions a client can send. Only walking and aiming are skipped.
import { describe, expect, it } from 'vitest'
import {
  factions,
  hulls,
  orbitGate,
  roles,
  stations,
  type Faction,
  type PlanetId,
  type Role,
  type StationId,
} from './data'
import { decks } from './decks'
import { ground } from './ground'
import { makeJob, type Job, type JobKind } from './jobs'
import { presetsFor } from './look'
import { sector } from './sector'
import { Sim } from './sim'
import { takeOff } from './takeoff'
import type { Ship } from './space'
import type { Actor } from './field'

type Inside = {
  jobCtx(f: Faction, here: PlanetId): Parameters<typeof makeJob>[0]
  jobs: Record<Faction, Job[]>
}
const kinds: [Faction, JobKind[]][] = [
  ['republic', ['inspect', 'liberate', 'aid', 'repair', 'rescue', 'pirates']],
  ['separatist', ['invade', 'sabotage', 'hostages', 'convoy', 'patrols']],
  ['hunter', ['hunt', 'heist', 'smuggle', 'kidnap', 'bounty', 'salvage']],
]
class Bot {
  sim: Sim
  log: string[] = []
  constructor(
    readonly faction: Faction,
    seed: number,
  ) {
    const role = factions[faction].roles[0] as Role
    this.sim = new Sim(
      seed,
      { goal: 'open', rivalry: 'on', danger: 'normal' },
      {
        emit: (e) => void (e.type === 'note' && this.log.push(e.text)),
        save: () => {},
        load: () => undefined,
      },
    )
    this.sim.join('a', 'A')
    this.act({
      type: 'enlist',
      faction,
      role,
      look: presetsFor(role)[0].look,
      tool: roles[role].tools[0],
      powers: roles[role].powers.slice(0, 2),
    })
    takeOff(this.sim, 'a')
    this.run(0.5)
  }
  get p() {
    return this.sim.players.get('a')!
  }
  get ship() {
    return this.sim.shipOf(this.p.own)!
  }
  get here() {
    return this.sim.sectorFor(this.p)
  }
  get field() {
    return this.sim.field(this.p.place)
  }
  act(d: Record<string, unknown>) {
    this.sim.action('a', d)
  }
  run(secs: number, until?: () => boolean) {
    for (let i = 0; i < secs * 60 && !until?.(); i++) {
      // Nothing may kill the bot or its ship, so only the job itself is tested.
      const p = this.p
      p.actor.hp = p.actor.max
      p.hurtAt = -99
      const s = this.sim.shipOf(p.own)
      if (s) s.hp = s.spec.hp
      if (!this.p.place.startsWith('ship:' + p.own))
        for (const a of this.field.actors.values())
          if (!a.player) ((a.calm = true), a.grudge.clear(), (a.foe = undefined))
      p.actor.held = 'none'
      p.actor.stun = 0
      this.sim.tick(1 / 60)
    }
  }
  hold(key: string, secs = 8) {
    this.p.hurtAt = -99
    this.act({ type: 'hold', key, on: true })
    this.run(0.1)
    const went = !!this.p.hold || !!this.p.beam
    this.run(secs, () => !this.p.hold)
    this.act({ type: 'hold', key, on: false })
    this.run(6, () => !this.p.beam)
    this.run(0.2)
    this.log.push((went ? 'did ' : 'refused ') + key)
  }
  fly(x: number, y: number, z: number) {
    if (!this.p.place.startsWith('ship:')) this.home()
    if (this.p.place === 'ship:' + this.ship.id && this.p.seat !== 'pilot') this.spot('pilot')
    Object.assign(this.ship.f, { x, y, z, vx: 0, vy: 0, vz: 0, thr: 0 })
  }
  home() {
    const { place } = this.p
    if (place.startsWith('planet:')) this.up()
    else if (place !== 'ship:' + this.ship.id) this.spot('exit')
    expect(this.p.place, this.log.slice(-5).join(' | ')).toBe('ship:' + this.ship.id)
  }
  // Beam up from the landing pad, with everybody in cuffs alongside.
  up() {
    const { x, z } = ground(this.here).pad
    this.walk(x, z)
    for (const o of this.field.actors.values())
      if (o.captive) Object.assign(o, { x: x + 1, z, y: this.p.actor.y })
    this.hold('beamup')
  }
  jump(to: PlanetId) {
    if (this.p.place !== 'ship:' + this.ship.id) this.home()
    if (this.p.seat !== 'pilot') this.spot('pilot')
    if (this.here === to) return
    this.act({ type: 'jump', to })
    this.run(25, () => this.here === to && !this.ship.jump)
    expect(this.here).toBe(to)
  }
  land(to: PlanetId) {
    if (this.p.place === 'planet:' + to) return
    this.jump(to)
    this.fly(orbitGate[0], orbitGate[1], orbitGate[2] + 80)
    this.hold('gate')
    expect(this.p.place).toBe('planet:' + to)
    for (const a of this.field.actors.values()) a.calm = true
  }
  walk(x: number, z: number, y = 400) {
    const a = this.p.actor
    a.x = x
    a.z = z
    a.y = this.field.terrain.floor(x, z, y)
  }
  spot(kind: string, id?: string) {
    const o = this.sim
      .spots(this.p.place)
      .find((s) => s.kind === kind && (!id || s.id === id || s.id.includes(id)))
    if (!o) throw Error(`no ${kind} ${id ?? ''} at ${this.p.place}`)
    this.walk(o.x, o.z + 0.3, (o.y ?? 399) + 1)
    this.hold('spot:' + o.id)
  }
  person(o: Actor) {
    this.walk(o.x + 1, o.z, o.y + 1)
    o.stun = this.field.time + 30
    this.hold('actor:' + o.id)
  }
  board(s: Ship, held = false) {
    const sky = this.sim.sky(this.here)
    if (held) s.held = true
    else for (let i = 0; i < 80 && !s.disabled; i++) sky.hurt(s, s.spec.hp * 0.04 + s.shield, 1, this.ship.id)
    expect(s.disabled || s.held, s.name + ' stops').toBe(true)
    this.fly(s.f.x + 150, s.f.y, s.f.z)
    this.hold('board:' + s.id)
    expect(this.p.place).toBe('ship:' + s.id)
    for (const a of this.field.actors.values()) a.calm = true
  }
  step(j: Job) {
    const s = j.steps[j.now],
      sim = this.sim,
      town = s.data?.includes(':') ? s.data : j.town,
      guards = () =>
        [...this.field.actors.values()].filter((a) => a.tag === 'guard' && a.town === town && !a.dead)
    if (s.at && s.at.place.startsWith('planet:')) {
      this.land(s.at.sector)
      const t = this.sim.townSpot(sim.towns.get(s.at.town!)!)!
      this.walk(t.x, t.z)
      this.run(0.5)
    }
    const sky = sim.sky(this.here)
    switch (s.k) {
      case 'sector':
        return this.jump(s.data as PlanetId)
      case 'land':
        return this.land(s.data as PlanetId)
      case 'kill:pirate':
      case 'kill:republic': {
        this.fly(s.at!.x, s.at!.y, s.at!.z + 900)
        this.run(1)
        for (const o of sky.ships.values())
          if (o.side === s.k.slice(5) && !o.owner)
            for (let i = 0; i < 60 && !o.dying; i++) sky.hurt(o, o.spec.hp + o.shield, 1, this.ship.id)
        return this.run(6)
      }
      case 'loot':
      case 'capture': {
        this.fly(s.at!.x, s.at!.y, s.at!.z + 900)
        this.run(1)
        const tag = s.k === 'loot' ? j.id : s.data
        for (const o of [...sky.ships.values()].filter((o) => o.tag === tag && hulls[o.hull].deck)) {
          this.board(o)
          if (s.k === 'capture') {
            const cap = [...this.field.actors.values()].find((a) => a.kind === 'captain')!
            cap.hp = cap.max * 0.3
            this.person(cap)
          } else
            for (const c of decks[hulls[o.hull].deck!].spots.filter((c) => c.kind === 'crate'))
              if (sim.view('a').jobs.some((v) => v.id === j.id && v.now === j.now)) this.spot('crate', c.id)
          this.home()
        }
        return
      }
      case 'inspect': {
        const o = sky.trader([this.ship.f.x + 400, this.ship.f.y, this.ship.f.z])
        this.board(o, true)
        this.spot('captain')
        expect(sim.view('a').check).toBeTruthy()
        this.act({ type: 'verdict', v: o.story!.guilty ? 'arrest' : 'clear' })
        return this.home()
      }
      case 'turnin': {
        const st = s.at!.place.slice(8) as StationId
        this.jump(stations[st].planet)
        const [x, y, z] = stations[st].at
        this.fly(x + 300, y, z)
        this.hold('dock')
        return this.spot('buyer')
      }
      case 'signal':
        for (const g of sector(this.here).signals) {
          this.fly(g.at[0] + 100, g.at[1], g.at[2])
          this.hold('signal:' + g.id)
        }
        return
      case 'take':
        for (let i = 0; i < 20 && (guards().length || sim.towns.get(town!)!.guards > 0); i++) {
          for (const g of guards()) this.field.harm(g, 1e6, this.p.actor)
          this.run(2)
        }
        return this.spot('beacon', town)
      case 'heal': {
        const sick = [...this.field.actors.values()].filter(
          (a) => a.tag === 'patient' && a.town === town && a.hp < 40,
        )
        expect(sick.length, 'patients').toBeGreaterThanOrEqual(s.need - s.have)
        for (const o of sick) this.person(o)
        return
      }
      case 'fix':
      case 'break':
        for (const o of sim.spots(this.p.place).filter((o) => o.kind === 'relay' && o.id.includes(town!)))
          if (sim.view('a').jobs.some((v) => v.id === j.id && v.now === j.now)) this.spot('relay', o.id)
        return
      case 'free':
        return this.spot('cage', town)
      case 'rob':
      case 'goods':
        return this.spot('vault', town)
      case 'grab': {
        const found = [...this.field.actors.values()].filter((a) =>
          s.data?.startsWith('mark')
            ? a.tag === s.data
            : a.kind === 'citizen' && a.town === town && !a.tag && !a.dead,
        )
        expect(found.length, 'people to take').toBeGreaterThanOrEqual(s.need)
        for (const o of found.slice(0, s.need)) {
          this.person(o)
          expect(o.captive, this.log.slice(-3).join(' | ') + o.kind + o.held + o.essential).toBe('a')
        }
        return
      }
      case 'beamed':
        return this.up()
      case 'slay': {
        const o = [...this.field.actors.values()].find((a) => a.tag === s.data)
        expect(o, 'the wanted person').toBeTruthy()
        return this.field.harm(o!, 1e6, this.p.actor)
      }
      case 'deliver':
        return this.spot('cage', town)
      case 'sell':
        return this.spot('buyer', town)
    }
    throw Error('Nobody knows how to do ' + s.k)
  }
}
describe.each(kinds)('%s', (faction, list) => {
  it.each(list)(
    'can finish %s',
    (kind) => {
      for (const seed of [5, 88, 412]) {
        const b = new Bot(faction, seed),
          inside = b.sim as unknown as Inside,
          job = makeJob(inside.jobCtx(faction, b.here), kind)!
        expect(job.kind).toBe(kind)
        inside.jobs[faction] = []
        b.sim.offers[faction] = [job]
        b.act({ type: 'job', id: job.id })
        expect(inside.jobs[faction]).toContain(job)
        const before = b.p.profile!.credits
        for (let i = 0; i < 12 && inside.jobs[faction].includes(job); i++) {
          const at = job.now + ':' + job.steps[job.now].have
          b.step(job)
          b.run(0.5)
          if (inside.jobs[faction].includes(job))
            expect(
              job.now + ':' + job.steps[job.now].have,
              `seed ${seed}, stuck on "${job.steps[job.now].text}" (${b.log.slice(-6).join(' | ')})`,
            ).not.toBe(at)
        }
        expect(inside.jobs[faction].includes(job), 'finished').toBe(false)
        expect(b.p.profile!.credits).toBeGreaterThan(before)
      }
    },
    30_000,
  )
})
