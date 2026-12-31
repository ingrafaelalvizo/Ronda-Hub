import { game } from '../common/manifest'
export default game(
  'pacto',
  'River Crowns',
  2,
  8,
  {
    tag: 'City strategy',
    description:
      'Found a kingdom on an empty riverbank. Meet your rivals, invite allies and conquer new lands. Win by prosperity or as the last crown standing.',
    controls:
      'Start with a house. H gathers supplies. Keys 1 to 0 select a building, click to place. Drag to pan, wheel to zoom. R raids, T treaties, M market.',
    duration: '5–20 min',
  },
  {
    tag: 'City strategy',
    description:
      'Found a kingdom on an empty riverbank. Meet your rivals, invite allies and conquer new lands. Win by prosperity or as the last crown standing.',
    controls:
      'Start with a house. H gathers supplies. Keys 1 to 0 select a building, click to place. Drag to pan, wheel to zoom. R raids, T treaties, M market.',
    duration: '5–20 min',
  },
  {
    mode: [
      'Government',
      'cities|Rival cities',
      'united|Shared city',
      'teams|Two alliances',
      'practice|Free city',
    ],
    win: [
      'Victory',
      'prosper|Prosperity',
      'standing|Last kingdom standing',
      'wonder|Wonder',
      'guard|Dominion',
    ],
    time: ['Match length', '600|10 minutes', '300|5 minutes', '900|15 minutes', '1200|20 minutes'],
    settle: ['Private settlement', '120|2 minutes', '60|1 minute', '90|90 seconds', '180|3 minutes'],
    rivals: ['Rivals', 'fill|Fill the river', 'none|Players only'],
  },
  '3d competitive collaboration',
)
