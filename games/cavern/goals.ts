import type { GoalReader } from '../../apps/web/goals/types'
import type { View } from './sim'

export const goals: GoalReader = ({ state }) => {
  const v = state as View | undefined,
    me = v?.me,
    deep = Math.round(v?.deep ?? 0),
    finds = v?.found?.length ?? 0
  return {
    win: 'Go as deep as you can and bring the team a record',
    next: !me
      ? 'Step into the dark'
      : me.st === 'down'
        ? 'Hold on until a friend reaches you'
        : me.st === 'dead'
          ? v?.end
            ? 'Another cave is waiting'
            : 'Watch your friends go on'
          : me.dark
            ? 'Change your lamp battery with R'
            : me.bag.some((s) => !s.ok)
              ? 'Test your gear before you need it'
              : 'Find the next way down',
    controls: [
      ['Mouse WASD', 'Look and move'],
      ['Shift', 'Run, or slide down a rope'],
      ['Space', 'Jump, or swim up'],
      ['C', 'Get low, hold on or dive'],
      ['E', 'Use, climb, help a friend'],
      ['LMB', 'Use your tool'],
      ['T', 'Hold to test or repair gear'],
      ['1 to 5 or wheel', 'Take a tool from your belt, press again to put it away'],
      ['H', 'Empty hands'],
      ['F R X', 'Lamp, battery, mask'],
      ['G V', 'Chalk arrow, shout'],
      ['Tab', 'Open your pack, fill your belt or end the trip'],
    ],
    progress: `${deep} m deep, $${(v?.worth ?? 0).toLocaleString('en-US')}`,
    urgent: me?.st === 'down' ? `${Math.ceil(me.left)} s left` : undefined,
    medals: [
      ['Past the daylight', 'Reach 50 metres', deep >= 50],
      ['Collector', 'Make ten different finds', finds >= 10],
      ['Hollow earth', 'Reach 200 metres', deep >= 200],
    ],
  }
}
