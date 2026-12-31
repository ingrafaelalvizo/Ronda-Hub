export const hues = ['Coral', 'Azure', 'Gold', 'Mint']
export const colors = ['#ff6654', '#3d96fd', '#ffbf32', '#2ac799']
export const symbols = ['◆', '●', '▲', '✚']
export const full = 8 // flow needed for a surge
export type Card = { key: number; h: number; v: string }
// A card on a current keeps its printed hue in `o` while the current is repainted.
export type Top = Card & { o: number }
export type Flow = {
  id: string
  name: string
  avatar: number
  bot: boolean
  team: number
  count: number
  away: boolean
  flow: number
  shield: boolean
  points: number
  wins: number
  call?: { from: number; until: number } // one card left and nobody has said it yet
}
export const chaosKinds = ['tide', 'whirlpool', 'aurora', 'rush', 'charge'] as const
export type Chaos = (typeof chaosKinds)[number]
export const chaosInfo: Record<Chaos, [name: string, text: string]> = {
  tide: ['High tide', 'Everyone draws a card'],
  whirlpool: ['Whirlpool', 'Everyone passes a random card along the flow'],
  aurora: ['Aurora', 'Both currents change hue'],
  rush: ['White water', 'Turns are short for a while'],
  charge: ['Spring rain', 'Everyone gains 3 flow'],
}
export const emotes = ['laugh', 'wow', 'angry', 'love', 'cry', 'cool'] as const
export const throwables = ['tomato', 'fish', 'confetti'] as const
export type Emote = (typeof emotes)[number]
export type Throwable = (typeof throwables)[number]
export type Surge = 'gift' | 'paint' | 'shield'
export type Happening = {
  n: number
  t:
    | 'deal'
    | 'play'
    | 'draw'
    | 'sweep'
    | 'block'
    | 'storm'
    | 'chaos'
    | 'call'
    | 'catch'
    | 'surge'
    | 'win'
    | 'emote'
    | 'throw'
  who: string
  to?: string
  lane?: number
  card?: Card
  k?: string
  x?: number
  spark?: boolean
  jump?: boolean
}
export type Award = { id: string; title: string; text: string }
export type Table = {
  phase: 'play' | 'finale'
  round: number
  rounds: number
  teams: boolean
  top: Top[]
  who: string
  direction: number
  players: Flow[]
  until: number
  span: number
  steps: number
  log: string[]
  stock: number
  pending: number
  rush: number // turns left with the short clock
  chaos: { kind: Chaos; at: number }
  events: Happening[]
  combo: number
  last?: string
  winner?: string
  over: boolean // the finale ends the match, not only the round
  awards: Award[]
}
export type View = Table & { hand: Card[] }
export const isNumber = (c: Card) => /^[0-9]$/.test(c.v)
export const matches = (a: Card, b: Card) => a.h === -1 || a.h === b.h || a.v === b.v
export const identical = (a: Card, b: Card) => a.h >= 0 && a.h === b.h && a.v === b.v
export const sparks = (c: Card, top: readonly Card[], lane: number) =>
  isNumber(c) && matches(c, top[lane]) && matches(c, top[1 - lane])
export function legal(
  s: Pick<Table, 'phase' | 'top' | 'who' | 'pending'>,
  id: string,
  c: Card,
  lane: number,
) {
  if (s.phase !== 'play' || !s.top[lane]) return false
  if (s.who === id) return matches(c, s.top[lane])
  return identical(c, s.top[lane]) && (!s.pending || c.v === '+2')
}
export const explain = (v: string) =>
  v === 'Skip'
    ? 'Skip the next player'
    : v === 'Turn'
      ? 'Reverse direction'
      : v === '+2'
        ? 'Next player answers with a +2 or draws the pile and misses a turn'
        : v === 'Wild'
          ? 'Choose the new hue'
          : v === 'Storm'
            ? 'Choose the hue and everyone else draws one'
            : 'Match a hue or number on either current'
