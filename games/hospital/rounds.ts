import { distance } from '../common/net'
import { cond, meds, careLabel, procedures, type Need } from './data'
import { local, sites, stationOf } from './map'
import type { Kind } from './proc'
import type { Crew, Patient, Sim, Prompt } from './sim'
import {
  complaints,
  staff,
  roles,
  machines,
  projects,
  nursing,
  effects,
  parts,
  trays,
  spotsFor,
  shiftBoard,
  type Fault,
  type Role,
  type Instrument,
} from './shift'

type Command = { type: string; key: string; id: string; n: number; x?: number }
export class Rounds {
  faults: Fault[] = []
  repairs = 0
  private serial = 0
  private intake = { surgeon: 0, nurse: 0, pharmacist: 0, maintenance: 0 }
  private next = { surgeon: 0, nurse: 0, pharmacist: 0, maintenance: 0 }
  constructor(private sim: Sim) {}
  view() {
    return { faults: this.faults, repairs: this.repairs }
  }
  private count(role: Role) {
    return [...this.sim.crew.values()].filter((c) => c.duty.role === role).length
  }
  balance() {
    const s = this.sim
    if (s.phase !== 'open') return
    // Keep existing charts for handoffs. Only staffed departments receive new work.
    for (const role of roles) {
      const n = this.count(role)
      if (role === 'maintenance') {
        if (!n) this.faults = []
        else if (this.faults.length < n || (s.time >= this.next[role] && this.faults.length < n + 1)) {
          let id = machines[this.intake[role]++ % machines.length]
          if (this.faults.some((f) => f.id === id))
            id = machines.find((m) => !this.faults.some((f) => f.id === m))!
          const serial = ++this.serial
          const seq = Array.from(
            { length: 3 + s.level },
            (_, i) => (i * 3 + serial * 7 + Math.floor(i / 3)) % 5,
          )
          this.faults.push({ id, serial, seq, step: 0, owner: '' })
          this.next[role] = s.time + 30
          s.note(projects[id][0] + ' offline')
        }
        s.dark = this.faults.some((f) => f.id === 'gen' || f.id === 'lights') ? 1 : 0
        continue
      }
      if (!n) {
        // Withdraw untouched cases from closed services, preserving all handoffs.
        s.patients = s.patients.filter(
          (p) => p.chart?.role !== role || p.chart.owner || p.chart.log.length || p.stage === 'leave',
        )
        continue
      }
      const active = s.patients.filter((p) => p.chart?.role === role && !p.well && p.stage !== 'leave')
      if (active.length >= n && (s.time < this.next[role] || active.length >= n + 2)) continue
      const pool = complaints[role],
        index = this.intake[role]
      const [ill, request] = pool[index % pool.length]
      const p = s.arrive(ill, { mystery: index > 0 && index % 10 === 8 })
      if (!p) continue
      this.intake[role]++
      p.age = 1
      p.allergy = -1
      p.ride = 0
      p.need = [request === 'clean' ? 'exam' : (request as Need)]
      p.chart = {
        role,
        request,
        owner: '',
        drug: cond(ill).med ?? -1,
        missing: [],
        custom: [],
        bruises: [],
        patches: [],
        mess: request === 'clean',
        part: 'chest',
        action: '',
        when: -10,
        effect: -1,
        log: [],
        credit: false,
      }
      if (index < n) {
        p.stage = 'checkin'
        p.x = -2 + (this.serial % 4)
        p.z = 10.8
        p.yaw = 0
      }
      this.next[role] = s.time + [26, 19, 13][s.level]
    }
  }
  private pulse = 0
  tick(dt: number) {
    this.pulse -= dt
    if (this.pulse <= 0) {
      this.balance()
      this.pulse = 1
    }
    for (const c of this.sim.crew.values()) {
      if (c.duty.until <= this.sim.time) c.duty.effect = -1
    }
  }
  prompts(c: Crew): Prompt[] {
    const d = c.duty
    if (!d.role || d.patient || d.repair || d.pharmacy || c.op || c.item) return []
    const all: Prompt[] = []
    const offer = (at: { x: number; z: number }, text: string, run: () => void) => {
      if (distance(at, c.body) < 2.2) all.push({ k: 'E', text, run, x: at.x, z: at.z })
    }
    offer(shiftBoard, 'Change roles · Whiteboard', () => this.sim.fxBoard(c))
    offer(stationOf('desk')!, 'Hospital upgrades', () => this.sim.upgradeBoard(c))
    if (d.role === 'pharmacist') {
      for (const id of ['rx1', 'rx2']) offer(stationOf(id)!, 'Open pharmacy', () => this.openShelf(c))
      if (d.pill >= 0)
        for (const other of this.sim.crew.values())
          if (other !== c)
            offer(other.body, 'Give ' + other.name + ' ' + meds[d.pill].name, () => this.prank(c, other))
    }
    if (d.role === 'maintenance') {
      for (const f of this.faults)
        if (!f.owner) {
          const [name, , x, z] = projects[f.id]
          offer({ x, z }, 'Fix ' + name, () => this.repair(c, f))
        }
    } else
      for (const p of this.sim.patients)
        if (p.chart && !p.chart.owner && p.stage !== 'leave')
          offer(p, 'Attend ' + p.name, () => this.claim(c, p))
    return all.sort((a, b) => distance(a, c.body) - distance(b, c.body)).slice(0, 1)
  }
  private place(c: Crew, x: number, z: number, yaw: number) {
    this.sim.drop(c)
    Object.assign(c.body, { x, z, yaw, vx: 0, vz: 0, lock: true })
    c.look = yaw
    c.duty.version++
  }
  release(c: Crew, home = false) {
    const d = c.duty,
      s = this.sim
    if (c.op) s.quit(c)
    const p = s.patients.find((q) => q.id === d.patient)
    if (p?.chart && p.chart.owner === c.id) {
      p.chart.owner = ''
      const at = sites.find((q) => q.id === p.site)
      if (at) Object.assign(p, local(at, 1, 0))
      p.site = ''
      p.pose = 'walk'
      p.ride = 0
      p.seat = -1
      p.wait = 0
      if (home) {
        p.stage = 'leave'
        if (!p.well) {
          s.left++
          s.note(p.name + ' went home untreated')
        }
      } else {
        p.stage = 'wait'
        this.log(p, 'Back in the waiting room')
        p.goal = { x: -2 + (p.look % 6) * 0.8, z: 11 }
        s.note(p.name + ' returned to the waiting room')
      }
    }
    for (const f of this.faults) if (f.owner === c.id) f.owner = ''
    d.patient = d.repair = ''
    d.pharmacy = false
    c.body.lock = false
  }
  private claim(c: Crew, p: Patient) {
    const role = c.duty.role
    if (!role || role === 'maintenance' || !p.chart || p.stage === 'leave' || p.chart.owner) return
    const kind = role === 'surgeon' ? 'theatre' : role === 'nurse' ? 'exam' : 'resus'
    const site = sites.find((m) => m.kind === kind && !this.sim.patients.some((q) => q.site === m.id))
    if (!site) return
    this.sim.settle(p, site)
    p.goal = undefined
    p.pose = role === 'surgeon' ? 'lie' : 'sit'
    p.chart.owner = c.id
    c.duty.patient = p.id
    const at = local(site, 1, 0)
    this.place(c, at.x, at.z, site.yaw + Math.PI / 2)
  }
  private repair(c: Crew, f: Fault) {
    if (c.duty.role !== 'maintenance' || f.owner) return
    c.duty.repair = f.id
    f.owner = c.id
    const [, , x, z] = projects[f.id]
    this.place(c, x, z, f.id === 'lights' ? -Math.PI / 2 : 0)
  }
  private openShelf(c: Crew) {
    if (c.duty.role !== 'pharmacist') return
    c.duty.pharmacy = true
    this.place(c, 7 + (c.i % 2) * 2, 1.45, 0)
  }
  private prank(c: Crew, other: Crew) {
    const s = this.sim,
      d = c.duty
    if (d.role !== 'pharmacist' || d.pill < 0 || other.duty.cooldown > s.time || !other.duty.role) return
    if (other !== c && distance(other.body, c.body) > 2.6) return s.tell(c, 'Get closer to ' + other.name)
    const n = d.pill
    d.pill = -1
    other.duty.effect = n
    other.duty.until = s.time + 8
    other.duty.cooldown = s.time + 15
    if (n === 6 || n === 9) other.coffee = 8
    if (n === 0 || n === 2) other.sneeze = 1.3
    s.pop('good', other.body, effects[n])
    s.note(c.name + ' gave ' + other.name + ' ' + meds[n].name + ' · ' + effects[n])
  }
  private log(p: Patient, label: string) {
    const a = p.chart!
    a.log = [...a.log.slice(-5), label]
    this.sim.speak(p, label)
  }
  private credit(c: Crew, p: Patient, q: number) {
    const a = p.chart!
    if (a.credit || !p.known) return
    a.credit = true
    p.well = true
    p.heal = 1
    p.need = []
    p.score = [q]
    p.hp = 100
    c.stats.points += 100
    c.stats.treated++
    if (q > 0.93) c.stats.perfect++
    this.sim.reward(p)
    this.log(p, 'Cured! Thanks, ' + c.name)
  }
  complete(c: Crew, p: Patient, kind: Kind, q: number) {
    if (!p.chart || p.chart.owner !== c.id) return
    c.body.lock = true
    if (kind === 'exam') return
    if (kind === 'rx') return
    if (c.duty.role === 'surgeon') c.stats.surgeries++
    this.log(p, careLabel[kind as Need] + ' complete')
    if (kind === p.chart.request) this.credit(c, p, q)
    else this.sim.pop('good', p, 'Procedure complete')
  }

