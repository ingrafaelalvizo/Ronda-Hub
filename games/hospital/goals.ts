import type { GoalReader } from '../../apps/web/goals/types'
import { staff, requestName } from './shift'
import { careLabel, tools, type Need } from './data'
import { objects } from './objects'
import { rooms, type RoomId } from './map'
import { first, type PatientView, type View } from './sim'

const bring: Record<Need, string> = {
  exam: 'to an exam bed',
  shot: 'to an exam bed',
  drip: 'to an exam bed',
  splinter: 'to an exam bed',
  stitch: 'to an exam bed',
  cast: 'to an exam bed',
  rx: 'to an exam bed',
  xray: 'to the x-ray room',
  toy: 'to the theatre',
  appendix: 'to the theatre',
  heart: 'to the theatre',
  eye: 'to the theatre',
  therapy: 'to an exam bed',
  cpr: 'to the emergency room',
  rest: 'to a ward bed',
}
const there = (p: PatientView) => {
  const site =
    p.need === 'xray'
      ? 'xray'
      : p.need === 'rest'
        ? 'ward'
        : ['toy', 'appendix', 'heart', 'eye'].includes(p.need)
          ? 'theatre'
          : ''
  return !!p.site && p.site.startsWith(site)
}
function advice(v: View, id: string) {
  const me = v.crew.find((c) => c.id === id)
  if (v.over) return 'See how the shift went'
  if (v.shift && me) {
    const d = me.duty
    if (!d.role) return 'Choose your role on the whiteboard'
    if (v.run) return 'Follow the steps · X returns to bedside'
    if (d.repair) return 'Tune the dial and press the highlighted contact'
    if (d.pharmacy) return 'Pick a pill · X to leave the shelf'
    const patient = v.patients.find((q) => q.id === d.patient)
    if (patient?.chart)
      return patient.well
        ? 'Cured · keep playing, hand off or send home'
        : !patient.known
          ? 'Examine this mystery case'
          : staff[patient.chart.role][0] + ' · ' + requestName(patient.chart)
    return d.role === 'maintenance'
      ? 'B for repairs · E at the machine'
      : 'B for patients · T to change roles'
  }
  const object = v.items.find((i) => i.owner === id)
  if (object) {
    if (object.kind === 'heart') return 'Squeeze the heart with G for steady hands'
    if (object.kind === 'cup') return 'Sip coffee with G to move faster'
    if (object.kind === 'bell') return 'Press G to ring the bell or Q to set it down'
    return 'Use G near a patient to cheer them up'
  }
  if (v.run?.op.kind === 'exam') {
    const patient = v.patients.find((p) => p.id === v.run?.patient)
    if (!patient) return 'Review the chart'
    if (patient.plan[0]) return first(patient) + ' · ' + careLabel[patient.plan[0]] + ' recommended'
    const tool = tools.find((t) => t.key === patient.check)
    return 'Examine ' + first(patient) + ' with the ' + (tool?.name.toLowerCase() ?? 'highlighted tool')
  }
  if (v.run)
    return v.run.doc === id
      ? 'Finish the treatment with a steady hand'
      : 'Help the doctor: soak up fluid and pass tools'
  if (v.phase === 'prep') return 'Look around, or press Enter to open the doors'
  if (me?.carry?.kind === 'med') return 'Take the medicine to the patient'
  if (me?.carry?.kind === 'box') return 'Refill an empty cart'
  if (v.dark) return 'Restart the generator, north-east room'
  const mine = v.patients.find((p) => p.id === me?.lead)
  if (mine?.need) return `Take ${first(mine)} ${bring[mine.need]}`
  const open = v.patients.filter((p) => p.stage !== 'leave' && !p.well && !p.op && !p.lead)
  const down = open.find((p) => p.arrest > 0)
  if (down) return `Run to ${first(down)} and start CPR`
  const trouble = open.find((p) => p.trouble)
  if (trouble) return `Check on ${first(trouble)} in the ward`
  const rx = open.find((p) => p.need === 'rx' && p.site)
  if (rx) return `Fetch medicine for ${first(rx)} from the pharmacy`
  const ready = open.find((p) => p.need && p.need !== 'rest' && there(p))
  if (ready) {
    const place = rooms[ready.site as RoomId]?.name ?? 'Emergency'
    return `${first(ready)} in ${place} · ${ready.plan[0] ? careLabel[ready.plan[0]] : 'Examine first'}`
  }
  const well = open.find((p) => p.need === 'rest' && p.heal >= 1)
  if (well) return `Send ${first(well)} home from the ward`
  const move = open.find((p) => p.need && !there(p))
  if (move) return `Take ${first(move)} ${bring[move.need as Need]}`
  if (v.kits.exam < 3 || v.kits.theatre < 3 || v.kits.ward < 3)
    return 'Quiet moment: bring a supply box to a cart'
  return v.money >= 250 ? 'Quiet moment: buy an upgrade at the front desk' : 'Wait for the next patient'
}
export const goals: GoalReader = ({ state, id }) => {
  const v = state as View | undefined,
    me = v?.crew?.find((c) => c.id === id),
    down = v?.patients?.find((p) => p.arrest > 0 && !p.op)
  return {
    win: 'Cure patients and fix equipment together. Each cure counts once, even after more procedures.',
    next: v?.crew ? advice(v, id) : 'Get ready for your shift',
    progress: v?.crew ? `${v.cured + (v.shift?.repairs ?? 0)}/${v.target} jobs · $${v.money}` : undefined,
    urgent: down && v && !v.over ? `${first(down)} needs CPR in ${down.arrest}s` : undefined,
    controls: [
      ['WASD', 'Walk. Shift runs. T opens the staff whiteboard.'],
      ['G', 'Grab or use a prop. R rotates, wheel adjusts reach and left click tosses.'],
      ['E', 'Attend a patient or use nearby equipment.'],
      ['B', 'Open the live patient and repair list.'],
      ['Mouse', 'Look around. Hold left to work and right to steady your hand.'],
      ['Q', 'Drop or let go. In surgery, Q absorbs fluid and F adds sleep gas.'],
      ['X', 'Step away. Progress on the recommended procedure stays.'],
    ],
    medals: [
      ['Steady hand', 'Finish a treatment without a single slip.', !!me?.perfect],
      ['Surgeon', 'Finish an operation in the theatre.', !!me?.surgeries],
      ['Full recovery', 'Reach the crew goal for cured patients.', !!v?.crew && v.cured >= v.target],
    ],
  }
}
