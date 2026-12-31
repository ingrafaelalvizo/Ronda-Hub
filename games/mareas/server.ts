import type { GameContext } from '../../packages/game-sdk'
import { clamp, match, rng } from '../common/net'
import {
  ball,
  floor,
  holes,
  idle,
  inside,
  inZone,
  limit,
  onDeck,
  radius,
  shoot,
  size,
  step,
  stepAll,
} from './green'
import type { Ball } from './green'
import { emotes, kinds, pearls, route, wear, type Look, type Power } from './gear'

export type Who = { id: string; look: Look; item: Power | ''; pearl: boolean; mask: number; card: number[] }
export type Crate = { x: number; z: number; back: number }
export type Clip = {
  id: string
  hole: number
  f: number
  angle: number
  power: number
  x: number
  z: number
  shots: number
}
export type Award = { title: string; id: string; note: string }
export type View = {
  hole: number // position in the round
  at: number // index in the hole list
  f: number // frames since the hole began
  until: number
  phase: 'play' | 'card' | 'replay' | 'awards'
  end: number // frame when the phase ends
  balls: Ball[]
  who: Who[]
  crates: Crate[]
  clip: Clip | null
  awards: Award[]
  ready: string[]
}
type Stats = { aces: number; splashes: number; banks: number; far: number; pearls: number; items: number }
type Member = Who & { stats: Stats; shot?: Clip; emote: number }
const FPS = 60,
  holeTime = 110 * FPS
