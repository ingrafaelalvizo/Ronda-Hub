import { game } from '../common/manifest'
const copy = {
  tag: 'Co-op hospital',
  description:
    'Run a busy hospital with your friends. Choose treatment for each patient, from prescriptions to surgery. A wrong order can cost a life.',
  controls:
    'WASD walks, Shift runs, E interacts. Review the chart at a bed and choose care. Only certain cases need a focused check. Aim with the crosshair during treatment. Hold left to work and right to steady your breath. X steps away.',
  duration: '6–18 min',
}
const base = game(
  'hospital',
  'Code Blue Hospital',
  1,
  6,
  copy,
  copy,
  {
    shift: ['Shift', 'day|Day · 10 min', 'short|Short · 6 min', 'double|Double · 18 min'],
    level: ['Difficulty', 'normal|Resident', 'easy|Intern', 'hard|Chief surgeon'],
    staff: ['AI nurses', '1|One nurse bot', '0|Players only', '2|Two nurse bots'],
  },
  '3d coop simulation',
)
export default { ...base, permissions: ['pointerLock'] }
