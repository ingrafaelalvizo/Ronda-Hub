import { z } from 'zod'
import {
  FRAME,
  GUNS,
  K,
  arenaName,
  pilotId,
  pilots,
  add,
  boxRay,
  course,
  through,
  direction,
  dot,
  unit,
  eye,
  len,
  mapData,
  move,
  spawnPose,
  sub,
  surface,
  v,
} from './shared'
import type { Pose, Actor, Input, Shot, MapData, Mode, Vec, Snapshot, Replay } from './shared'
import type { GameContext, GameServer, Player } from '../../packages/game-sdk'
import { pilotInput } from './pilots'

const inputSchema = z
  .object({
    seq: z.number().int().min(1).max(1e7),
    life: z.number().int().nonnegative(),
    keys: z.number().int().min(0).max(1048575),
    time: z.number().finite(),
    yaw: z.number().min(-1e5).max(1e5),
    pitch: z.number().min(-1.56).max(1.56),
  })
  .strict()
type Sample = { p: Vec; sliding: boolean; life: number }
type History = { at: number; poses: Map<string, Sample> }
function makeActor(id: string, team: number, p: Vec, bot = false): Actor {
  return {
    ...spawnPose(p),
    id,
    team,
    seq: 0,
    life: 1,
    gun: 0,
    hp: 100,
    ammo: 5,
    streak: 0,
    chain: 0,
    lastKill: 0,
    kills: 0,
    deaths: 0,
    style: 0,
    peak: 0,
    headshots: 0,
    flights: 0,
    skin: 0,
    readyAt: 0,
    reloadAt: 0,
    respawnAt: 0,
    needsBolt: false,
    bot,
  }
}
export function medals(a: Pose, distance: number, head: boolean) {
  const list = [
    head ? 'Headshot' : '',
    distance > 30 ? 'Long range' : '',
    a.airtime > 0.35 ? 'Airborne' : '',
    a.wall < 1.2 ? 'Bounce' : '',
    a.spin > Math.PI * 1.9 ? '360 spin' : '',
    a.release < 1.4 ? 'Catapult' : '',
    a.anchor && a.anchor2 ? 'Dual cable' : a.anchor || a.anchor2 ? 'Swing' : '',
    a.boosting ? 'Boost' : '',
    a.run ? 'Wall run' : '',
    a.sliding ? 'Slide' : '',
    a.pad < 1.25 ? 'Springboard' : '',
    a.dash < 0.65 ? 'Air dash' : '',
    a.roll < 1 ? 'Roll' : '',
    a.wrap < 1.2 ? 'Wrap' : '',
  ].filter(Boolean)
  return { trick: list.join(' · ') || 'Accuracy', style: 100 + list.length * 50 }
}
export class Match implements GameServer {
  readonly actors = new Map<string, Actor>()
  readonly inputs = new Map<string, Input[]>()
  readonly map: MapData
  readonly mode: Mode
  private history: History[] = []
  private events: Shot[] = []
  private replay?: Replay
  private final?: Replay
  readonly warmup: number
  private held = new Map<string, { keys: number; at: number }>()
  private accumulator = 0
  private counter = 0
  private step = 0
  private next = 0
  private done = false
  readonly end: number
  constructor(private ctx: GameContext) {
    const { arena, mode, duration } = ctx.options
    this.map = mapData(arenaName(arena))
    this.mode = mode === 'teams' || mode === 'practice' ? mode : 'ffa'
    this.end = ctx.now() + 60000 * (duration === 2 || duration === 5 ? duration : 3)
    this.warmup = ctx.now() + (this.mode === 'ffa' ? 10000 : 0)
    if (this.mode === 'practice') this.targets()
  }
  private targets() {
    this.map.rails.forEach((p, i) => {
      const id = 'kite-' + i
      this.actors.set(id, { ...makeActor(id, 2, p, true), skin: i })
    })
  }
  private fill(count: number) {
    for (let i = 0; i < pilots.length; i++) {
      const id = pilotId(i)
      if (i >= count) this.actors.delete(id)
      else if (!this.actors.has(id)) {
        const bot = makeActor(id, 0, this.spawn(), true)
        bot.skin = i + 4
        bot.readyAt = this.ctx.now() + 1350
        this.actors.set(id, bot)
      }
    }
  }
  private bounty() {
    if (this.mode !== 'ffa') return
    let leader
    for (const a of this.actors.values()) {
      if (a.hp && a.style > 0 && (!leader || a.style > leader.style)) leader = a
    }
    return leader?.id
  }
  private spawn(first = false) {
    if (first) return this.map.spawn[0]
    // Keep small matches within a swing of the action. A fight moving to
    // the viaduct draws reinforcements to the nearby stations.
    const live = [...this.actors.values()].filter((x) => x.hp > 0 && !x.id.startsWith('kite-'))
    const outside = live.filter((x) => !x.bot && Math.max(Math.abs(x.p.x), Math.abs(x.p.z)) > 46)
    const candidates = this.map.spawn.filter(
      (p) =>
        (live.length >= 4 && Math.max(Math.abs(p.x), Math.abs(p.z)) < 85) ||
        (Math.abs(p.x) <= 46 && Math.abs(p.z) <= 46) ||
        outside.some((x) => len(sub(x.p, p)) < 64),
    )
    const value = (p: Vec) =>
      Math.min(100, ...live.map((x) => len(sub(p, x.p)))) -
      (outside.length ? Math.min(42, ...outside.map((x) => len(sub(p, x.p)))) * 0.44 : 0) -
      (live.some((x) => len(sub(x.p, p)) < 4) ? 200 : 0)
    return candidates.sort((a, b) => value(b) - value(a))[0]
  }
  join = (p: Player) => {
    if (this.done || this.actors.has(p.id) || this.inputs.size >= (this.mode === 'practice' ? 1 : 8)) return
    const team =
      this.mode === 'teams'
        ? [...this.actors.values()].reduce((n, x) => n + (x.team === 1 ? 1 : -1), 0) > 0
          ? 2
          : 1
        : 0
    this.actors.set(p.id, { ...makeActor(p.id, team, this.spawn(!this.next++)), skin: p.avatar % 8 })
    this.inputs.set(p.id, [])
    if (this.mode === 'ffa' && this.ctx.now() >= this.warmup) this.fill(4 - this.inputs.size)
  }
  leave = (id: string) => {
    this.actors.delete(id)
    this.inputs.delete(id)
    this.held.delete(id)
    if (this.mode === 'practice') {
      this.fill(0)
      this.targets()
    }
  }
  action = (id: string, data: unknown) => {
    const a = this.actors.get(id),
      queue = this.inputs.get(id)
    if (this.done || !a || !queue || queue.length >= 12 || a.hp <= 0) return
    const checked = inputSchema.safeParse(data)
    if (!checked.success) return
    const input = checked.data
    const activity = input.keys & (K.race | K.free | K.drill | K.duel)
    if (activity & (activity - 1)) return
    if (
      input.life !== a.life ||
      input.seq <= (queue.at(-1)?.seq ?? a.seq) ||
      Math.abs(input.time - this.ctx.now()) > 1500
    )
      return
    queue.push(input)
  }
  private log(who: string, at: number, type: Shot['type']): Shot {
    const msg = { who, at, type, n: ++this.counter }
    this.events.push(msg)
    return msg
  }
  private reload(a: Actor, now: number) {
    a.reloadAt = now + GUNS[a.gun].reload
    this.log(a.id, now, 'reload')
  }
  private hitScan(a: Actor, time: number, now: number, seq: number, scoped: boolean, assist: boolean) {
    let dir = direction(a.yaw, a.pitch)
    const origin = eye(a)
    const ev = this.log(a.id, now, 'fire')
    ev.seq = seq
    ev.start = origin
    let dst = Math.min(360, surface(this.map, origin, dir))
    // Only remote hitboxes rewind. Their interpolation delay is 90 ms.
    const rewind = Math.min(now, Math.max(now - 250, time - 90))
    const index = this.history.findIndex((h) => h.at >= rewind)
    const past = this.history[index]
    const before = this.history[index - 1]
    const phase = before && past ? (rewind - before.at) / Math.max(1, past.at - before.at) : 0
    let endPose: Sample | undefined
    let victim: Actor | undefined
    let near = Infinity
    let correction: Vec | undefined
    const candidates: { b: Actor; pos: Sample }[] = []
    for (const b of this.actors.values()) {
      if (b === a || !b.hp || (a.team && a.team === b.team)) continue
      const old = past?.poses.get(b.id)
      const prev = before?.poses.get(b.id)
      const pos =
        old?.life !== b.life
          ? b
          : prev?.life === b.life
            ? { ...old, p: add(prev.p, sub(old.p, prev.p), phase) }
            : old
      candidates.push({ b, pos })
    }
    // Exact shots always win. A near miss can bend toward the closest
    // visible torso, with diminishing correction near the edge of the cone.
    // Resolve that second ray against the same walls and rewound hitboxes.
    for (let pass = 0; pass < 2; pass++) {
      for (const { b, pos } of candidates) {
        const h = pos.sliding ? 0.78 : 1.38
        const head = boxRay(origin, dir, add(pos.p, v(0, h + 0.28)), 0.57, 0.56, 0.57)
        const body = boxRay(origin, dir, add(pos.p, v(0, h / 2)), 0.82, h, 0.65)
        if (Math.min(head, body) < dst) {
          dst = Math.min(head, body)
          victim = b
          endPose = pos
          ev.head = head <= body
        }
        if (assist && !a.bot && !pass && !victim) {
          const delta = sub(add(pos.p, v(0, h * 0.75)), origin)
          const distance = len(delta)
          const unitDir = unit(delta)
          const angle = Math.acos(Math.min(1, dot(unitDir, dir)))
          const cone = (scoped ? 0.105 : 0.164) + Math.min(0.052, 0.32 / distance)
          if (angle < near && angle < cone && surface(this.map, origin, unitDir) >= distance) {
            near = angle
            correction = unit(add(dir, sub(unitDir, dir), 0.955 - 0.44 * (angle / cone) ** 3))
          }
        }
      }
      if (pass || victim || !correction) break
      dir = correction
      dst = Math.min(360, surface(this.map, origin, dir))
      ev.assisted = true
    }
    ev.end = add(origin, dir, dst)
    ev.distance = Math.round(dst)
    if (!victim || !endPose) return
    const claimed = this.bounty() === victim.id
    ev.hit = victim.id
    if (a.drill && now < a.drill.end) a.drill.hits++
    victim.hp = Math.max(0, victim.hp - (ev.head ? 100 : 50))
    if (victim.hp > 0) return
    ev.kill = true
    victim.deaths++
    victim.streak = 0
    victim.respawnAt = now + (victim.bot ? 1400 : 2200)
    a.kills++
    a.streak++
    a.peak = Math.max(a.peak, a.streak)
    if (ev.head) a.headshots++
    if (a.airtime > 0.35) a.flights++
    a.chain = now - a.lastKill < 3750 ? a.chain + 1 : 1
    a.lastKill = now
    ev.streak = a.streak
    ev.combo = a.chain
    a.ammo = 5
    const reward = medals(a, dst, !!ev.head)
    for (const [label, points] of [
      ['No scope', !scoped && a.gun === 0 ? 50 : 0],
      ['Bounty', claimed ? 150 : 0],
    ] as const) {
      if (!points) continue
      reward.style += points
      reward.trick = reward.trick === 'Accuracy' ? label : reward.trick + ' · ' + label
    }
    a.style += reward.style
    Object.assign(ev, reward)
    const frames = this.history.flatMap((h, index) => {
      if (index % 2 && index !== this.history.length - 1) return []
      if (past && h.at > past.at) return []
      const s = h.poses.get(a.id),
        t = h.poses.get(victim.id)
      return s?.life === a.life && t?.life === victim.life ? [{ a: eye(s), b: eye(t) }] : []
    })
    frames.push({ a: origin, b: eye(endPose) })
    const targetPose = {
      skin: victim.skin,
      grounded: victim.grounded,
      sliding: endPose.sliding,
      yaw: victim.yaw,
      team: victim.team,
      bot: victim.bot,
    }
    this.final = {
      shooter: a.id,
      target: victim.id,
      targetPose,
      frames,
      gun: a.gun,
      impact: ev.end,
      ...reward,
    }
    if (!this.replay || this.replay.style < reward.style) {
      this.replay = this.final
    }
    this.ctx.emit({ type: 'highlight', replay: this.final })
  }
  private weapons(a: Actor, input: Input, now: number) {
    const key = input.keys
    if (a.reloadAt || now < a.readyAt) return
    if (key & K.change) {
      a.gun = 1 - a.gun
      a.readyAt = now + 260
      return
    }
    if (key & K.reload && a.ammo < 5) {
      this.reload(a, now)
      return
    }
    if (a.needsBolt && key & (K.cock | K.shot)) {
      a.needsBolt = false
      a.readyAt = now + GUNS[a.gun].cycle
      this.log(a.id, now, 'bolt')
      return
    }
    if (!(key & K.shot) || !a.ammo) return
    a.ammo--
    a.needsBolt = true
    a.readyAt = now + GUNS[a.gun].kick
    if (a.drill && now < a.drill.end) a.drill.attempts++
    this.hitScan(a, input.time, now, input.seq, !!(key & K.aim), !(key & K.manual))
    if (a.ammo === 0) this.reload(a, now)
  }
  private simulate(now: number) {
    const poses = new Map<string, Sample>()
    if (this.mode === 'ffa' && now >= this.warmup && this.actors.size !== Math.max(4, this.inputs.size))
      this.fill(4 - this.inputs.size)
    for (const a of this.actors.values()) {
      if (!a.hp) {
        if (now < a.respawnAt) continue
        if (a.trial) this.targets()
        const { kills, deaths, style, life, gun, seq, peak, headshots, flights, skin } = a
        Object.assign(a, makeActor(a.id, a.team, this.spawn(), a.bot), {
          kills,
          peak,
          headshots,
          flights,
          skin,
          trial: undefined,
          deaths,
          style,
          life: life + 1,
          gun,
          seq,
        })
        if (!a.bot) this.inputs.set(a.id, [])
        this.held.delete(a.id)
      }
      if (a.bot && a.id.startsWith('kite-')) {
        const i = Number(a.id.slice(-1))
        const phase = now * 0.0015 + i * 2
        const run = i > 1 ? 1.7 : 3.4
        a.p = add(this.map.rails[i], v(1, 0, 0), Math.sin(phase) * run)
        a.vel = v(Math.cos(phase) * run * 1.5)
        a.yaw = Math.atan2(a.p.x, a.p.z - 23)
        if (i === 7) {
          a.grounded = false
          a.p = v(8 * Math.sin(phase), 12 + Math.cos(phase * 2) * 3, Math.cos(phase) * 4 - 1)
          a.vel = v(12 * Math.cos(phase), -9 * Math.sin(2 * phase), -6 * Math.sin(phase))
          a.anchor = v(6, 18, -17)
          a.yaw = Math.atan2(-a.vel.x, -a.vel.z)
        }
      } else {
        if (a.reloadAt && now >= a.reloadAt) {
          a.ammo = 5
          a.needsBolt = false
          a.reloadAt = 0
          this.log(a.id, now, 'refill')
        }
        const input = a.bot ? pilotInput(this.map, this.actors, a, now) : this.inputs.get(a.id)?.shift()
        if (
          this.mode === 'practice' &&
          !a.bot &&
          input &&
          input.keys & (K.race | K.free | K.drill | K.duel)
        ) {
          const race = !!(input.keys & K.race)
          const duelling = !!(input.keys & K.duel)
          const drill = !!(input.keys & K.drill)
          for (const [id, actor] of this.actors) if (actor.bot) this.actors.delete(id)
          this.history = []
          Object.assign(a, spawnPose(this.map.spawn[0]), {
            life: a.life + 1,
            seq: input.seq,
            hp: 100,
            ammo: 5,
            reloadAt: 0,
            readyAt: 0,
            needsBolt: false,
            duelling,
            pitch: race ? 0.14 : drill && this.map.name === 'patio' ? -0.27 : -0.08,
            yaw: 0,
            trial: race ? { start: now, gate: 0 } : undefined,
            drill: drill ? { end: now + 30000, hits: 0, attempts: 0 } : undefined,
          })
          if (duelling) this.fill(2)
          else if (!race) this.targets()
          this.inputs.get(a.id)!.length = 0
          this.held.delete(a.id)
          continue
        }
        const before = a.trial && !a.trial.finish ? eye(a) : null
        if (input && !a.bot) this.held.set(a.id, { keys: input.keys & (127 | K.second | K.thrust), at: now })
        const old = this.held.get(a.id)
        const keys = old && now - old.at < 115 ? old.keys : 0
        move(this.map, a, input ?? { keys, yaw: a.yaw, pitch: a.pitch, seq: a.seq, time: now, life: a.life })
        if (before && a.trial && through(a.trial.gate, before, eye(a))) {
          if (++a.trial.gate === course.length) a.trial.finish = now
        }
        if (a.p.y < -12) {
          a.hp = 0
          a.respawnAt = now + 1500
          a.streak = 0
          a.deaths++
          this.log(a.id, now, 'fall')
          continue
        }
        if (input) {
          a.seq = input.seq
          this.weapons(a, input, now)
        }
      }
      poses.set(a.id, { p: { ...a.p }, sliding: a.sliding, life: a.life })
    }
    this.history.push({ at: now, poses })
    while (this.history.length > 45) this.history.shift()
    this.events = this.events.filter((e) => e.at > now - 230)
    if (++this.step % 2 === 0) this.ctx.emit({ type: 'frame', snapshot: this.snapshot(now) })
  }
  private snapshot(now: number): Snapshot {
    return {
      arena: this.map.name,
      mode: this.mode,
      now,
      end: this.end,
      bounty: this.bounty(),
      warmup: this.warmup,
      actors: [...this.actors.values()],
      events: this.events,
    }
  }
  view = (): Snapshot => ({ ...this.snapshot(this.ctx.now()), replay: this.replay, final: this.final })
  scores = () => {
    const humans = [...this.actors.values()].filter((a) => !a.bot)
    return humans.map((a) => ({
      id: a.id,
      points: a.team ? humans.filter((b) => b.team === a.team).reduce((n, b) => n + b.style, 0) : a.style,
      detail:
        (a.team ? (a.team === 1 ? 'Amber' : 'Cobalt') + ' · ' : '') +
        a.kills +
        (a.kills === 1 ? ' kill · ' : ' kills · ') +
        a.deaths +
        (a.deaths === 1 ? ' death · ' : ' deaths · ') +
        a.style +
        ' pts' +
        (a.peak >= 3 && a.peak === Math.max(...humans.map((b) => b.peak))
          ? ' · Hot streak ×' + a.peak
          : a.flights && a.flights === Math.max(...humans.map((b) => b.flights))
            ? ' · Sky ace'
            : a.headshots && a.headshots === Math.max(...humans.map((b) => b.headshots))
              ? ' · Sharpshooter'
              : ''),
    }))
  }
  tick = (dt: number) => {
    if (this.done) return
    const now = this.ctx.now()
    if (now >= this.end && this.replay && now < this.end + 4000) return
    if (now >= this.end) {
      this.done = true
      this.ctx.finish(this.scores())
      return
    }
    this.accumulator += dt
    while (this.accumulator + 1e-10 >= FRAME) {
      this.accumulator -= FRAME
      this.simulate(now - 1000 * this.accumulator)
    }
  }
  dispose = () => {
    this.done = true
    this.actors.clear()
    this.inputs.clear()
    this.held.clear()
    this.history = []
    this.events = []
    this.replay = undefined
    this.final = undefined
  }
}
export default function create(ctx: GameContext): GameServer {
  return new Match(ctx)
}
