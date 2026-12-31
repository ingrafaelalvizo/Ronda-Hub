import { game } from '../common/manifest'
export default game(
  'compas',
  'Último compás',
  2,
  8,
  {
    tag: 'Duelo 2D',
    description: 'Gana un duelo a ritmo de percusión. Lee la guardia rival y encadena golpes a contratiempo.',
    controls:
      'A y D desplazan. W salta y S agacha. J golpe alto, K bajo, L agarre, I guardia. O contraataca. H muestra cajas en práctica.',
    duration: '1–4 min',
  },
  {
    tag: 'Fighting',
    description: 'Beat the guard and chain attacks in a rhythm duel.',
    controls: 'A/D move, W jump, S crouch, J/K strikes, L throw, I block, O parry, H hitboxes.',
    duration: '1–4 min',
  },
  { mode: ['Formato', 'versus|Duelo y cola', 'cup|Torneo', 'practice|Entrenamiento'] },
  '2d competitive',
)
