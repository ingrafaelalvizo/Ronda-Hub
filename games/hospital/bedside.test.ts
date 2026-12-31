import { describe, expect, it } from 'vitest'
import { carePlan, checkFor, clueKeys, conditions, procedures, type Illness } from './data'
import { local, siteOf } from './map'
import { fly, makeObjects, release } from './objects'
import { Pilot } from './pilot'
import { pack } from './proc'
import { Sim } from './sim'

function bedside(ill: Illness = 'cold', mystery = false) {
  const sim = new Sim(28, { level: 'normal', staff: '0' })
  sim.join('a', 'Alex')
  const patient = sim.arrive(ill, { mystery })!
  const site = siteOf('exam1')!
  Object.assign(patient, { stage: 'site', pose: 'sit', x: site.x, z: site.z, yaw: site.yaw, site: site.id })
  const doctor = sim.crew.get('a')!
  Object.assign(doctor.body, local(site, 1, 0))
  function send(type: string, key: string, id = patient.id) {
    sim.action('a', { type, key, id, n: 0 })
  }
  send('use', 'E')
  let seq = 0
  function play(tool = 0, pilot = new Pilot(), timeout = 60) {
    for (let i = 0; i < 60 * timeout; i++) {
      const run = sim.runs.get(patient.id)
      if (!run || (run.op.kind === 'exam' && patient.clues[clueKeys[tool]])) return
      send('hand', pack(++seq, pilot.sample(run.op, tool)))
      sim.tick(1 / 60)
    }
    throw new Error('Procedure timed out')
  }
  return { sim, patient, doctor, send, play }
}

describe('Bedside choices', () => {
  it.each([1, 3, 9, 24])('nurses bring new arrivals past the waiting room furniture (seed %i)', (seed) => {
    const sim = new Sim(seed, { staff: '1' })
    sim.join('doc', 'Doctor')
    sim.action('doc', { type: 'open', id: '', key: '', n: 0 })
    for (let i = 0; i < 60 * 50 && !sim.patients[0]?.site; i++) sim.tick(1 / 60)
    expect(sim.patients[0]?.site).toMatch(/^(exam|resus)/)
  })
  it('keeps the first visit clear and limits mystery cases to a small minority', () => {
    let hidden = 0
    for (let seed = 1; seed <= 35; seed++) {
      const sim = new Sim(seed, { staff: '0' })
      expect(sim.arrive()!.known).toBeTruthy()
      for (let i = 0; i < 12; i++) {
        if (!sim.arrive()!.known) hidden++
      }
    }
    expect(hidden).toBeGreaterThan(15)
    expect(hidden).toBeLessThan(68)
  })
  it('retains the full care sequence on the chart, including follow-up rest after CPR', () => {
    expect(carePlan('numbLeg', ['exam', 'rest'], 0)).toEqual(['xray', 'cast', 'rest'])
    expect(conditions.numbLeg.plan).toEqual(['xray', 'cast'])
    expect(carePlan('numbLeg', ['cast', 'rest'], 0)).toEqual(['cast', 'rest'])
    expect(carePlan('numbLeg', ['cast', 'rest'], 30)).toEqual(['cpr'])
  })
  it.each(['arm', 'heart', 'numb', 'ear', 'lens'] as const)(
    'reveals %s only after the indicated exam',
    (ill) => {
      const { sim, patient, play, send } = bedside(ill, true)
      const index = clueKeys.indexOf(checkFor(ill))
      expect(sim.view('a').patients[0].plan).toEqual([])
      play((index + 1) % 5)
      expect(patient.known).toBe('')
      send('procedure', 'heart')
      expect(sim.view('a').run?.op.kind).toBe('exam')
      play(index)
      expect(patient.known).toBe(ill)
      expect(sim.view('a').patients[0].plan).toEqual(conditions[ill].plan)
    },
  )
  it('permits all five exam tools, retains findings after stepping away and guards ownership', () => {
    const { sim, patient, send, play } = bedside()
    sim.join('b', 'Bob')
    sim.action('b', { type: 'procedure', key: 'heart', id: patient.id, n: 0 })
    send('procedure', 'power')
    send('procedure', 'heart', 'ghost')
    expect(sim.view('a').run?.op.kind).toBe('exam')
    for (let i = 0; i < 5; i++) play(i)
    expect(patient.clues).toEqual(conditions.cold.clues)
    send('quit', '')
    send('use', 'E')
    expect(sim.view('a').run!.op.a.slice(0, 5)).toEqual([1, 1, 1, 1, 1])
  })
  it.each(procedures)('plays %s at a bedside even when not needed, then allows recovery', (kind) => {
    const { sim, patient, doctor, send, play } = bedside('bump')
    send('procedure', kind)
    expect(sim.view('a').run?.op.kind).toBe(kind)
    expect(doctor.stats.wrong).toBe(0)
    expect(patient.hp).toBe(76)
    play()
    expect(doctor.body.lock).toBe(false)
    expect(doctor.stats.wrong).toBe(1)
    expect(doctor.stats.saves).toBe(0)
    expect(patient.need).toEqual(['exam'])
    expect(sim.earned).toBe(0)
    send('use', 'E')
    send('order', 'rest')
    expect(patient.need).toEqual(['rest'])
    send('use', 'B')
    expect(sim.view('a').run?.op.kind).toBe('exam')
  })
  it('retains the saved treatment while a different procedure is tried', () => {
    const { sim, patient, send, play } = bedside('arm')
    send('procedure', 'cast')
    send('quit', '')
    const seed = patient.saved!.seed
    send('use', 'B')
    send('procedure', 'therapy')
    play()
    send('use', 'E')
    expect(sim.view('a').run!.op.seed).toBe(seed)
    play()
    expect(sim.cured).toBe(1)
  })
  it('prepares and delivers a prescription in a portable tray', () => {
    const { sim, patient, send, play } = bedside()
    send('procedure', 'rx')
    play(0, new Pilot(0, { med: 0, dose: patient.weight / 20 }))
    expect(sim.cured).toBe(1)
  })
})
describe('Ward objects', () => {
  it('prevents grabbing through walls or from another hand and releases on disconnect', () => {
    const sim = new Sim(9, { staff: '0' })
    sim.join('a', 'Alex')
    sim.join('b', 'Bea')
    const duck = sim.items[0]
    const grab = { type: 'item', key: 'grab', id: '', n: 0 }
    sim.action('a', { ...grab, n: 4 })
    expect(sim.items[4].owner).toBe('')
    sim.action('a', grab)
    sim.action('b', grab)
    expect(duck.owner).toBe('a')
    expect(sim.view('b').items[0].owner).toBe('a')
    const p = sim.arrive('cold')!
    Object.assign(p, { x: 2.5, z: 3, mood: 50 })
    sim.action('a', { ...grab, key: 'use' })
    expect(p.mood).toBe(74)
    sim.action('a', { ...grab, key: 'use' })
    expect(p.mood).toBe(74)
    sim.leave('a')
    expect(duck.owner).toBe('')
    for (let i = 0; i < 180; i++) sim.tick(1 / 60)
    expect(duck.moving).toBe(false)
    expect(duck.y).toBeGreaterThan(0)
  })
  it('bounces a thrown foam ball off a wall, then settles it on the floor', () => {
    const ball = makeObjects()[1]
    release(ball, { x: 3, z: 3 }, -Math.PI / 2, 0, 7)
    let hit = false
    for (let i = 0; i < 360; i++) {
      if (fly(ball, 1 / 60)) hit = true
      expect(ball.x).toBeLessThan(5)
    }
    expect(hit).toBe(true)
    expect(ball.moving).toBe(false)
  })
})
