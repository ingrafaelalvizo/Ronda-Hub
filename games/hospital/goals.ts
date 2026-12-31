import type { GoalReader } from '../../apps/web/goals/types'
import type { Need } from './data'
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
  if (v.run?.op.kind === 'exam') {
    const patient = v.patients.find((p) => p.id === v.run?.patient)
    return patient?.known
      ? 'Read the chart and choose a treatment'
      : 'Finish the highlighted check to confirm the condition'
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
  if (ready) return `${ready.need === 'exam' ? 'Review care for' : 'Treat'} ${first(ready)}`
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
    win: v
      ? `Cure ${v.target} patients before the shift ends. Careful work earns more stars.`
      : 'Cure enough patients before the shift ends. Careful work earns more stars.',
    next: v?.crew ? advice(v, id) : 'Get ready for your shift',
    progress: v?.crew ? `${v.cured}/${v.target} cured · $${v.money}` : undefined,
    urgent: down && v && !v.over ? `${first(down)} needs CPR in ${down.arrest}s` : undefined,
    controls: [
      ['WASD', 'Walk. Hold Shift to run.'],
      ['E', 'Interact: lead, treat, fetch, repair. Hold when asked.'],
      ['Q', 'Let go of a patient or put things down. In surgery, soak up fluid.'],
      ['Mouse', 'Look around. In a treatment it is your hand: hold left to work.'],
      ['Right mouse', 'Hold your breath for a very steady hand.'],
      ['F', 'Sleep gas in surgery. Assistants charge the defibrillator.'],
      ['X', 'Step away from a treatment. Your progress stays.'],
    ],
    medals: [
      ['Steady hand', 'Finish a treatment without a single slip.', !!me?.perfect],
      ['Surgeon', 'Finish an operation in the theatre.', !!me?.surgeries],
      ['Full recovery', 'Reach the crew goal for cured patients.', !!v?.crew && v.cured >= v.target],
    ],
  }
}
