import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameProps } from '../../../packages/game-sdk'
import { setList } from '../songbook'
import { arrange, closest, lanes, openKeys, partFor, pitchFor, timing, type Cue } from './chart'
import { type Show, freeKeys, spotlight, levelsFor } from './show'
import { near, targetRadius, type Point } from './orbit'
import { StageSound } from './sound'
import type { Pulse } from './Stage'

export function usePerformance(p: GameProps) {
  const s: Show = p.state
  const me = s.players.find((m) => m.id === p.me.id)
  const song = setList(s.full).find((v) => v.id === s.song)
  const turns = s.solos.length
  const turn = s.solos.findIndex((t) => t.id === p.me.id)
  const levels = levelsFor(s)
  const chart = useMemo(() => (song ? arrange(song, turns, levels) : undefined), [song, turns, levels.join()])
  const role = me?.role ?? 0
  const { windowMs, leadMs } = timing[me?.difficulty ?? 'Medium']
  const cues = useMemo(() => (chart ? partFor(chart, role, turn) : []), [chart, role, turn])
  const [now, redraw] = useState(() => p.now())
  const [octave, setOctave] = useState(0)
  const shift = (delta: number) => setOctave((n) => Math.max(-1, Math.min(1, n + delta)))
  const audio = useRef<StageSound | undefined>(undefined)
  const playing = useRef(new Set<number>())
  const sustained = useRef<Cue | undefined>(undefined)
  const flashes = useRef<number[]>([])
  const pulses = useRef(new Map<string, Pulse>())
  const cheer = useRef({ name: '', until: 0 })
  const feedback = useRef({ text: '', points: 0, until: 0 })
  const optimistic = useRef(0)
  const free = freeKeys(s, p.me.id, now)

  function pulse(id: string, role: number, pitch: number) {
    pulses.current.set(id, { role, pitch, until: p.now() + 250 })
  }
  function up(key: number, at = p.now(), point?: Point) {
    if (sustained.current?.lane === key) {
      sustained.current = undefined
      audio.current?.release(p.me.id, key)
      p.send({ type: 'release', lane: key, at, point })
      return
    }
    if (!playing.current.delete(key)) return
    audio.current?.release(p.me.id, key)
    p.send({ type: 'off', key })
  }
  function release() {
    if (sustained.current) up(sustained.current.lane)
    for (const key of playing.current) up(key)
  }
  function trace(point: Point) {
    if (sustained.current?.arc && !p.paused) p.send({ type: 'trace', point, at: p.now() })
  }
  function press(key: number, point?: Point) {
    if (!me || p.paused || s.phase !== 'playing') return
    const at = p.now()
    const elapsed = at - s.start
    if (free !== freeKeys(s, me.id, at)) return
    if (!free && (me.difficulty === 'Very hard') !== !!point) return
    flashes.current[key] = at + 115
    if (free) {
      if (playing.current.has(key)) return
      playing.current.add(key)
      const pitch = pitchFor(role, key, octave)
      audio.current?.play(me.id, key, role, pitch)
      pulse(me.id, role, pitch)
      p.send({ type: 'note', key, at, octave })
      return
    }
    if (sustained.current && elapsed > sustained.current.time + sustained.current.hold + windowMs) {
      up(sustained.current.lane, at)
    }
    if (sustained.current && (point || sustained.current.lane === key)) return
    const i = closest(cues, Math.max(optimistic.current, me.next), elapsed, windowMs)
    const cue = cues[i]
    if (cue) optimistic.current = i + 1
    if (point && cue) key = cue.lane
    p.send({ type: 'hit', lane: key, at, point })
    if (cue?.lane === key && (!cue.arc || near(point, cue.arc.start, targetRadius))) {
      if (cue.hold) {
        sustained.current = cue
        audio.current?.play(me.id, key, role, cue.pitch, cue.time + cue.hold - elapsed)
      } else audio.current?.strike(role, cue.pitch, cue.length)
      pulse(me.id, role, cue.pitch)
      return cue
    }
  }
  const current = useRef({ p, s, chart, press, up, release, pulse, free, role })
  current.current = { p, s, chart, press, up, release, pulse, free, role }

  useEffect(() => {
    optimistic.current = 0
    sustained.current = undefined
    playing.current.clear()
    setOctave(0)
    pulses.current.clear()
    flashes.current = []
    cheer.current.until = 0
    feedback.current.until = 0
  }, [s.start, s.phase])
  useEffect(() => {
    current.current.release()
  }, [free, p.paused])
  useEffect(() => {
    const sound = new StageSound()
    audio.current = sound
    let redrawAt = 0
    let frame = 0
    const draw = () => {
      const { s, p } = current.current
      const t = p.now()
      if (s.phase === 'playing' || t >= redrawAt || Math.abs(redrawAt - t) > 130) {
        redraw(t)
        redrawAt = t + 90
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    const tick = () => {
      const { s, p, chart } = current.current
      sound.pulse(s, chart, p.now(), p.volume)
    }
    tick()
    const timer = window.setInterval(tick, 20)
    const unlock = () => sound.unlock()
    const down = (e: KeyboardEvent) => {
      const a = current.current
      if (
        a.p.paused ||
        a.s.phase !== 'playing' ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat ||
        e.defaultPrevented
      )
        return
      unlock()
      if (a.free && a.role !== 3 && (e.code === 'KeyZ' || e.code === 'KeyX')) {
        e.preventDefault()
        shift(e.code === 'KeyX' ? 1 : -1)
        return
      }
      if (e.code === 'Space') {
        e.preventDefault()
        a.p.send({ type: 'cheer' })
        return
      }
      const key = (a.free ? openKeys(a.role) : lanes).indexOf(e.code.slice(3))
      if (e.code.startsWith('Key') && key !== -1) {
        e.preventDefault()
        a.press(key)
      }
    }
    const up = (e: KeyboardEvent) => {
      const a = current.current
      if (!a.free && a.s.players.find((m) => m.id === a.p.me.id)?.difficulty === 'Very hard') return
      if (e.code.startsWith('Key')) a.up((a.free ? openKeys(a.role) : lanes).indexOf(e.code.slice(3)))
    }
    const blur = () => current.current.release()
    window.addEventListener('pointerdown', unlock, true)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      cancelAnimationFrame(frame)
      window.clearInterval(timer)
      sound.dispose()
      audio.current = undefined
    }
  }, [])
  useEffect(
    () =>
      p.subscribe((e) => {
        const a = current.current
        const at = a.p.now()
        const sound = audio.current
        if (!sound) return
        if (e.type === 'judge') {
          feedback.current = { text: e.text, points: e.points, until: at + 550 }
          return
        }
        if (e.type === 'cheer') {
          cheer.current = { name: a.s.players.find((m) => m.id === e.id)?.name ?? 'Fan', until: at + 1050 }
          return
        }
        if (e.type === 'lift') {
          sound.release(e.id, e.key)
          return
        }
        if (a.p.me.id === e.id || a.p.mutedIds?.includes(e.id)) return
        if (e.type === 'strike') {
          if (e.hold) sound.play(e.id, e.lane, e.role, e.pitch, Math.max(1, e.hold + e.at - at))
          else sound.strike(e.role, e.pitch, e.ms, e.at - at)
        }
        if (e.type === 'note') sound.play(e.id, e.key, e.role, e.pitch)
        if (e.type === 'strike' || e.type === 'note') a.pulse(e.id, e.role, e.pitch)
      }),
    [p.subscribe],
  )
  const held = sustained.current
  const holding = held && now - s.start <= held.time + held.hold + windowMs ? held : undefined
  const active = (key: number) =>
    playing.current.has(key) || holding?.lane === key || flashes.current[key] > now
  return {
    s,
    me,
    song,
    now,
    chart,
    turn,
    cues,
    leadMs,
    windowMs,
    holding,
    free,
    octave,
    shift,
    active,
    press,
    trace,
    up,
    audio,
    next: Math.max(me?.next ?? 0, optimistic.current),
    solo: spotlight(s, now),
    pulses: Array.from(pulses.current.values()).filter((v) => v.until > now),
    cheer: cheer.current.until > now ? cheer.current.name : '',
    judge: feedback.current.until > now ? feedback.current : undefined,
  }
}

export type Performance = ReturnType<typeof usePerformance>
