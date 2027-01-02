import type { GoalReader } from '../../apps/web/goals/types'
import { factions, planets, rankOf, ranks, stations } from './data'
import { keyName, keyOf, type ActionId } from './prefs'
import type { View } from './wire'

const key = (id: ActionId) => keyName(keyOf(id))
export const goals: GoalReader = ({ state, id, options }) => {
  const v = state as View | undefined,
    me = v?.me?.ready ? v.me : undefined,
    job = me && (v!.jobs.find((j) => j.id === me.track) ?? v!.jobs[0]),
    side = v?.crew?.find((c) => c.id === id)?.faction,
    hurt =
      me &&
      !me.down &&
      v!.crew.find((c) => c.id !== id && c.ready && c.hp <= 0 && c.faction === side && c.place === me.place)
  const next = () => {
    if (!me) return 'Choose a side, a character and your look'
    if (v!.over)
      return v!.over.winner ? `The ${factions[v!.over.winner].name} won the war` : 'The war is over'
    if (me.dead !== undefined) return 'Return to the station, or choose another side or character'
    if (me.aid) return `${me.aid[0]} is helping you up`
    if (me.down > 0) return 'Crawl to a friend before the time runs out'
    if (me.jump) return 'Jumping to ' + planets[me.jump[0]].name
    if (!job)
      return me.place.startsWith('station:')
        ? 'Take a mission at the desk, then board your ship in the hangar'
        : `Press ${key('jobs')} to take a mission`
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
    urgent: hurt ? `${hurt.name} is down. Hold ${key('aid')} next to them to help` : undefined,
    controls: [
      ['Mouse', 'Look around or steer the ship'],
      ['W A S D', 'Walk. In a ship, throttle and roll'],
      ['Shift', 'Run or boost'],
      ['Left mouse', 'Fire or strike'],
      ['Right mouse', 'Aim, block with a saber, or launch a missile'],
      [key('vent'), 'Cool your gun. Press it again at the right moment to cool it at once'],
      [`${key('power1')} / ${key('power2')}`, 'Your two powers'],
      [key('aid'), 'Use. Hold it to help a friend, board a ship or land'],
      [key('beam'), 'Hail a ship, or hold to beam up from a planet'],
      [key('map'), 'Map of the place you are in, and the galaxy'],
      [`${key('kit')} / ${key('jobs')} / ${key('crew')}`, 'Character, missions and crew'],
      [key('view'), 'First or third person'],
      [key('help'), 'Every control and the settings'],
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
