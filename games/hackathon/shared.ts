// Facts and pure helpers that the server, the bots and the screen all share.
import type { Puzzle } from './puzzles'

export const crews = ['#7ee29a', '#ff86a8', '#ffd166', '#7cc4ff']
// Everybody runs the same little network: a router, two switches and six machines with files.
export const parents = [-1, 0, 0, 1, 1, 1, 2, 2, 2]
export const names = [
  'Router',
  'Switch A',
  'Switch B',
  'PC 1',
  'Server 2',
  'PC 3',
  'Server 4',
  'PC 5',
  'Server 6',
]
export const leaves = [3, 4, 5, 6, 7, 8]
export const isLeaf = (n: number) => n >= 3 && n < parents.length
export const kindOf = (n: number) => (n === 0 ? 'router' : n < 3 ? 'switch' : n % 2 ? 'pc' : 'server')
export const childrenOf = (n: number) => parents.flatMap((p, i) => (p === n ? [i] : []))

export const guards = ['firewall', 'firewall', 'trap', 'decoy'] as const
export type Guard = (typeof guards)[number]
export const guardInfo: Record<Guard, { name: string; text: string }> = {
  firewall: { name: 'Firewall', text: '2 locks instead of 1' },
  trap: { name: 'Zap trap', text: 'Zaps the first intruder' },
  decoy: { name: 'Decoy', text: '2 fake files, stolen first' },
}
export const gadgets = ['popups', 'flip', 'freeze'] as const
export type Gadget = (typeof gadgets)[number]
export const gadgetInfo: Record<Gadget, { name: string; text: string; hit: string }> = {
  popups: { name: 'Pop-up storm', text: 'Buries a rival in silly ads', hit: 'buried you in pop-ups' },
  flip: { name: 'Upside down', text: 'Flips a rival’s screen over', hit: 'flipped your screen' },
  freeze: { name: 'Deep freeze', text: 'Freezes a rival for 4 seconds', hit: 'froze you solid' },
}
// Times in milliseconds of match time.
export const rules = {
  files: 8,
  setup: 45_000,
  count: 3_000,
  play: 240_000,
  results: 22_000,
  rush: 30_000, // last stretch, stealing speeds up
  steal: 4_600, // one file
  pull: 130, // time saved by one tap
  pullMost: 1_900, // per file
  zap: 4_500,
  freeze: 4_000,
  boot: 2_200, // stunned after being kicked
  recharge: 7_000, // between two kicks by the same owner
  popups: 9_000,
  flip: 8_000,
  calm: 7_000, // no second gadget right after one
}
export type Phase = 'setup' | 'count' | 'play' | 'results'
export type Doing = 'idle' | 'lock' | 'steal' | 'kick' | 'stun'
export type Stun = 'zap' | 'freeze' | 'kick'
export type NodeView = {
  seen: boolean // you can see what it is
  open: boolean // you may use it: your own, or you broke in
  files?: number // only when open. Decoys look like files to a visitor
  guard?: Guard // own machines, or the lock count of a visible firewall
  leaked?: boolean // own machine whose password somebody knows
}
export type Visit = { who: number; node: number; doing: Doing; to?: number; done?: number }
export type SideView = {
  id: string
  name: string
  avatar: number
  bot: boolean
  vacant?: boolean
  ready: boolean
  files: number
  stolen: number
  doing: Doing
  target: number // whose network they are in, -1 at home
  underdog: boolean
  nodes: NodeView[]
  visits: Visit[]
}
export type Award = { side: number; title: string; text: string }
export type View = {
  phase: Phase
  t: number
  end: number
  me: number
  owner: string
  sides: SideView[]
  at: { side: number; node: number } | null
  crack: { side: number; node: number; step: number; steps: number; puzzle: Puzzle } | null
  steal: { side: number; node: number; done: number; rate: number; pulled: number } | null
  kick: { node: number; paws: number[]; hits: number } | null
  kickAt: number
  stun: { kind: Stun; until: number; by: number } | null
  popups: { left: number; until: number; by: number } | null
  flip: { until: number; by: number } | null
  gadget: Gadget | null
  drop: number
  pool: number
  posts: number[] // machine of each guard, in `guards` order
  winner: number // side, or -1 for a draw
  awards: Award[]
}
export type Action =
  | { type: 'files'; node: number; by: number }
  | { type: 'post'; guard: number; node: number }
  | { type: 'shuffle' }
  | { type: 'ready'; on: boolean }
  | { type: 'crack' | 'steal'; side: number; node: number }
  | { type: 'answer'; picks: number[]; elapsed?: number }
  | { type: 'pull' }
  | { type: 'stop' }
  | { type: 'kick'; node: number }
  | { type: 'whack'; cell: number }
  | { type: 'drop'; node: number }
  | { type: 'gadget'; side: number }
  | { type: 'close' }
  | { type: 'finish' }
