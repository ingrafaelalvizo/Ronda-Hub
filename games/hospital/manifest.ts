import { game } from '../common/manifest'
const copy = {
  tag: 'Co-op hospital',
  description:
    'Pick a role, open your department and run a first-person hospital. Operate, nurse, dispense surprise pills or keep the lights on. Hand patients to friends whenever you like.',
  controls:
    'WASD walks, Shift runs. E interacts. G grabs or uses props, Q drops. B opens the case list, T opens the staff whiteboard. Select a tool and click the patient, or start a guided procedure. X steps away.',
  duration: '6–18 min',
}
const base = game(
  'hospital',
  'Code Blue Hospital',
  1,
  8,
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