export default (ctx: GameContext) =>
  match(ctx, (r) => {
    const list = route(r.options.course, r.options.holes),
      party = r.options.party === 'on',
      touch = r.options.bump !== 'off'
    let hole = 0,
      f = 0,
      until = holeTime,
      phase: View['phase'] = 'play',
      end = 0,
      best = 0,
      clip: Clip | null = null,
      crates: Crate[] = [],
      awards: Award[] = [],
      dirty = false,
      saved = -9,
      over = 0 // frames since everybody finished
    const balls: Ball[] = [],
      who = new Map<string, Member>(),
      gone = new Map<string, { member: Member; ball: Ball; hole: number }>(),
      ready = new Set<string>()
    const old = ctx.load(),
      known = old?.version === 1 && old.players && typeof old.players === 'object',
      players: Record<string, { p: number; look: Look }> = {}
    const legacy = known ? old.legacy : old
    if (known)
      for (const [id, v] of Object.entries(
        old.players as Record<string, { p?: unknown; look?: unknown }>,
      ).slice(0, 300)) {
        const p = Number.isInteger(v?.p) ? (v.p as number) & 0x7ffffff : 0
        players[id] = { p, look: wear(Array.isArray(v?.look) ? v.look : [], p) }
      }
    const save = () => {
      dirty = false
      saved = r.time
      ctx.save({ version: 1, players, ...(legacy === undefined || legacy === null ? {} : { legacy }) })
    }
    const at = () => list[hole]
    const find = (id: string) => balls.find((b) => b.id === id)
    const scatter = () => {
      crates = []
      if (!party) return
      const h = holes[at()],
        roll = rng(at() * 53 + 11)
      for (let n = 0; n < 400 && crates.length < 4; n++) {
        const x = roll() * 14 - 6,
          z = -4 - roll() * 20
        if (Math.hypot(x - h.x, z - h.z) < 2 || crates.some((c) => Math.hypot(c.x - x, c.z - z) < 3.4))
          continue
        if (![-0.5, 0, 0.5].every((d) => inside(h, x + d, z) && inside(h, x, z + d))) continue
        if (h.zones.some((q) => (q.k === 'void' || q.k === 'jet') && inZone(q, x, z)) || !floor(h, x, z, 0))
          continue
        if (h.blocks.some((b) => Math.hypot(b[0] - x, b[1] - z) < 1.2)) continue
        crates.push({ x, z, back: 0 })
      }
    }
    scatter()
    const scores = () =>
      balls.map((b) => ({
        id: b.id,
        points: Math.max(0, 1000 - 10 * b.points),
        detail: b.points + ' strokes · Par ' + list.slice(0, hole + 1).reduce((v, h) => v + holes[h].par, 0),
      }))
    const crown = () => {
      const all = [...who.values()].filter((m) => find(m.id)),
        out: Award[] = []
      const give = (title: string, of: (m: Member) => number, note: (n: number) => string, least = 1) => {
        const top = [...all].sort((a, b) => of(b) - of(a))[0]
        if (top && of(top) >= least) out.push({ title, id: top.id, note: note(of(top)) })
      }
      const n = (v: number, one: string, many = one + 's') => v + ' ' + (v === 1 ? one : many)
      give(
        'Sharpshooter',
        (m) => m.stats.aces,
        (v) => n(v, 'hole in one', 'holes in one'),
      )
      give(
        'Long distance',
        (m) => Math.round(m.stats.far),
        (v) => 'Sank it from ' + v + ' m',
        4,
      )
      give(
        'Pearl diver',
        (m) => m.stats.pearls,
        (v) => n(v, 'pearl') + ' found',
      )
      give(
        'Best swimmer',
        (m) => m.stats.splashes,
        (v) => n(v, 'splash', 'splashes'),
      )
      give(
        'Pinball wizard',
        (m) => m.stats.banks,
        (v) => n(v, 'wall') + ' hit',
        4,
      )
      give(
        'Trickster',
        (m) => m.stats.items,
        (v) => n(v, 'power-up') + ' used',
      )
      return out.slice(0, 5)
    }
    const next = () => {
      ready.clear()
      if (phase === 'card' && hole + 1 < list.length) {
        hole++
        f = 0
        until = holeTime
        phase = 'play'
        over = 0
        for (const b of balls) Object.assign(b, ball(b.id, b.points))
        for (const m of who.values()) {
          m.item = ''
          m.pearl = false
          m.shot = undefined
        }
        scatter()
      } else if (phase === 'card' && clip) {
        phase = 'replay'
        f = clip.f - 50
        end = clip.f + 9 * FPS
      } else if (phase !== 'awards') {
        phase = 'awards'
        awards = crown()
        end = f + 14 * FPS
      } else {
        if (dirty) save()
        r.end(scores())
      }
    }
    const use = (m: Member, b: Ball) => {
      const kind = m.item
      if (!kind || b.sunk || b.water) return
      if (kind === 'brake') {
        if (b.still || b.track >= 0 || !floor(holes[at()], b.x, b.z, f / FPS, b.y)) return
        if (b.y > holes[at()].height(b.x, b.z) + size(b) + 0.3) return
        b.vx = b.vz = b.vy = b.wx = b.wy = b.wz = 0
      } else if (kind === 'magnet') b.mag = true
      else if (kind === 'giant') {
        if (b.track >= 0) return
        b.y += 0.3 - size(b)
        b.big = true
      } else if (kind === 'swap') {
        const h = holes[at()],
          rival = balls
            .filter((q) => q !== b && q.still && idle(q) && q.shots)
            .sort((p, q) => Math.hypot(p.x - h.x, p.z - h.z) - Math.hypot(q.x - h.x, q.z - h.z))[0]
        if (!rival || !idle(b) || !b.shots) return
        for (const k of ['x', 'y', 'z'] as const) [b[k], rival[k]] = [rival[k], b[k]]
      } else {
        let hit = 0
        for (const q of balls) {
          const dx = q.x - b.x,
            dz = q.z - b.z,
            d = Math.hypot(dx, dz)
          if (q === b || q.sunk || q.water || q.track >= 0 || !q.shots || d > 7 || d < 0.01) continue
          const v = 7.5 - d * 0.5
          q.vx += (dx / d) * v
          q.vz += (dz / d) * v
          q.still = false
          q.roll = 0
          hit++
        }
        if (!hit) return
      }
      m.item = ''
      m.stats.items++
      if (m.shot) m.shot = undefined
      ctx.emit({ type: 'power', id: b.id, kind, x: b.x, z: b.z })
    }
    const settle = (b: Ball, m: Member) => {
      if (b.shots === 1) m.stats.aces++
      const c = m.shot
      if (!c) return
      const h = holes[at()],
        d = Math.hypot(c.x - h.x, c.z - h.z),
        value = d + (b.shots === 1 ? 100 : 0)
      m.stats.far = Math.max(m.stats.far, d)
      if (value <= best) return
      // Contact with other balls changes a path, so only shots that repeat exactly become the replay
      const sim = ball('clip')
      sim.x = c.x
      sim.z = c.z
      sim.y = h.height(c.x, c.z) + radius
      shoot(sim, c.angle, c.power)
      for (let n = 1; n < 640 && !sim.sunk && !idle(sim); n++) step(sim, at(), (c.f + n) / FPS, 1 / FPS)
      if (!sim.sunk) return
      best = value
      clip = c
    }
    return {
      join(p) {
        const back = gone.get(p.id)
        gone.delete(p.id)
        const mine = players[p.id] ?? { p: 0, look: [balls.length % 3, 1, 0] as Look }
        const m: Member = back?.member ?? {
          id: p.id,
          look: mine.look,
          item: '',
          pearl: false,
          mask: mine.p,
          card: [],
          stats: { aces: 0, splashes: 0, banks: 0, far: 0, pearls: 0, items: 0 },
          emote: -9,
        }
        // Holes that ended without this player count as 10
        const missed = (phase === 'play' ? hole : hole + 1) - m.card.length
        for (let n = 0; n < missed; n++) m.card.push(limit + 1)
        who.set(p.id, m)
        if (back && missed <= 0 && back.hole === hole) balls.push(back.ball)
        else
          balls.push(
            ball(
              p.id,
              m.card.reduce((v, n) => v + n, 0),
            ),
          )
      },
      leave(id) {
        const n = balls.findIndex((b) => b.id === id),
          member = who.get(id)
        if (n >= 0 && member && gone.size < 40) gone.set(id, { member, ball: balls[n], hole })
        if (n >= 0) balls.splice(n, 1)
        who.delete(id)
        ready.delete(id)
      },
      action(id, a) {
        const b = find(id),
          m = who.get(id)
        if (!b || !m) return
        if (a.type === 'skip' && phase !== 'play') {
          ready.add(id)
          if (ready.size >= balls.length) next()
        } else if (a.type === 'emote') {
          if (r.time - m.emote < 0.7) return
          m.emote = r.time
          ctx.emit({ type: 'emote', id, n: clamp(Math.floor(a.n), 0, emotes.length - 1) })
        } else if (a.type === 'look') {
          m.look = wear([a.x, a.z, a.n], m.mask)
          players[id] = { p: m.mask, look: m.look }
          dirty = true
        } else if (a.type === 'power' && phase === 'play') use(m, b)
        else if (a.type === 'shoot' && phase === 'play' && f <= until) {
          // The browser already plays the shot from its own frame. Catch up so both follow the same path.
          const from = clamp(Math.round(a.n), Math.max(0, f - 24), f),
            i = at(),
            riding = onDeck(b, i, f / FPS)
          if (!shoot(b, a.x, a.z, riding)) return
          m.shot =
            b.mag || b.big
              ? undefined
              : { id, hole: i, f: from, angle: a.x, power: a.z, x: b.x, z: b.z, shots: b.shots }
          for (let n = from + 1; n <= f; n++) step(b, i, n / FPS, 1 / FPS)
        }
      },
      step(dt) {
        if (dirty && r.time - saved > 2) save()
        if (!balls.length) return
        f++
        if (phase !== 'play') {
          if (f > end) next()
          return
        }
        const i = at(),
          h = holes[i],
          before = balls.map((b) => b.sunk)
        stepAll(balls, i, f / FPS, dt, touch || party, (e) => {
          const s = who.get(e.b.id)?.stats
          if (!s) return
          if (e.k === 'splash') s.splashes++
          else if (e.k === 'rail' || e.k === 'kick' || e.k === 'stone') s.banks++
        })
        balls.forEach((b, n) => {
          const m = who.get(b.id)!
          if (b.sunk && !before[n]) settle(b, m)
          if (b.water || b.still) return
          if (!m.pearl && Math.hypot(b.x - h.pearl.x, b.z - h.pearl.z) < size(b) + 0.3) {
            m.pearl = true
            m.stats.pearls++
            const fresh = !(m.mask & (1 << i)),
              had = pearls(m.mask)
            m.mask |= 1 << i
            players[b.id] = { p: m.mask, look: m.look }
            dirty ||= fresh
            ctx.emit({ type: 'pearl', id: b.id, fresh, total: had + (fresh ? 1 : 0) })
          }
          if (m.item) return
          for (const c of crates)
            if (c.back <= f && Math.hypot(b.x - c.x, b.z - c.z) < size(b) + 0.42) {
              c.back = f + 10 * FPS
              m.item = kinds[Math.floor(Math.random() * (balls.length > 1 ? kinds.length : 3))]
              ctx.emit({ type: 'crate', id: b.id, kind: m.item, x: c.x, z: c.z })
              break
            }
        })
        // Nobody waits long for the last player
        if (balls.length > 1 && balls.filter((b) => b.sunk).length * 2 >= balls.length)
          until = Math.min(until, f + 45 * FPS)
        over = balls.every((b) => b.sunk || (idle(b) && b.shots >= limit)) ? over + 1 : 0
        if (over > 2.6 * FPS || f > until) {
          for (const b of balls) {
            if (!b.sunk) b.points += limit + 1 - b.shots
            who.get(b.id)!.card.push(b.sunk ? b.shots : limit + 1)
          }
          phase = 'card'
          end = f + 8 * FPS
        }
      },
      view: (): View => ({
        hole,
        at: phase === 'replay' && clip ? clip.hole : at(),
        f,
        until,
        phase,
        end,
        balls,
        who: [...who.values()].map(({ id, look, item, pearl, mask, card }) => ({
          id,
          look,
          item,
          pearl,
          mask,
          card,
        })),
        crates,
        clip: phase === 'replay' ? clip : null,
        awards,
        ready: [...ready],
      }),
      scores,
    }
  })
