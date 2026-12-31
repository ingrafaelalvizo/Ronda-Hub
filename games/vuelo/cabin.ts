import { clamp, type Pad } from '../common/net'

export const rows = Array.from({ length: 24 }, (_, i) => i * 1.15 - 15.25 + (i >= 12 ? 3 : 0))
export const seats = [-2.3, -1.69, -0.61, 0, 0.61, 1.69, 2.3]
export const roles = ['Captain', 'First officer', 'Engineer', 'Dispatch', 'Cabin crew', 'Passenger']
export const crewDuties = {
  standby: 'Stand by',
  service: 'Serve calls',
  safety: 'Buckle rows',
  weather: 'Watch weather',
} as const
export type CrewDuty = keyof typeof crewDuties
export const requests = [
  '',
  'Still water',
  'Crying baby',
  'Spilled tea',
  'Wrong seat',
  'Nervous flyer',
  'Escaped cat',
  'Medical call',
  'Hot lunch',
  'Orange juice',
  'Dropped bag',
]
export const verbs = [
  '',
  'Pour water',
  'Sing softly',
  'Mop up',
  'Check ticket',
  'Reassure',
  'Catch Mochi',
  'Give first aid',
  'Serve lunch',
  'Serve juice',
  'Pick up bag',
]
export const replies = [
  '',
  'No ice? Perfect!',
  'Finally asleep…',
  'It missed my trousers!',
  'Oh, I’m on the next flight.',
  'The wing is meant to bend?',
  'Mochi has been recaptured.',
  'Feeling much better.',
  'This smells so much better than my airport sandwich!',
  'Thanks for the fresh juice!',
  'Thanks! That was my third carry-on.',
]
export const liveries = ['Coral', 'Kingfisher', 'Orchid', 'Sunbeam']
export const signals = ['On my way!', 'Need a hand!', 'Great job!', 'Clear the aisle!']
export const aisle = 1.15
export const stations = [
  { x: -1.95, z: -17.3, label: 'Power panel', action: 'reset' },
  { x: 1.95, z: -17.3, label: 'Radio', action: 'radio' },
  { x: -1.95, z: 16.6, label: 'Rear galley', action: 'supplies' },
  { x: 1.95, z: 16.6, label: 'Cabin check', action: 'check' },
  { x: 0, z: -20, label: 'Flight deck', action: 'cockpit' },
  { x: -1.94, z: -0.65, label: 'Service tray', action: 'supplies' },
  { x: 1.94, z: -0.65, label: 'First aid', action: 'supplies' },
]
export type Job = {
  seat: number
  kind: number
  until: number
  started: number
  holder?: string
  packed?: boolean
  worry?: number
}
export type Walker = {
  id: string
  x: number
  z: number
  yaw: number
  exterior: boolean
  walk: boolean
  seat: number
  steps: number
  color: number
  carrying: boolean
  cart: boolean
  dish: number
  portions: number
  making: number
  meter: number
  braced: boolean
  stumble: number
  balanced: boolean
  slide: number
  helped: number
  fixes: number
  ping: number
  actionAt: number
  holding: number
  target: number
}
export function seatName(i: number) {
  return Math.floor(i / 7) + 1 + String.fromCharCode(65 + (i % 7))
}
export function seatPos(i: number) {
  return { x: seats[i % 7], z: rows[Math.floor(i / 7)] }
}
export const occupied = (i: number) => i % 7 === 3 || i % 7 === 6 || (i % 7 === 0 && i % 2 === 0)
export function board(id: string, color: number, walk: boolean): Walker {
  return {
    id,
    color,
    x: color % 2 ? aisle : -aisle,
    z: -17.7,
    yaw: Math.PI,
    seat: -1,
    steps: 0,
    walk,
    exterior: false,
    carrying: false,
    cart: false,
    dish: 0,
    portions: 0,
    making: 0,
    meter: 0,
    braced: false,
    stumble: 0,
    balanced: false,
    slide: 0,
    helped: 0,
    fixes: 0,
    ping: -5,
    actionAt: -1,
    holding: 0,
    target: -1,
  }
}
export function stand(q: Walker) {
  if (q.seat >= 0) {
    q.x = Math.sign(q.x || 1) * aisle
    q.seat = -1
  }
}
export function nearestSeat(q: Walker, crew: Walker[]) {
  let best = 1.54,
    chosen = -1
  for (let i = 0; i < seats.length * rows.length; i++) {
    if (occupied(i)) continue
    const { x, z } = seatPos(i),
      d = Math.hypot(x - q.x, z - q.z)
    if (d < best && !crew.some((p) => p.seat === i)) {
      best = d
      chosen = i
    }
  }
  return chosen
}
export function moveCabin(q: Walker, pad: Pad, dt: number, bank = 0, bump = 0) {
  if (!q.walk) return
  q.yaw = pad.aim
  q.braced = q.seat < 0 && pad.keys.includes('Space')
  if (q.seat !== -1 || q.stumble > 0) return
  const key = (k: string) => Number(pad.keys.includes(k))
  const x =
      key('ArrowLeft') || key('ArrowRight') ? key('KeyD') - key('KeyA') : pad.x || key('KeyD') - key('KeyA'),
    y = key('ArrowUp') || key('ArrowDown') ? key('KeyW') - key('KeyS') : pad.y || key('KeyW') - key('KeyS')
  const sway = q.braced ? 0 : (Math.sin(bank) * 2.4 + bump * 0.62) * (q.cart ? 1.45 : 1)
  q.slide += (sway - q.slide) * Math.min(dt * 5.6, 1)
  // Station handrails hold an idle operator in place during turbulence.
  if (!x && !y && (q.z < -16.15 || q.z > 14.97)) return
  if (!x && !y && Math.abs(q.slide) < 0.002) return
  const stride =
    (dt * (q.braced ? 0.78 : q.cart ? 1.9 : key('ShiftLeft') || key('ShiftRight') ? 4.2 : 2.48)) /
    Math.max(1, Math.hypot(x, y))
  const dx = (x * Math.cos(q.yaw) - y * Math.sin(q.yaw)) * stride + q.slide * dt
  const dz = (-x * Math.sin(q.yaw) - y * Math.cos(q.yaw)) * stride
  const allowed = (x: number, z: number) => {
    if (Math.abs(z + 0.65) < 0.53 && Math.abs(x) > 1.57) return false
    if (z > 15.25 && z < 15.79 && Math.abs(x) > 1.48) return false
    if (z < -19.35) return Math.abs(x) < 0.4 && z >= -21.8
    if (z < -16.15 || z > 14.97) return Math.abs(x) < (z > 16 || z < -16.42 ? 1.48 : 2.34) && z <= 17.6
    if (z > -1.74 && z < 0.5) return Math.abs(x) <= 2.23
    return Math.abs(Math.abs(x) - aisle) < 0.205
  }
  const ox = q.x,
    oz = q.z
  if (allowed(q.x + dx, q.z)) q.x = clamp(q.x + dx, -2.34, 2.34)
  if (allowed(q.x, q.z + dz)) q.z += dz
  q.steps += Math.hypot(ox - q.x, oz - q.z)
}
export const sectors = ['Front', 'Middle', 'Rear']
export const sector = (z: number) => (z < -5.9 ? 0 : z < 5.2 ? 1 : 2)
export function nearestJob(q: Walker, jobs: Job[]) {
  let best = 1.88,
    picked: Job | undefined
  for (const job of jobs) {
    const d = distanceTo(q, job)
    if (job.kind === 10 && d >= 1.42) continue
    if (d < best) {
      best = d
      picked = job
    }
  }
  return picked
}
export function distanceTo(q: Walker, job: Job) {
  const at = seatPos(job.seat)
  if (job.kind === 10) at.x = Math.sign(at.x) * aisle
  return Math.hypot(at.x - q.x, at.z - q.z)
}
export function zone(z: number) {
  return z < -19
    ? 'Flight deck'
    : z < -16
      ? 'Forward doors'
      : z > 14.97
        ? 'Rear galley'
        : z > -1.74 && z < 0.5
          ? 'Wing exits'
          : 'Row ' +
            (rows.reduce((best, r, i) => (Math.abs(z - r) < Math.abs(z - rows[best]) ? i : best), 0) + 1)
}