  private apply(c: Crew, p: Patient, key: string, n: number) {
    const d = c.duty,
      a = p.chart!,
      s = this.sim
    const tool = key as Instrument
    if (!d.role || !trays[d.role].includes(tool)) return
    const part = spotsFor(tool)[n]
    if (!part || s.time - a.when < 0.14) return
    if (tool === 'scan' && this.faults.some((f) => f.id === 'xray'))
      return s.tell(c, 'X-ray offline · Maintenance is on call')
    const limb = part.startsWith('arm') || part.startsWith('leg')
    const eye = part.startsWith('eye')
    let text = parts[part]
    let solved = false
    if (tool === 'grab' || tool === 'saw') {
      if (a.missing.includes(part)) return
      a.missing.push(part)
      a.custom = a.custom.filter((k) => k !== part)
      text += limb ? ' amputated' : ' removed'
    } else if (tool === 'spare') {
      a.missing = a.missing.filter((k) => k !== part)
      if (!a.custom.includes(part)) a.custom.push(part)
      text += ' replaced'
      solved = (eye && a.request === 'eye') || (part === 'heart' && a.request === 'heart')
    } else if (tool === 'punch') {
      if (!a.bruises.includes(part)) a.bruises.push(part)
      text += ' bruised'
    } else if (tool === 'patch') {
      if (!a.patches.includes(part)) a.patches.push(part)
      text += ' patched'
      solved = a.request === 'stitch'
    } else if (tool === 'swab') {
      a.bruises = []
      a.mess = false
      text = 'Squeaky clean'
      solved = a.request === 'clean'
    } else if (tool === 'jab') {
      text = 'Vaccinated'
      solved = a.request === 'shot'
    } else if (tool === 'scan') {
      text = parts[part] + ' scanned'
      solved = a.request === 'xray'
    } else if (tool === 'pill') {
      if (d.pill < 0) return s.tell(c, 'Take a pill from the shelf first')
      const pill = d.pill
      d.pill = -1
      solved = a.request === 'rx' && a.drug === pill
      a.effect = solved ? -1 : pill
      const sick = !solved && (p.ill === 'tummy' || pill === 2 || pill === 0)
      if (sick) a.mess = true
      text = meds[pill].name + ' · ' + (solved ? 'Feeling better' : sick ? 'Bleurgh!' : effects[pill])
    } else text += ' goes boing!'
    a.when = s.time
    a.part = part
    a.action = tool
    this.log(p, text)
    s.pop(tool === 'punch' || tool === 'mallet' ? 'bounce' : 'pick', p)
    if (solved) this.credit(c, p, 1)
  }
  action(c: Crew, { type, key, id, n, x }: Command) {
    const s = this.sim,
      d = c.duty
    if (type === 'walk' || type === 'hand') return false
    if (s.phase === 'over') return true
    if (type === 'role') {
      const role = roles.find((q) => q === key)
      if (!role || role === d.role) return true
      if (this.count(role) >= 2) {
        s.tell(c, 'Both slots are filled')
        return true
      }
      this.release(c)
      s.drop(c)
      d.role = role
      d.pill = -1
      if (s.phase === 'prep') {
        s.phase = 'open'
        s.phaseT = 0
      }
      s.note(c.name + ' · ' + staff[role][0])
      this.balance()
      return true
    }
    if (!d.role) return true
    if (type === 'quit') {
      if (c.op) {
        s.quit(c)
        c.body.lock = !!d.patient
      } else this.release(c)
      return true
    }
    if (c.op) return true
    if (d.repair) {
      const f = this.faults.find((q) => q.id === d.repair && q.owner === c.id)
      if (type === 'relay' && f && id === String(f.serial) && key === String(f.step)) {
        if (n !== f.seq[f.step] || x !== (f.seq[f.step] + f.serial) % 5) {
          s.tell(c, 'Match the dial and lit contact')
          return true
        }
        f.step++
        s.pop('pick', c.body)
        if (f.step === f.seq.length) {
          this.repairs++
          c.stats.points += 100
          c.stats.help++
          this.faults = this.faults.filter((q) => q !== f)
          s.note(projects[f.id][0] + ' back online', 'good')
          s.pop('good', c.body, 'Fixed')
          this.release(c)
          this.balance()
        }
      }
      return true
    }
    if (d.role === 'pharmacist') {
      if (
        type === 'stock' &&
        (d.pharmacy || d.patient) &&
        Number.isInteger(n) &&
        n >= -1 &&
        n < meds.length
      ) {
        d.pill = n
        s.pop('pick', c.body)
      }
      const other = s.crew.get(id)
      if (type === 'dose' && other && d.pill === n) this.prank(c, other)
    }
    if (d.patient) {
      const p = s.patients.find((q) => q.id === d.patient && q.chart?.owner === c.id)
      if (!p || id !== p.id) return true
      if (type === 'send' && (key === 'wait' || key === 'home')) this.release(c, key === 'home')
      if (type === 'pose' && d.role === 'surgeon' && (key === 'lie' || key === 'sit')) p.pose = key
      if (type === 'instrument' && Number.isInteger(n)) this.apply(c, p, key, n)
      if (type === 'procedure') {
        const kind = key === 'exam' ? 'exam' : procedures.find((k) => k === key)
        if (
          !kind ||
          kind === 'rx' ||
          (kind !== 'exam' && d.role !== 'surgeon' && !(d.role === 'nurse' && nursing.includes(kind)))
        )
          return true
        if (
          this.faults.some(
            (f) =>
              (kind === 'xray' && f.id === 'xray') ||
              (f.id === 'tools' && ['stitch', 'toy', 'appendix', 'heart', 'eye'].includes(kind)),
          )
        ) {
          s.tell(c, 'Equipment offline · Maintenance is on call')
          return true
        }
        s.begin(c, id, kind, p, p)
      }
      return true
    }
    if (d.pharmacy) return true
    if (type === 'shelf') this.openShelf(c)
    if (type === 'repair') {
      const f = this.faults.find((f) => f.id === key && f.serial === n)
      if (f) this.repair(c, f)
    }
    if (type === 'claim') {
      const p = s.patients.find((q) => q.id === id)
      if (p) this.claim(c, p)
    }
    return !['use', 'item', 'buy'].includes(type)
  }
}