export type Fx =
  | { type: 'file'; from: number; to: number; node: number; drop: number; fake?: boolean }
  | { type: 'open'; who: number; side: number; node: number; gadget?: Gadget }
  | { type: 'zap'; who: number; side: number; node: number }
  | { type: 'kicked'; who: number[]; side: number; node: number }
  | { type: 'hit'; from: number; to: number; gadget: Gadget }
  | { type: 'miss'; late: boolean }
  | { type: 'underdog'; side: number }
  | { type: 'no'; text: string }

export const known = (s: SideView, n: number) => n < 0 || s.nodes[n].open
// Where a thief should look next in this network. -1 when there is nothing left to take.
export function suggest(s: SideView): number {
  const loot = leaves.filter((n) => s.nodes[n].open && (s.nodes[n].files ?? 0) > 0)
  if (loot.length) return loot.sort((a, b) => s.nodes[b].files! - s.nodes[a].files!)[0]
  if (!s.files) return -1
  const next = parents.flatMap((p, n) => (!s.nodes[n].open && known(s, p) ? [n] : []))
  const rank = (n: number) => (isLeaf(n) ? (s.nodes[n].guard ? 1 : 0) : 2)
  return next.sort((a, b) => rank(a) - rank(b))[0] ?? -1
}
export const richest = (v: View) =>
  v.sides
    .map((_, i) => i)
    .filter((i) => i !== v.me)
    .sort((a, b) => v.sides[b].files - v.sides[a].files)[0] ?? -1
// The most urgent machine at home that has a visitor.
export function intruder(v: View): Visit | undefined {
  const list = v.me < 0 ? [] : v.sides[v.me].visits.filter((x) => isLeaf(x.node))
  return list.find((x) => x.doing === 'steal') ?? list[0]
}
// One sentence that always answers "what do I do now?". The hub shows the same line.
export function todo(v: View): { text: string; tone?: 'bad' | 'good' } {
  if (v.me < 0) return { text: 'Watch the match. You can join the next one' }
  const mine = v.sides[v.me],
    who = (i: number) => v.sides[i]?.name ?? 'Someone'
  if (v.phase === 'setup')
    return v.pool
      ? { text: `Hide ${v.pool} more ${v.pool > 1 ? 'files' : 'file'} on your machines` }
      : mine.ready
        ? { text: 'Ready! Waiting for the others' }
        : { text: 'Hide your files, then press Ready' }
  if (v.phase === 'count') return { text: 'Get ready to break into a rival’s network' }
  if (v.phase === 'results' && v.end - v.t > rules.results - 2300)
    return { text: 'Time’s up! Counting files…' }
  if (v.phase === 'results')
    return {
      text:
        v.winner < 0
          ? 'It’s a draw!'
          : v.winner === v.me
            ? 'You have the most files. You win!'
            : who(v.winner) + ' has the most files',
    }
  if (v.stun)
    return {
      text: {
        zap: 'Zapped by a trap! Shaking it off…',
        freeze: who(v.stun.by) + ' froze you! Thawing…',
        kick: 'Kicked out! Getting back up…',
      }[v.stun.kind],
      tone: 'bad',
    }
  if (v.popups) return { text: `Close the pop-ups from ${who(v.popups.by)}`, tone: 'bad' }
  if (v.kick) return { text: 'Whack the paw 3 times to kick them out!', tone: 'bad' }
  const thief = intruder(v)
  if (thief && v.kickAt <= v.t)
    return { text: `${who(thief.who)} is in your ${names[thief.node]}! Kick them out`, tone: 'bad' }
  if (v.crack) return { text: `Solve the puzzle to open ${who(v.crack.side)}’s ${names[v.crack.node]}` }
  if (v.steal) return { text: `Stealing from ${who(v.steal.side)}. Tap Pull to go faster`, tone: 'good' }
  const at = v.at?.side ?? richest(v)
  if (at < 0) return { text: 'Waiting for a rival' }
  const n = suggest(v.sides[at])
  if (n < 0) return { text: `${who(at)} has nothing left. Pick another rival` }
  return v.sides[at].nodes[n].open
    ? { text: `Steal the files on ${who(at)}’s ${names[n]}`, tone: 'good' }
    : { text: `Break into ${who(at)}’s ${names[n]}` }
}
