import { childrenOf, guards, guardInfo, isLeaf, names, rules, type View, type Action } from './shared'

export type App = 'Map' | 'Terminal' | 'Files' | 'Firewall'
export type Reply = { text: string; app?: App; select?: number; action?: Action }
export const slots = (n: number, files: number) =>
  Array.from({ length: files }, (_, i) => 'vault-' + n + '-' + String(i + 1).padStart(2, '0') + '.moth')

export function describe(s: View, side: number, n: number) {
  const node = s.sides[side].nodes[n]
  if (!node.seen) return 'Out of reach. Open the previous link on the map.'
  const lock = node.guard ? guardInfo[node.guard].name : 'Standard lock'
  if (!node.open) return names[n] + ' · ' + lock + ' · locked'
  const detail = isLeaf(n)
    ? (node.files ?? 0) + (node.files === 1 ? ' file · ' : ' files · ') + lock
    : childrenOf(n)
        .map((i) => names[i])
        .join(' / ')
  return names[n] + ' · ' + detail + (node.leaked ? ' · compromised' : '')
}

// Moth OS only interprets game verbs. Inputs never leave the client. The server
// receives the same validated match actions as clicks on the map.
export function command(s: View, side: number, n: number, raw: string): Reply {
  const [verb, ...words] = raw.trim().toLowerCase().split(/\s+/)
  const arg = words.join(''),
    here = s.sides[side],
    node = here.nodes[n]
  const home = side === s.me,
    setup = s.phase === 'setup'
  const reply = (text: string, action?: Action): Reply => ({ text, action })
  if (verb === 'help')
    return reply(
      'status · ls · cd PC1 · open files · open firewall · map' +
        (setup ? '\ntake · put · post 1..4 · ready' : '\nunlock · steal · pull · stop · drop · kick'),
    )
  const app = verb === 'open' ? arg : verb
  if (app === 'files' || app === 'firewall' || app === 'map' || app === 'terminal')
    return {
      app: app === 'files' ? 'Files' : app === 'firewall' ? 'Firewall' : app === 'map' ? 'Map' : 'Terminal',
      text: 'Opening ' + app,
    }
  if (verb === 'status' || verb === 'pwd') return reply(describe(s, side, n))
  if (verb === 'cd' || (verb === 'open' && arg)) {
    const dest = names.findIndex((name) => name.toLowerCase().replaceAll(' ', '') === arg)
    if (dest < 0 || !here.nodes[dest].seen) return reply('No visible machine by that name. Use ls or map.')
    return { text: describe(s, side, dest), select: dest }
  }
  if (!node.seen) return reply(describe(s, side, n))
  if (verb === 'ls') {
    if (!node.open) return reply('Locked. Use unlock to play the puzzle.')
    return reply(
      isLeaf(n)
        ? slots(n, node.files ?? 0).join('  ') || 'Folder empty'
        : childrenOf(n)
            .map((i) => names[i])
            .join(' / '),
    )
  }
  if (s.me < 0 || s.stun || s.popups || (s.phase !== 'play' && !setup)) return reply('Controls unavailable.')
  if (setup) {
    if (!home || here.ready) return reply('Setup locked.')
    if (verb === 'ready')
      return s.pool ? reply('Place the remaining files first.') : reply('Ready', { type: 'ready', on: true })
    if (!isLeaf(n)) return reply('Select a PC or server first.')
    if (verb === 'take' || verb === 'put') {
      const by = verb === 'take' ? -1 : 1
      if (!(by === 1 ? s.pool : node.files)) return reply('No files to move.')
      return reply(by === 1 ? 'Storing file' : 'Moving file to tray', { type: 'files', node: n, by })
    }
    if (verb === 'post' && /^[1-4]$/.test(arg)) {
      const guard = Number(arg) - 1
      return reply('Moving ' + guardInfo[guards[guard]].name, { type: 'post', node: n, guard })
    }
  } else {
    if (verb === 'stop' && (s.crack || s.steal || s.kick)) return reply('Stopped', { type: 'stop' })
    if (s.crack || s.kick) return reply('Finish the puzzle or type stop.')
    if (home && isLeaf(n)) {
      if (verb === 'drop') return reply('New loot destination · ' + names[n], { type: 'drop', node: n })
      if (verb === 'kick') {
        if (!node.leaked) return reply('No breach here.')
        if (s.t < s.kickAt) return reply('Recharging · ' + Math.ceil((s.kickAt - s.t) / 1000) + ' s')
        return reply('Play the kick puzzle', { type: 'kick', node: n })
      }
    }
    if (!home) {
      if (verb === 'unlock' || verb === 'connect' || verb === 'open')
        return node.open
          ? reply('Already open. Try ls.')
          : reply('Solve the lock in the right pane.', { type: 'crack', node: n, side })
      if (verb === 'steal' || verb === 'pull') {
        if (!node.open) return reply('Locked. Use unlock first.')
        if (!node.files) return reply('No files here.')
        if (s.steal?.side === side && s.steal.node === n)
          return reply('Transferring · ' + Math.floor((100 * s.steal.done) / rules.steal) + '%', {
            type: 'pull',
          })
        return reply('Transfer started. Use pull to speed up.', { type: 'steal', side, node: n })
      }
    }
  }
  return reply('Command unavailable here. Type help.')
}
