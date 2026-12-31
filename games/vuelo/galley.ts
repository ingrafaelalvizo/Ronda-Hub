import { distance } from '../common/net'
import { aisle, rows, seatPos, stations, type Job, type Walker } from './cabin'

export const lunch = 8,
  juice = 9,
  luggage = 10
export const worries = [
  { concern: 'My breathing feels too fast.', response: 'Breathe slowly together' },
  { concern: 'Is my belt on properly?', response: 'Check the buckle' },
  { concern: 'The view makes me dizzy.', response: 'Lower the window shade' },
]
export const inGalley = (q: Walker) => distance(q, stations[2]) < 2.05
export const atPantry = (q: Walker) => distance(q, stations[5]) < 2.05
export const canPrepare = (q: Walker, dish: number) =>
  q.walk &&
  q.seat < 0 &&
  !q.stumble &&
  (dish === lunch || dish === juice) &&
  (inGalley(q) || (dish === juice && atPantry(q)))
export const ready = (q: Walker) => q.meter >= 0.53 && q.meter <= 0.91
export const binAt = (row: number, side: number) => 2 * row + Number(side > 0)
export const binFor = (seat: number) => binAt(Math.floor(seat / 7), seatPos(seat).x)
export const binSide = (bin: number) => (bin % 2 ? 1 : -1)
export const binZ = (bin: number) => rows[Math.floor(bin / 2)]
export const byBin = (q: Walker, bin: number) =>
  Number.isInteger(bin) &&
  bin >= 0 &&
  bin < rows.length * 2 &&
  Math.hypot(q.x - binSide(bin) * aisle, q.z - binZ(bin)) < 1.42
export function nearestBin(q: Walker) {
  let best = -1,
    near = 1.13
  rows.forEach((z, i) => {
    const d = Math.abs(q.z - z)
    const bin = binAt(i, q.x)
    if (d < near && byBin(q, bin)) {
      best = bin
      near = d
    }
  })
  return best
}
export function bagPrompt(q: Walker, job: Job, open: boolean) {
  if (job.packed) return 'Latch bin'
  if (!job.holder) return 'Pick up bag'
  if (job.holder !== q.id) return open ? 'Buddy has bag' : 'Open for crew'
  return open ? 'Stow bag' : 'Open overhead bin'
}

export function clearTray(q: Walker) {
  q.making = q.meter = q.dish = q.portions = 0
  q.carrying = q.cart
}

export function clearCabin(q: Walker) {
  q.cart = q.braced = false
  q.target = -1
  q.holding = q.stumble = 0
  clearTray(q)
}
