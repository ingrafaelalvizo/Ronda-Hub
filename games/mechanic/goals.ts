import type { GoalReader } from '../../apps/web/goals/types'
import type { View } from './sim'

export const goals: GoalReader = ({ state, id }) => {
  const v = state as View | undefined,
    done = v?.done ?? [],
    me = v?.crew?.[id],
    left = v ? Math.ceil(v.left) : 0
  const next = !v
    ? 'Wait for the first car'
    : v.phase === 'intro'
      ? 'Listen to the customer'
      : v.phase === 'drive'
        ? 'Watch the test drive'
        : v.phase === 'report'
          ? v.n + 1 < v.of
            ? 'Read the report, then take the next car'
            : 'Read the report, then close up shop'
          : v.phase === 'end'
            ? 'Shift over'
            : v.mods?.spill
              ? 'Flush the fuel spill in Freestyle before you turn the key'
              : v.level === 'hard'
                ? 'Find every fault. E opens the shop manual'
                : (v.hint?.text ??
                  (me && me.role !== 'all'
                    ? 'Help the others, or check the finished bolts'
                    : 'Turn the ignition key'))
  return {
    win: 'Fix every car before its clock runs out, then turn the key',
    next,
    progress: v ? `Car ${Math.min(v.n + 1, v.of)} of ${v.of}, $${v.money}` : undefined,
    urgent: v?.phase === 'work' && left < 30 ? `${left} s left` : undefined,
    controls: [
      ['WASD', 'Walk'],
      ['Left mouse', 'Grab, or hold and move to use'],
      ['Right mouse', 'Turn a part, flip the impact gun'],
      ['Q', 'Put down'],
      ['G', 'Find the computer, brush, cat and props in turn'],
      ['V', 'Next page of a connected scan'],
      ['L / N', 'Highlight issues or select the next issue'],
      ['J', 'Open Freestyle for custom parts, fuel experiments and cleanup'],
      ['1 2 3', 'Tool belt'],
      ['E', 'Shop manual'],
      ['C', 'Crouch'],
    ],
    medals: [
      ['Five stars', 'Return one car without a single fault', done.some((d) => d.verdict.stars === 5)],
      [
        'Quick hands',
        'A perfect drive with a third of the clock left',
        done.some((d) => d.verdict.fx === 'purr' && d.used <= (d.limit * 2) / 3),
      ],
      [
        'No explosions',
        'Every car of the shift drives away smoothly',
        !!v && done.length === v.of && done.every((d) => d.verdict.fx === 'purr'),
      ],
    ],
  }
}
