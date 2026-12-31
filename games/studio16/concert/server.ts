import type { GameContext, GameServer, Player } from '../../../packages/game-sdk'
import { songs, setList } from '../songbook'
import {
  arrange,
  closest,
  countIn,
  difficulties,
  openKeys,
  partFor,
  pitchFor,
  roles,
  timing,
  type Chart,
  type Cue,
} from './chart'
import {
  type Show,
  type Musician,
  jam,
  tally,
  describe,
  choices,
  songName,
  freeKeys,
  levelsFor,
} from './show'
import { follow, followRadius, near, targetRadius, traced } from './orbit'

const latency = 260
type Part = {
  member: Musician
  cues: Cue[]
  held: Set<number>
  pending?: { cue: Cue; delta: number; trace: number }
  cheered: number
  scored: number
  lastAt: number
  actions: number[]
  skipped: number
}
function make(p: Player, role: number): Part {
  const member: Musician = {
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    role,
    difficulty: 'Medium',
    holds: 0,
    vote: '',
    notes: 0,
    cheers: 0,
    total: 0,
    hits: 0,
    perfect: 0,
    misses: 0,
    next: 0,
    combo: 0,
    best: 0,
    soloNotes: 0,
    points: 0,
  }
  return {
    member,
    cues: [],
    held: new Set(),
    cheered: -Infinity,
    scored: -Infinity,
    lastAt: -Infinity,
    actions: [],
    skipped: 0,
  }
}
const valid = (v: unknown, n: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n

export default function concert(ctx: GameContext): GameServer {
  const s: Show = {
    concert: true,
    full: ctx.options.arrangement === 'score',
    phase: 'vote',
    owner: ctx.ownerId,
    players: [],
    song: '',
    title: '',
    audience: 0,
    start: 0,
    end: 0,
    voteDeadline: 0,
    solos: [],
  }
  const band = new Map<string, Part>()
  let closed = false,
    chart: Chart | undefined
  const scores = () => s.players.map((m) => ({ id: m.id, points: m.points, detail: describe(s, m) }))
  function sync() {
    s.players = [...band.values()].map((p) => p.member)
    s.owner = band.has(ctx.ownerId) ? ctx.ownerId : (s.players[0]?.id ?? ctx.ownerId)
    for (const m of s.players) if (!s.players.some((p) => p.role === m.wants)) delete m.wants
    ctx.changed()
  }
  function build(ids: string[]) {
    const song = setList(s.full).find((v) => v.id === s.song)
    if (!song) return
    chart = arrange(song, ids.length, levelsFor(s))
    s.end = s.start + chart.length
    const { breakAt, soloLength } = chart
    s.solos = ids.map((id, i) => ({
      id,
      start: s.start + breakAt + i * soloLength,
      end: s.start + breakAt + (i + 1) * soloLength,
    }))
    for (const p of band.values()) {
      p.cues = partFor(chart, p.member.role, ids.indexOf(p.member.id))
      p.member.total = p.cues.length - p.skipped
    }
  }
  function play(now: number) {
    s.song = tally(s).selected
    if (!s.song) return
    s.title = songName(s.song)
    s.phase = 'playing'
    s.start = now + (s.song === jam ? 350 : countIn(songs.find((v) => v.id === s.song)!.bpm))
    build(s.players.map((m) => m.id))
    ctx.changed()
  }
  function miss(p: Part, time: number) {
    const m = p.member
    const { windowMs } = timing[m.difficulty]
    if (p.pending && time > p.pending.cue.time + p.pending.cue.hold + windowMs) release(p, time)
    const prev = m.next
    while (p.cues[m.next]?.time < time - windowMs) m.next++
    if (m.next !== prev) {
      m.misses += m.next - prev
      m.combo = 0
      ctx.emit({ type: 'judge', text: 'Miss', points: 0 }, m.id)
      ctx.changed()
    }
  }
  function results(now: number) {
    s.end = now
    s.phase = 'results'
    for (const p of band.values()) {
      p.held.clear()
      delete p.pending
    }
    ctx.changed()
  }
  function advance(now: number) {
    if (closed || s.phase !== 'playing' || s.song === jam) return
    for (const p of band.values()) miss(p, now - s.start - latency)
    if (now >= s.end) results(s.end)
  }
  function reward(m: Musician, n: number) {
    s.audience += n
    m.points += n
    ctx.changed()
  }
  function credit(m: Musician, delta: number, held: boolean) {
    const perfect = Math.abs(delta) <= timing[m.difficulty].perfect
    m.hits++
    m.combo++
    if (perfect) m.perfect++
    if (held) m.holds++
    m.best = Math.max(m.combo, m.best)
    const points = (perfect ? 100 : 60) + (held ? 50 : 0) + Math.min(30, Math.floor(m.combo / 5) * 5)
    reward(m, points)
    const text = perfect ? (held ? 'Perfect hold' : 'Perfect') : delta < 0 ? 'Early' : 'Late'
    ctx.emit({ type: 'judge', text, points }, m.id)
  }
  function release(p: Part, at: number, point?: unknown) {
    if (!p.pending) return
    const { cue, delta, trace } = p.pending
    delete p.pending
    const m = p.member
    ctx.emit({ type: 'lift', id: m.id, key: cue.lane })
    const endDelta = at - (cue.time + cue.hold)
    const onTrack = !cue.arc || (traced(trace) && near(point, cue.arc.end, followRadius))
    const onBeat = Math.abs(endDelta) <= timing[m.difficulty].windowMs
    if (onBeat && onTrack) {
      credit(m, Math.abs(endDelta) > Math.abs(delta) ? endDelta : delta, true)
    } else {
      m.misses++
      m.combo = 0
      ctx.emit(
        { type: 'judge', text: onBeat ? 'Off path' : endDelta < 0 ? 'Dropped' : 'Too late', points: 0 },
        m.id,
      )
      ctx.changed()
    }
  }
  function strike(p: Part, lane: number, at: number, point: unknown) {
    const m = p.member
    miss(p, at)
    const i = closest(p.cues, m.next, at, timing[m.difficulty].windowMs)
    const cue = p.cues[i]
    if (!cue || cue.lane !== lane || (cue.arc && !near(point, cue.arc.start, targetRadius))) {
      m.combo = 0
      if (cue) {
        m.misses++
        m.next = i + 1
      }
      ctx.emit(
        {
          type: 'judge',
          text: cue?.arc ? 'Off target' : cue ? 'Wrong key' : p.cues[m.next] ? 'Too early' : 'Rest',
          points: 0,
        },
        m.id,
      )
      ctx.changed()
      return
    }
    const delta = at - cue.time
    m.next = i + 1
    if (cue.hold) {
      p.pending = { cue, delta, trace: 0 }
      ctx.emit({ type: 'judge', text: cue.arc ? 'Trace' : 'Hold', points: 0 }, m.id)
      ctx.changed()
    } else credit(m, delta, false)
    ctx.emit({
      type: 'strike',
      id: m.id,
      role: m.role,
      pitch: cue.pitch,
      lane,
      hold: cue.hold,
      ms: cue.length,
      at: s.start + cue.time,
    })
  }
  function leave(id: string) {
    if (closed) return
    band.delete(id)
    ctx.emit({ type: 'lift', id })
    sync()
  }
  function join(p: Player) {
    if (closed) return
    const old = band.get(p.id)
    if (old) {
      old.member.name = p.name
      old.member.avatar = p.avatar
      old.held.clear()
      ctx.emit({ type: 'lift', id: p.id })
      sync()
      return
    }
    const role = roles.findIndex((_, i) => !s.players.some((m) => m.role === i))
    if (role < 0) return
    const musician = make(p, role)
    band.set(p.id, musician)
    sync()
    if (s.phase === 'playing' && chart) {
      // Keep past notes and every existing solo boundary stable when a friend joins.
      // Arrivals in the final chorus play as free guests until the encore.
      const now = ctx.now()
      const ids = s.solos.map((t) => t.id)
      if (!ids.includes(p.id) && now < s.solos.at(-1)!.end) {
        const free = s.solos.findIndex((t) => !band.has(t.id) && t.start > now)
        if (free !== -1) ids[free] = p.id
        else if (ids.length < roles.length) ids.push(p.id)
      }
      build(ids)
      const first = musician.cues.findIndex((c) => c.time >= now - s.start)
      musician.member.next = first === -1 ? musician.cues.length : first
      musician.skipped = musician.member.next
      musician.member.total -= musician.skipped
    }
    ctx.changed()
  }
  function action(id: string, input: unknown) {
    const p = band.get(id)
    if (closed || !p || !input || typeof input !== 'object' || Array.isArray(input)) return
    const now = ctx.now()
    advance(now)
    const d = input as Record<string, unknown>,
      m = p.member,
      host = s.owner === id
    if (s.phase === 'vote') {
      if (d.type === 'difficulty') {
        const level = difficulties.find((v) => v === d.difficulty)
        if (level) {
          m.difficulty = level
          ctx.changed()
        }
      }
      if (d.type === 'vote' && typeof d.song === 'string' && choices.includes(d.song)) {
        m.vote = d.song
        if (!s.voteDeadline) s.voteDeadline = now + 15000
        ctx.changed()
      }
      if (d.type === 'role' && valid(d.role, roles.length)) {
        const other = s.players.find((o) => o.role === d.role && o !== m)
        if (!other) {
          m.role = d.role
          delete m.wants
        } else if (other.wants === m.role) {
          other.role = m.role
          m.role = d.role
          delete other.wants
          delete m.wants
        } else if (m.wants === d.role) delete m.wants
        else m.wants = d.role
        sync()
      }
      if (
        d.type === 'start' &&
        host &&
        s.players.some((m) => m.vote) &&
        (s.players.every((m) => m.vote) || now >= s.voteDeadline)
      )
        play(now)
      return
    }
    if (s.phase === 'results') {
      if (!host) return
      if (d.type === 'finish') {
        closed = true
        ctx.finish(scores())
      }
      if (d.type === 'encore') {
        for (const [k, p] of band) {
          const next = make({ ...p.member, handle: '' }, p.member.role)
          next.member.difficulty = p.member.difficulty
          band.set(k, next)
        }
        chart = undefined
        Object.assign(s, {
          phase: 'vote',
          song: '',
          title: '',
          start: 0,
          end: 0,
          voteDeadline: 0,
          solos: [],
          audience: 0,
        })
        sync()
      }
      return
    }
    if (host && d.type === 'stop') {
      results(now)
      return
    }
    if (d.type === 'off' && valid(d.key, openKeys(m.role).length)) {
      if (p.held.delete(d.key)) ctx.emit({ type: 'lift', id, key: d.key })
      return
    }
    const earliest = s.start - (d.type === 'hit' && chart ? timing[m.difficulty].windowMs : 0)
    if (now < earliest) return
    if (d.type === 'cheer') {
      if (now - p.cheered < 1700) return
      m.cheers++
      p.cheered = now
      ctx.emit({ type: 'cheer', id })
      ctx.changed()
      return
    }
    // Musical timestamps compensate bounded network delay and cannot run backwards.
    if (
      typeof d.at !== 'number' ||
      !Number.isFinite(d.at) ||
      d.at < p.lastAt ||
      d.at < now - latency ||
      d.at > now + 60 ||
      d.at < earliest
    )
      return
    p.actions = p.actions.filter((t) => t > now - 1000)
    if (p.actions.length >= 28) return
    p.actions.push(now)
    p.lastAt = d.at
    if (d.type === 'trace') {
      const pending = p.pending
      if (pending?.cue.arc) {
        const progress = (d.at - s.start - pending.cue.time) / pending.cue.hold
        pending.trace = follow(pending.trace, pending.cue.arc, progress, d.point)
      }
      return
    }
    if (d.type === 'release') {
      if (p.pending && p.pending.cue.lane === d.lane) release(p, d.at - s.start, d.point)
      return
    }
    if (freeKeys(s, id, d.at)) {
      if (d.type !== 'note' || !valid(d.key, openKeys(m.role).length) || p.held.has(d.key)) return
      const octave = d.octave ?? 0
      if (octave !== 0 && octave !== 1 && octave !== -1) return
      p.held.add(d.key)
      m.notes++
      if (s.song !== jam) m.soloNotes++
      const points = s.song === jam ? 1 : m.soloNotes <= 24 && now - p.scored >= 190 ? 10 : 0
      if (points) p.scored = now
      reward(m, points)
      ctx.emit({ type: 'note', id, role: m.role, pitch: pitchFor(m.role, d.key, octave), key: d.key })
    } else if (d.type === 'hit' && valid(d.lane, 4)) strike(p, d.lane, d.at - s.start, d.point)
  }
  return {
    join,
    leave,
    action,
    scores,
    view: () => ({ ...s, players: s.players.map((m) => ({ ...m })), solos: s.solos.map((t) => ({ ...t })) }),
    tick: () => advance(ctx.now()),
    dispose() {
      closed = true
      band.clear()
    },
  }
}
