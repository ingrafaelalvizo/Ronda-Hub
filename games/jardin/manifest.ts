import { art } from '../arts/manifest'
export const manifest = art({
  id: 'jardin',
  name: 'Jardín compartido',
  min: 1,
  max: 6,
  es: {
    tag: 'Puzles',
    duration: '4–15 min',
    description: 'Gira las acequias, lleva agua a los brotes y pinta un jardín de flores silvestres.',
    controls:
      'Haz clic para girar las piezas. Elige pigmentos y toca las flores regadas. Añade adornos con el pincel y guarda una postal.',
  },
  en: {
    tag: 'Puzzle',
    duration: '4–15 min',
    description: 'Rotate streams, water the sprouts and paint a wildflower garden.',
    controls: 'Click to rotate. Choose a pigment and paint watered flowers. Decorate and save a postcard.',
  },
  permissions: [],
  capabilities: ['drawing', 'collaboration'],
  settings: [
    {
      key: 'mode',
      label: 'Paseo',
      choices: [
        { value: 'story', label: 'Tres jardines' },
        { value: 'single', label: 'Un jardín' },
        { value: 'free', label: 'Pintura libre' },
      ],
    },
  ],
})
export default manifest
