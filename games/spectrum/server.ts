import { randomInt } from 'node:crypto'
import type { GameContext, GameServer } from '../../packages/game-sdk'
import { choose, favourite, minds, type Mind } from './bots'
import {
  chaosInfo,
  chaosKinds,
  emotes,
  full,
  hues,
  identical,
  isNumber,
  legal,
  matches,
  sparks,
  throwables,
  type Award,
  type Card,
  type Flow,
  type Happening,
  type Table,
} from './cards'

const turnTime = 22_000,
  rushTime = 9_000,
  stepLimit = 160,
  handLimit = 24
const ranks = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'Turn', 'Skip', '+2']
type Tally = { sparks: number; jumps: number; soaked: number; catches: number; throws: number }
type Job = { at: number; run: () => void }

export default function create(ctx: GameContext): GameServer {
  const { mode } = ctx.options,
    teams = mode === 'teams'
  const luck = () => randomInt(1 << 20) / (1 << 20)
  const between = (a: number, b: number) => a + (b - a) * luck()
  const blank = { count: 0, away: false, flow: 0, shield: false, points: 0, wins: 0 }
  const players: Flow[] = ctx
    .players()
    .slice(0, 8)
    .map((p, i) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      bot: false,
      team: teams ? i % 2 : i,
      ...blank,
    }))
  const humans = players.length
  const seats =
    mode === 'practice'
      ? 4
      : mode === 'house'
        ? Math.min(8, Math.max(4, humans + 1))
        : teams
          ? Math.max(4, humans + (humans % 2))
          : humans
  const mind = new Map<string, Mind>()
  for (let n = 0; players.length < seats; n++) {
    const id = 'bot' + (n ? n + 1 : ''),
      taken = players.map((p) => p.avatar)
    const avatar = [4, 6, 2, 3, 1, 7, 5, 0].find((a) => !taken.includes(a)) ?? n
    mind.set(id, minds[n % minds.length])
    players.push({
      id,
      name: minds[n % minds.length].name,
      avatar,
      bot: true,
      team: teams ? players.length % 2 : players.length,
      ...blank,
    })
  }
  const s: Table = {
    phase: 'play',
    round: 0,
    rounds: [1, 3, 5].find((n) => n === Number(ctx.options.rounds)) ?? 1,
    teams,
    players,
    direction: 1,
    top: [],
    who: players[0].id,
    until: 0,
    span: turnTime,
    steps: 0,
    stock: 0,
    pending: 0,
    rush: 0,
    chaos: { kind: 'aurora', at: 0 },
    events: [],
    combo: 0,
    log: [],
    over: false,
    awards: [],
  }
  const hands = new Map(players.map((p) => [p.id, [] as Card[]]))
  const tally = new Map(
    players.map((p) => [p.id, { sparks: 0, jumps: 0, soaked: 0, catches: 0, throws: 0 } as Tally]),
  )
  const chatter = new Map<string, number>()
  let stock: Card[] = [],
    used: Card[] = [],
    jobs: Job[] = [],
    serial = 0,
    closed = false,
    act = 0,
    curtain = 0,
    practiceOpening = false

  const find = (id: unknown) => s.players.find((p) => p.id === id)
  const current = () => find(s.who)!
  const active = () => s.players.filter((p) => !p.away)
  const later = (seconds: number, run: () => void) => {
    if (jobs.length < 40) jobs.push({ at: ctx.now() + seconds * 1000, run })
  }
  const say = (e: Omit<Happening, 'n'>) => {
    s.events.push({ n: ++serial, ...e })
    if (s.events.length > 24) s.events.shift()
  }
  const note = (line: string) => {
    s.log.unshift(line)
    s.log.length = Math.min(4, s.log.length)
  }
  const charge = (p: Flow, n: number) => {
    p.flow = Math.min(full, p.flow + n)
  }
  function shuffle() {
    for (let i = stock.length - 1; i > 0; i--) {
      const j = randomInt(i + 1)
      ;[stock[i], stock[j]] = [stock[j], stock[i]]
    }
  }
  function give(p: Flow, n: number) {
    const hand = hands.get(p.id)!
    let got = 0
    while (n-- > 0 && hand.length < handLimit) {
      if (!stock.length) {
        stock.push(...used.splice(0))
        shuffle()
      }
      const c = stock.pop()
      if (!c) break
      hand.push(c)
      got++
    }
    if (hand.length !== 1) p.call = undefined
    return got
  }
  // Forced draws. A shield absorbs one of them.
  function soak(p: Flow, n: number) {
    if (p.shield) {
      p.shield = false
      say({ t: 'block', who: p.id })
      return 0
    }
    const got = give(p, n)
    tally.get(p.id)!.soaked += got
    return got
  }
  function plan() {
    const kind = chaosKinds.filter((k) => k !== s.chaos.kind)[randomInt(chaosKinds.length - 1)]
    s.chaos = { kind, at: s.steps + Math.max(8, Math.round(active().length * 2.2)) + randomInt(3) }
  }
  function deal() {
    s.round++
    practiceOpening = mode === 'practice' && s.round === 1
    Object.assign(s, { phase: 'play', direction: 1, steps: 0, pending: 0, rush: 0, combo: 0, awards: [] })
    s.winner = s.last = undefined
    jobs = []
    used = []
    stock = []
    let key = s.round * 1000
    for (let h = 0; h < 4; h++)
      for (let n = 0; n < 3; n++) {
        for (const v of ranks) stock.push({ key: key++, h, v })
        stock.push({ key: key++, h: -1, v: n === 2 ? 'Storm' : 'Wild' })
      }
    shuffle()
    s.top = []
    for (let i = 0; i < 2; i++) {
      const index = stock.findIndex((c) => isNumber(c) && c.h !== s.top[0]?.h)
      const [c] = stock.splice(index, 1)
      s.top.push({ ...c, o: c.h })
    }
    for (const p of s.players) {
      hands.get(p.id)!.length = 0
      p.flow = 0
      p.shield = false
      p.call = undefined
      if (!p.away) give(p, [5, 7, 10].find((n) => n === Number(ctx.options.deal)) ?? 7)
    }
    const at = active()
    s.who = at[(s.round - 1) % at.length].id
    plan()
    clock()
    say({ t: 'deal', who: s.who })
    note(s.rounds > 1 ? 'Round ' + s.round + ' begins.' : 'Match either current. Double matches play again.')
  }
  function clock() {
    s.span = s.rush > 0 ? rushTime : turnTime
    s.until = ctx.now() + s.span
    const m = mind.get(s.who)
    if (m) act = ctx.now() + 1000 * m.pace * between(0.85, 1.35)
  }
  const nextFrom = (id: string, n = 1) => {
    let i = s.players.findIndex((p) => p.id === id)
    while (n-- > 0)
      do {
        i = (i + s.direction + s.players.length) % s.players.length
      } while (s.players[i].away)
    return s.players[i]
  }
  const scores = () =>
    s.players
      .filter((p) => !p.bot && !p.away)
      .map((p) => {
        const left = hands.get(p.id)!.length,
          live = s.phase === 'play' ? Math.max(0, 100 - 4 * left) : 0
        const award = s.awards.find((a) => a.id === p.id)
        return {
          id: p.id,
          points: p.points + live + (s.rounds > 1 ? 500 * p.wins : 0),
          detail:
            (s.rounds > 1 ? p.wins + (p.wins === 1 ? ' round won' : ' rounds won') : left + ' cards left') +
            (award ? ' · ' + award.title : ''),
        }
      })
  function finish() {
    if (closed) return
    closed = true
    ctx.finish(scores())
  }
  const deserted = () => {
    const at = active()
    return !at.some((p) => !p.bot) || new Set(at.map((p) => p.team)).size < 2
  }
  function honours() {
    const list: Award[] = []
    const best = (k: keyof Tally, title: string, text: (n: number) => string) => {
      const [p] = active()
        .filter((p) => !list.some((a) => a.id === p.id))
        .sort((a, b) => tally.get(b.id)![k] - tally.get(a.id)![k])
      const n = p ? tally.get(p.id)![k] : 0
      if (n) list.push({ id: p.id, title, text: text(n) })
    }
    best('sparks', 'Spark maker', (n) => n + (n === 1 ? ' double match' : ' double matches'))
    best('jumps', 'Lightning hand', (n) => n + (n === 1 ? ' jump-in' : ' jump-ins'))
    best('catches', 'Sharp ears', (n) => 'Caught ' + n + ' silent last ' + (n === 1 ? 'card' : 'cards'))
    best('soaked', 'Soaked', (n) => n + ' forced cards')
    best('throws', 'Troublemaker', (n) => n + (n === 1 ? ' thing thrown' : ' things thrown'))
    return list.slice(0, 4)
  }
  function settle(id?: string) {
    const seated = active()
    for (const p of seated) {
      const fewest = Math.min(...seated.filter((q) => q.team === p.team).map((q) => hands.get(q.id)!.length))
      p.points += Math.max(0, 100 - 4 * fewest)
      p.call = undefined
    }
    if (id) {
      const won = find(id)!
      for (const p of active()) if (p.team === won.team) p.wins++
    }
    const need = Math.ceil(s.rounds / 2)
    s.over = s.round >= s.rounds || s.players.some((p) => p.wins >= need)
    s.awards = honours()
    s.phase = 'finale'
    s.winner = id
    s.pending = 0
    jobs = []
    curtain = ctx.now() + 9000
  }
  function resume() {
    if (s.over) finish()
    else deal()
  }
  function advance(n = 1) {
    if (deserted()) return finish()
    if (!current().away && !hands.get(s.who)!.length) {
      say({ t: 'win', who: s.who })
      return settle(s.who)
    }
    if (s.steps >= stepLimit) {
      settle()
      return resume()
    }
    s.who = nextFrom(s.who, n).id
    clock()
  }
  // Attacks land on a player who cannot answer with another +2.
  function wash() {
    while (s.phase === 'play' && !closed && s.pending && !hands.get(s.who)!.some((c) => c.v === '+2')) sweep()
  }
  function sweep() {
    const p = current(),
      n = s.pending
    s.pending = 0
    const got = soak(p, n)
    charge(p, 2)
    say({ t: 'sweep', who: p.id, x: got })
    note(got ? p.name + ' is swept away and draws ' + got + '.' : p.name + ' shrugs off the wave.')
    advance()
  }
  function chaos() {
    if (s.phase !== 'play' || closed || s.steps < s.chaos.at) return
    const { kind } = s.chaos
    if (kind === 'tide') for (const p of active()) soak(p, 1)
    if (kind === 'charge') for (const p of active()) charge(p, 3)
    if (kind === 'rush') s.rush = active().length * 2
    if (kind === 'aurora') for (const t of s.top) t.h = (t.h + 1 + randomInt(3)) % 4
    if (kind === 'whirlpool') {
      const moving = active().map((p) => {
        const hand = hands.get(p.id)!
        return [nextFrom(p.id).id, hand.splice(randomInt(hand.length), 1)] as const
      })
      for (const [id, cards] of moving) hands.get(id)!.push(...cards)
    }
    say({ t: 'chaos', who: s.who, k: kind })
    note(chaosInfo[kind][0] + ' · ' + chaosInfo[kind][1] + '.')
    plan()
    if (kind === 'rush') clock()
    wash()
  }
  function stepped() {
    s.steps++
    if (s.rush) s.rush--
  }
  function draw() {
    const p = current()
    stepped()
    s.combo = 0
    if (s.pending) sweep()
    else {
      give(p, 1)
      charge(p, 1)
      say({ t: 'draw', who: p.id })
      note(p.name + ' drew a card.')
      advance()
    }
    chaos()
    ctx.changed()
  }
  function expose(p: Flow) {
    const now = ctx.now()
    p.call = { from: now + 1200, until: now + 5200 }
    const m = mind.get(p.id)
    if (m) later(between(0.5, 3.4 - m.sharp * 1.9), () => call(p))
    for (const q of active()) {
      const other = mind.get(q.id)
      if (other && q.team !== p.team && luck() < other.sharp * 0.75)
        later(between(1.9, 4.4 - other.sharp), () => snitch(q, p))
    }
  }
  function call(p: Flow) {
    if (!p.call || p.away) return
    p.call = undefined
    charge(p, 1)
    say({ t: 'call', who: p.id })
    note(p.name + ' · Last card!')
    ctx.changed()
  }
  function snitch(by: Flow, p: Flow) {
    if (
      !p.call ||
      by === p ||
      by.away ||
      by.team === p.team ||
      ctx.now() < p.call.from ||
      ctx.now() >= p.call.until
    )
      return
    p.call = undefined
    const got = give(p, 2)
    charge(by, 2)
    tally.get(by.id)!.catches++
    say({ t: 'catch', who: by.id, to: p.id, x: got })
    note(by.name + ' caught ' + p.name + ' keeping quiet. Draw two!')
    ctx.changed()
  }
  function play(id: string, key: number, lane: number, h: number) {
    if (lane !== 0 && lane !== 1) return
    const hand = hands.get(id)!,
      i = hand.findIndex((c) => c.key === key),
      card = hand[i],
      p = find(id)!
    if (!card || !legal(s, id, card, lane)) return
    if (card.h === -1 && (!Number.isInteger(h) || h < 0 || h >= 4)) return
    if (!p.bot) practiceOpening = false
    const jump = s.who !== id,
      spark = sparks(card, s.top, lane),
      prev = s.top[lane],
      mine = tally.get(id)!
    hand.splice(i, 1)
    // Playing through an attack still costs the pile, but the turn is kept.
    if (s.pending && card.v !== '+2') {
      const n = s.pending
      s.pending = 0
      say({ t: 'sweep', who: id, x: soak(p, n) })
    }
    if (jump) {
      s.who = id
      s.combo = 0
      mine.jumps++
    }
    used.push({ key: prev.key, h: prev.o, v: prev.v })
    s.top[lane] = { ...card, h: card.h === -1 ? h : card.h, o: card.h }
    stepped()
    s.combo = spark ? s.combo + 1 : 0
    s.last = id
    if (spark) mine.sparks++
    charge(p, 1 + (spark ? 1 : 0) + (jump ? 2 : 0))
    say({ t: 'play', who: id, lane, card: { key, h: s.top[lane].h, v: card.v }, spark, jump, x: s.combo })
    note(
      p.name +
        (jump ? ' jumps in · ' : ' · ') +
        hues[s.top[lane].h] +
        ' ' +
        card.v +
        (spark ? ' · Spark!' : ''),
    )
    p.call = undefined
    if (hand.length === 1) expose(p)
    if (card.v === 'Turn') s.direction *= -1
    if (card.v === 'Storm' && hand.length) {
      for (const q of active()) if (q !== p) soak(q, 1)
      say({ t: 'storm', who: id })
    }
    if (card.v === '+2') s.pending += 2
    advance(spark ? 0 : card.v === 'Skip' ? 2 : 1)
    wash()
    chaos()
    if (s.phase === 'play' && !closed && !practiceOpening) temptation()
    ctx.changed()
  }
  function temptation() {
    for (const p of active()) {
      const m = mind.get(p.id)
      if (!m || p.id === s.who || luck() > m.sharp * 0.6) continue
      for (const lane of [0, 1]) {
        const c = hands.get(p.id)!.find((c) => identical(c, s.top[lane]))
        if (c) later(between(1.1, 2.3 - m.sharp * 0.6), () => p.id !== s.who && play(p.id, c.key, lane, 0))
      }
    }
  }
  type Raw = Record<string, unknown>
  function surge(p: Flow, a: Raw) {
    if (p.flow < full || s.who !== p.id) return
    const hand = hands.get(p.id)!
    if (a.kind === 'shield') {
      if (p.shield) return
      p.shield = true
      note(p.name + ' raises a shield.')
      say({ t: 'surge', who: p.id, k: 'shield' })
    } else if (a.kind === 'paint') {
      const { lane, h } = a
      if ((lane !== 0 && lane !== 1) || !Number.isInteger(h) || (h as number) < 0 || (h as number) > 3) return
      if (s.top[lane].h === h) return
      s.top[lane].h = h as number
      note(p.name + ' paints a current ' + hues[h as number] + '.')
      say({ t: 'surge', who: p.id, k: 'paint', lane, x: h as number })
    } else if (a.kind === 'gift') {
      const to = find(a.to),
        i = hand.findIndex((c) => c.key === a.key)
      if (!to || to.away || to.team === p.team || i < 0 || hand.length < 2) return
      const target = hands.get(to.id)!
      if (target.length >= handLimit) return
      target.push(...hand.splice(i, 1))
      to.call = undefined
      note(p.name + ' slips ' + to.name + ' a card.')
      say({ t: 'surge', who: p.id, k: 'gift', to: to.id })
      if (hand.length === 1) expose(p)
    } else return
    p.flow = 0
    ctx.changed()
  }
  function chat(p: Flow, a: Raw) {
    if (ctx.now() < (chatter.get(p.id) ?? 0)) return
    if (a.type === 'emote' && emotes.includes(a.k as never)) {
      chatter.set(p.id, ctx.now() + 900)
      say({ t: 'emote', who: p.id, k: a.k as string })
    } else if (a.type === 'throw' && throwables.includes(a.k as never)) {
      const to = find(a.to)
      if (!to || to === p || to.away) return
      chatter.set(p.id, ctx.now() + 1400)
      tally.get(p.id)!.throws++
      say({ t: 'throw', who: p.id, to: to.id, k: a.k as string })
      const m = mind.get(to.id)
      if (m && s.phase === 'play' && luck() < 0.35 + m.spice * 0.5)
        later(between(1.2, 2.6), () => chat(to, { type: 'throw', to: p.id, k: throwables[randomInt(3)] }))
    } else return
    ctx.changed()
  }
  function think() {
    const p = current(),
      m = mind.get(p.id)!,
      hand = hands.get(p.id)!
    act = ctx.now() + 700
    if (p.flow >= full && !s.pending) {
      const threat = active()
        .filter((q) => q.team !== p.team)
        .sort((a, b) => hands.get(a.id)!.length - hands.get(b.id)!.length)[0]
      const junk = hand.find((c) => c.h >= 0 && !s.top.some((t) => matches(c, t)))
      const hue = favourite(hand)
      if (junk && hand.length > 2 && hands.get(threat.id)!.length < handLimit && luck() < 0.35 + m.bold * 0.6)
        return surge(p, { kind: 'gift', key: junk.key, to: threat.id })
      if (!hand.some((c) => s.top.some((t) => matches(c, t))) && s.top[0].h !== hue)
        return surge(p, { kind: 'paint', lane: 0, h: hue })
      if (!p.shield && luck() < 0.6) return surge(p, { kind: 'shield' })
    }
    const next = nextFrom(p.id)
    // Give beginners a full circuit to learn the two currents before the first attack.
    if (s.steps > 3) practiceOpening = false
    const gentle = practiceOpening
    const candidates = gentle
      ? hand.filter((c) => !['Turn', 'Skip', '+2', 'Storm'].includes(c.v) && !sparks(c, s.top, 0))
      : hand
    const move = choose(s, p, candidates, m, { ...next, count: hands.get(next.id)!.length }, luck)
    if (luck() < m.spice * 0.22) chat(p, { type: 'emote', k: m.lines[randomInt(m.lines.length)] })
    if (move) play(p.id, move.key, move.lane, move.h)
    else draw()
  }
  deal()
  return {
    join(player) {
      const p = find(player.id)
      if (p?.away && !closed) {
        const others = active()
        p.away = false
        const mean = others.reduce((n, q) => n + hands.get(q.id)!.length, 0) / Math.max(1, others.length)
        if (s.phase === 'play') give(p, Math.max(3, Math.round(mean)))
      }
      ctx.changed()
    },
    leave(id) {
      const p = find(id)
      if (closed || !p || p.away) return
      p.away = true
      p.call = undefined
      used.push(...hands.get(id)!.splice(0))
      if (deserted()) finish()
      else if (id === s.who && s.phase === 'play') {
        advance()
        wash()
      }
      ctx.changed()
    },
    action(id, raw) {
      const p = find(id)
      if (closed || !p || p.away || p.bot || !raw || typeof raw !== 'object') return
      const a = raw as Raw
      if (a.type === 'emote' || a.type === 'throw') return chat(p, a)
      if (s.phase === 'finale') {
        // The winner may cut the celebration short.
        if (id === s.winner && ['skip', 'play', 'draw'].includes(a.type as string)) resume()
        ctx.changed()
        return
      }
      if (a.type === 'draw' && s.who === id) draw()
      if (a.type === 'play') play(id, a.key as number, a.lane as number, a.h as number)
      if (a.type === 'surge') surge(p, a)
      if (a.type === 'call') call(p)
      if (a.type === 'catch') {
        const to = find(a.to)
        if (to) snitch(p, to)
      }
    },
    tick() {
      if (closed) return
      const now = ctx.now()
      if (s.phase === 'finale') {
        if (now >= curtain) {
          resume()
          ctx.changed()
        }
        return
      }
      for (const p of s.players)
        if (p.call && now >= p.call.until) {
          p.call = undefined
          ctx.changed()
        }
      const due = jobs.filter((j) => j.at <= now)
      if (due.length) {
        jobs = jobs.filter((j) => j.at > now)
        for (const j of due) if (s.phase === 'play' && !closed) j.run()
      }
      if (closed || s.phase !== 'play') return
      if (mind.has(s.who)) {
        if (now >= act) think()
      } else if (now >= s.until) draw()
    },
    view: (id) => ({
      ...s,
      players: s.players.map((p) => ({ ...p, count: hands.get(p.id)!.length })),
      stock: stock.length,
      hand: hands.get(id) ?? [],
    }),
    scores,
    dispose() {
      closed = true
    },
  }
}
