import { useEffect, useRef, useState } from 'react'
import {
  Settings2,
  Crosshair,
  Heart,
  MousePointerClick,
  Radio,
  Trophy,
  Wind,
  X,
  Zap,
  Flame,
  Skull,
  ArrowUpRight,
  Cable,
} from 'lucide-react'
import { DEFAULTS, renderer, sounds } from './render'
import { paceGhost } from './ghost'
import { arenas, arenaName, medal, drillMedal, pilots } from './shared'
import { FRAME, GUNS, K, add, clamp, mapData, move, sub, len, v, wired, course, eye } from './shared'
import type { Actor, Input, Replay, Shot, Snapshot } from './shared'
import type { GameProps } from '../../packages/game-sdk'
import '@fontsource/barlow-condensed/700.css'
import './game.css'

const keyboard: Record<string, number> = {
  KeyW: K.fwd,
  KeyA: K.left,
  KeyS: K.back,
  KeyD: K.right,
  ShiftLeft: K.slide | K.thrust,
  ShiftRight: K.slide | K.thrust,
  ControlLeft: K.slide,
  KeyC: K.second,
  Space: K.jump,
  KeyE: K.rope,
  KeyF: K.cock,
  KeyR: K.reload,
  KeyQ: K.change,
  KeyT: K.race,
  KeyX: K.free,
  KeyY: K.drill,
  KeyB: K.duel,
  KeyV: K.dash,
}
const tips = [
  ['WASD', 'Move'],
  ['Space', 'Jump or wall bounce'],
  ['Shift', 'Slide on ground or boost in flight'],
  ['E', 'Left cable. Hold to swing, release to fly'],
  ['C / middle mouse', 'Right cable. Both can be active'],
  ['A / D', 'Steer a swing. Wrap corners for extra lift'],
  ['V', 'Air dash in your movement direction'],
  ['Ctrl', 'Roll into a slide on landing'],
  ['W', 'Wall run while airborne'],
  ['Left mouse', 'Shoot. Hold to cycle and keep firing'],
  ['Right click', 'Aim (hold or toggle)'],
  ['F', 'Cycle bolt'],
  ['R', 'Reload'],
  ['Q', 'Switch weapon'],
  ['Tab', 'Scoreboard'],
  ['O', 'Controls and settings'],
  ['Esc', 'Release mouse'],
]
const sliders = [
  ['sensitivity', 'Sensitivity', 0.1, 4, 0.05],
  ['vertical', 'Vertical scale', 0.25, 2, 0.05],
  ['aim', 'When aiming', 0.1, 1.5, 0.05],
  ['fov', 'Field of view', 52, 97, 1],
  ['quality', 'Resolution', 0.5, 1, 0.1],
] as const
function initialPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem('ronda-fps-1') || '{}')
    const prefs = { ...DEFAULTS }
    for (const [key, , min, max] of sliders)
      if (Number.isFinite(raw[key])) prefs[key] = clamp(raw[key], min, max)
    for (const key of ['flash', 'shake', 'saver', 'ghost', 'invert', 'toggleAim', 'assist'] as const)
      if (typeof raw[key] === 'boolean') prefs[key] = raw[key]
    if (['cross', 'dot', 'ring'].includes(raw.reticle)) prefs.reticle = raw.reticle
    return prefs
  } catch {
    return DEFAULTS
  }
}
function label(game: GameProps, id: string) {
  if (id.startsWith('pilot-')) return pilots[Number(id.slice(-1))] + ' · Bot'
  const fallback = id.startsWith('kite-') ? 'Target ' + (Number(id.slice(-1)) + 1) : 'Player'
  return game.players.find((p) => p.id === id)?.name ?? fallback
}
function clock(t: number) {
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')
}
type Display = {
  me: Actor
  seconds: number
  hook: boolean
  distance: number
  at: number
  last?: Shot
  damage: boolean
  incoming?: number
  feed: Shot[]
  markers: ReturnType<ReturnType<typeof renderer>['render']>['markers']
  drift: number
  best: number
  record: boolean
  aim: boolean
  exit: { x: number; y: number } | null
  guide: { x: number; y: number } | null
  replay?: Replay
  players: Actor[]
  team: number
  enemy: number
  hint: string
  bounty?: string
  warmup: number
}
export default function QuintaCuerda(game: GameProps) {
  const [prefs, setPrefs] = useState(initialPrefs)
  const [active, setActive] = useState(false),
    [settings, setSettings] = useState(false),
    [error, setError] = useState('')
  const [scoreboard, setScoreboard] = useState(false)
  const [silent, setSilent] = useState(typeof AudioContext === 'undefined')
  const [hud, setHud] = useState<Display>()
  const tags = useRef(new Map<string, HTMLDivElement>())
  const canvas = useRef<HTMLCanvasElement>(null),
    activate = useRef<() => void>(() => {})
  const live = useRef({ game, prefs, settings })
  live.current = { game, prefs, settings }
  const paused = game.paused
  useEffect(() => {
    if (paused && document.pointerLockElement === canvas.current) document.exitPointerLock()
  }, [paused])
  useEffect(() => {
    try {
      localStorage.setItem('ronda-fps-1', JSON.stringify(prefs))
    } catch {}
  }, [prefs])
  const map = arenas[arenaName(game.options.arena)]
  const mode =
    game.options.mode === 'practice' ? 'Practice' : game.options.mode === 'teams' ? 'Teams' : 'Free for all'
  useEffect(() => {
    const el = canvas.current!,
      map = mapData(arenaName(game.options.arena))
    let view: ReturnType<typeof renderer>
    try {
      view = renderer(el, map)
    } catch (e) {
      console.error(e)
      setError('Could not start WebGL 2. Enable graphics acceleration or try another device.')
      return
    }
    const audio = sounds(),
      id = game.me.id
    const keyBest = 'quinta-cuerda-circuito-2-' + map.name
    const ghost = paceGhost(keyBest)
    let started = 0
    let learnedCable = false
    let learnedDash = false
    let learnedFree = false
    let best = 0,
      record = false
    try {
      best = Number(localStorage.getItem(keyBest)) || 0
    } catch {}
    let replayFired = false,
      replayHit = false,
      focused = false,
      keys = 0,
      once = 0,
      yaw = 0,
      pitch = 0,
      aim = false,
      seq = 0,
      ended = false
    let feed: Shot[] = [],
      incoming: number | undefined
    let predicted = -1,
      buffered = 0,
      expires = 0,
      trigger = 0
    let lastMessage = -1,
      lastDamage = -1,
      lastTrace = -1,
      hit: Shot | undefined,
      me: Actor | undefined,
      replay: Replay | undefined
    let pending: Input[] = [],
      history: Snapshot[] = []
    let correction = v(),
      correctedAt = 0
    const correctionAt = (t: number) => clamp(1 - (t - correctedAt) / 135, 0, 1) ** 2
    let smooth = v(),
      smoothAt = 0
    const now = () => live.current.game.now()
    const gain = () => live.current.game.volume
    function focus(value: boolean) {
      focused = value
      setActive(value)
      if (!value) {
        setScoreboard(false)
        aim = false
        keys = 0
        once = 0
        buffered = 0
      }
    }
    const blur = () => {
      focus(false)
      if (document.pointerLockElement === el) document.exitPointerLock()
    }
    const lock = () => focus(document.pointerLockElement === el)
    activate.current = () => {
      if (live.current.game.paused || live.current.settings || ended) return
      void audio.unlock().then((enabled) => {
        if (!ended) setSilent(!enabled)
      })
      el.focus()
      if (!started) started = now()
      focus(true)
      try {
        el.requestPointerLock()?.catch(() => {
          if (!ended) live.current.game.notify('Mouse capture unavailable. Use Esc to leave the play area.')
        })
      } catch {
        live.current.game.notify('Pointer unlocked. Use Esc to leave the play area.')
      }
    }
    function down(e: MouseEvent) {
      if (!focused || live.current.game.paused || ended) return
      if (e.button === 0) {
        keys |= K.shot
        trigger = now()
        expires = trigger + 155
        const triggerKey = K.shot | (aim ? K.aim : 0)
        if (me?.hp && !me.reloadAt && me.readyAt <= trigger) once |= triggerKey
        else buffered = triggerKey
        if (me?.hp && !me.needsBolt && !me.reloadAt && me.readyAt <= trigger && seq + 1 !== predicted) {
          predicted = seq + 1
          view.recoil(now())
          audio.play(me.gun ? 'pistol' : 'shot', gain())
        }
      }
      if (e.button === 1) {
        e.preventDefault()
        keys |= K.second
        once |= K.second
      }
      if (e.button === 2) aim = !live.current.prefs.toggleAim || !aim
    }
    function up(e: MouseEvent) {
      if (e.button === 0) keys &= ~K.shot
      if (e.button === 2 && !live.current.prefs.toggleAim) aim = false
      if (e.button === 1) keys &= ~K.second
    }
    function context(e: MouseEvent) {
      e.preventDefault()
    }
    function look(e: MouseEvent) {
      if (!focused || live.current.game.paused || ended) return
      const { sensitivity, aim: adept, vertical, invert } = live.current.prefs
      const factor = 0.0021 * sensitivity * (aim ? adept : 1)
      yaw = clamp(yaw - e.movementX * factor, -10000, 10000)
      pitch = clamp(pitch + (invert ? 1 : -1) * e.movementY * factor * vertical, -1.55, 1.55)
    }
    function key(e: KeyboardEvent) {
      if (live.current.game.paused || ended) return
      if (live.current.settings && e.type === 'keydown' && (e.code === 'Escape' || e.code === 'KeyO')) {
        if (!e.repeat) setSettings(false)
        return
      }
      if (!focused) return
      if (e.code === 'KeyO' && e.type === 'keydown' && !e.repeat) {
        blur()
        setSettings(true)
        return
      }
      if (e.code === 'Escape') return blur()
      if (e.code === 'Tab') {
        e.preventDefault()
        setScoreboard(e.type === 'keydown')
        return
      }
      const mask = keyboard[e.code]
      if (!mask) return
      e.preventDefault()
      if (mask & (K.free | K.race | K.drill | K.duel)) {
        if (game.options.mode === 'practice' && e.type === 'keydown' && !e.repeat) {
          once = (once & ~(K.free | K.race | K.drill | K.duel)) | mask
        }
        return
      }
      if (e.type === 'keyup') keys &= ~mask
      else if (!e.repeat) {
        if (mask & (K.cock | K.reload | K.change)) {
          buffered = mask
          expires = now() + 185
        } else {
          keys |= mask
          once |= mask
        }
      }
    }
    function receive(state: Snapshot) {
      const a = state.actors?.find((a) => a.id === id)
      if (!a || state.now < (history.at(-1)?.now || 0)) return
      history.push(state)
      if (history.length > 9) history.shift()
      if (state.final || state.replay) replay = state.final ?? state.replay
      if (!me || a.life !== me.life) {
        yaw = a.yaw
        pitch = a.pitch
        pending = []
        once = 0
        buffered = 0
        predicted = -1
      }
      if (me && a.hp < me.hp) {
        lastDamage = now()
        incoming = undefined
        audio.play('damage', gain())
      }
      const prev = me
      if (a.trial) {
        ghost.sample(a, state.now)
        if (a.trial.gate > (prev?.trial?.gate ?? 0)) {
          audio.play('gate', gain(), a.trial.gate)
          if (a.trial.finish) {
            const score = a.trial.finish - a.trial.start
            record = !best || score < best
            audio.play('kill', gain(), 6)
            if (record) {
              best = score
              ghost.save()
              try {
                localStorage.setItem(keyBest, String(best))
              } catch {}
            }
          }
        } else if (!a.trial.gate) record = false
      }
      if (
        a.drill &&
        prev?.drill &&
        prev.drill.end === a.drill.end &&
        state.now >= a.drill.end &&
        (history.at(-2)?.now ?? 0) < a.drill.end
      )
        audio.play('kill', gain(), a.drill.hits)
      me = structuredClone(a)
      seq = Math.max(seq, a.seq)
      pending = pending.filter((item) => item.seq > a.seq && state.now - item.time < 900)
      for (const input of pending) move(map, me, input)
      if (prev && prev.life === me.life && me.hp) {
        const delta = sub(prev.p, me.p)
        // Spread server reconciliation over several draws. The ordinary
        // per-step interpolation clock must not get reset by late packets.
        if (len(delta) > 0.0001) {
          const at = performance.now()
          correction = add(delta, correction, correctionAt(at))
          correctedAt = at
        }
      } else {
        smooth = v()
        correction = v()
      }
      for (const event of state.events) {
        if (event.n <= lastMessage) continue
        lastMessage = event.n
        if (event.type === 'fire' && event.start && event.end) {
          lastTrace = now()
          const local = event.who === id
          const anticipated = local && predicted === event.seq
          const { prefs, game } = live.current
          if (prefs.flash) view.impact(lastTrace, event, game.reducedMotion)
          view.shoot(lastTrace, event.start, event.end, local, anticipated)
          if (!anticipated) audio.play('shot', gain() * (local ? 1 : 0.28))
          if (event.hit === id)
            incoming = Math.atan2(event.start.x - event.end.x, -(event.start.z - event.end.z))
          if (event.kill) feed = [event, ...feed].slice(0, 4)
          if (local && event.hit) {
            hit = event
            audio.play(event.head ? 'head' : 'body', gain())
            if (event.kill) audio.play('kill', gain(), event.streak)
          }
        } else if (event.who === id) {
          if (event.type === 'bolt') view.bolt(now())
          audio.play(event.type, gain())
        }
      }
    }
    if (game.state?.actors) receive(game.state)
    const off = game.subscribe((msg) => {
      if (msg?.type === 'frame') receive(msg.snapshot)
      if (msg?.type === 'highlight') replay = msg.replay
    })
    function send() {
      if (live.current.game.paused && focused) blur()
      if (!me?.hp || pending.length >= 12 || ended || !focused) return
      const when = now()
      if (when > expires) buffered = 0
      if (buffered && when >= me.readyAt && !me.reloadAt && when <= expires) {
        once |= buffered
        buffered = 0
      }
      const input = {
        keys: keys | once | (aim ? K.aim : 0) | (live.current.prefs.assist ? 0 : K.manual),
        yaw,
        pitch,
        life: me.life,
        seq: ++seq,
        time: once & K.shot ? Math.max(trigger, when - FRAME * 1000) : when,
      }
      once = 0
      const prev = me.anchor,
        prev2 = me.anchor2,
        boost = me.boosting,
        slide = me.sliding,
        run = me.run,
        fall = me.vel.y,
        from = { ...me.p }
      move(map, me, input)
      smooth = add(sub(from, me.p), smooth, clamp(1 - (performance.now() - smoothAt) / 33.33, 0, 1))
      smoothAt = performance.now()
      if ((!prev && me.anchor) || (!prev2 && me.anchor2)) audio.play('hook', gain())
      if (wired(me)) {
        learnedCable = true
        if (keys & (K.left | K.right)) learnedFree = true
      }
      if (me.dash < FRAME) {
        learnedDash = true
        audio.play('dash', gain())
      }
      if (me.wrap < FRAME) audio.play('hook', gain())
      if (me.release < FRAME) audio.play('release', gain())
      if (!boost && me.boosting) audio.play('boost', gain())
      if (!slide && me.sliding) audio.play('slide', gain())
      if ((!run && me.run) || me.wall < FRAME) audio.play('wall', gain())
      if (me.pad < FRAME) audio.play('pad', gain())
      if (fall < -6 && me.grounded) audio.play('land', gain())
      pending.push(input)
      live.current.game.send(input)
    }
    // Avoid building up a server-side input backlog from the browser rounding
    // a repeating 33.33 ms interval down to 33 ms.
    let nextInput = performance.now() + FRAME * 1000
    let timer = window.setTimeout(pump, FRAME * 1000)
    function pump() {
      send()
      const at = performance.now()
      nextInput = Math.max(nextInput + FRAME * 1000, at + 4)
      timer = window.setTimeout(pump, nextInput - at)
    }
    let last = performance.now(),
      lastHUD = 0,
      nextRender = 0,
      raf = 0
    function draw(frame: number) {
      raf = requestAnimationFrame(draw)
      if (!me || !history.length || document.hidden) return
      const { prefs, game } = live.current
      // Advance the target by an exact 30 Hz interval to avoid drift on 75/144 Hz monitors.
      // Input, snapshots and the two physics substeps run independently of this gate.
      if (prefs.saver) {
        const interval = 1000 / 30
        if (frame + 0.25 < nextRender) return
        nextRender = (frame - nextRender >= interval ? frame : nextRender) + interval
      } else nextRender = 0
      const dt = Math.min(0.1, (frame - last) / 1000)
      last = frame
      const t = now(),
        snapshot = history.at(-1)!,
        present = Math.min(snapshot.now, t - 90)
      const next = history.findIndex((s) => s.now >= present)
      const a = history[Math.max(0, next - 1)],
        b = history[Math.max(0, next)]
      const f = clamp((present - a.now) / Math.max(1, b.now - a.now), 0, 1)
      let others = b.actors
        .filter((actor) => actor.id !== id)
        .map((actor) => {
          const before = a.actors.find((i) => i.id === actor.id && i.life === actor.life)
          if (!before) return actor
          return { ...actor, p: add(before.p, sub(actor.p, before.p), f) }
        })
      let player = {
        ...me,
        yaw,
        pitch,
        p: add(
          add(me.p, smooth, clamp(1 - (frame - smoothAt) / 33.33, 0, 1)),
          correction,
          correctionAt(frame),
        ),
      }
      let bullet = 0
      if (t >= snapshot.end && replay) {
        if (!ended) {
          ended = true
          blur()
          setSettings(false)
        }
        const elapsed = t - snapshot.end
        const progress = clamp(elapsed / 2240, 0, 1)
        const pos = progress * (replay.frames.length - 1)
        const from = replay.frames[Math.floor(pos)],
          to = replay.frames[Math.ceil(pos)]
        const s = add(from.a, sub(to.a, from.a), pos % 1),
          dest = add(from.b, sub(to.b, from.b), pos % 1)
        const diff = sub(add(dest, sub(replay.impact, dest), clamp((progress - 0.9) * 10, 0, 1)), s)
        const ride = clamp((elapsed - 2300) / 955, 0, 1)
        if (!game.reducedMotion && prefs.shake) bullet = 1 - (1 - ride) ** 2
        const close = Math.max(0, 1 - 2.45 / len(diff))
        player = {
          ...me,
          trial: undefined,
          p: add(add(s, diff, bullet * close), v(0, -1.62)),
          yaw: Math.atan2(-diff.x, -diff.z),
          pitch: Math.atan2(diff.y, Math.hypot(diff.x, diff.z)),
          hp: 100,
          anchor: null,
          anchor2: null,
          boosting: false,
          run: 0,
          sliding: false,
        }
        player.gun = replay.gun
        player.reloadAt = 0
        player.vel = v()
        if (progress === 1 && !replayFired) {
          replayFired = true
          lastTrace = t
          view.shoot(t, s, replay.impact, true)
          audio.play('shot', gain())
        }
        if (ride === 1 && !replayHit) {
          replayHit = true
          if (prefs.flash)
            view.impact(
              t,
              {
                at: t,
                n: -1,
                type: 'fire',
                who: replay.shooter,
                start: s,
                end: replay.impact,
                hit: replay.target,
                kill: true,
              },
              game.reducedMotion,
            )
          audio.play('kill', gain(), 3)
        }
        others =
          t - snapshot.end < 3410
            ? [
                {
                  ...player,
                  id: replay.target,
                  ...replay.targetPose,
                  p: add(dest, v(0, replay.targetPose.sliding ? -1 : -1.62)),
                },
              ]
            : []
      }
      const scope = !!me.hp && aim && !me.reloadAt
      const marker = view.render(
        t,
        player,
        others,
        scope,
        game.reducedMotion ? { ...prefs, shake: false } : prefs,
        dt,
        bullet,
        me.trial && !me.trial.finish && !ended && prefs.ghost ? ghost.at(t - me.trial.start) : null,
      )
      // Keep projected indicators in lockstep with the WebGL view. React
      // refreshes text and decides which labels exist at a lower frequency.
      for (const [id, tag] of tags.current) {
        const p = marker.markers.find((m) => m.id === id)
        tag.style.visibility = p ? 'visible' : 'hidden'
        if (p) tag.style.translate = p.x + 'px ' + p.y + 'px'
      }
      if (frame - lastHUD > 22) {
        audio.travel(me, me.hp && focused ? gain() : 0)
        const local = me
        const points = (ally: boolean) =>
          snapshot.actors.reduce((n, b) => n + ((b.team === local.team) === ally ? b.style : 0), 0)
        lastHUD = frame
        setHud({
          warmup:
            snapshot.mode === 'ffa' && snapshot.actors.length < 4
              ? Math.max(0, Math.ceil((snapshot.warmup - t) / 1000))
              : 0,
          bounty: snapshot.bounty,
          hint:
            t - started > 22000 || !me.hp || me.trial || me.drill
              ? ''
              : !learnedCable
                ? 'Aim high and hold E to swing'
                : wired(me) && !learnedFree
                  ? 'Steer with A / D · Release the cable to fly'
                  : !me.grounded && !learnedDash
                    ? 'V · Air dash'
                    : t - started < 7000
                      ? 'Shift · Boost     O · Controls'
                      : '',
          me: { ...me, yaw, pitch },
          hook: marker.valid,
          best,
          record,
          distance: Math.round(marker.t),
          exit: marker.exit,
          guide: marker.guide,
          seconds: Math.max(0, Math.ceil((snapshot.end - t) / 1000)),
          last: hit && t - hit.at < (hit.kill ? 1580 : 640) ? hit : undefined,
          markers: marker.markers,
          drift: marker.drift,
          feed: feed.filter((e) => t - e.at < 3900),
          incoming: incoming === undefined ? undefined : incoming + yaw,
          damage: t - lastDamage < 420,
          aim: scope,
          at: t,
          replay: ended ? replay : undefined,
          players: snapshot.actors.filter((a) => !a.id.startsWith('kite-')).sort((a, b) => b.style - a.style),
          team: points(true),
          enemy: points(false),
        })
      }
    }
    raf = requestAnimationFrame(draw)
    document.addEventListener('pointerlockchange', lock)
    el.addEventListener('mousedown', down)
    el.addEventListener('contextmenu', context)
    window.addEventListener('mouseup', up)
    window.addEventListener('mousemove', look)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', blur)
    return () => {
      ended = true
      off()
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      document.removeEventListener('pointerlockchange', lock)
      el.removeEventListener('mousedown', down)
      el.removeEventListener('contextmenu', context)
      window.removeEventListener('mouseup', up)
      window.removeEventListener('mousemove', look)
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', blur)
      if (document.pointerLockElement === el) document.exitPointerLock()
      audio.dispose()
      view.dispose()
    }
  }, [game.matchId])
  const me = hud?.me
  return (
    <section
      className={'quinta' + (game.reducedMotion || !prefs.shake ? ' qc-quiet' : '')}
      aria-label="Fifth Line"
    >
      <canvas tabIndex={-1} ref={canvas} aria-label="First-person view" />
      {error && (
        <div className="qc-go qc-error">
          <b>{error}</b>
          <button onClick={game.leave}>Leave</button>
        </div>
      )}
      {hud && me && !error && (
        <>
          {prefs.flash && !game.reducedMotion && hud.damage && <div className="qc-blood" />}
          {hud.damage && hud.incoming !== undefined && (
            <div
              className="qc-incoming"
              style={{ transform: 'translate(-50%,-50%) rotate(' + hud.incoming + 'rad)' }}
            />
          )}
          {hud.aim && !me.gun && <div className="qc-scope" />}
          {!hud.replay && (
            <>
              <div className="qc-mode">
                <div className="qc-pennant">
                  <i>5</i>
                </div>
                <div>
                  <strong>
                    {Math.max(Math.abs(me.p.x), Math.abs(me.p.z)) > 64
                      ? (Math.abs(me.p.x) > Math.abs(me.p.z)
                          ? me.p.x > 0
                            ? 'East'
                            : 'West'
                          : me.p.z > 0
                            ? 'South'
                            : 'North') +
                        (Math.max(Math.abs(me.p.x), Math.abs(me.p.z)) > 95 ? ' lighthouse' : ' viaduct')
                      : map}
                  </strong>
                  <small>
                    {mode}
                    {silent ? ' · No audio' : ''}
                  </small>
                </div>
              </div>
              <div className={'qc-timer' + (hud.seconds <= 15 ? ' qc-urgent' : '')}>
                <span>{clock(hud.seconds)}</span>
              </div>
              <div className="qc-score">
                <b>
                  <Trophy size={17} />
                  {me.team
                    ? (me.team === 1 ? 'Amber ' : 'Cobalt ') + hud.team + ' – ' + hud.enemy
                    : me.style + ' pts'}
                </b>
                <b>
                  <Skull size={17} />
                  {me.kills}
                </b>
                <b className={me.streak >= 2 ? 'qc-onfire' : ''}>
                  <Flame size={18} fill={me.streak ? 'currentColor' : 'none'} />
                  {me.streak}
                </b>
              </div>
            </>
          )}
          {!hud.replay && (
            <div className="qc-feed">
              {hud.feed.map((e) => (
                <div key={e.n} className={e.who === game.me.id ? 'mine' : ''}>
                  <span>{label(game, e.who)}</span>
                  {e.head ? <Crosshair size={15} /> : <Skull size={14} />}
                  <span>{label(game, e.hit!)}</span>
                  {(e.combo ?? 0) > 1 && <em>×{e.combo}</em>}
                </div>
              ))}
            </div>
          )}
          {active && !hud.replay && mode === 'Practice' && !hud.aim && <Trial hud={hud} />}
          {active && !hud.aim && !hud.replay && (hud.bounty || hud.warmup > 0) && (
            <div className="qc-racing qc-bounty">
              {!!hud.bounty && (
                <span>
                  <Trophy size={15} />
                  {hud.bounty === me.id ? 'Bounty on you' : label(game, hud.bounty)} · +150
                </span>
              )}
              {hud.warmup > 0 && <span>Warm-up · Bots join in {hud.warmup}s</span>}
            </div>
          )}
          {!hud.replay && (
            <div
              className={
                'qc-target qc-' +
                prefs.reticle +
                (hud.hook || wired(me) ? ' ready' : '') +
                (hud.aim && !me.gun ? ' aiming' : '')
              }
            >
              <i />
              <b />
            </div>
          )}
          {active &&
            !hud.replay &&
            !!me.hp &&
            hud.markers.map((m) => (
              <div
                key={m.id}
                className={
                  'qc-tag' +
                  (m.ally ? ' ally' : '') +
                  (hud.aim ? ' minimal' : '') +
                  (m.id === hud.bounty ? ' marked' : '')
                }
                ref={(el) => {
                  if (el) tags.current.set(m.id, el)
                  else tags.current.delete(m.id)
                }}
                style={{ left: 0, top: 0, translate: m.x + 'px ' + m.y + 'px' }}
              >
                {m.range < 50 && !hud.aim && (!m.id.startsWith('kite-') || m.hp < 100) && (
                  <span>
                    {label(game, m.id)} · {m.hp}
                  </span>
                )}
                <i />
              </div>
            ))}
          {hud.exit && (
            <div className="qc-exit" style={{ left: hud.exit.x, top: hud.exit.y }}>
              <Wind size={25} />
            </div>
          )}
          {active && !hud.replay && !hud.aim && hud.guide && !!me.hp && (
            <div
              className={'qc-guide' + (me.anchor ? ' second' : '')}
              style={{ left: hud.guide.x, top: hud.guide.y }}
            />
          )}
          {!hud.replay && !hud.aim && (
            <div className="qc-reach">
              {me.wrap < 0.75
                ? 'WRAP'
                : me.roll < 0.42
                  ? 'ROLL'
                  : me.dash < 0.32
                    ? 'DASH'
                    : wired(me) && me.last & K.back
                      ? 'FREE SWING'
                      : me.boosting
                        ? 'BOOST'
                        : me.run
                          ? 'WALL'
                          : me.anchor && me.anchor2
                            ? 'DUAL GRAPPLE'
                            : wired(me)
                              ? 'SWING'
                              : hud.hook
                                ? hud.distance + ' m'
                                : Number.isFinite(hud.distance)
                                  ? 'Out of range'
                                  : ''}
            </div>
          )}
          {hud.last && !hud.replay && (
            <Impact
              key={hud.last.n}
              event={hud.last}
              name={label(game, hud.last.hit!)}
              burst={prefs.flash && !game.reducedMotion}
            />
          )}
          {!me.hp && !hud.replay && (
            <div className="qc-down">
              <Skull />
              Respawn in {Math.max(1, Math.ceil((me.respawnAt - hud.at) / 1000))}
            </div>
          )}
          {!hud.replay && (
            <>
              <div className={'qc-health qc-meter' + (me.hp <= 50 ? ' critical' : '')}>
                <b>
                  <Heart fill="currentColor" size={19} />
                  {me.hp}
                </b>
                <section>
                  <small>{game.me.name}</small>
                  <div className="qc-hp">
                    <em style={{ width: me.hp + '%' }} />
                  </div>
                </section>
                {me.streak > 1 && (
                  <div key={me.streak} className="qc-streak">
                    <Flame size={21} />×{me.streak}
                  </div>
                )}
              </div>
              <div className={'qc-ammo qc-meter' + (me.reloadAt ? ' reload' : '')}>
                <div className="qc-name">
                  {GUNS[me.gun].name}
                  <small>
                    {me.reloadAt
                      ? 'Reloading…'
                      : me.readyAt > hud.at && !me.needsBolt
                        ? 'Cycling…'
                        : me.needsBolt
                          ? 'F · Cycle bolt'
                          : me.gun
                            ? 'Pistol'
                            : 'Rifle'}
                  </small>
                </div>
                <b>{me.ammo}</b>
                <div className="qc-bullets">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <i key={i} style={{ opacity: i < me.ammo ? 1 : 0.22 }} />
                  ))}
                </div>
                {me.reloadAt > 0 && (
                  <em
                    style={{
                      width: clamp(100 - ((me.reloadAt - hud.at) / GUNS[me.gun].reload) * 100, 0, 100) + '%',
                    }}
                  />
                )}
              </div>
              {active && (
                <div className={'qc-engine' + (me.boosting ? ' boosted' : '')}>
                  <span className={me.anchor ? 'live' : ''}>
                    <Cable size={18} /> E
                  </span>
                  <div>
                    <b>
                      <Zap size={14} fill="currentColor" /> {Math.round(me.charge * 100)}%
                    </b>
                    <small>{Math.round(len(me.vel) * 3.6)} km/h</small>
                    <div className="qc-tank">
                      <i style={{ width: 100 * me.charge + '%' }} />
                    </div>
                  </div>
                  <span className={me.anchor2 ? 'live second' : ''}>
                    {' '}
                    C <Cable size={18} />
                  </span>
                </div>
              )}
            </>
          )}
          {hud.replay ? (
            <div className="qc-replay">
              <strong>
                <Radio size={20} /> Final shot
              </strong>
              <section>
                <b>{label(game, hud.replay.shooter)}</b>
                <i> +{hud.replay.style}</i> {hud.replay.trick}
              </section>
            </div>
          ) : (
            !active &&
            !settings &&
            !paused && (
              <div className="qc-go">
                <button onClick={() => activate.current()}>
                  <MousePointerClick size={21} />
                  Click to play
                </button>
                <button
                  aria-label="Controls and settings"
                  title="Controls and settings"
                  onClick={() => setSettings(true)}
                >
                  <Settings2 size={22} />
                </button>
                <small>WASD · Move　 E + C · Cables　 Shift · Boost　 F · Bolt</small>
              </div>
            )
          )}
          {active && !hud.aim && hud.hint && <div className="qc-hints">{hud.hint}</div>}
          {scoreboard && (
            <div className="qc-ranking">
              <h3>
                Scoreboard <small>{game.ping} ms</small>
              </h3>
              <table>
                <thead>
                  <tr>
                    <th>Player</th>
                    <th>Kills</th>
                    <th>Deaths</th>
                    <th>Points</th>
                  </tr>
                </thead>
                <tbody>
                  {hud.players.map((a) => (
                    <tr key={a.id} data-self={a.id === me.id}>
                      <td>
                        {a.team ? (a.team === 1 ? 'Amber · ' : 'Cobalt · ') : ''}
                        {label(game, a.id)}
                      </td>
                      <td>{a.kills}</td>
                      <td>{a.deaths}</td>
                      <td>{a.style}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>
                Best streak ×{me.peak}　 Headshots {me.headshots}　 Air kills {me.flights}
              </p>
            </div>
          )}
        </>
      )}
      {settings && (
        <div className="qc-settings">
          <article>
            <header>
              <Crosshair /> Fifth Line{' '}
              <button className="qc-reset" onClick={() => setPrefs(DEFAULTS)}>
                Restore defaults
              </button>
              <button aria-label="Close settings" onClick={() => setSettings(false)}>
                <X />
              </button>
            </header>
            <p>Each kill restores five rounds. Style earns bonus points. The match keeps running.</p>
            <div className="qc-cols">
              <div>
                {tips.map(([key, action]) => (
                  <div key={key}>
                    <kbd>{key}</kbd> {action}
                  </div>
                ))}
              </div>
              <div>
                <label>
                  Crosshair
                  <select
                    value={prefs.reticle}
                    onChange={(e) => setPrefs({ ...prefs, reticle: e.target.value })}
                  >
                    <option value="cross">Cross</option>
                    <option value="dot">Dot</option>
                    <option value="ring">Ring</option>
                  </select>
                </label>
                {sliders.map(([k, t, min, max, step]) => (
                  <label key={k}>
                    {t} · {k === 'fov' ? prefs[k] + '°' : Math.round(prefs[k] * 100) + '%'}
                    <input
                      aria-label={t}
                      type="range"
                      min={min}
                      max={max}
                      value={prefs[k]}
                      step={step}
                      onChange={(e) => setPrefs({ ...prefs, [k]: +e.target.value })}
                    />
                  </label>
                ))}
                {(
                  [
                    ['assist', 'Aim assist for near misses'],
                    ['toggleAim', 'Toggle aim on right click'],
                    ['invert', 'Invert vertical look'],
                    ['flash', 'Flashes and particles'],
                    ['shake', 'Camera sway'],
                    ['saver', 'Cap at 30 FPS'],
                  ] as const
                ).map(([k, t]) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      disabled={k === 'shake' && game.reducedMotion}
                      checked={prefs[k] && !(k === 'shake' && game.reducedMotion)}
                      onChange={(e) => setPrefs({ ...prefs, [k]: e.target.checked })}
                    />{' '}
                    {t}
                  </label>
                ))}
                {mode === 'Practice' && (
                  <>
                    <label>
                      <input
                        type="checkbox"
                        checked={prefs.ghost}
                        onChange={(e) => setPrefs({ ...prefs, ghost: e.target.checked })}
                      />{' '}
                      Race your best ghost
                    </label>
                    <p>T · Six gates　Y · Target drill　B · Bot duel　X · Free flight</p>
                  </>
                )}
              </div>
            </div>
          </article>
        </div>
      )}
    </section>
  )
}

