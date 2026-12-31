import type { GameContext, GameServer, Player } from '../../packages/game-sdk'
import { Bot, skills } from './bots'
import { Game } from './game'

const botNames = ['Pixel', 'Waffles', 'Noodle', 'Biscuit']
export default function start(ctx: GameContext): GameServer {
  let seed = 7
  for (const c of ctx.matchId) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) | 0
  const people = new Map<number, string>() // side → player id
  const id = (side: number) => people.get(side)
  const g = new Game(seed, (fx, side) => {
    if (side === undefined) return ctx.emit(fx)
    const to = id(side)
    if (to) ctx.emit(fx, to)
  })
  g.owner = ctx.ownerId
  const skill = skills[String(ctx.options.bots)] ?? skills.normal,
    fillBots = ctx.options.chairs !== '0',
    want = Math.min(4, Math.max(2, Number(ctx.options.chairs) || 3)),
    bots = new Map<number, Bot>()
  let open = true,
    frame = 0,
    filled = false
  const automate = (i: number) => bots.set(i, new Bot(g, i, skill, seed + i * 977))
  const seatOf = (who: string) => [...people].find(([, p]) => p === who)?.[0] ?? -1
  function fill() {
    filled = true
    while (fillBots && g.sides.length < want) {
      const i = g.sides.length,
        used = new Set(g.sides.map((s) => s.avatar))
      const avatar = [2, 5, 3, 6, 4, 7, 1, 0].find((a) => !used.has(a))!
      automate(g.add('bot' + i, botNames[i], avatar, true))
    }
  }
  function join(p: Player) {
    if (seatOf(p.id) >= 0) return
    // Back to the old seat, then a bot's seat, then a new network.
    let i = g.sides.findIndex((s) => s.id === p.id)
    if (i < 0 && filled) i = g.sides.findIndex((s) => s.bot || s.vacant)
    if (i < 0) {
      if (g.sides.length >= 4) return
      i = g.add(p.id, p.name, p.avatar, false)
    } else {
      Object.assign(g.sides[i], { id: p.id, name: p.name, avatar: p.avatar, bot: false, vacant: false })
      if (g.phase === 'setup') g.sides[i].ready = false
    }
    bots.delete(i)
    people.set(i, p.id)
  }
  const scores = () =>
    [...people].map(([i, pid]) => {
      const s = g.sides[i],
        won = g.phase === 'results' && g.winner === i
      return {
        id: pid,
        points: s.files,
        detail: `${won ? 'Winner · ' : ''}${s.files} files · ${s.stolen} stolen · ${s.kicks} thieves kicked`,
      }
    })
  function finish() {
    if (!open) return
    open = false
    ctx.finish(scores())
  }
  return {
    join(p) {
      join(p)
      ctx.changed()
    },
    leave(who) {
      const i = seatOf(who)
      if (i < 0) return
      people.delete(i)
      if (g.phase === 'results') return
      const seat = g.sides[i]
      Object.assign(seat, { bot: fillBots, ready: true, kick: null })
      if (fillBots) automate(i)
      else {
        // Preserve file locations and the seat index for reconnects. Never run this network as a bot.
        Object.assign(seat, { vacant: true, name: 'Open seat', steal: null, crack: null, at: null })
      }
      ctx.changed()
    },
    action(who, data) {
      if (!open) return
      const i = seatOf(who)
      if ((data as { type?: unknown } | null)?.type === 'finish') {
        if (g.phase === 'results' && who === ctx.ownerId && g.end - g.t < 17_000) finish()
        return
      }
      g.act(i, data)
      ctx.changed()
    },
    tick(dt) {
      if (!open) return
      if (!filled) fill()
      const before = g.phase
      g.tick(dt * 1000)
      for (const b of bots.values()) b.tick()
      if (g.phase === 'results' && g.t >= g.end) return finish()
      if (before !== g.phase || ++frame % 6 === 0) ctx.changed()
    },
    view: (who) => g.view(seatOf(who)),
    scores,
    dispose() {
      open = false
    },
  }
}
