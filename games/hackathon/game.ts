// The whole match. Bots and people act through the same `act` calls and the same checks.
import { Dice } from './dice'
import { duration, puzzle, validate, type Puzzle } from './puzzles'
import {
  gadgets,
  guards,
  isLeaf,
  leaves,
  names,
  parents,
  rules,
  suggest,
  type Award,
  type Doing,
  type Fx,
  type Gadget,
  type Guard,
  type NodeView,
  type Phase,
  type Stun,
  type View,
} from './shared'

type Machine = { files: number; fake: number; guard: Guard | null; known: number[] }
export class Side {
  id = ''
  name = ''
  avatar = 0
  bot = false
  vacant = false
  ready = false
  pool = 0
  posts = [3, 7, 5, 8]
  drop = 3
  nodes: Machine[] = parents.map(() => ({ files: 0, fake: 0, guard: null, known: [] }))
  at: { side: number; node: number } | null = null
  crack: { side: number; node: number; step: number; steps: number; puzzle: Puzzle; since: number } | null =
    null
  steal: { side: number; node: number; done: number; pulled: number; tap: number } | null = null
  kick: { node: number; paws: number[]; hits: number; since: number } | null = null
  kickAt = 0
  stun: { kind: Stun; until: number; by: number } | null = null
  popups: { left: number; until: number; by: number } | null = null
  flip: { until: number; by: number } | null = null
  gadget: Gadget | null = null
  calm = 0
  underdog = false
  gift = 0
  stolen = 0
  lost = 0
  kicks = 0
  kicked = 0
  pranks = 0
  fakes = 0
  zaps = 0
  opened = 0
  fast = Infinity
  get files() {
    return this.nodes.reduce((n, m) => n + m.files, this.pool)
  }
  get doing(): Doing {
    return this.stun ? 'stun' : this.kick ? 'kick' : this.crack ? 'lock' : this.steal ? 'steal' : 'idle'
  }
}
const spreads = [
  [2, 1, 1, 2, 1, 1],
  [3, 1, 1, 0, 2, 1],
  [2, 2, 0, 2, 1, 1],
  [1, 2, 1, 2, 2, 0],
]
export class Game {
  t = 0
  phase: Phase = 'setup'
  end = rules.setup
  sides: Side[] = []
  winner = -1
  awards: Award[] = []
  dice: Dice
  owner = ''
  private slow = 0
  constructor(
    seed: number,
    readonly emit: (fx: Fx, side?: number) => void = () => {},
  ) {
    this.dice = new Dice(seed)
  }
  add(id: string, name: string, avatar: number, bot: boolean) {
    const s = new Side()
    Object.assign(s, { id, name, avatar, bot, ready: bot })
    this.sides.push(s)
    this.shuffle(s, bot || this.phase !== 'setup')
    return this.sides.length - 1
  }
  // A sensible layout. New players may simply press Ready.
  private shuffle(s: Side, random: boolean) {
    const d = this.dice,
      spread = random ? d.pick(spreads) : spreads[0],
      order = random ? d.shuffle(leaves) : leaves
    s.pool = 0
    leaves.forEach((n) => (s.nodes[n].files = 0))
    order.forEach((n, i) => (s.nodes[n].files = spread[i]))
    if (random) s.posts = d.some(leaves, guards.length)
    this.post(s)
  }
  private post(s: Side) {
    for (const n of leaves) Object.assign(s.nodes[n], { guard: null, fake: 0 })
    s.posts.forEach((n, i) => {
      s.nodes[n].guard = guards[i]
      if (guards[i] === 'decoy') s.nodes[n].fake = 2
    })
    s.drop = s.posts[0]
  }
  // Every machine between the internet and `node` must already be open.
  reach(who: number, side: number, node: number) {
    for (let p = parents[node]; p >= 0; p = parents[p])
      if (!this.sides[side].nodes[p].known.includes(who)) return false
    return true
  }
  private roll(s: Side, delay: number, last = s.crack?.puzzle.kind) {
    if (!s.crack) return
    s.crack.puzzle = { ...puzzle(this.dice.int(1, 2 ** 30), last), started: Math.round(this.t + delay) }
  }
  act(who: number, raw: unknown) {
    const s = this.sides[who]
    if (!s || !raw || typeof raw !== 'object' || Array.isArray(raw)) return
    const a = raw as Record<string, unknown>,
      int = (v: unknown, lo: number, hi: number) =>
        Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : -1,
      no = (text: string) => this.emit({ type: 'no', text }, who)
    if (this.phase === 'setup') {
      if (a.type === 'ready') {
        if (a.on === false) s.ready = false
        else if (!s.pool) s.ready = true
        return
      }
      if (s.ready) return
      const node = int(a.node, 3, 8)
      if (a.type === 'shuffle') this.shuffle(s, true)
      else if (a.type === 'files' && node > 0) {
        const m = s.nodes[node]
        if (a.by === 1 && s.pool > 0) (m.files++, s.pool--)
        else if (a.by === -1 && m.files > 0) (m.files--, s.pool++)
      } else if (a.type === 'post' && node > 0) {
        const g = int(a.guard, 0, guards.length - 1)
        if (g < 0) return
        const other = s.posts.indexOf(node)
        if (other >= 0) s.posts[other] = s.posts[g]
        s.posts[g] = node
        this.post(s)
      }
      return
    }
    if (this.phase !== 'play') return
    if (a.type === 'close') {
      if (s.popups && --s.popups.left <= 0) s.popups = null
      return
    }
    if (a.type === 'drop') {
      const node = int(a.node, 3, 8)
      if (node > 0) s.drop = node
      return
    }
    if (s.stun) return
    if (a.type === 'gadget') {
      const side = int(a.side, 0, this.sides.length - 1),
        v = this.sides[side]
      if (side < 0 || side === who || !s.gadget) return
      if (v.calm > this.t) return no(v.name + ' is still recovering. Try another rival')
      const g = s.gadget
      s.gadget = null
      s.pranks++
      const until = this.t + rules[g]
      v.calm = until + rules.calm
      if (g === 'popups') v.popups = { left: 4, until, by: who }
      else if (g === 'flip') v.flip = { until, by: who }
      else this.stun(v, 'freeze', who)
      this.emit({ type: 'hit', from: who, to: side, gadget: g })
      return
    }
    if (a.type === 'crack' || a.type === 'steal') {
      const side = int(a.side, 0, this.sides.length - 1),
        node = int(a.node, 0, parents.length - 1)
      if (side < 0 || node < 0 || side === who) return
      const m = this.sides[side].nodes[node]
      if (!this.reach(who, side, node)) return no('Break into the ' + names[parents[node]] + ' first')
      if (a.type === 'crack') {
        if (m.known.includes(who) || (s.crack?.side === side && s.crack.node === node)) return
        s.steal = null
        s.at = { side, node: parents[node] }
        s.crack = {
          side,
          node,
          step: 0,
          steps: m.guard === 'firewall' && !s.underdog ? 2 : 1,
          puzzle: { seed: 1, kind: 'twin', started: 0 },
          since: this.t,
        }
        this.roll(s, 350, undefined)
      } else {
        if (!isLeaf(node) || !m.known.includes(who) || (s.steal?.side === side && s.steal.node === node))
          return
        if (!(m.files + m.fake)) return no('This machine is empty')
        s.crack = null
        s.at = { side, node }
        s.steal = { side, node, done: 0, pulled: 0, tap: 0 }
      }
      return
    }
    if (a.type === 'stop') {
      s.crack = s.kick = s.steal = null
      return
    }
    if (a.type === 'answer' && s.crack) {
      const c = s.crack
      // A player's clock can run a little ahead. Anything earlier belongs to the previous board.
      if (this.t < c.puzzle.started - 300) return
      const last = c.puzzle.kind
      if (!validate(c.puzzle, { picks: a.picks, elapsed: a.elapsed }, Math.max(this.t, c.puzzle.started))) {
        this.emit({ type: 'miss', late: false }, who)
        return this.roll(s, 1000, last)
      }
      if (++c.step < c.steps) return this.roll(s, 700, last)
      return this.open(who, s)
    }
    if (a.type === 'pull' && s.steal) {
      const j = s.steal
      if (this.t - j.tap < 85 || j.pulled >= rules.pullMost) return
      j.tap = this.t
      j.pulled += rules.pull
      j.done += rules.pull
      return
    }
    if (a.type === 'kick') {
      const node = int(a.node, 3, 8)
      if (node < 0 || !s.nodes[node].known.length || s.kick?.node === node) return
      if (this.t < s.kickAt)
        return no('Your lock is recharging for ' + Math.ceil((s.kickAt - this.t) / 1000) + ' s')
      s.kick = { node, paws: this.dice.some([0, 1, 2, 3, 4, 5, 6, 7, 8], 3), hits: 0, since: this.t }
      return
    }
    if (a.type === 'whack' && s.kick) {
      if (a.cell !== s.kick.paws[s.kick.hits]) return
      if (++s.kick.hits >= s.kick.paws.length) this.boot(who, s)
    }
  }
  private stun(v: Side, kind: Stun, by: number) {
    const until = this.t + (kind === 'zap' ? rules.zap : kind === 'freeze' ? rules.freeze : rules.boot)
    v.stun = { kind, until, by }
    // A lock in progress waits and comes back with a fresh board.
    if (v.crack) this.roll(v, until - this.t + 400)
  }
  private open(who: number, s: Side) {
    const { side, node, since } = s.crack!,
      v = this.sides[side],
      m = v.nodes[node]
    s.crack = null
    s.fast = Math.min(s.fast, this.t - since)
    if (m.guard === 'trap') {
      m.guard = null
      v.zaps++
      this.stun(s, 'zap', side)
      this.emit({ type: 'zap', who, side, node })
      return
    }
    m.known.push(who)
    s.at = { side, node }
    s.opened++
    let gadget: Gadget | undefined
    if (isLeaf(node) && !s.gadget) gadget = s.gadget = this.dice.pick(gadgets)
    this.emit({ type: 'open', who, side, node, gadget })
  }
  // The owner changes the password. Everyone who knew the old one is out.
  private boot(me: number, s: Side) {
    const node = s.kick!.node,
      m = s.nodes[node],
      out: number[] = []
    s.kick = null
    s.kickAt = this.t + rules.recharge
    m.known = []
    this.sides.forEach((v, i) => {
      if (v.at?.side !== me || v.at.node !== node) return
      v.at.node = parents[node]
      v.steal = null
      v.kicked++
      s.kicks++
      out.push(i)
      this.stun(v, 'kick', me)
    })
    this.emit({ type: 'kicked', who: out, side: me, node })
  }
  private take(who: number, s: Side) {
    const j = s.steal!,
      v = this.sides[j.side],
      m = v.nodes[j.node]
    j.done = j.pulled = 0
    if (m.fake > 0) {
      m.fake--
      s.fakes++
      this.emit({ type: 'file', from: j.side, to: who, node: j.node, drop: s.drop, fake: true }, who)
      this.emit({ type: 'file', from: j.side, to: who, node: j.node, drop: -1, fake: true }, j.side)
    } else if (m.files > 0) {
      m.files--
      v.lost++
      s.stolen++
      s.nodes[s.drop].files++
      // Only the thief learns where the loot is stored.
      this.sides.forEach((_, i) =>
        this.emit(
          {
            type: 'file',
            from: j.side,
            to: who,
            node: i === who || i === j.side ? j.node : -1,
            drop: i === who ? s.drop : -1,
          },
          i,
        ),
      )
    }
    for (const o of this.sides)
      if (o.steal?.side === j.side && o.steal.node === j.node && !(m.files + m.fake)) o.steal = null
  }
  rate(s: Side) {
    return (s.underdog ? 1.4 : 1) * (this.phase === 'play' && this.end - this.t < rules.rush ? 1.5 : 1)
  }
  tick(ms: number) {
    this.t += ms
    if (this.phase === 'setup') {
      if (this.sides.length && (this.t >= this.end || this.sides.every((s) => s.ready))) {
        for (const s of this.sides) {
          while (s.pool > 0)
            (s.nodes[leaves.toSorted((a, b) => s.nodes[a].files - s.nodes[b].files)[0]].files++, s.pool--)
          s.ready = true
        }
        this.phase = 'count'
        this.end = this.t + rules.count
      }
      return
    }
    if (this.phase === 'count') {
      if (this.t >= this.end) {
        this.phase = 'play'
        this.end = this.t + rules.play
      }
      return
    }
    if (this.phase !== 'play') return
    this.sides.forEach((s, i) => {
      if (s.stun && this.t >= s.stun.until) s.stun = null
      if (s.popups && this.t >= s.popups.until) s.popups = null
      if (s.flip && this.t >= s.flip.until) s.flip = null
      if (s.kick && !s.nodes[s.kick.node].known.length) s.kick = null
      if (s.crack && this.t > s.crack.puzzle.started + duration(s.crack.puzzle) + 350) {
        this.emit({ type: 'miss', late: true }, i)
        this.roll(s, 900)
      }
      if (s.steal && !s.stun) {
        s.steal.done += ms * this.rate(s)
        if (s.steal.done >= rules.steal) this.take(i, s)
      }
    })
    if (this.t >= this.slow) {
      this.slow = this.t + 1000
      this.help()
    }
    if (this.t >= this.end) this.finish()
  }
  // Whoever is clearly last gets faster hands, single locks and free gadgets.
  private help() {
    const list = this.sides.filter((s) => !s.vacant).map((s) => s.files),
      low = Math.min(...list),
      top = Math.max(...list),
      begun = rules.play - (this.end - this.t) > 40_000
    this.sides.forEach((s, i) => {
      const was = s.underdog
      s.underdog =
        !s.vacant &&
        begun &&
        s.files === low &&
        list.filter((n) => n === low).length === 1 &&
        top - low >= (was ? 3 : 4)
      if (s.underdog && !was) this.emit({ type: 'underdog', side: i })
      if (s.underdog && !s.gadget && this.t >= s.gift) {
        s.gift = this.t + 20_000
        s.gadget = this.dice.pick(gadgets)
      }
    })
  }
  finish() {
    if (this.phase === 'results') return
    const top = Math.max(...this.sides.filter((s) => !s.vacant).map((s) => s.files)),
      best = this.sides.flatMap((s, i) => (!s.vacant && s.files === top ? [i] : []))
    this.winner = best.length === 1 ? best[0] : -1
    this.phase = 'results'
    this.end = this.t + rules.results
    for (const s of this.sides)
      Object.assign(s, {
        crack: null,
        steal: null,
        kick: null,
        stun: null,
        popups: null,
        flip: null,
        at: null,
      })
    // One prize each, best claims first.
    const prizes: [string, (s: Side) => number, (n: number) => string][] = [
      ['Master thief', (s) => s.stolen, (n) => `Stole ${n} ${n === 1 ? 'file' : 'files'}`],
      ['Best bouncer', (s) => s.kicks, (n) => `Kicked out ${n} ${n === 1 ? 'thief' : 'thieves'}`],
      [
        'Lightning paws',
        (s) => (s.fast < 1e6 ? 1e6 - s.fast : 0),
        (n) => `Opened a lock in ${((1e6 - n) / 1000).toFixed(1)} s`,
      ],
      ['Prankster', (s) => s.pranks, (n) => `Fired ${n} ${n === 1 ? 'gadget' : 'gadgets'}`],
      ['Fell for it', (s) => s.fakes, (n) => `Stole ${n} fake ${n === 1 ? 'file' : 'files'}`],
      ['Open house', (s) => s.lost, (n) => `Lost ${n} ${n === 1 ? 'file' : 'files'}`],
      ['Good sport', () => 1, () => 'Kept hacking to the end'],
    ]
    const left = new Set(this.sides.flatMap((s, i) => (s.vacant ? [] : [i])))
    for (const [title, value, text] of prizes) {
      const i = [...left].sort((a, b) => value(this.sides[b]) - value(this.sides[a]))[0]
      if (i === undefined) break
      const n = value(this.sides[i])
      if (!(n > 0) || Math.max(...this.sides.filter((s) => !s.vacant).map(value)) > n) continue
      left.delete(i)
      this.awards.push({ side: i, title, text: text(n) })
    }
    for (const i of left) this.awards.push({ side: i, title: 'Good sport', text: 'Kept hacking to the end' })
  }
  // Everything a player may know. Rival machines stay blank until they are opened.
  view(who: number): View {
    const me = this.sides[who]
    const sides = this.sides.map((s, i) => {
      const nodes = s.nodes.map((m, n): NodeView => {
        if (i === who)
          return {
            seen: true,
            open: true,
            files: m.files,
            guard: m.guard ?? undefined,
            leaked: m.known.length > 0,
          }
        if (this.phase === 'results') return { seen: true, open: true, files: m.files }
        if (!me || !this.reach(who, i, n)) return { seen: n === 0, open: false }
        const open = m.known.includes(who),
          guard = m.guard === 'firewall' ? m.guard : undefined
        return open ? { seen: true, open, files: m.files + m.fake, guard } : { seen: true, open, guard }
      })
      const visits = this.sides.flatMap((v, k) => {
        if (v.at?.side !== i || (i !== who && k !== who && !(v.at.node >= 0 && nodes[v.at.node].open)))
          return []
        const x = { who: k, node: v.at.node, doing: v.doing }
        return [
          v.crack ? { ...x, to: v.crack.node } : v.steal ? { ...x, done: v.steal.done / rules.steal } : x,
        ]
      })
      return {
        id: s.id,
        name: s.name,
        avatar: s.avatar,
        bot: s.bot,
        vacant: s.vacant,
        ready: s.ready,
        files: s.files,
        stolen: s.stolen,
        doing: s.doing,
        target: s.at?.side ?? -1,
        underdog: s.underdog,
        nodes,
        visits,
      }
    })
    const c = me?.crack
    return {
      phase: this.phase,
      t: Math.round(this.t),
      end: this.end,
      me: me ? who : -1,
      owner: this.owner,
      sides,
      at: me?.at ?? null,
      crack: c ? { side: c.side, node: c.node, step: c.step, steps: c.steps, puzzle: c.puzzle } : null,
      steal: me?.steal
        ? {
            side: me.steal.side,
            node: me.steal.node,
            done: me.steal.done,
            rate: me.stun ? 0 : this.rate(me),
            pulled: me.steal.pulled,
          }
        : null,
      kick: me?.kick ? { node: me.kick.node, paws: me.kick.paws, hits: me.kick.hits } : null,
      kickAt: me?.kickAt ?? 0,
      stun: me?.stun ?? null,
      popups: me?.popups ?? null,
      flip: me?.flip ?? null,
      gadget: me?.gadget ?? null,
      drop: me?.drop ?? 3,
      pool: me?.pool ?? 0,
      posts: me?.posts ?? [],
      winner: this.winner,
      awards: this.awards,
    }
  }
  best(who: number, side: number) {
    return suggest(this.view(who).sides[side])
  }
}
