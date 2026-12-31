import { randomInt } from 'node:crypto'
import type { GameContext, GameServer } from '../../packages/game-sdk'
import { duration, lines, rate, scripts, moods, tracks, pads, type Line, type Film } from './model'

export default function booth(ctx: GameContext): GameServer {
  const members = new Set(ctx.players().map((p) => p.id)),
    cast = [...members]
  const script = scripts[Number(ctx.options.film)] ?? scripts[0]
  const battle = ctx.options.mode === 2,
    blind = ctx.options.mode === 3
  const offset = randomInt(moods.length)
  const permitted = (a: string, b: string) => !!ctx.canHear?.(a, b) && !!ctx.canHear?.(b, a)
  const ready = new Set<string>(),
    ballots = new Map<string, number>(),
    recording = new Map<string, number>()
  const clips = new Map<number, string>(),
    asked = new Map<string, number>(),
    reacted = new Map<string, number>()
  const roles = Array.from({ length: battle ? lines - 1 + cast.length : lines }, (_, i) =>
    Math.min(i, lines - 1),
  )
  const cues: Line[] = roles.map((r, i) => ({
    caption: script.lines[r][0],
    owner: battle ? (i < 5 ? '' : cast[i - 5]) : cast[i % cast.length],
    version: 0,
    voiced: false,
  }))
  const effects = cues.map(() => -1),
    cheers = cues.map(() => 0)
  let phase: Film['phase'] = 'edit',
    start = ctx.now(),
    until = start + 180000,
    finished = false,
    track = 1,
    shuffled = false
  const host = () => [...members][0]
  const tally = () => cues.map((_, i) => [...ballots.values()].filter((n) => n === i).length)
  const scores = () =>
    [...members].map((id) => ({
      id,
      points: tally().reduce((n, v, i) => n + (cues[i].owner === id ? v : 0), 0),
      detail: battle ? 'Punchline votes' : 'Best dub votes',
    }))
  function finish() {
    if (!finished) {
      finished = true
      ctx.finish(scores())
    }
  }
  function premiere() {
    if (battle && !shuffled) {
      for (let i = cues.length - 1; i > 5; i--) {
        const j = randomInt(5, i + 1)
        ;[cues[i], cues[j]] = [cues[j], cues[i]]
      }
      shuffled = true
    }
    phase = 'screen'
    start = ctx.now() + 1800
    until = start + cues.length * duration
    ctx.changed()
  }
  const visible = (id: string, c: Line) => phase !== 'edit' || c.owner === id || !blind
  function view(id: string): Film {
    const list = cues.map((c, i) => {
      const masked = (battle || blind) && phase === 'edit' && c.owner !== id
      return {
        owner: battle && phase !== 'edit' && ballots.size < members.size ? '' : c.owner,
        caption: masked ? script.lines[roles[i]][0] : c.caption,
        version: masked ? 0 : c.version,
        voiced: visible(id, c) && c.voiced && permitted(id, c.owner),
      }
    })
    return {
      phase,
      cast,
      lines: list,
      host: host(),
      start,
      until,
      ready: [...ready],
      selected: ballots.get(id),
      ownEnding: battle && members.size > 1 ? cues.findIndex((c) => c.owner === id) : undefined,
      privateRoom: permitted(id, id),
      votes: tally(),
      recording: blind ? [] : [...recording.keys()],
      track,
      mood: ctx.options.mode === 1 ? moods[(cast.indexOf(id) + offset) % moods.length] : undefined,
      pads: effects,
      roles,
      cheers,
    }
  }
  return {
    join(p) {
      if (cast.includes(p.id)) {
        members.add(p.id)
        if (!battle && phase === 'edit') for (const c of cues) if (!c.owner) c.owner = p.id
        ctx.changed()
      }
    },
    leave(id) {
      members.delete(id)
      recording.delete(id)
      ready.delete(id)
      for (const [i, c] of cues.entries())
        if (c.owner === id) {
          clips.delete(i)
          c.voiced = false
          c.version++
          if (phase === 'edit' && !battle) c.owner = host() ?? ''
        }
      if (phase === 'edit' && members.size && ready.size === members.size) premiere()
      ctx.changed()
    },
    action(id, raw) {
      if (!members.has(id) || !raw || typeof raw !== 'object' || finished) return
      const a = raw as Record<string, unknown>,
        i = a.index as number,
        now = ctx.now()
      const c = Number.isInteger(i) ? cues[i] : undefined
      if (
        a.type === 'listen' &&
        c?.voiced &&
        visible(id, c) &&
        permitted(id, c.owner) &&
        clips.has(i) &&
        now - (asked.get(id + i) ?? -1000) > 800
      ) {
        asked.set(id + i, now)
        ctx.emit({ type: 'audio', index: i, version: c.version, pcm: clips.get(i) }, id)
        return
      }
      if (phase === 'screen') {
        const at = Math.floor((now - start) / duration)
        if (
          a.type === 'react' &&
          cues[at] &&
          Number.isInteger(a.value) &&
          [0, 1, 2].includes(a.value as number) &&
          now - (reacted.get(id) ?? -1000) > 800
        ) {
          reacted.set(id, now)
          cheers[at]++
          ctx.emit({ type: 'cheer', id, value: a.value })
        }
        return
      }
      if (phase === 'vote') {
        if (
          a.type === 'vote' &&
          c &&
          (!battle || (i >= 5 && (c.owner !== id || members.size === 1))) &&
          !ballots.has(id)
        ) {
          ballots.set(id, i)
          ctx.changed()
        }
        if (id === host() && a.type === 'again') premiere()
        if (id === host() && a.type === 'done') finish()
        return
      }
      if (a.type === 'ready' && !recording.has(id) && typeof a.value === 'boolean') {
        if (a.value) ready.add(id)
        else ready.delete(id)
        if (ready.size === members.size) premiere()
        ctx.changed()
        return
      }
      if (ready.has(id)) return
      if (id === host() && Number.isInteger(a.value)) {
        const v = a.value as number
        if (a.type === 'music' && tracks[v]) {
          track = v
          ctx.changed()
          return
        }
        if (a.type === 'pad' && c && v >= -1 && v < pads.length && (!battle || i < 5)) {
          effects[i] = v
          ctx.changed()
          return
        }
      }
      if (!c || id !== c.owner || a.version !== c.version) return
      if (a.type === 'busy' && !battle) {
        if (a.value === true) {
          if (now >= until || recording.has(id) || !permitted(id, id)) return
          recording.set(id, now + 8000)
        } else if (a.value === false) recording.delete(id)
        else return
        ctx.changed()
        return
      }
      if (
        a.type === 'caption' &&
        typeof a.value === 'string' &&
        a.value.trim() &&
        a.value.length <= 90 &&
        (permitted(id, id) || script.lines[roles[i]].includes(a.value))
      ) {
        c.caption = a.value.trim()
      } else if (
        a.type === 'voice' &&
        !battle &&
        typeof a.pcm === 'string' &&
        a.pcm.length >= 400 &&
        a.pcm.length <= rate * 8 &&
        /^[A-Za-z0-9+/]+={0,2}$/.test(a.pcm) &&
        permitted(id, id)
      ) {
        const b = Buffer.from(a.pcm, 'base64')
        if (b.length % 2 || b.length > rate * 6 || b.toString('base64') !== a.pcm) return
        clips.set(i, a.pcm)
        c.voiced = true
        recording.delete(id)
      } else if (a.type === 'clear') {
        clips.delete(i)
        c.voiced = false
      } else return
      c.version++
      ctx.changed()
    },
    tick() {
      const now = ctx.now()
      for (const [id, end] of recording)
        if (end <= now) {
          recording.delete(id)
          ctx.changed()
        }
      if (until > now) return
      if (phase === 'edit' && !recording.size) premiere()
      else if (phase === 'screen') {
        phase = 'vote'
        until = now + 45000
        ctx.changed()
      } else if (phase === 'vote') finish()
    },
    view,
    scores,
    busy: () => recording.size > 0,
    dispose() {
      clips.clear()
      members.clear()
      recording.clear()
    },
  }
}
