import type { GameContext, GameServer, Player } from '../../../packages/game-sdk'
import { read } from '../book'
import { available } from './choices'
import { coordinate, parse, plan } from './design'
import { Station } from './station'
import { Trial, goal } from './field/trial'
import { slots, type BenchAction, type BenchView } from './types'

type Seat = {
  p: Player
  online: boolean
  station: Station
  viewing: string
  vote?: string
  ready: boolean
  edits: number
  built: number
  at: number
  rate: number
  trial?: Trial
  records: Map<string, number>
  lastLaunch?: number
}
export function workroom(ctx: GameContext): GameServer {
  const o = ctx.options,
    versus = o.mode === 'showcase',
    world = o.world === 'sci' ? 'sci' : 'real'
  const create = () => {
    const s = new Station(plan(available(o.project, world) ? o.project : 'alarm', String(o.seed)), world)
    s.running = o.seed === 'demo'
    return s
  }
  const shared = create()
  const doc = read(ctx.load())
  const library = Array.from({ length: slots }, (_, i) => parse(doc.inventions?.[i], 'sci'))
  const seats = new Map<string, Seat>()
  const active = () => [...seats.values()].filter((s) => s.online)
  const owner = () => (seats.get(ctx.ownerId)?.online ? ctx.ownerId : (active()[0]?.p.id ?? ''))
  let phase: BenchView['phase'] = 'build',
    ticks = 0,
    closed = false
  const duration = Number(o.timer)
  let until = duration > 0 && duration <= 1800 ? ctx.now() + duration * 1000 : 0
  const tell = (id: string, text: string) => {
    if (text) ctx.emit({ type: 'note', text }, id)
  }
  function join(p: Player) {
    if (closed) return
    const known = seats.get(p.id)
    if (known) {
      known.p = p
      known.online = true
    } else {
      if (seats.size >= 4) {
        const away = [...seats.values()].find((s) => !s.online)
        if (!away) return
        seats.delete(away.p.id)
        for (const seat of seats.values()) if (seat.vote === away.p.id) seat.vote = undefined
      }
      const late = phase !== 'build'
      seats.set(p.id, {
        p,
        online: true,
        station: versus ? create() : shared,
        viewing: late ? (active()[0]?.p.id ?? p.id) : p.id,
        ready: late,
        edits: 0,
        built: 0,
        at: 0,
        rate: 0,
        records: new Map(),
      })
    }
    // A returning maker can complete an already-ready group.
    check()
    ctx.changed()
  }
  const total = (id: string) => [...seats.values()].filter((s) => s.vote === id).length
  const scores = () =>
    [...seats.values()].map((s) => ({
      id: s.p.id,
      points: versus ? total(s.p.id) : s.built,
      detail: versus
        ? s.station.plan.name + ' · ' + total(s.p.id) + (total(s.p.id) === 1 ? ' vote' : ' votes')
        : s.edits + ' edits · ' + s.station.plan.board.wires.length + ' cables',
    }))
  function reveal() {
    until = 0
    phase = versus ? 'exhibit' : 'review'
    for (const s of seats.values()) {
      s.trial = undefined
      s.station.running = true
      s.viewing = versus ? (active().find((a) => a !== s)?.p.id ?? s.p.id) : s.p.id
    }
    ctx.changed()
  }
  function check() {
    if (!versus || !active().length) return
    if (phase === 'build' && active().length >= 2 && active().every((s) => s.ready)) reveal()
    if (phase === 'exhibit' && active().every((s) => s.vote)) phase = 'results'
  }
  function action(id: string, raw: unknown) {
    const s = seats.get(id)
    if (closed || !s?.online || !raw || typeof raw !== 'object' || Array.isArray(raw)) return
    const a = raw as BenchAction & { epoch?: number }
    const now = ctx.now()
    if (now - s.at >= 1000) {
      s.at = now
      s.rate = 0
    }
    if (++s.rate > 90) return
    if (phase === 'build' && until && now >= until) reveal()
    const t = s.station,
      host = id === owner()
    if (a.type === 'cursor') {
      if (!versus && phase === 'build' && coordinate(a.x) && coordinate(a.y))
        ctx.emit({ type: 'hand', id, x: a.x, y: a.y })
      return
    }
    if (a.type === 'finish' && host && (!versus || phase === 'results')) {
      closed = true
      ctx.finish(scores())
      return
    }
    if (phase === 'review') {
      if (a.type === 'continue' && host) {
        phase = 'build'
        ctx.changed()
      }
      return
    }
    if (phase !== 'build') {
      if (a.type === 'look' && seats.has(a.player)) s.viewing = a.player
      else if (phase === 'exhibit' && a.type === 'vote' && seats.has(a.player)) {
        s.vote = a.player
        check()
      } else if (phase === 'exhibit' && host && a.type === 'results' && active().some((p) => p.vote))
        phase = 'results'
      else return
      ctx.changed()
      return
    }
    if (s.trial) {
      if (a.type === 'pedals') {
        s.trial.input(a.mask)
        return
      }
      if (a.type === 'garage') s.trial = undefined
      else if (a.type === 'retry') s.trial = new Trial(s.trial.initial)
      else if (a.type === 'freeze') s.trial.pause()
      else return
      ctx.changed()
      return
    }
    if (a.epoch !== undefined && a.epoch !== t.epoch) return tell(id, 'The bench changed. Try again.')
    if (a.type === 'reveal' && host && (!versus || active().length >= 2)) {
      reveal()
      return
    }
    if (a.type === 'ready' && versus) {
      if (!s.ready && !t.plan.board.parts.length)
        return tell(id, 'Place a part before showing your invention.')
      s.ready = !s.ready
      check()
      ctx.changed()
      return
    }
    if (s.ready) return
    let issue: string | undefined
    switch (a.type) {
      case 'drive': {
        if (s.lastLaunch !== undefined && now - s.lastLaunch < 400) return
        s.lastLaunch = now
        const test = Trial.launch(t.plan.board, a.id)
        if (typeof test === 'string') return tell(id, test)
        s.trial = test
        break
      }
      case 'run':
        t.running = !t.running
        break
      case 'reset':
        t.running = false
        t.reset()
        break
      case 'step':
        t.running = false
        t.step()
        break
      case 'undo':
      case 'redo': {
        const stack = a.type === 'undo' ? t.undo : t.redo
        const by = stack.at(-1)?.by
        if (!by) return
        if (by !== id && !host && seats.get(by)?.online)
          return tell(id, 'Another maker edited last. Ask them to undo.')
        t.travel(id, a.type === 'undo')
        break
      }
      case 'project':
        if (!available(a.key, world) || !['kit', 'demo', 'blank'].includes(a.seed)) return
        t.load(id, plan(a.key, a.seed))
        t.running = a.seed === 'demo'
        break
      case 'import': {
        const data = parse(a.data, world)
        if (!data) return tell(id, 'This design is invalid or needs a sci-fi bench.')
        issue = t.load(id, data, a.append === true)
        break
      }
      case 'save':
      case 'open':
      case 'insert': {
        if (id !== ctx.ownerId || !Number.isInteger(a.slot) || a.slot < 0 || a.slot >= slots) return
        if (a.type === 'save') {
          library[a.slot] = structuredClone(t.plan)
          doc.inventions = library
          ctx.save(doc)
          tell(id, 'Saved to slot ' + (a.slot + 1))
        } else {
          const data = parse(library[a.slot], world)
          if (!data) return tell(id, 'Choose a saved design that works in this world.')
          issue = t.load(id, data, a.type === 'insert')
        }
        break
      }
      default: {
        issue = t.edit(id, a)
        if (issue === undefined) {
          s.edits++
          if (a.type === 'place' || a.type === 'wire' || a.type === 'copy') s.built++
        }
      }
    }
    if (issue !== undefined) return tell(id, issue)
    ctx.changed()
  }
  function view(id: string): BenchView {
    const s = seats.get(id)
    const shown = versus && phase !== 'build' ? (seats.get(s?.viewing ?? '') ?? s) : s
    const t = shown?.station ?? shared
    const trial = s?.trial
    return {
      workshop: true,
      field: trial
        ? {
            rig: trial.rig,
            state: { ...trial.state },
            goal: goal(trial.rig, trial.state),
            best: s?.records.get(trial.rig.kind),
            peers: versus
              ? []
              : [...seats.values()].flatMap((seat, tint) => {
                  if (seat === s || seat.trial?.rig.kind !== trial.rig.kind) return []
                  const { x, y, z, yaw } = seat.trial.state
                  return [{ tint, x, y, z, yaw }]
                }),
          }
        : undefined,
      phase,
      world,
      versus,
      owner: owner(),
      viewing: shown?.p.id ?? '',
      until,
      ...t.plan,
      epoch: t.epoch,
      undo: !!t.undo.length,
      redo: !!t.redo.length,
      running: t.running,
      readings: t.readings,
      hint: t.hint,
      passed: t.passed,
      elapsed: Math.floor(t.elapsed * 10) / 10,
      slots: id === ctx.ownerId ? library.map((v) => v?.name ?? null) : [],
      edits: s?.edits ?? 0,
      built: s?.built ?? 0,
      votesFor: s?.vote,
      makers: [...seats.values()].map((m, i) => ({
        id: m.p.id,
        name: m.p.name,
        tint: i,
        ready: m.ready,
        voted: !!m.vote,
        total: phase === 'results' ? total(m.p.id) : 0,
        title: versus && phase === 'build' && m !== s ? 'Private bench' : m.station.plan.name,
        online: m.online,
      })),
    }
  }
  return {
    join,
    action,
    view,
    scores,
    leave(id) {
      const s = seats.get(id)
      if (!s) return
      s.online = false
      s.trial = undefined
      check()
      ctx.changed()
    },
    tick() {
      if (closed) return
      if (phase === 'build' && until && ctx.now() >= until) reveal()
      ticks++
      for (const seat of seats.values()) {
        const test = seat.trial
        if (!test?.step()) continue
        if (test.state.result === 'pass') {
          const k = test.rig.kind
          seat.records.set(k, Math.min(test.state.t, seat.records.get(k) ?? Infinity))
          ctx.emit(
            { type: 'note', text: seat.p.name + ' · ' + k + ' · ' + test.state.t.toFixed(2) + ' s' },
            versus ? seat.p.id : undefined,
          )
        }
        if (ticks % 3 === 0 || test.state.result) ctx.changed()
      }
      if (ticks % 2) return
      const benches = versus ? active().map((s) => s.station) : [shared]
      let largest = 0,
        moving = false
      for (const t of benches)
        if (t.running) {
          t.step()
          moving = true
          largest = Math.max(largest, t.plan.board.parts.length)
        }
      if (moving && ticks % (largest > 100 ? 20 : largest > 40 ? 12 : 6) === 0) ctx.changed()
      else if (until && ticks % 30 === 0) ctx.changed()
    },
    dispose() {
      closed = true
      seats.clear()
    },
  }
}
