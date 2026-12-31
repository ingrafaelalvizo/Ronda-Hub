import { modes } from './model'
import { art } from '../arts/manifest'
const info = {
  tag: 'Drawing',
  duration: '4–12 min',
  description: 'Trade silly prompts and sketches, then reveal every transformation.',
  controls: 'Write or draw what you receive. Two players get secret prompts.',
}
export const manifest = art({
  id: 'tinta',
  name: 'Ink Relay',
  min: 2,
  max: 10,
  es: info,
  en: info,
  permissions: [],
  capabilities: ['drawing', 'social'],
  settings: [
    { key: 'mode', label: 'Mode', choices: modes.map((label, value) => ({ value, label })) },
    {
      key: 'length',
      label: 'Chain length',
      choices: [
        { value: 3, label: 'Short' },
        { value: 5, label: 'Long' },
      ],
    },
    {
      key: 'seconds',
      label: 'Time per page',
      choices: [
        { value: 60, label: '1 minute' },
        { value: 30, label: '30 seconds' },
        { value: 150, label: 'Relaxed · 2 min 30 s' },
      ],
    },
    {
      key: 'challenge',
      label: 'Drawing challenges',
      choices: [
        { value: 0, label: 'Free play' },
        { value: 1, label: 'Secret challenge' },
      ],
    },
  ],
})
export default manifest
