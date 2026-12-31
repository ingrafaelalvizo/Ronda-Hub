import { art } from '../arts/manifest'
import { scripts, modes } from './model'
const info = {
  tag: 'Dubbing',
  duration: '2–5 min',
  description: 'Lend your voice to an animated short, or rewrite the captions.',
  controls:
    'Choose your lines, edit captions or record and explicitly share your take. Premiere the film together.',
}
export const manifest = art({
  id: 'cabina',
  name: 'Dub Club',
  min: 1,
  max: 6,
  es: info,
  en: info,
  permissions: ['microphone'],
  capabilities: ['audio', 'social'],
  settings: [
    {
      key: 'film',
      label: 'Short film',
      choices: scripts.map(({ name }, value) => ({ value, label: name })),
    },
    { key: 'mode', label: 'Mode', choices: modes.map((label, value) => ({ value, label })) },
  ],
})
export default manifest
