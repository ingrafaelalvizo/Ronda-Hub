import type { GameContext, GameServer } from '../../packages/game-sdk'
import { Book } from './book'
import { type Action, Campaign, Free } from './campaign'
import type { Edit } from './layout'
import { Shop, type Task, type Worker } from './shop'
import { Duel, Rush } from './trucks'
import { workshop } from './bench/choices'
import { workroom } from './bench/server'

const everyone = -1
export default function pulso(ctx: GameContext): GameServer {
  if (workshop(ctx.options.mode)) return workroom(ctx)
  const book = new Book(ctx),
    kind = ctx.options.mode
  // Building is limited to unlocked parts, and to one's own half in versus.
  const shop: Shop = new Shop(ctx, (w: Worker) => ({
    allow: mode.allow,
    can:
      mode instanceof Duel
        ? (c) => mode instanceof Duel && c % mode.level.w !== 19 && mode.team(c) === w.team
        : () => true,
  }))
  const mode =
    kind === 'rush'
      ? new Rush(shop, book)
      : kind === 'vs'
        ? new Duel(shop, book)
        : kind === 'sandbox'
          ? new Free(shop, book)
          : new Campaign(shop, book, Number(ctx.options.mission) || 0)
  shop.onEdit = () => {
    if (mode instanceof Campaign || mode instanceof Free) mode.edited()
  }
  shop.onBell = () => {
    if (mode instanceof Rush) mode.ring()
  }
  let closed = false,
    frame = 0
  mode.begin()
  const finite = (v: unknown, lo: number, hi: number, or = 0) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or
  const cell = (v: unknown) =>
    Number.isInteger(v) && (v as number) >= 0 && (v as number) < shop.plan.cells.length ? (v as number) : -1
  function hands(w: Worker, a: Action) {
    const c = cell(a.c)
    let task: Task | undefined
    if (a.what === 'bell') task = { t: 'bell' }
    else if (c < 0) return
    else if (a.what === 'grab' && Number.isInteger(a.id)) task = { t: 'grab', id: a.id as number, c }
    else if (a.what === 'put')
      task = { t: 'put', c, ...(typeof a.to === 'string' ? { to: a.to.slice(0, 64) } : {}) }
    else if (a.what === 'use') task = { t: 'use', c }
    else if (a.what === 'walk') task = { t: 'walk', c }
    if (task) shop.order(w, task)
  }
  return {
    join(p) {
      if (closed) return
      const w = shop.join(p, mode instanceof Duel ? mode.seat() : everyone)
      shop.station(w)
      shop.sync(p.id)
      ctx.changed()
    },
    leave(id) {
      if (closed) return
      shop.leave(id)
      if (mode instanceof Duel) mode.gone()
      ctx.changed()
    },
    action(id, data) {
      const w = shop.workers.get(id)
      if (closed || !w || !data || typeof data !== 'object' || Array.isArray(data)) return
      const a = data as Action
      if (typeof a.type !== 'string') return
      switch (a.type) {
        case 'cursor':
          w.cx = finite(a.x, -9, 60, w.cx)
          w.cy = finite(a.y, -9, 40, w.cy)
          w.tool = Math.round(finite(a.tool, -9, 40, -1))
          return
        case 'edit': {
          const e = a.e
          if (!e || typeof e !== 'object' || Array.isArray(e)) return
          shop.apply(w, e as Edit, Math.floor(finite(a.g, 0, 1e9)), Math.floor(finite(a.n, 0, 1e9)))
          return
        }
        case 'undo':
        case 'redo':
          shop.travel(w, a.type === 'undo')
          return
        case 'hands':
          hands(w, a)
          return
        case 'emote':
          if (Number.isInteger(a.n) && (a.n as number) >= 0 && (a.n as number) < 6)
            shop.fx('emote', 0, a.n as number, id)
          return
        case 'sync':
          shop.sync(id)
          return
        default:
          mode.act(w, a)
      }
    },
    tick(dt) {
      if (closed) return
      mode.tick(dt)
      if (closed) return
      shop.tick(dt, () => mode.beat())
      book.tick(dt)
      if (++frame % 4 === 0) shop.crew()
    },
    view: () => ({ mode: kind, ...shop.view(), ...mode.view() }),
    scores: () => mode.scores(),
    dispose() {
      if (closed) return
      closed = true
      mode.close()
    },
  }
}
