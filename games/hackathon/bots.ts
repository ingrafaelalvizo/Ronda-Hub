// A computer player. It reads the same view as a person and presses the same buttons, after a human pause.
import { Dice } from './dice'
import type { Game } from './game'
import { duration, echoBeat, echoDelay, echoLength, lap, solve, task } from './puzzles'
import { intruder, isLeaf, suggest } from './shared'

export type Skill = {
  lock: number // milliseconds for an average puzzle
  slip: number // chance of a wrong answer
  react: number // time to notice a thief
  care: number // chance to defend at all
  rest: number // pause between actions
  prank: number // average wait before a gadget
  pull: number // taps per second while stealing
}
export const skills: Record<string, Skill> = {
  chill: { lock: 11_500, slip: 0.28, react: 7_500, care: 0.4, rest: 3_600, prank: 22_000, pull: 0 },
  normal: { lock: 10_000, slip: 0.22, react: 5_800, care: 0.55, rest: 2_900, prank: 16_000, pull: 0.7 },
  sharp: { lock: 7_200, slip: 0.1, react: 3_800, care: 0.8, rest: 1_600, prank: 9_000, pull: 3 },
}
export class Bot {
  private dice: Dice
  private wait = 0
  private target = -1
  private loot = 0
  private puzzle = 0 // started time of the board it is solving
  private solveAt = 0
  private thief = ''
  private kickAt = 0
  private ignore = false
  private whackAt = 0
  private prankAt = 0
  private pullAt = 0
  constructor(
    readonly game: Game,
    readonly me: number,
    readonly skill: Skill,
    seed: number,
  ) {
    this.dice = new Dice(seed)
  }
  private vary(ms: number) {
    return ms * (0.7 + this.dice.next() * 0.6)
  }
  tick() {
    const { game: g, me, skill: k, dice: d } = this,
      s = g.sides[me],
      t = g.t
    if (g.phase !== 'play') {
      this.wait = t + this.vary(4_000) // look around before the first move
      return
    }
    if (s.stun) return
    const slowed = s.popups || s.flip ? 1.6 : 1
    if (s.popups && d.chance(0.012)) g.act(me, { type: 'close' })
    // Gadgets go to whoever is ahead.
    if (!s.gadget) this.prankAt = t + this.vary(k.prank)
    else if (t > this.prankAt) {
      const list = g.sides.map((_, i) => i).filter((i) => i !== me && g.sides[i].calm < t)
      if (list.length)
        g.act(me, {
          type: 'gadget',
          side: d.chance(0.55) ? list.sort((a, b) => g.sides[b].files - g.sides[a].files)[0] : d.pick(list),
        })
      this.prankAt = t + 4_000
    }
    // Home first: notice a thief, decide once, then whack.
    if (s.kick) {
      if (t > this.whackAt) {
        g.act(me, { type: 'whack', cell: s.kick.paws[s.kick.hits] })
        this.whackAt = t + this.vary(650 * slowed)
      }
      return
    }
    const x = s.nodes.some((m) => m.known.length) ? intruder(g.view(me)) : undefined,
      key = x ? x.who + '/' + x.node : ''
    if (key !== this.thief) {
      this.thief = key
      this.kickAt = t + this.vary(k.react) * slowed
      this.ignore = !d.chance(k.care)
    }
    if (x && !this.ignore && t > this.kickAt && t >= s.kickAt) {
      g.act(me, { type: 'kick', node: x.node })
      this.whackAt = t + this.vary(800)
      return
    }
    if (s.crack) {
      const p = s.crack.puzzle
      if (this.puzzle !== p.started) {
        this.puzzle = p.started
        const floor = p.kind === 'echo' ? echoDelay + echoBeat * echoLength + 1500 : 1500
        let at = Math.max(floor, Math.min(duration(p) - 900, this.vary(k.lock) * slowed))
        const o = task(p)
        if (o.kind === 'orbit') at = Math.min(3, Math.floor(at / lap)) * lap + o.center
        this.solveAt = p.started + at
      }
      if (t >= this.solveAt) {
        this.solveAt = Infinity
        const right = solve(p, t - p.started)
        if (right.elapsed !== undefined) right.elapsed = t - p.started
        g.act(me, { type: 'answer', ...(d.chance(k.slip) ? { picks: [8, 8], elapsed: 1 } : right) })
        this.wait = t + this.vary(k.rest)
      }
      return
    }
    if (s.steal) {
      if (k.pull && t > this.pullAt) {
        g.act(me, { type: 'pull' })
        this.pullAt = t + this.vary(1000 / k.pull)
      }
      this.wait = t + this.vary(k.rest)
      return
    }
    if (t < this.wait) return
    // Stay with one rival for a few files, then look for a better one.
    if (this.target < 0 || !g.sides[this.target]?.files || s.stolen - this.loot >= 3 || d.chance(0.12))
      this.choose()
    if (this.target < 0) return
    const n = suggest(g.view(me).sides[this.target])
    if (n < 0) {
      this.target = -1
      this.wait = t + 1500
      return
    }
    const open = g.sides[this.target].nodes[n].known.includes(me)
    g.act(me, { type: open && isLeaf(n) ? 'steal' : 'crack', side: this.target, node: n })
    this.wait = t + 800
  }
  private choose() {
    const { game: g, me } = this
    this.loot = g.sides[me].stolen
    const list = g.sides.map((s, i) => ({
      i,
      w:
        i === me || !s.files
          ? 0
          : (s.files + 2) / (1 + 1.6 * g.sides.filter((o, k) => k !== me && o.at?.side === i).length),
    }))
    let r = this.dice.next() * list.reduce((n, o) => n + o.w, 0)
    this.target = list.find((o) => o.w > 0 && (r -= o.w) <= 0)?.i ?? -1
  }
}
