import type { Illness } from './data'
import { meds } from './data'
import type { Tool } from './proc'
export const roles = ['surgeon', 'nurse', 'pharmacist', 'maintenance'] as const
export type Role = (typeof roles)[number]
export const staff = {
  surgeon: ['Main Surgeon', 'Operate, swap parts and experiment', 'Theatre', '#007c83'],
  nurse: ['Nurse', 'Vaccinate, scan and clean up', 'Exam rooms', '#cc496e'],
  pharmacist: ['Pharmacist', 'Dispense pills and cause side effects', 'Pharmacy', '#7251c4'],
  maintenance: ['Maintenance', 'Fix the generator and equipment', 'Plant room', '#ac5c13'],
}
export const projects = {
  gen: ['Generator', 'Plant room', 20, -9.6, 'Prime the backup grid'],
  computer: ['Check-in computer', 'Reception', -2.6, 9.3, 'Reconnect the patient files'],
  lights: ['Ward lights', 'Ward', -14, 8, 'Balance the dimmers'],
  xray: ['X-ray machine', 'Radiology', 3.4, -8.4, 'Align the detector'],
  tools: ['Instrument cart', 'Theatre', -14, -3.95, 'Reseat the tool charger'],
} as const
export type Machine = keyof typeof projects
export const machines = Object.keys(projects) as Machine[]
export type Fault = { id: Machine; seq: number[]; step: number; serial: number; owner: string }
export const targets = [
  'armL',
  'armR',
  'legL',
  'legR',
  'eyeL',
  'eyeR',
  'heart',
  'lung',
  'kidney',
  'stomach',
  'chest',
  'head',
] as const
export type Target = (typeof targets)[number]
export const parts: Record<Target, string> = {
  armL: 'Left arm',
  armR: 'Right arm',
  legL: 'Left leg',
  legR: 'Right leg',
  eyeL: 'Left eye',
  eyeR: 'Right eye',
  heart: 'Heart',
  lung: 'Lung',
  kidney: 'Kidney',
  stomach: 'Stomach',
  chest: 'Chest',
  head: 'Face',
}
export const kit = {
  saw: ['Bone saw', 'Amputate a limb', 'scalpel'],
  grab: ['Forceps', 'Lift out an eye or organ', 'tweezers'],
  spare: ['Spare parts', 'Replace a limb, eye or organ', 'clamp'],
  patch: ['Stapler', 'Patch or mend a part', 'glue'],
  mallet: ['Reflex mallet', 'Give a part a bounce', 'hammer'],
  swab: ['Sponge', 'Clean the patient', 'swab'],
  punch: ['Glove', 'Leave a bruise', 'hand'],
  jab: ['Vaccine', 'Vaccinate an arm', 'syringe'],
  scan: ['Scanner', 'Scan a limb', 'light'],
  pill: ['Capsule', 'Give your selected pill', 'bottle'],
} as const satisfies Record<string, readonly [string, string, Tool]>
export type Instrument = keyof typeof kit
export const trays: Record<Role, Instrument[]> = {
  surgeon: ['saw', 'grab', 'spare', 'patch', 'mallet', 'swab', 'jab', 'scan'],
  nurse: ['jab', 'scan', 'swab', 'punch'],
  pharmacist: ['pill'],
  maintenance: [],
}
export const nursing = ['shot', 'drip', 'therapy', 'xray', 'cast', 'cpr']
export const complaints: Record<Exclude<Role, 'maintenance'>, [Illness, string][]> = {
  surgeon: [
    ['cut', 'stitch'],
    ['lens', 'eye'],
    ['heart', 'heart'],
    ['splinter', 'splinter'],
    ['toy', 'toy'],
    ['appendix', 'appendix'],
  ],
  nurse: [
    ['flu', 'shot'],
    ['arm', 'xray'],
    ['bump', 'clean'],
    ['dry', 'drip'],
    ['sting', 'shot'],
    ['leg', 'cast'],
    ['sprain', 'therapy'],
  ],
  pharmacist: [
    ['tummy', 'rx'],
    ['hiccups', 'rx'],
    ['giggles', 'rx'],
    ['hay', 'rx'],
    ['cold', 'rx'],
    ['ear', 'rx'],
  ],
}
export const effects = [
  'Bubble burps',
  'Big head',
  'Green gills',
  'Tiny feet',
  'Hiccups',
  'Giggle fit',
  'Sugar rush',
  'Rainbow vision',
  'Sleepy eyes',
  'Turbo legs',
]
export type Duty = {
  role: Role | ''
  patient: string
  repair: Machine | ''
  pharmacy: boolean
  pill: number
  effect: number
  until: number
  cooldown: number
  ping: string
  version: number
}
export const badge = (): Duty => ({
  role: '',
  patient: '',
  repair: '',
  pharmacy: false,
  pill: -1,
  effect: -1,
  until: 0,
  cooldown: 0,
  ping: '',
  version: 0,
})
export type Chart = {
  role: Role
  request: string
  owner: string
  drug: number
  missing: Target[]
  custom: Target[]
  bruises: Target[]
  patches: Target[]
  mess: boolean
  action: string
  part: Target
  when: number
  effect: number
  log: string[]
  credit: boolean
}
export const requestName = (chart: Chart) =>
  chart.request === 'rx'
    ? meds[chart.drug].name
    : (
        {
          stitch: 'Stitches',
          eye: 'Lens repair',
          heart: 'Heart repair',
          splinter: 'Remove splinter',
          toy: 'Recover toy',
          appendix: 'Appendix surgery',
          shot: 'Vaccination',
          xray: 'X-ray',
          clean: 'Clean up',
          drip: 'IV drip',
          cast: 'Cast',
          therapy: 'Physical therapy',
        } as Record<string, string>
      )[chart.request]
export function spotsFor(tool: Instrument): readonly Target[] {
  if (tool === 'saw' || tool === 'scan') return targets.slice(0, 4)
  if (tool === 'jab') return targets.slice(0, 2)
  if (tool === 'grab') return targets.slice(4, 10)
  if (tool === 'spare') return targets.slice(0, 10)
  if (tool === 'pill') return ['head']
  return targets
}
export const shiftBoard = { x: 4.78, z: 3.9 }
