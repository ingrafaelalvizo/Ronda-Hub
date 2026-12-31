import { rules, todo, intruder, type View } from '../../../games/hackathon/shared'
import type { GoalReader } from './types'

export const hackathon: GoalReader = ({ state }) => {
  const s = state as View | undefined,
    mine = s?.sides[s.me],
    left = s?.phase === 'play' ? s.end - s.t : Infinity
  return {
    win: 'Everyone starts with 8 files. Steal your rivals’ files. Most files when time runs out wins.',
    next: s ? todo(s).text : 'Hide your files, then press Ready',
    progress: mine ? mine.files + ' files · ' + mine.stolen + ' stolen' : undefined,
    urgent: s && mine && intruder(s) ? 'Thief in your network' : left < rules.rush ? 'Final rush' : undefined,
    controls: [
      ['Click', 'Pick a machine'],
      ['T / Esc', 'Open a machine terminal or return to the map. Type help for commands.'],
      ['Space', 'Big button: break in, steal, pull'],
      ['F', 'Kick out a thief'],
      ['G', 'Fire your gadget'],
    ],
    medals: [
      ['First loot', 'Steal a file', (mine?.stolen ?? 0) > 0],
      ['Full pockets', 'Hold 12 files or more', (mine?.files ?? 0) >= 12],
      ['Top cat', 'Win a match', s?.phase === 'results' && s.winner === s.me && !!mine],
    ],
  }
}
