import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  AppWindow,
  Bug,
  Crown,
  DoorOpen,
  Dices,
  FlipVertical2,
  FolderInput,
  Gift,
  Hand,
  KeyRound,
  LockKeyhole,
  PartyPopper,
  Snowflake,
  Swords,
  Timer,
  Trophy,
  X,
  Zap,
} from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import type { Sfx } from '../common/audio'
import { PixelStage, type PixelView } from '../common/pixel'
import { Face, type Mood } from './faces'
import { Workstation } from './Workstation'
import type { App } from './commands'
import { FileIcon, Gear } from './gear'
import { Lock, Whack } from './Lock'
import { guardIcon, MapFx, NetworkMap } from './Map'
import { buildRoom, monitorAt, type Scene } from './room'
import {
  crews,
  gadgetInfo,
  guardInfo,
  guards,
  intruder,
  isLeaf,
  kindOf,
  names,
  parents,
  richest,
  rules,
  suggest,
  todo,
  type Action,
  type Fx,
  type Gadget,
  type View,
} from './shared'
import './hack.css'

const gadgetIcon: Record<Gadget, typeof Zap> = { popups: AppWindow, flip: FlipVertical2, freeze: Snowflake }
const time = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
const tint = (i: number) => ({ '--c': crews[i] ?? '#b79cff' }) as CSSProperties
type Toast = { id: number; text: string; tone: '' | 'good' | 'bad' }
type Big = { label: string; run: () => void; tone?: 'bad' | 'good'; off?: boolean; icon: typeof Zap }

