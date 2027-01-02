import type { GoalReader } from '../../apps/web/goals/types'
import { tools } from './data'
import type { View } from './sim'

export const goals: GoalReader = ({ state, id, options }) => {
  const v = state as View | undefined,
    me = v?.h.find((h) => h[0] === id),
    owned = v ? [...v.own].filter((c) => c === '1').length : 0,
    next = v && tools.filter((_, i) => v.own[i] !== '1').sort((a, b) => a.cost - b.cost)[0],
    pilot = v?.pilot === id
  const todo = () => {
    if (!v) return 'Say hello to Norbert'
    if (pilot) return 'Stay on your feet and throw things at their hands'
    if (v.hp <= 0) return 'He is being sewn back together'
    if (v.mode === 'match') return 'Chain different toys with your friends for a bigger multiplier'
    if (v.mode === 'norbert') return 'Hit Norbert before the turn ends'
    if (!next) return 'Keep the combo going and take him apart'
    return v.bank >= next.cost
      ? `You can buy a new toy: ${next.name}`
      : `Earn ${next.cost - v.bank} more coins for ${next.name}`
  }
  return {
    win:
      options.mode === 'match'
        ? 'Cause the most mayhem before the clock runs out.'
        : options.mode === 'norbert'
          ? 'Everyone takes a turn as Norbert. Most points after the last turn wins.'
          : 'No winner here. Earn coins together and fill the whole toy box.',
    next: todo(),
    progress: v
      ? v.mode === 'play'
        ? `${owned} of ${tools.length} toys`
        : `${((me?.[8] as number) ?? 0).toLocaleString('en-US')} points`
      : undefined,
    controls: [
      ['Left mouse', 'Grab, throw or use the toy. Hold to keep going'],
      ['Right mouse', 'Swap the side you shoot from'],
      ['1 to 9', 'Pick a toy from the shelf'],
      ['Mouse wheel', 'Next or previous toy'],
      ['Q / E', 'Change the shelf'],
      ['A D, W', 'As Norbert: run and jump'],
      ['F', 'As Norbert: taunt'],
    ],
    medals: [
      ['Chain reaction', 'Reach a combo of 25 hits', !!v && v.combo >= 25],
      ['Some assembly required', 'Take Norbert apart', ((me?.[11] as number) ?? 0) > 0],
      [
        'Toy collector',
        'Fill the box with 20 toys',
        options.toys !== 'all' && v?.mode === 'play' && owned >= 20,
      ],
    ],
  }
}
