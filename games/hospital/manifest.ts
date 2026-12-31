import { game } from '../common/manifest'
const copy = {
  tag: 'Co-op hospital',
  description:
    'Run a busy hospital with your friends. Cheer patients with toys, investigate mystery cases and try any procedure at the bedside. A wrong treatment can cost a life.',
  controls:
    'WASD walks, Shift runs, V switches view. G grabs or uses a prop, left click throws, Q drops. Use E to lead patients to a bed and review care. B reopens the chart. Try tools 1–5 or choose any procedure. Hold left to work, right to steady and X to step away.',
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
