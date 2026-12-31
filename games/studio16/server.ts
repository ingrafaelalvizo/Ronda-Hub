import { z } from 'zod'
import concert from './concert/server'
import type { GameContext, GameServer, Player } from '../../packages/game-sdk'
import {
  PPQ,
  uid,
  patterns,
  current,
  position,
  project,
  loopSize,
  tickRate,
  hasContent,
  type Artist,
  type Studio,
  type Track,
  type Project,
} from './shared'

const id = z.string().regex(/^[\w-]{1,80}$/)
const unit = z.number().min(0).max(1)
const index = z.int().min(0).max(7)
const pitch = z.int().min(12).max(108)
const tick = z
  .int()
  .min(0)
  .max(8 * 4 * PPQ)
const note = z.object({
  id,
  author: id,
  at: tick,
  duration: tick.positive(),
  original: tick,
  pitch,
  velocity: unit,
})
const clip = z.object({
  id,
  author: id,
  at: tick,
  blob: id,
  offset: z.number().min(0).max(48),
  length: z.number().min(0.001).max(48),
  fade: z.number().min(0).max(2),
})
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('challenge'), run: z.enum(['start', 'original', 'mix', 'end']) }),
  z.object({
    type: z.literal('beat'),
    pattern: z
      .int()
      .min(0)
      .max(patterns.length - 1),
    offset: z.number().min(0).max(40),
    rev: z.int().min(0),
  }),
  z.object({
    type: z.literal('voice'),
    status: z.object({ session: id, live: z.boolean(), muted: z.boolean() }).nullable(),
  }),
  z.object({
    type: z.literal('rtc'),
    target: id,
    session: id,
    recipient: id,
    kind: z.enum(['offer', 'answer']),
    sdp: z.string().min(50).max(12000),
  }),
  z.object({
    type: z.literal('key'),
    index,
    pitch,
    velocity: unit,
    seq: z.int().nonnegative(),
    when: z.number(),
  }),
  z.object({ type: z.literal('select'), index, ready: z.boolean() }),
  z.object({
    type: z.literal('transport'),
    run: z.enum(['play', 'pause', 'stop', 'loop', 'seek']),
    at: tick.optional(),
  }),
  z.object({ type: z.literal('arm'), index, count: z.boolean() }),
  z.object({ type: z.literal('cancel') }),
  z.object({
    type: z.literal('track'),
    index,
    rev: z.int(),
    notes: z.array(note).max(256),
    clips: z.array(clip).max(16),
    recording: z.boolean().optional(),
    copy: z.boolean().optional(),
  }),
  z.object({ type: z.literal('take'), index, rev: z.int(), take: z.int().min(0).max(3) }),
  z.object({
    type: z.literal('mix'),
    index,
    mix: z
      .object({
        gain: z.number().min(0).max(1.5),
        pan: z.number().min(-1).max(1),
        mute: z.boolean(),
        solo: z.boolean(),
        delay: unit,
        reverb: unit,
      })
      .partial(),
  }),
  z.object({
    type: z.literal('tempo'),
    bpm: z.int().min(60).max(200),
    bars: z.union([z.literal(8), z.literal(4), z.literal(2)]),
    meter: z.union([z.literal(3), z.literal(4)]),
  }),
  z.object({ type: z.literal('save'), title: z.string().trim().min(1).max(48) }),
  z.object({ type: z.literal('role'), user: id, listener: z.boolean() }),
  z.object({ type: z.literal('consent'), agree: z.boolean() }),
  z.object({ type: z.literal('history'), redo: z.boolean() }),
  z.object({ type: z.literal('end') }),
])
type Change = { index: number; before: Track; after: Track }
const snapshot = (t: Track) => ({ notes: t.notes, clips: t.clips })
export default function createStudio(ctx: GameContext): GameServer {
  if (ctx.options.mode === 'concert') return concert(ctx)
  const loaded = ctx.load()
  const p: Project = loaded?.version === 1 ? loaded : project(Number(ctx.options.bars) || 8)
  const s: Studio = {
    owner: ctx.ownerId,
    artists: {},
    project: p,
    transport: { start: 0, tick: 0, playing: false, generation: 0, loop: true },
    undo: false,
    redo: false,
    voice: {},
    voiceAllowed: false,
  }
  const canTalk = (a: string, b: string) => !!(ctx.canHear?.(a, b) && ctx.canHear?.(b, a))
  const signals = new Map<string, number[]>()
  const transport = s.transport
  const undos = new Map<string, Change[]>(),
    redos = new Map<string, Change[]>()
  const sequences = new Map<string, number>()
  const busy = () => Object.values(s.artists).some((a) => a.recording)
  const locked = (index: number) => Object.values(s.artists).find((a) => a.track === index && a.recording)
  const persist = () => {
    ctx.save(s.challenge ? { ...p, bars: s.challenge.bars } : p)
    ctx.changed()
  }
  const revision = (user: string, index: number, next: Track) => {
    const before = p.tracks[index]
    next.rev = before.rev + 1
    p.tracks[index] = next
    undos.set(user, [...(undos.get(user) ?? []), { index, before, after: next }].slice(-30))
    redos.delete(user)
    persist()
  }
  const repos = (playing: boolean, at: number, start = ctx.now() + 180) => {
    delete transport.waitingUntil
    Object.assign(transport, { playing, tick: at, start, generation: transport.generation + 1 })
  }
  const ready = () => Object.values(s.artists).every((a) => a.ready)
  const last = (user: string, redo = false) => (redo ? redos : undos).get(user)?.at(-1)
  const valid = (user: string, redo: boolean) => {
    const ch = last(user, redo)
    return !!ch && p.tracks[ch.index] === (redo ? ch.before : ch.after) && !locked(ch.index)
  }
  function release(a: Artist) {
    a.recording = false
    a.armed = 0
  }
  const scores = () =>
    ctx.players().map((m) => {
      const count = p.tracks.filter((t) => [...t.notes, ...t.clips].some((x) => x.author === m.id)).length
      return { id: m.id, points: count, detail: count + (count === 1 ? ' track' : ' tracks') }
    })
  return {
    scores,
    join(player: Player) {
      delete s.voice[player.id]
      if (s.artists[player.id]) {
        release(s.artists[player.id])
        ctx.emit({ type: 'panic', user: player.id })
      }
      const occupied = new Set(Object.values(s.artists).map((a) => a.track))
      s.artists[player.id] ??= {
        track: [0, 1, 2, 3, 4, 5].find((i) => !occupied.has(i)) ?? 0,
        ready: false,
        recording: false,
        armed: 0,
      }
      sequences.delete(player.id)
      ctx.changed()
    },
    leave(user) {
      delete s.artists[user]
      delete s.voice[user]
      signals.delete(user)
      sequences.delete(user)
      ctx.emit({ type: 'panic', user })
      ctx.changed()
    },
    view(user) {
      const voice = Object.fromEntries(Object.entries(s.voice).filter(([peer]) => canTalk(user, peer)))
      return {
        ...s,
        voice,
        voiceAllowed: canTalk(user, user),
        undo: valid(user, false),
        redo: valid(user, true),
      }
    },
    action(user, data) {
      const a = s.artists[user]
      const warn = (msg: string) => ctx.emit({ type: 'warn', msg }, user)
      const check = action.safeParse(data)
      if (!a || !check.success) return warn('Invalid action. Up to 256 notes and 16 clips per track.')
      const d = check.data
      const now = ctx.now()
      if (d.type === 'voice') {
        if (d.status && !canTalk(user, user)) return warn('Live audio requires a private or friends room.')
        if (d.status?.live && p.listeners.includes(user)) return warn('Listeners cannot edit.')
        if (d.status) s.voice[user] = d.status
        else delete s.voice[user]
        ctx.changed()
        return
      }
      if (d.type === 'rtc') {
        // Only exchange complete LAN audio descriptions between two opted-in members.
        if (
          user === d.target ||
          !canTalk(user, d.target) ||
          s.voice[user]?.session !== d.session ||
          s.voice[d.target]?.session !== d.recipient
        )
          return
        const messages = (signals.get(user) ?? []).filter((t) => now - t < 10000)
        if (messages.length >= 16) return
        messages.push(now)
        signals.set(user, messages)
        const media = d.sdp.split(/\r?\n/).filter((line) => line.startsWith('m='))
        if (
          media.length !== 1 ||
          !media[0].startsWith('m=audio ') ||
          user < d.target !== (d.kind === 'offer')
        )
          return
        ctx.emit({ ...d, from: user }, d.target)
        return
      }
      if (d.type === 'consent') {
        p.exportOK[user] = d.agree
        persist()
        return
      }
      if (d.type === 'select') {
        if (!a.recording) a.track = d.index
        a.ready = d.ready
        ctx.changed()
        return
      }
      if (p.listeners.includes(user)) return warn('You are listening. Ask the owner for editing access.')
      switch (d.type) {
        case 'challenge': {
          // Keep legacy rooms resumable, but free play never changes into a relay.
          if (ctx.options.mode === 'free' && d.run === 'start') return
          if (busy()) return warn('Wait until recording ends.')
          const chain = s.challenge
          if (d.run === 'original' || d.run === 'mix') {
            if (!chain?.first) return warn('First take missing.')
            chain.original = d.run === 'original'
            repos(true, 0)
            ctx.changed()
            return
          }
          if (user !== s.owner) return warn('The owner manages this challenge.')
          if (d.run === 'start') {
            if (chain || Object.keys(s.artists).filter((id) => !p.listeners.includes(id)).length < 3)
              return warn('Invite three musicians with editing access.')
            s.challenge = { bars: p.bars }
            p.bars = 2
            transport.loop = true
          } else {
            if (!chain) return
            p.bars = chain.bars
            delete s.challenge
          }
          repos(false, 0)
          ctx.changed()
          return
        }
        case 'beat': {
          const chain = s.challenge,
            source = chain?.first,
            t = p.tracks[5]
          if (!chain || !source || user === source.author || chain.beatBy)
            return warn('A second musician must create the beat.')
          if (d.rev !== t.rev || busy() || d.offset >= source.length - 0.015)
            return warn('Check the sample start and wait for recording to finish.')
          const sample = {
            ...source,
            id: uid(),
            at: 0,
            offset: source.offset + d.offset,
            length: Math.min(0.22, source.length - d.offset),
          }
          const notes = [0, 1].flatMap((bar) =>
            patterns[d.pattern].steps.map((step, i) => {
              const at = (bar + step / 16) * p.meter * PPQ
              return {
                id: uid(),
                author: user,
                at,
                original: at,
                duration: 120,
                pitch: i % 3 === 0 ? 60 : 67,
                velocity: i % 2 === 0 ? 0.94 : 0.68,
              }
            }),
          )
          chain.beatBy = user
          chain.original = false
          repos(true, 0)
          revision(user, 5, {
            ...t,
            clips: [sample],
            notes,
            takes: hasContent(t) ? [snapshot(t), ...t.takes].slice(0, 4) : t.takes,
          })
          return
        }
        case 'key':
          if (d.index >= 6 || d.seq <= (sequences.get(user) ?? -1) || Math.abs(d.when - now) > 5000) return
          sequences.set(user, d.seq)
          ctx.emit({ ...d, user })
          return
        case 'cancel':
          release(a)
          ctx.changed()
          return
        case 'arm':
          if (a.recording || locked(d.index)) return warn('This track is recording.')
          if (s.challenge?.original) return warn('Return to the challenge mix before recording.')
          if (s.challenge && !s.challenge.first && d.index === 6 && !busy()) repos(false, 0)
          if (!transport.playing)
            repos(true, transport.tick, now + 220 + (d.count ? (p.meter * 60000) / p.bpm : 0))
          Object.assign(a, { recording: true, track: d.index, armed: Math.max(transport.start, now) })
          ctx.changed()
          return
        case 'transport':
          if (busy()) return warn('Finish active takes before changing playback.')
          if (d.run === 'loop') transport.loop = !transport.loop
          else if (d.run === 'seek') repos(transport.playing, Math.min(d.at ?? 0, loopSize(p) - 1))
          else if (d.run === 'play' && !transport.playing) {
            if (ready()) repos(true, transport.tick)
            else transport.waitingUntil ??= now + 2500
          } else if (d.run === 'stop' || d.run === 'pause')
            repos(false, d.run === 'stop' ? 0 : current(s, now))
          ctx.changed()
          return
        case 'track':
        case 'take': {
          const t = p.tracks[d.index]
          if (locked(d.index)) {
            if (locked(d.index) !== a || d.type !== 'track' || !d.recording)
              return warn('A take is in progress on that track.')
            release(a)
            ctx.changed()
          } else if (d.type === 'track' && d.recording) return warn('Recording reservation ended.')
          if (d.type === 'track') {
            if (
              (d.index >= 6 && d.notes.length) ||
              (d.index < 5 && d.clips.length) ||
              (d.index === 5 && d.clips.length > 1)
            )
              return
            const ids = [...d.notes, ...d.clips].map((n) => n.id)
            if (new Set(ids).size !== ids.length) return
            for (const n of d.notes) n.author = t.notes.find((x) => x.id === n.id)?.author ?? user
            for (const c of d.clips) {
              const orig = [...t.clips, ...t.takes.flatMap((t) => t.clips)].find((x) => x.blob === c.blob)
              if (!orig && !ctx.ownsAudio(user, c.blob)) return warn('Audio file has not yet been saved.')
              c.author = orig?.author ?? user
            }
          }
          const content = d.type === 'take' ? t.takes[d.take] : d
          if (!content) return
          const conflict = t.rev !== d.rev
          if (conflict && d.type === 'take') return warn('Track changed. Check takes again.')
          const prev = t.takes.filter((_, i) => d.type !== 'take' || d.take !== i)
          const take = snapshot(t)
          const next = { notes: content.notes, clips: content.clips }
          if (conflict || (d.type === 'track' && d.copy)) {
            revision(user, d.index, { ...t, takes: [next, ...prev].slice(0, 4) })
            return warn('Track changed. Saved your edit as another take.')
          }
          const backup = d.type === 'take' || d.recording || !hasContent(next)
          const chain = s.challenge
          if (chain && d.type === 'track' && d.recording) {
            if (d.index === 6 && !chain.first) {
              const first = d.clips.find(
                (c) =>
                  c.author === user &&
                  !t.clips.some((old) => old.id === c.id) &&
                  c.length >= loopSize(p) / tickRate(p) - 0.1,
              )
              if (first) chain.first = { ...first }
              else warn('Take saved. Let both bars finish for the challenge.')
            } else if (
              d.index < 5 &&
              chain.first &&
              chain.beatBy &&
              user !== chain.first.author &&
              user !== chain.beatBy &&
              d.notes.some((n) => n.author === user && !t.notes.some((old) => old.id === n.id))
            )
              chain.instrumentBy = user
          }
          revision(user, d.index, {
            ...t,
            ...next,
            takes: backup && hasContent(t) ? [take, ...prev].slice(0, 4) : prev,
          })
          return
        }
        case 'mix':
          Object.assign(p.tracks[d.index], d.mix)
          persist()
          return
        case 'tempo':
          if (s.challenge) return warn('Finish the challenge before changing tempo or meter.')
          if (busy()) return warn('Tempo is locked during recording.')
          repos(transport.playing, 0)
          Object.assign(p, { bpm: d.bpm, bars: d.bars, meter: d.meter })
          p.tempoMap = [...p.tempoMap, { version: (p.tempoMap.at(-1)?.version ?? 0) + 1, bpm: p.bpm }].slice(
            -32,
          )
          persist()
          return
        case 'history': {
          if (!valid(user, d.redo))
            return warn('Another player edited this track. Their version is protected.')
          const ch = (d.redo ? redos : undos).get(user)!.pop()!
          const target = d.redo ? undos : redos
          target.set(user, [...(target.get(user) ?? []), ch])
          const prev = p.tracks[ch.index]
          const restore = d.redo ? ch.after : ch.before
          const { gain, mute, solo, pan, delay, reverb } = prev
          Object.assign(restore, { rev: prev.rev + 1, gain, mute, solo, pan, delay, reverb })
          p.tracks[ch.index] = restore
          persist()
          return
        }
        case 'role':
          if (user !== ctx.ownerId || d.user === user || !s.artists[d.user] || s.artists[d.user].recording)
            return warn('Role change unavailable.')
          p.listeners = p.listeners.filter((id) => id !== d.user)
          if (d.listener) {
            p.listeners.push(d.user)
            delete s.voice[d.user]
          }
          persist()
          return
        case 'save':
          p.title = d.title
          p.saved = now
          persist()
          ctx.emit({ type: 'saved' })
          return
        case 'end':
          if (ctx.ownerId !== user || busy())
            return warn('Only the owner can close a session after recording ends.')
          p.saved = now
          persist()
          ctx.finish(scores())
          return
      }
    },
    tick() {
      const now = ctx.now()
      if (transport.waitingUntil && (now >= transport.waitingUntil || ready())) {
        if (!ready())
          ctx.emit({
            type: 'warn',
            msg: 'Loop starting. Players still loading join next time.',
          })
        repos(true, transport.tick)
        ctx.changed()
      }
      for (const a of Object.values(s.artists))
        if (a.recording && now - a.armed > 70000) {
          release(a)
          ctx.changed()
        }
      if (
        transport.playing &&
        !transport.loop &&
        position(s, now) >= loopSize(p) + tickRate(p) * 0.25 &&
        !busy()
      ) {
        repos(false, 0)
        ctx.changed()
      }
    },
    busy,
    canUpload: (user: string) => !!s.artists[user] && !p.listeners.includes(user),
    dispose() {
      sequences.clear()
      undos.clear()
      redos.clear()
      signals.clear()
    },
  }
}
