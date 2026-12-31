import { clamp, type Packet } from '../common/net'
import { requests, type Job, type Walker } from './cabin'
import {
  binFor,
  binSide,
  byBin,
  canPrepare,
  clearTray,
  juice,
  lunch,
  luggage,
  ready,
  worries,
} from './galley'
import type { Flight } from './director'

export function cabinService(
  s: Flight,
  log: (m: string, id?: string) => void,
  serve: (job: Job, q?: Walker) => void,
  add: (kind: number, seat: number) => void,
) {
  let checked = false
  const holdingBag = (q: Walker) => s.jobs.some((j) => j.kind === luggage && j.holder === q.id && !j.packed)

  function toggle(q: Walker, bin: number) {
    if (!byBin(q, bin)) return
    const j = s.jobs.find((j) => j.kind === luggage && binFor(j.seat) === bin)
    const index = s.openBins.indexOf(bin)
    if (index < 0) s.openBins.push(bin)
    else {
      if (j?.holder === q.id) {
        stow(q, j)
        return
      }
      s.openBins.splice(index, 1)
      if (j?.packed) serve(j, q)
    }
  }
  function stow(q: Walker, j: Job) {
    j.packed = true
    delete j.holder
    log('Bag stowed · close the bin to secure it', q.id)
  }

  function interact(q: Walker, a: Packet) {
    if (!q.walk || q.seat >= 0 || q.stumble || s.landed) return
    if (a.type === 'bin') return toggle(q, a.n)
    if (a.type === 'prepare' && canPrepare(q, a.n) && !q.making && !holdingBag(q)) {
      q.making = a.n
      q.meter = 0
      q.target = -1
      q.holding = 0
    } else if (a.type === 'plate' && q.making && canPrepare(q, q.making)) {
      if (!ready(q)) {
        q.meter = 0
        log('Try again · stop inside the green zone', q.id)
        return
      }
      q.dish = q.making
      q.portions = q.cart ? 3 : 1
      q.carrying = true
      q.meter = q.making = 0
      log(requests[q.dish] + ' ready · take it to a matching call', q.id)
    }
  }

  // Return true if this job has its own completion conditions.
  function respond(q: Walker, j: Job, a: Packet) {
    if (q.making) return true
    if (j.kind === luggage) {
      const bin = binFor(j.seat)
      if (!byBin(q, bin)) return true
      if (!j.holder && !j.packed) {
        if (!holdingBag(q)) j.holder = q.id
      } else if (j.packed || !s.openBins.includes(bin)) toggle(q, bin)
      else if (j.holder === q.id) stow(q, j)
      return true
    }
    if (j.kind === lunch || j.kind === juice) {
      if (q.dish === j.kind && q.portions > 0) serve(j, q)
      else
        log(
          j.kind === lunch ? 'Heat lunch in the rear galley' : 'Pour juice at the wing exits or rear galley',
          q.id,
        )
      return true
    }
    if (j.kind === 5) {
      if (j.worry === undefined) {
        j.worry = Math.floor((j.started + j.seat) % worries.length)
        log(worries[j.worry].concern, q.id)
      } else if (a.key === 'calm' && Number.isInteger(a.n)) {
        if (a.n === j.worry) serve(j, q)
        else log('Listen to the passenger and try a different response.', q.id)
      }
      return true
    }
    return false
  }

  function step(dt: number) {
    for (const q of s.a) {
      q.stumble = Math.max(0, q.stumble - dt)
      if (q.making) {
        q.meter += dt / (q.making === lunch ? 3.4 : 2.6)
        if (!canPrepare(q, q.making) || q.meter >= 1) {
          if (q.meter >= 1) log('Missed the timing · try again', q.id)
          q.making = q.meter = 0
        }
      }
      if (s.squall > 4.7 || !s.squall) q.balanced = false
      else if (!q.balanced) {
        q.balanced = true
        if (!q.walk || q.seat >= 0 || q.braced || q.z < -16.15 || q.z > 14.97) continue
        q.stumble = 1.1
        q.target = -1
        q.holding = 0
        clearTray(q)
        s.comfort = clamp(s.comfort - 1.5, 0, 100)
        log('Lost your footing · hold Space through the next jolt', q.id)
      }
    }
    for (const j of s.jobs) {
      if (!j.holder) continue
      const q = s.a.find((member) => member.id === j.holder)
      if (!q || !q.walk || q.seat >= 0 || q.stumble || !byBin(q, binFor(j.seat))) delete j.holder
    }
    if (!s.squall || s.squall > 7) checked = false
    else if (!checked) {
      checked = true
      // An unsecured compartment can spill onto its aisle when the plane jolts.
      const loose = s.openBins.find((bin) => !s.jobs.some((j) => binFor(j.seat) === bin))
      if (loose !== undefined && s.jobs.length < 5) {
        const seat = Math.floor(loose / 2) * 7 + (binSide(loose) > 0 ? 6 : 0)
        add(luggage, seat)
        log('Bag loose in row ' + (Math.floor(loose / 2) + 1) + ' · secure the overhead bin')
      }
    }
  }
  return { interact, respond, step }
}