function Impact({ event, name, burst }: { event: Shot; name: string; burst: boolean }) {
  const chain = event.combo || 0
  return (
    <>
      <div className={'qc-strike' + (event.kill ? ' kill' : '')}>
        {[0, 1, 2, 3].map((i) => (
          <i key={i} style={{ transform: 'rotate(' + (45 + 90 * i) + 'deg)' }} />
        ))}
      </div>
      <div className={'qc-points' + (event.head ? ' head' : '')}>
        {event.head ? 100 : 50}
        {event.head && <Crosshair size={21} />}
      </div>
      {event.kill && (
        <div className={'qc-kill' + (event.head ? ' head' : '')}>
          {burst &&
            Array.from({ length: 14 }, (_, i) => (
              <i key={i} style={{ transform: 'rotate(' + (i * 360) / 14 + 'deg)' }} />
            ))}
          <div className="qc-medal">
            <div>{event.head ? <Crosshair size={30} /> : <Skull size={27} />}</div>
          </div>
          <strong>
            {event.head ? 'Headshot!' : 'Kill confirmed!'}
            <b>+{event.style}</b>
          </strong>
          <small>
            {name} · {event.distance} m · 5 rounds ready
          </small>
          {(event.streak || 0) > 1 && (
            <div className="qc-chain">
              <Flame size={19} fill="currentColor" />
              {chain === 2
                ? 'Double kill'
                : chain === 3
                  ? 'Triple kill'
                  : chain > 3
                    ? 'Unstoppable ×' + chain
                    : 'Streak ×' + event.streak}
            </div>
          )}
          {event.trick && event.trick !== 'Accuracy' && event.trick !== 'Headshot' && (
            <span>{event.trick.replace('Headshot · ', '')}</span>
          )}
        </div>
      )}
    </>
  )
}

