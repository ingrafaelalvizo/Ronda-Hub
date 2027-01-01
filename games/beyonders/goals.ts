import type { GoalReader } from '../../apps/web/goals/types'
import { factions, planets, rankOf, ranks, stations } from './data'
import type { View } from './wire'

export const goals: GoalReader = ({ state, id, options }) => {
  const v = state as View | undefined,
    me = v?.me?.ready ? v.me : undefined,
    job = me && (v!.jobs.find((j) => j.id === me.track) ?? v!.jobs[0]),
    side = v?.crew?.find((c) => c.id === id)?.faction,
    hurt = me && v!.crew.find((c) => c.id !== id && c.ready && c.hp <= 0 && c.place === me.place)
  const next = () => {
    if (!me) return 'Choose a side, a role and your look'
    if (v!.over)
      return v!.over.winner ? `The ${factions[v!.over.winner].name} won the war` : 'The war is over'
    if (me.down > 0) return 'Hold on until a friend revives you or your ship collects you'
    if (me.jump) return 'Jumping to ' + planets[me.jump[0]].name
    if (!job) return 'Press J to take a mission'
    const step = job.steps[job.now]
    return step ? step.text : job.title
  }
  return {
    win:
      options.goal === 'war'
        ? 'Win the war: hold enough settlements as the Republic or the Separatists, or earn the most as Bounty Hunters.'
        : 'Live in the galaxy. Finish missions for your side to earn credits, ranks and better ships.',
    next: next(),
    progress: me ? `${ranks[rankOf(me.xp)]} · ${me.credits.toLocaleString('en-US')} credits` : undefined,
    urgent: hurt ? `${hurt.name} is down. Hold E to revive` : undefined,
    controls: [
      ['Mouse', 'Steer the ship or look around'],
      ['W S / A D', 'Throttle and roll, or walk'],
      ['Shift', 'Boost or run'],
      ['Left mouse', 'Fire or attack'],
      ['Right mouse', 'Lock and launch a missile, aim, or block with a saber'],
      ['Q / G', 'Your two powers'],
      ['E', 'Interact. Hold it to dock, board a ship or beam down'],
      ['H', 'Hail a ship, or hold to beam up from a planet'],
      ['M / Z', 'Galaxy map with hyperspace jumps, and autopilot'],
      ['V / F', 'Change view or leave the seat'],
      ['J / U / P', 'Missions, wardrobe and crew'],
      ['F1', 'Every control'],
    ],
    medals: [
      ['Boots down', 'Beam down to a planet', !!me?.place.startsWith('planet:')],
      [
        'Hyperspace',
        'Visit another system',
        !!me && !!side && me.sector !== stations[factions[side].home].planet,
      ],
      ['Known name', `Reach the rank of ${ranks[2].toLowerCase()}`, !!me && rankOf(me.xp) >= 2],
    ],
  }
}
