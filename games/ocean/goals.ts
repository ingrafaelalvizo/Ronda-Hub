import type { GoalReader } from '../../apps/web/goals/types'
import { kinds, rules, species } from './data'
import type { Full } from './scene'

export const goals: GoalReader = ({ state, id }) => {
  const v = state as Full | undefined,
    mine = v?.board?.find((b) => b.id === id),
    me = v?.me,
    s = me ? species[kinds[me.body.k]] : undefined,
    g = me?.body.g ?? 0,
    peak = mine?.peak ?? 0
  if (me?.dive) {
    const d = me.dive
    return {
      win: 'Photograph wildlife and return to the research boat',
      next:
        d.air < 25
          ? 'Surface to refill your tank'
          : me.food < 25
            ? d.meals
              ? 'Eat a ration'
              : 'Return to the boat for food'
            : 'Photograph a new species for 100 points',
      controls: [
        ['Mouse WASD', 'Look and move'],
        ['Shift', 'Swim faster'],
        ['Space Ctrl', 'Surface and descend'],
        ['LMB', 'Take a picture or fire the harpoon'],
        ['F or RMB', 'Switch tools'],
        ['R', 'Eat a ration'],
        ['E', 'Board and restock at the boat'],
        ['M', 'Survey chart'],
        ['Tab', 'Field journal and photo downloads'],
      ],
      progress: `${d.record.length} species recorded`,
      medals: [
        ['First sighting', 'Photograph a species', d.record.length >= 1],
        ['Field notes', 'Photograph five different species', d.record.length >= 5],
        ['Survey complete', 'Photograph ten different species', d.record.length >= 10],
      ],
    }
  }
  const next = !me
    ? 'Choose an animal or human investigator'
    : me.food < 25
      ? 'Find food soon, you are hungry'
      : me.hp < me.max * 0.4
        ? 'Rest somewhere quiet to heal'
        : g < 1
          ? 'Eat your preferred diet and visit all your migration stops'
          : me.prime && g < rules.prime
            ? 'Survive as you grow into Prime'
            : 'Stay alive and keep scoring'
  return {
    win: 'Grow from a newborn to a full adult',
    next,
    controls: [
      ['Mouse WASD', 'Steer and swim'],
      ['Shift', 'Sprint'],
      ['LMB', 'Bite or eat'],
      ['RMB', s?.power ?? 'Ability'],
      ['Q', 'Toggle scents and migration'],
      ['V', 'Toggle free look'],
      ['F', 'Pin when 20% longer'],
      ['E', 'Release or hide'],
      ['R', 'Rest and heal'],
      ['M', 'Toggle map'],
      ['Tab', 'Specimen and Prime requirements'],
    ],
    progress: s?.name,
    urgent: me?.haul ? 'Tear out of the net' : me?.hunted ? 'Something is hunting you' : undefined,
    medals: [
      ['Out of the nursery', 'Reach 25% growth', peak >= 0.25],
      ['Half the ocean', 'Reach 50% growth', peak >= 0.5],
      ['Full grown', 'Reach 100% growth', peak >= 1],
      ['Prime', 'Complete the migration and keep a perfect diet before adulthood', peak >= rules.prime],
    ],
  }
}