export default function Hackathon(p: GameProps) {
  const s = p.state as View,
    me = s.me,
    mine = s.sides[me],
    playing = s.phase === 'play' && me >= 0
  const stage = useRef<PixelView | undefined>(undefined),
    root = useRef<HTMLDivElement>(null),
    fx = useRef(new MapFx()),
    cams = useRef<HTMLDivElement>(null),
    moods = useRef(new Map<number, { mood: Mood; until: number }>()),
    sync = useRef({ view: s, offset: s.t - performance.now() }),
    [size, setSize] = useState({ w: 0, h: 0 }),
    [, redraw] = useState(0),
    [toasts, setToasts] = useState<Toast[]>([]),
    [note, setNote] = useState(''),
    [shake, setShake] = useState(''),
    serial = useRef(0),
    first = s.sides.findIndex((_, i) => i !== me),
    [shown, show] = useState(me >= 0 ? me : 0),
    [sel, select] = useState(s.phase === 'setup' ? 3 : 0),
    [app, openApp] = useState<App>('Map'),
    [card, setCard] = useState(-1)
  // A steady local copy of the match clock.
  if (sync.current.view !== s) {
    const next = s.t - performance.now(),
      old = sync.current.offset
    sync.current = {
      view: s,
      offset: Math.abs(next - old) > 1500 || next > old ? next : old + (next - old) * 0.08,
    }
  }
  const clock = useCallback(() => performance.now() + sync.current.offset, []),
    now = clock(),
    latest = useRef({ s, shown, sel, p })
  latest.current = { s, shown, sel, p }
  const play = useCallback(
    (name: Sfx, rate?: number, gain?: number) => stage.current?.audio.play(name, { rate, gain }),
    [],
  )
  const act = (a: Action) => !p.paused && p.send(a)
  const say = useCallback((text: string, tone: Toast['tone'] = '') => {
    const id = ++serial.current
    setToasts((l) => [...l.slice(-1), { id, text, tone }])
    window.setTimeout(() => setToasts((l) => l.filter((t) => t.id !== id)), 3200)
  }, [])
  const react = (i: number, mood: Mood, ms = 1800) =>
    moods.current.set(i, { mood, until: performance.now() + ms })
  const moodOf = useCallback((i: number): Mood => {
    const r = moods.current.get(i),
      { s } = latest.current,
      c = s.sides[i]
    if (r && r.until > performance.now()) return r.mood
    if (!c) return 'idle'
    if (s.phase === 'setup') return c.ready ? 'smug' : 'work'
    if (s.phase === 'results') return s.winner === i ? 'cheer' : 'idle'
    return ({ lock: 'work', steal: 'smug', kick: 'clash', stun: 'stuck', idle: 'idle' } as const)[c.doing]
  }, [])

  useEffect(() => {
    const el = root.current!,
      go = () => setSize({ w: el.clientWidth, h: el.clientHeight }),
      o = new ResizeObserver(go)
    go()
    o.observe(el)
    const id = window.setInterval(() => redraw((n) => n + 1), 100)
    return () => {
      o.disconnect()
      window.clearInterval(id)
    }
  }, [])

  // What just happened, as sound, light, faces and one short line.
  useEffect(
    () =>
      p.subscribe((e: Fx) => {
        const { s, shown } = latest.current,
          me = s.me,
          name = (i: number) => (i === me ? 'You' : (s.sides[i]?.name ?? 'Someone'))
        if (e?.type === 'no') {
          play('error')
          say(e.text)
        } else if (e?.type === 'miss') {
          setNote(e.late ? 'Too slow! Here is a new one…' : 'Nope! Here is a new one…')
          setShake('miss' + ++serial.current)
          play('fail', 1.3)
        } else if (e?.type === 'file') {
          react(e.to, 'grin')
          if (!e.fake) react(e.from, 'slam')
          if (e.to === me) {
            if (shown === e.from) fx.current.fly(e.node, true, crews[me], e.fake)
            if (shown === me && !e.fake) fx.current.fly(e.drop, false, crews[me])
            play(e.fake ? 'fail' : 'coin')
            say(
              e.fake ? 'That file was a fake! Decoy!' : `+1 file from ${name(e.from)}`,
              e.fake ? 'bad' : 'good',
            )
          } else if (e.from === me) {
            if (shown === me) fx.current.fly(e.node, true, crews[e.to], e.fake)
            play(e.fake ? 'success' : 'alarm')
            say(
              e.fake
                ? `${name(e.to)} stole a fake file. Ha!`
                : `${name(e.to)} stole a file from your ${names[e.node]}!`,
              e.fake ? 'good' : 'bad',
            )
          }
          if (!e.fake) hop(e.from, e.to)
        } else if (e?.type === 'open') {
          if (e.who === me) {
            setNote('')
            fx.current.burst(e.node, crews[me])
            play(isLeaf(e.node) ? 'success' : 'powerup')
            react(me, 'cheer', 1200)
            if (e.gadget) say(`You found a gadget: ${gadgetInfo[e.gadget].name}. Press G`, 'good')
            // Keep the hands moving: the next sensible machine is already selected.
            if (!isLeaf(e.node)) pickNext.current = e.side
            else (show(e.side), select(e.node))
          } else if (e.side === me && isLeaf(e.node)) {
            play('alarm')
            react(me, 'scared')
            if (shown === me) fx.current.burst(e.node, '#ff7d72')
          } else if (e.side === me) play('notify', 0.8)
        } else if (e?.type === 'zap') {
          react(e.who, 'stuck', 4000)
          react(e.side, 'cheer')
          if (e.who === me) {
            setShake('zap' + ++serial.current)
            play('explosion')
            fx.current.burst(e.node, '#ffe45c', 50)
          } else if (e.side === me) {
            play('laser')
            if (shown === me) fx.current.burst(e.node, '#ffe45c', 50)
            say(`Your trap zapped ${name(e.who)}!`, 'good')
          }
        } else if (e?.type === 'kicked') {
          for (const i of e.who) react(i, 'stuck', 2600)
          react(e.side, 'smug', 2600)
          if (e.side === me) {
            play('crash')
            fx.current.burst(e.node, crews[me], 50)
            // Straight back to the network you were hacking.
            if (from.current >= 0) {
              const back = from.current
              from.current = -1
              window.setTimeout(() => {
                const v = latest.current
                if (v.shown !== me || v.s.phase !== 'play' || v.s.kick) return
                show(back)
                select(v.s.steal?.side === back ? v.s.steal.node : Math.max(0, suggest(v.s.sides[back])))
              }, 1100)
            }
            say(
              e.who.length
                ? `You kicked out ${e.who.map(name).join(' and ')}!`
                : `New password on ${names[e.node]}`,
              'good',
            )
          } else if (e.who.includes(me)) {
            play('crash')
            setShake('kick' + ++serial.current)
            say(`${name(e.side)} kicked you out of ${names[e.node]}`, 'bad')
            pickNext.current = e.side
          }
        } else if (e?.type === 'hit') {
          react(e.from, 'grin', 3000)
          react(e.to, 'scared', 3000)
          if (e.to === me) {
            play({ popups: 'notify', flip: 'whoosh', freeze: 'glass' }[e.gadget] as Sfx)
            say(`${name(e.from)} ${gadgetInfo[e.gadget].hit}!`, 'bad')
          } else if (e.from === me) {
            play('dash')
            say(`${gadgetInfo[e.gadget].name} hit ${name(e.to)}!`, 'good')
          }
        } else if (e?.type === 'underdog') {
          if (e.side === me) {
            play('powerup')
            say('Underdog boost! Faster stealing, single locks, free gadgets', 'good')
          } else say(`${name(e.side)} gets an underdog boost`)
        }
      }),
    [p.subscribe, play, say],
  )
  // A file hops from one webcam to another, so everyone sees who gained.
  function hop(from: number, to: number) {
    const box = cams.current,
      a = box?.querySelector<HTMLElement>(`[data-side="${from}"] .n`),
      b = box?.querySelector<HTMLElement>(`[data-side="${to}"] .n`)
    if (!box || !a || !b || latest.current.p.reducedMotion) return
    const o = box.getBoundingClientRect(),
      at = (el: HTMLElement) => {
        const r = el.getBoundingClientRect()
        return [r.left - o.left, r.top - o.top]
      },
      [x, y] = at(a),
      [u, v] = at(b),
      el = document.createElement('i')
    el.className = 'hop'
    box.append(el)
    el.animate(
      [
        { transform: `translate(${x}px,${y}px) scale(1)` },
        { transform: `translate(${(x + u) / 2 - 34}px,${(y + v) / 2}px) scale(1.9) rotate(-14deg)` },
        { transform: `translate(${u}px,${v}px) scale(1)` },
      ],
      { duration: 850, easing: 'ease-in-out' },
    ).onfinish = () => el.remove()
  }
  const pickNext = useRef(-1),
    from = useRef(-1)
  useEffect(() => {
    const side = pickNext.current
    if (side < 0 || !s.sides[side]) return
    pickNext.current = -1
    const n = suggest(s.sides[side])
    if (app === 'Map' && shown === side && n >= 0) select(n)
  }, [s])
  // Start of the match: look straight at the first rival.
  useEffect(() => {
    openApp('Map')
    if (s.phase !== 'play' && s.phase !== 'count') return
    const v = latest.current.s,
      i = v.at?.side ?? (first >= 0 ? richest(v) : -1)
    if (i >= 0) {
      show(i)
      select(Math.max(0, suggest(v.sides[i])))
    }
  }, [s.phase === 'play' || s.phase === 'count'])
  // The current machine ran out: point at the next one.
  const here = s.sides[shown],
    emptied =
      playing && shown !== me && !!here && isLeaf(sel) && here.nodes[sel]?.open && !here.nodes[sel].files
  useEffect(() => {
    if (!emptied || app !== 'Map') return
    const id = window.setTimeout(() => {
      const v = latest.current,
        n = suggest(v.s.sides[v.shown])
      if (n >= 0 && v.sel === sel) select(n)
    }, 900)
    return () => window.clearTimeout(id)
  }, [emptied, sel, app])

  const thief = playing ? intruder(s) : undefined,
    ready = s.kickAt <= now
  const defend = () => {
    if (!thief) return
    if (ready && !s.stun && shown !== me) from.current = shown
    show(me)
    select(thief.node)
    act({ type: 'kick', node: thief.node })
    play(ready ? 'swipe' : 'empty')
  }
  const target = shown !== me ? shown : richest(s),
    fire = () => {
      if (!s.gadget || target < 0 || s.stun) return
      act({ type: 'gadget', side: target })
    }
  const visit = (i: number) => {
    from.current = -1
    show(i)
    select(i === me ? s.drop : Math.max(0, suggest(s.sides[i])))
    play('tab')
  }
  // Exactly one sensible button for the selected machine.
  function big(): Big | undefined {
    if (!playing || !here) return
    const node = here.nodes[sel],
      attack = (n: number): Big =>
        here.nodes[n].open
          ? {
              label: 'Steal files',
              icon: FolderInput,
              tone: 'good',
              run: () => {
                select(n)
                act({ type: 'steal', side: shown, node: n })
                play('whoosh')
              },
            }
          : {
              label: 'Break in',
              icon: DoorOpen,
              run: () => {
                select(n)
                setNote('')
                act({ type: 'crack', side: shown, node: n })
                play('click')
              },
            }
    const roam = (): Big | undefined => {
      const i = [richest(s), ...s.sides.keys()].find((i) => i !== me && i !== shown && s.sides[i]?.files > 0)
      return i === undefined
        ? undefined
        : { label: 'Go hack ' + s.sides[i].name, icon: Swords, run: () => visit(i) }
    }
    if (shown === me) {
      if (!isLeaf(sel)) return roam()
      if (node.leaked) {
        const x = here.visits.find((v) => v.node === sel)
        return ready
          ? {
              label: x ? 'Kick out ' + s.sides[x.who].name : 'Change the password',
              icon: x ? Hand : KeyRound,
              tone: 'bad',
              run: () => act({ type: 'kick', node: sel }),
            }
          : {
              label: `Lock recharging ${Math.ceil((s.kickAt - now) / 1000)} s`,
              icon: Timer,
              off: true,
              run: () => {},
            }
      }
      return s.drop === sel
        ? roam()
        : {
            label: 'Send my loot here',
            icon: FolderInput,
            run: () => {
              act({ type: 'drop', node: sel })
              play('place')
            },
          }
    }
    const next = suggest(here)
    if (!node.seen) {
      let n = parents[sel]
      while (n > 0 && !here.nodes[n].seen) n = parents[n]
      return { ...attack(n), label: 'Break into ' + names[n] }
    }
    if (!node.open) return attack(sel)
    if (isLeaf(sel) && node.files) return attack(sel)
    if (next < 0) return roam()
    const b = attack(next)
    return { ...b, label: here.nodes[next].open ? 'Steal from ' + names[next] : 'Break into ' + names[next] }
  }
  const button = big(),
    pulling = !!s.steal && !s.crack && shown === s.steal.side && sel === s.steal.node
  const pull = () => {
    pulled.current = performance.now()
    act({ type: 'pull' })
    play('tap', 1 + (s.steal!.done / rules.steal) * 0.8, 0.8)
  }
  const pulled = useRef(0)
  const press = () => {
    if (s.kick || s.stun || s.crack) return
    if (pulling) return pull()
    if (performance.now() - pulled.current < 700) return
    if (button && !button.off) button.run()
  }
  const keys = useRef((_: KeyboardEvent) => {})
  keys.current = (e) => {
    if (
      p.paused ||
      e.repeat ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      (e.target as Element)?.closest?.('input,textarea,select,[role=dialog]:not(.hk *)')
    )
      return
    if (mine && (playing || s.phase === 'setup') && !s.popups && !s.stun) {
      if (e.code === 'KeyT' && !s.crack && !s.kick) {
        e.preventDefault()
        openApp('Terminal')
        return
      }
      if (e.code === 'Escape' && app !== 'Map') {
        e.preventDefault()
        openApp('Map')
        return
      }
    }
    const space = e.code === 'Space' || e.code === 'Enter'
    if (
      space &&
      e.target instanceof HTMLButtonElement &&
      e.target.closest('.hk') &&
      !e.target.matches('.hk-node,.hk-big')
    )
      return
    if (s.phase === 'setup' && e.code === 'Enter' && !s.pool && mine)
      return act({ type: 'ready', on: !mine.ready })
    // Letters belong to the spelling puzzle while a lock is active.
    if (!playing || s.crack?.puzzle.kind === 'spell') return
    if (space) {
      e.preventDefault()
      press()
    } else if (e.code === 'KeyF') defend()
    else if (e.code === 'KeyG') fire()
  }
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e),
      unlock = () => stage.current?.audio.unlock()
    window.addEventListener('keydown', f)
    window.addEventListener('keydown', unlock)
    window.addEventListener('pointerdown', unlock)
    return () => {
      window.removeEventListener('keydown', f)
      window.removeEventListener('keydown', unlock)
      window.removeEventListener('pointerdown', unlock)
    }
  }, [])

  const left = s.end - now,
    rush = s.phase === 'play' && left < rules.rush,
    second = Math.ceil(left / 1000),
    audio = stage.current?.audio
  useEffect(() => {
    if (!audio) return
    audio.music(s.phase === 'results' ? 'party' : s.phase === 'play' ? 'race' : 'lofi', 0.6)
    audio.loop('rain', 'rain', { gain: 0.03 })
  }, [audio, s.phase === 'results', s.phase === 'play'])
  useEffect(() => {
    if (audio) audio.intensity = rush || thief ? 1 : s.phase === 'play' ? 0.55 : 0.4
  }, [audio, rush, !!thief, s.phase])
  useEffect(() => {
    if (s.phase === 'count') play(second > 0 ? 'beep' : 'go')
    if (s.phase === 'play' && second <= 10 && second > 0) play('tick', second < 4 ? 1.6 : 1)
  }, [second, s.phase === 'count'])
  useEffect(() => {
    if (s.phase === 'play') play('go')
    if (s.phase === 'results') play(s.winner === me ? 'cheer' : 'bell')
  }, [s.phase])
  useEffect(() => {
    if (rush) play('alarm')
  }, [rush])
  useEffect(() => {
    if (!thief) return
    const id = window.setInterval(() => play('alarm', 1, 0.5), 1500)
    return () => window.clearInterval(id)
  }, [!!thief])
  useEffect(() => {
    if (!pulling) return
    const id = window.setInterval(() => play('bubble', 1.2, 0.4), 420)
    return () => window.clearInterval(id)
  }, [pulling])

  const scene = useMemo((): Scene => {
      const top = Math.max(...s.sides.filter((x) => !x.vacant).map((x) => x.files)),
        lead = s.sides.flatMap((x, i) => (!x.vacant && x.files === top ? [i] : []))
      return {
        hacked: !!thief,
        busy: 0.5 + s.sides.filter((x) => x.doing !== 'idle').length,
        leader: lead.length === 1 ? lead[0] : -1,
        back: false,
      }
    }, [s, !!thief]),
    spot = monitorAt('in', size.w || 1200, size.h || 680),
    resting = playing && shown === me && !thief && !s.crack && !s.steal && !s.kick && !s.stun && !s.popups,
    task = resting
      ? {
          text:
            isLeaf(sel) && here.nodes[sel].leaked
              ? 'A rival knows this password. Change it!'
              : 'All quiet at home. Go hack a rival',
          tone: undefined,
        }
      : todo({ ...s, t: now, at: shown === me ? s.at : { side: shown, node: sel } }),
    people = s.sides.map((x) => x.name),
    avatars = s.sides.map((x) => x.avatar),
    top = Math.max(...s.sides.filter((x) => !x.vacant).map((x) => x.files))

  const network = here && (
    <NetworkMap
      side={here}
      index={shown}
      home={shown === me}
      selected={s.phase === 'setup' ? -1 : sel}
      hint={playing && !s.crack && !s.steal && shown !== me ? suggest(here) : -1}
      drop={s.drop}
      setup={s.phase === 'setup'}
      pool={s.pool}
      locked={!!mine?.ready}
      calm={p.reducedMotion}
      avatars={avatars}
      who={people}
      me={me}
      fx={fx}
      mood={moodOf}
      choose={(n) => {
        if (s.phase === 'setup') {
          select(n)
          if (card >= 0) (act({ type: 'post', guard: card, node: n }), play('place'), setCard(-1))
          else if (here.nodes[n].guard) setCard(s.posts.indexOf(n))
          return
        }
        if (sel === n && playing && !s.crack) return press()
        select(n)
        play('click')
      }}
      files={(node, by) => (act({ type: 'files', node, by }), play(by > 0 ? 'place' : 'pick'))}
      post={(guard, node) => (act({ type: 'post', guard, node }), play('place'), setCard(-1))}
    />
  )
  return (
    <main
      ref={root}
      className={'hk' + (p.reducedMotion ? ' calm' : '')}
      data-phase={s.phase}
      onContextMenu={(e) => e.preventDefault()}
    >
      <PixelStage p={{ ...p, state: scene }} build={buildRoom} view={(v) => (stage.current = v)} />
      <div
        className={'hk-monitor' + (thief ? ' alarm' : '') + (rush ? ' rush' : '')}
        style={{ left: spot.x, top: spot.y, width: spot.w, height: spot.h, ...tint(me) }}
      >
        <div
          className={'hk-screen ' + shake.replace(/\d+/, '')}
          key={shake}
          data-flip={!!s.flip || undefined}
        >
          <header className="hk-bar">
            <b className="logo">
              <Bug /> Moth OS
            </b>
            <p className={'hk-todo ' + (task.tone ?? '')} role="status">
              {task.text}
            </p>
            <b className={'clock' + (rush ? ' hot' : '')}>
              <Timer />
              {s.phase === 'results' ? '0:00' : time(left)}
            </b>
          </header>
          {s.phase === 'results' ? (
            <Results
              s={s}
              now={now}
              me={p.me.id}
              mood={moodOf}
              play={play}
              finish={() => p.send({ type: 'finish' })}
              calm={p.reducedMotion}
            />
          ) : (
            <div className="hk-desk">
              <section className="hk-net" style={tint(shown)}>
                <h2>
                  {here && <Face avatar={here.avatar} mood={() => moodOf(shown)} color={crews[shown]} />}
                  <span>{shown === me ? 'Your network' : here?.name + '’s network'}</span>
                  {rush && <strong className="hk-rush">Final rush! Files move faster</strong>}
                  {playing && shown !== me && (
                    <button type="button" onClick={() => visit(me)}>
                      See my network
                    </button>
                  )}
                  {playing && shown === me && button?.icon !== Swords && richest(s) >= 0 && (
                    <button type="button" onClick={() => visit(richest(s))}>
                      Back to hacking
                    </button>
                  )}
                </h2>
                {mine && here && (playing || s.phase === 'setup') ? (
                  <Workstation
                    s={s}
                    side={shown}
                    node={sel}
                    app={app}
                    act={act}
                    choose={(n) => {
                      select(n)
                      setCard(-1)
                      play('click')
                    }}
                    open={(app) => {
                      openApp(app)
                      setCard(-1)
                      play('tab')
                    }}
                  >
                    {network}
                  </Workstation>
                ) : (
                  network
                )}
              </section>
              <aside className="hk-side">
                {s.phase === 'setup' ? (
                  <Setup
                    s={s}
                    card={card}
                    pick={(i) => (openApp('Map'), setCard(card === i ? -1 : i), play('pick'))}
                    act={act}
                    play={play}
                  />
                ) : s.phase === 'count' ? (
                  <div className="hk-info">
                    <h3>Here we go!</h3>
                    <p>Open a rival’s router first. Then the switch behind it. Then a machine with files.</p>
                  </div>
                ) : s.kick && mine ? (
                  <Whack
                    paws={s.kick.paws}
                    hits={s.kick.hits}
                    color={crews[mine.visits.find((v) => v.node === s.kick!.node)?.who ?? me]}
                    name={
                      s.sides[mine.visits.find((v) => v.node === s.kick!.node)?.who ?? -1]?.name ??
                      'the thief'
                    }
                    where={'Your ' + names[s.kick.node]}
                    paused={p.paused}
                    hit={(cell) => act({ type: 'whack', cell })}
                    stop={() => act({ type: 'stop' })}
                    play={play}
                  />
                ) : s.crack ? (
                  <div className="hk-info" style={tint(s.crack.side)}>
                    <Head
                      n={s.crack.node}
                      who={s.sides[s.crack.side].name}
                      extra={s.crack.steps > 1 ? `Firewall: lock ${s.crack.step + 1} of 2` : ''}
                    />
                    <Lock
                      puzzle={s.crack.puzzle}
                      clock={clock}
                      paused={p.paused || !!s.popups || !!s.stun}
                      calm={p.reducedMotion}
                      note={s.crack.step && !note ? 'One down! Last lock…' : note}
                      play={play}
                      submit={(a) => act({ type: 'answer', ...a })}
                    />
                    <button type="button" className="quiet" onClick={() => act({ type: 'stop' })}>
                      Give up on this lock
                    </button>
                  </div>
                ) : here && mine ? (
                  <div className="hk-info" style={tint(shown)}>
                    <Head n={sel} who={shown === me ? '' : here.name} hidden={!here.nodes[sel].seen} />
                    <About s={s} shown={shown} sel={sel} pulling={pulling} />
                    {pulling ? (
                      <Steal s={s} clock={clock} pull={pull} />
                    ) : (
                      button && (
                        <button
                          type="button"
                          className={'hk-big ' + (button.tone ?? '')}
                          disabled={button.off}
                          onClick={button.run}
                        >
                          <button.icon /> {button.label} {!button.off && <kbd>Space</kbd>}
                        </button>
                      )
                    )}
                  </div>
                ) : (
                  <div className="hk-info">
                    <h3>Spectating</h3>
                    <p>Every seat is taken. Click a face to look around.</p>
                  </div>
                )}
                {playing && s.phase === 'play' && (
                  <footer>
                    {s.steal && !pulling && (
                      <button
                        type="button"
                        className="hk-mini"
                        onClick={() => (show(s.steal!.side), select(s.steal!.node))}
                      >
                        <FileIcon /> Still stealing from {s.sides[s.steal.side].name}
                        <i style={{ width: Math.min(100, (s.steal.done / rules.steal) * 100) + '%' }} />
                      </button>
                    )}
                    <GadgetSlot s={s} target={target} fire={fire} />
                  </footer>
                )}
              </aside>
              {thief && !s.kick && (
                <button
                  type="button"
                  className={'hk-alert' + (ready ? '' : ' wait')}
                  style={tint(thief.who)}
                  onClick={defend}
                >
                  <Face avatar={avatars[thief.who]} mood={() => 'smug'} color={crews[thief.who]} />
                  <span>
                    <b>
                      {people[thief.who]} {thief.doing === 'steal' ? 'is stealing from' : 'broke into'} your{' '}
                      {names[thief.node]}!
                    </b>
                    <small>
                      {ready
                        ? 'Click here to kick them out'
                        : `Your lock recharges in ${Math.ceil((s.kickAt - now) / 1000)} s`}
                    </small>
                  </span>
                  {ready && <kbd>F</kbd>}
                </button>
              )}
            </div>
          )}
          <div className="hk-toasts" aria-live="polite">
            {s.phase !== 'results' &&
              toasts.map((t) => (
                <span key={t.id} className={t.tone}>
                  {t.text}
                </span>
              ))}
          </div>
        </div>
        {s.phase === 'count' && (
          <div className="hk-count" key={second}>
            {second > 0 ? second : 'Hack!'}
          </div>
        )}
        {s.stun && <Stunned s={s} now={now} />}
        {s.popups && (
          <Popups
            left={s.popups.left}
            who={people[s.popups.by]}
            close={() => (act({ type: 'close' }), play('pop'))}
          />
        )}
      </div>
      <div className="hk-cams" ref={cams} style={{ width: spot.side }}>
        {s.sides
          .map((x, i) => ({ x, i }))
          .sort((a, b) => +(b.i === me) - +(a.i === me))
          .map(({ x, i }) => {
            const theft = playing && x.target === me && i !== me
            return (
              <button
                type="button"
                key={i}
                data-side={i}
                style={tint(i)}
                disabled={!playing}
                aria-label={`${i === me ? 'You' : x.name}: ${x.files} files`}
                className={
                  'hk-cam' +
                  (shown === i && s.phase !== 'setup' && s.phase !== 'results' ? ' on' : '') +
                  (i === me ? ' me' : '')
                }
                onClick={() => visit(i)}
              >
                <Face avatar={x.avatar} mood={() => moodOf(i)} color={crews[i]} />
                <span className="who">
                  {i === me ? 'You' : x.name}
                  {x.bot && <em>bot</em>}
                </span>
                {!x.vacant &&
                  x.files === top &&
                  s.phase === 'play' &&
                  s.sides.some((o) => !o.vacant && o.files < top) && (
                    <Crown className="crown" fill="currentColor" />
                  )}
                <span className="n" key={x.files}>
                  <FileIcon />
                  {x.files}
                </span>
                {s.phase === 'setup' ? (
                  <small>{x.ready ? 'Ready' : 'Hiding files…'}</small>
                ) : (
                  s.phase === 'play' && (
                    <small className={theft ? 'bad' : ''}>
                      {x.underdog
                        ? 'Underdog boost'
                        : i === me
                          ? 'Click to defend'
                          : theft
                            ? 'In your network!'
                            : 'Click to hack'}
                    </small>
                  )
                )}
              </button>
            )
          })}
      </div>
    </main>
  )
}
const Head = ({ n, who, hidden, extra }: { n: number; who: string; hidden?: boolean; extra?: string }) => (
  <div className="hk-head">
    {hidden ? <LockKeyhole /> : <Gear kind={kindOf(n)} />}
    <div>
      <small>{who ? who + '’s' : 'Your'}</small>
      <h3>{names[n]}</h3>
    </div>
    {extra && <em>{extra}</em>}
  </div>
)
function About({ s, shown, sel, pulling }: { s: View; shown: number; sel: number; pulling: boolean }) {
  const side = s.sides[shown],
    node = side.nodes[sel],
    leaf = isLeaf(sel),
    home = shown === s.me
  if (home) {
    const Shield = node.guard && guardIcon[node.guard]
    return (
      <>
        {leaf && (
          <p className="loot">
            <FileIcon /> <b>{node.files}</b> {node.files === 1 ? 'file' : 'files'} here
          </p>
        )}
        <p>
          {!leaf
            ? 'This only connects machines. Your files are on the PCs and servers.'
            : node.leaked
              ? 'A rival knows the password. Kick them out and it changes.'
              : s.drop === sel
                ? 'Safe. The files you steal land here.'
                : 'Safe. Nobody has broken in.'}
        </p>
        {Shield && (
          <p className="chip">
            <Shield />{' '}
            <span>
              <b>{guardInfo[node.guard!].name}</b> {guardInfo[node.guard!].text}
            </span>
          </p>
        )}
      </>
    )
  }
  if (!node.seen) return <p>Hidden. You can only reach a machine through one you already opened.</p>
  if (!node.open)
    return (
      <>
        <p>
          {leaf
            ? 'There may be files in here. Solve the lock to look inside.'
            : sel
              ? 'Three machines are behind this switch. Open it to reach them.'
              : 'The front door. Everything else is behind it.'}
        </p>
        {node.guard && (
          <p className="chip">
            <guardIcon.firewall />{' '}
            <span>
              <b>Firewall</b> 2 locks to solve
            </span>
          </p>
        )}
      </>
    )
  if (!leaf) return <p>You control this. Pick a machine behind it.</p>
  return (
    <>
      <p className="loot">
        <FileIcon /> <b>{node.files}</b> {node.files === 1 ? 'file' : 'files'} here
      </p>
      {!pulling && (
        <p>
          {node.files
            ? 'You’re in! Grab them before the owner notices.'
            : 'Nothing here. Try another machine.'}
        </p>
      )}
    </>
  )
}
function Steal({ s, clock, pull }: { s: View; clock: () => number; pull: () => void }) {
  const ref = useRef<HTMLElement>(null),
    latest = useRef(s)
  latest.current = s
  useEffect(() => {
    let id = requestAnimationFrame(function loop() {
      id = requestAnimationFrame(loop)
      const v = latest.current,
        j = v.steal
      if (j && ref.current)
        ref.current.style.transform = `scaleX(${Math.min(1, (j.done + Math.max(0, clock() - v.t) * j.rate) / rules.steal)})`
    })
    return () => cancelAnimationFrame(id)
  }, [clock])
  const tired = s.steal!.pulled >= rules.pullMost
  return (
    <div className="hk-steal">
      <div className="time">
        <i ref={ref} />
      </div>
      <button type="button" className="hk-big good" onPointerDown={pull}>
        <Hand /> {tired ? 'Almost there…' : 'Pull!'} <kbd>Space</kbd>
      </button>
      <p>Tap fast to pull the file out sooner.</p>
    </div>
  )
}
function GadgetSlot({ s, target, fire }: { s: View; target: number; fire: () => void }) {
  if (!s.gadget)
    return (
      <div className="hk-gadget none">
        <Gift />
        <span>
          <b>No gadget</b>
          <small>Open a PC or server to find one</small>
        </span>
      </div>
    )
  const I = gadgetIcon[s.gadget]
  return (
    <button type="button" className="hk-gadget" key={s.gadget} onClick={fire} style={tint(target)}>
      <I />
      <span>
        <b>{gadgetInfo[s.gadget].name}</b>
        <small>Use on {s.sides[target]?.name}</small>
      </span>
      <kbd>G</kbd>
    </button>
  )
}
function Setup({
  s,
  card,
  pick,
  act,
  play,
}: {
  s: View
  card: number
  pick: (i: number) => void
  act: (a: Action) => void
  play: (n: Sfx) => void
}) {
  const mine = s.sides[s.me]
  if (!mine)
    return (
      <div className="hk-info">
        <h3>Waiting for the match</h3>
      </div>
    )
  return (
    <div className="hk-setup">
      <ol>
        <li>
          <FileIcon />
          <span>
            <b>Hide</b> your 8 files
          </span>
        </li>
        <li>
          <LockKeyhole />
          <span>
            <b>Break in</b> to rivals
          </span>
        </li>
        <li>
          <Trophy />
          <span>
            <b>Most files</b> wins
          </span>
        </li>
      </ol>
      <h3>
        Your defences <small>{card >= 0 ? 'Now click a machine' : 'Click one to move it'}</small>
      </h3>
      {guards.map((g, i) => {
        const I = guardIcon[g]
        return (
          <button
            type="button"
            key={i}
            className={'hk-card ' + g}
            aria-pressed={card === i}
            disabled={mine.ready}
            draggable={!mine.ready}
            onDragStart={(e) => e.dataTransfer.setData('text/plain', String(i))}
            onClick={() => pick(i)}
          >
            <I />
            <span>
              <b>{guardInfo[g].name}</b>
              <small>{guardInfo[g].text}</small>
            </span>
            <em>{names[s.posts[i]]}</em>
          </button>
        )
      })}
      <p className={'pool' + (s.pool ? ' some' : '')}>
        {s.pool ? (
          <>
            <FileIcon /> {s.pool} in your paws. Press + on a machine
          </>
        ) : (
          'Use − and + to move files around'
        )}
      </p>
      <div className="row">
        <button
          type="button"
          className="quiet"
          disabled={mine.ready}
          onClick={() => (act({ type: 'shuffle' }), play('dice'))}
        >
          <Dices /> Shuffle
        </button>
        <button
          type="button"
          className="hk-big good"
          disabled={!!s.pool}
          onClick={() => (act({ type: 'ready', on: !mine.ready }), play('success'))}
        >
          {mine.ready ? 'Wait, change it' : 'Ready!'}
        </button>
      </div>
    </div>
  )
}
function Stunned({ s, now }: { s: View; now: number }) {
  const { kind, until, by } = s.stun!,
    I = { zap: Zap, freeze: Snowflake, kick: DoorOpen }[kind]
  return (
    <div className={'hk-stun ' + kind}>
      <I fill={kind === 'zap' ? 'currentColor' : 'none'} />
      <b>
        {{ zap: 'Zapped by a trap!', freeze: s.sides[by]?.name + ' froze you!', kick: 'Kicked out!' }[kind]}
      </b>
      <span>Back in {Math.max(0, (until - now) / 1000).toFixed(1)} s</span>
    </div>
  )
}
const ads = [
  ['Congratulations!', 'You are visitor number 9. You win a used sock.'],
  ['Your cat ordered this', '400 kg of tuna. Tracking number: meow.'],
  ['Hot soup in your area', 'It wants to meet you tonight.'],
  ['Update your moustache', 'Version 12 fixes a wobble on the left side.'],
]
function Popups({ left, who, close }: { left: number; who: string; close: () => void }) {
  const [gone, set] = useState<number[]>([])
  // The server counts, the screen remembers which ones were closed.
  const open = ads
    .map((_, i) => i)
    .filter((i) => !gone.includes(i))
    .slice(0, Math.max(left, ads.length - gone.length))
  return (
    <div className="hk-popups">
      {open.map((i) => (
        <div key={i} style={{ ['--i' as string]: i }}>
          <header>
            {ads[i][0]}
            <button type="button" aria-label="Close ad" onClick={() => (set([...gone, i]), close())}>
              <X />
            </button>
          </header>
          <p>{ads[i][1]}</p>
          <small>Sent by {who}</small>
        </div>
      ))}
    </div>
  )
}
function Results({
  s,
  now,
  me,
  mood,
  play,
  finish,
  calm,
}: {
  s: View
  now: number
  me: string
  mood: (i: number) => Mood
  play: (n: Sfx, r?: number) => void
  finish: () => void
  calm: boolean
}) {
  const order = s.sides
      .map((x, i) => ({ x, i }))
      .filter(({ x }) => !x.vacant)
      .sort((a, b) => b.x.files - a.x.files),
    top = Math.max(1, order[0].x.files),
    since = now - (s.end - rules.results),
    rise = Math.min(1, Math.max(0, since / 2200)),
    counted = Math.floor(rise * top),
    done = rise >= 1
  useEffect(() => {
    if (counted && !done) play('coin', 0.8 + counted * 0.05)
  }, [counted])
  useEffect(() => {
    if (done) play(s.winner === s.me ? 'success' : 'cheer')
  }, [done])
  return (
    <div className="hk-results">
      <h2>
        {!done
          ? 'Counting files…'
          : s.winner < 0
            ? 'It’s a draw!'
            : s.winner === s.me
              ? 'You win!'
              : s.sides[s.winner].name + ' wins!'}
      </h2>
      <div className="podium">
        {order.map(({ x, i }) => {
          const n = Math.min(x.files, Math.round(rise * top)),
            award = s.awards.find((a) => a.side === i),
            place = 1 + order.filter((o) => o.x.files > x.files).length
          return (
            <div
              key={i}
              style={tint(i)}
              className={(done && x.files === top ? 'first' : '') + (i === s.me ? ' me' : '')}
            >
              <Face
                avatar={x.avatar}
                mood={() => (done && x.files === top ? 'cheer' : done ? mood(i) : 'work')}
                color={crews[i]}
              />
              <b>{i === s.me ? 'You' : x.name}</b>
              <div className="column" style={{ height: `calc(3.2em + ${(n / top) * 34}%)` }}>
                <strong>
                  <FileIcon />
                  {n}
                </strong>
                {done && <em>{['1st', '2nd', '3rd', '4th'][place - 1]}</em>}
              </div>
              <p style={{ opacity: done ? 1 : 0 }}>
                {award && (
                  <>
                    <b>{award.title}</b>
                    {award.text}
                  </>
                )}
              </p>
            </div>
          )
        })}
      </div>
      {done && s.winner === s.me && !calm && <PartyPopper className="party" />}
      {me === s.owner && since > 6000 ? (
        <button type="button" className="hk-big" onClick={finish}>
          Back to lobby
        </button>
      ) : (
        <small>Back to the lobby in {Math.max(0, Math.ceil((s.end - now) / 1000))} s</small>
      )}
    </div>
  )
}
