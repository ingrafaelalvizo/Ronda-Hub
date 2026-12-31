import type { Packet, Room } from '../common/net'

export const colors = ['#f34e36', '#068988', '#8238b9', '#ed9518', '#285cba', '#19603b', '#e44489', '#193854']
export const accents = ['#ffcf54', '#9bf4da', '#ffb6ce', '#fffefa', '#b7c7ff', '#95e658']
export const logos = ['✦', '◆', '▲', '☀', '✈', '✿']
export const marks = ['Star', 'Diamond', 'Mountain', 'Sun', 'Airplane', 'Flower']

// Airframes share one cockpit type. The variants change the flight dynamics
// and use different nacelles / wings on the exterior model.
export const airframes = [
  { code: 'CL 067', name: 'Cloudliner', price: 0, trait: 'Balanced twinjet', burn: 1, spool: 1, braking: 1 },
  {
    code: 'AL 090',
    name: 'Albatross',
    price: 150,
    trait: 'Long wings · 16% less engine fuel',
    burn: 0.84,
    spool: 1,
    braking: 1,
  },
  {
    code: 'SW 120',
    name: 'Swift',
    price: 275,
    trait: '20% faster throttle · 25% more braking',
    burn: 1,
    spool: 1.2,
    braking: 1.25,
  },
] as const
export type Design = { name: string; color: number; accent: number; logo: number }
export type Airline = Design & { credits: number; fleet: number[]; active: number }
export const sample: Design = { name: 'Cloudline', color: 0, accent: 0, logo: 0 }
const index = (v: unknown, choices: readonly unknown[]): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < choices.length
const validName = /^[\p{L}\p{N}][\p{L}\p{N} \p{M}&'’.-]{1,19}$/u
export function normalizeName(text: string) {
  return text.normalize('NFC').trim().replace(/ +/g, ' ')
}
export function validDesign(d: Design) {
  return (
    !!d &&
    typeof d.name === 'string' &&
    validName.test(d.name) &&
    index(d.color, colors) &&
    index(d.accent, accents) &&
    index(d.logo, logos)
  )
}
export function readAirline(a: Airline): Airline | null {
  if (
    !validDesign(a) ||
    !Number.isSafeInteger(a.credits) ||
    a.credits < 0 ||
    a.credits > 1e9 ||
    !Array.isArray(a.fleet) ||
    a.fleet.length > airframes.length ||
    !a.fleet.every((n) => index(n, airframes)) ||
    !a.fleet.includes(0) ||
    !a.fleet.includes(a.active)
  )
    return null
  return {
    name: a.name,
    color: a.color,
    accent: a.accent,
    logo: a.logo,
    credits: a.credits,
    fleet: [...new Set(a.fleet)],
    active: a.active,
  }
}
export const pastEarnings = (landings: number) => Math.min(landings * 100, 1e9)
export function rosterAirline(a: Airline) {
  return { airline: readAirline(a), pitches: [] as (Design & { id: string })[], earned: 0 }
}

type CompanyState = ReturnType<typeof rosterAirline> & {
  started: boolean
  landed: boolean
  service: number
  medal: string
  career: { landings: number }
}
export function companyDesk(
  r: Room,
  s: CompanyState,
  save: () => void,
  log: (message: string, id?: string) => void,
) {
  function action(id: string, a: Packet) {
    if (s.started || s.landed) return
    const manager = r.ctx.ownerId === id
    const current = s.airline
    if (a.type === 'aircraft') {
      if (!manager || !current || !index(a.n, airframes) || current.active === a.n) return
      if (!current.fleet.includes(a.n)) {
        const price = airframes[a.n].price
        if (a.key !== 'buy' || current.credits < price) return
        current.credits -= price
        current.fleet.push(a.n)
      }
      current.active = a.n
      log(current.name + ' · ' + airframes[a.n].name + ' ready to fly')
      save()
      return
    }
    if (a.type !== 'airline') return
    const proposal: Design = { name: normalizeName(a.key), color: a.n, accent: a.x, logo: a.z }
    if (!validDesign(proposal)) return
    if (!manager) {
      s.pitches = s.pitches.filter((v) => v.id !== id)
      s.pitches.push({ ...proposal, id })
      log('Proposed ' + proposal.name + ' · Open Airline to review', id)
      return
    }
    if (
      current &&
      current.name === proposal.name &&
      current.color === proposal.color &&
      current.accent === proposal.accent &&
      current.logo === proposal.logo
    )
      return
    s.airline = {
      ...(current ?? { fleet: [0], active: 0, credits: pastEarnings(s.career.landings) }),
      ...proposal,
    }
    s.pitches = []
    log(s.airline.name + (current ? ' · New livery saved' : ' · Airline founded'))
    save()
  }
  function pay() {
    if (!s.airline || s.earned) return
    const service = Math.min(8, s.service) * 5
    const medal = s.medal === 'Gold' ? 40 : s.medal === 'Silver' ? 20 : 0
    const distance = r.options.route === 'regional' ? 65 : 0
    s.earned = Math.min(1e9 - s.airline.credits, 100 + service + medal + distance)
    s.airline.credits += s.earned
  }
  return { action, pay, save }
}
