import { game } from '../common/manifest'
export default game(
  'orbital',
  'Sobremesa orbital',
  2,
  8,
  {
    tag: 'Cartas',
    description: 'Completa rutas entre planetas y negocia cargamentos con cartas privadas.',
    controls:
      'Elige cartas de tu mano y paga el coste de una ruta. Intercambia con otro piloto o roba una carta al pasar.',
    duration: '3–8 min',
  },
  {
    tag: 'Card game',
    description: 'Trade private cargo cards and connect the solar system.',
    controls: 'Select cards to pay for routes, trade or draw.',
    duration: '3–8 min',
  },
  {
    mode: ['Formato', 'table|Mesa de amigos', 'practice|Contra la máquina'],
    rounds: ['Rondas', '6|Seis', '10|Diez'],
  },
  '2d competitive',
)