function Trial({ hud }: { hud: Display }) {
  const { me, best, record } = hud
  const { trial } = me
  const stamp = (n: number) => (Math.max(0, n) / 1000).toFixed(2) + ' s'
  if (me.duelling)
    return (
      <div className="qc-racing invite">
        Bot duel <b>X</b> Exit
      </div>
    )
  if (me.drill) {
    const { hits, attempts, end } = me.drill
    const remaining = Math.ceil((end - hud.at) / 1000)
    return (
      <div className="qc-racing">
        <div className="qc-gate">
          <b>{remaining > 0 ? remaining + ' s' : drillMedal(hits)}</b>
          {hits} {hits === 1 ? 'hit' : 'hits'} · {attempts ? Math.round((hits / attempts) * 100) : 0}%
        </div>
        <span>{remaining > 0 ? 'Hit any target · 8 hits for gold' : 'Y · Restart'}　 X · Exit</span>
      </div>
    )
  }
  if (!trial)
    return (
      <div className="qc-racing invite">
        <b>T</b> Gates <b>Y</b> Targets <b>B</b> Duel
      </div>
    )
  const goal = course[trial.gate]
  const d = goal ? sub(goal.p, eye(me)) : v()
  const bearing = Math.atan2(d.x, -d.z) + me.yaw
  const slope = Math.atan2(d.y, Math.hypot(d.x, d.z)) - me.pitch
  const angle = Math.atan2(Math.sin(bearing), Math.cos(bearing))
  return (
    <div className="qc-racing">
      <div key={trial.gate} className="qc-gate">
        <b>{trial.finish ? (record ? 'New record!' : 'Finish') : trial.gate + 1 + ' / ' + course.length}</b>
        <strong>{stamp((trial.finish ?? hud.at) - trial.start)}</strong>
        {goal && (
          <>
            <ArrowUpRight
              size={19}
              style={{
                transform:
                  'rotate(' +
                  (Math.hypot(slope, angle) < 0.18 ? -Math.PI / 4 : Math.atan2(-slope, angle) + Math.PI / 4) +
                  'rad)',
              }}
            />
            {Math.round(len(d))} m
          </>
        )}
      </div>
      {trial.finish ? (
        <span>{medal(trial.finish - trial.start)} medal</span>
      ) : (
        <span>Gold 12 s　 Silver 21 s</span>
      )}
      {best > 0 && <span>Personal best · {stamp(best)}</span>}
      <span>T · Restart X · Exit trial</span>
    </div>
  )
}
