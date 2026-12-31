import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { Flag, Star } from 'lucide-react'
import { Sound, type Sfx } from '../common/audio'
import { Port, Mini, Piece } from './harbor'
import {
  district,
  forecast,
  districts,
  paints,
  pennants,
  places,
  price,
  rent,
  cards,
  goals,
  type Beat,
  type Harbor,
  type Sailor,
} from './wharf'

function coord(i: number) {
  return i < 6 ? [i, 0] : i < 12 ? [6, i - 6] : i < 18 ? [18 - i, 6] : [0, 24 - i]
}
const percent = (value: number) => (value / 7) * 100 + '%'
const sounds: Record<Beat['k'], Sfx> = {
  sail: 'splash',
  ferry: 'splash',
  pay: 'coin',
  buy: 'cash',
  sold: 'hammer',
  build: 'hammer',
  card: 'paper',
  goal: 'star',
  round: 'bell',
  say: 'pop',
  auction: 'notify',
  call: 'notify',
}
function Token({ s, q, still }: { s: Harbor; q: Sailor; still: boolean }) {
  const i = s.sailors.indexOf(q),
    cluster = s.sailors.filter((p) => p.pos === q.pos)
  const n = cluster.indexOf(q),
    count = cluster.length
  const [x, y] = coord(q.pos)
  const shift = count < 3 ? 0.28 : 0.22,
    dx =
      count > 3
        ? ((n % 3) - 1) * shift
        : count === 1 && s.lots[q.pos].owner?.length
          ? 0.105
          : (n - (count - 1) / 2) * shift
  const left = percent(x + 0.5 + dx),
    top = percent(y + 0.34 + (count > 3 ? (n < 3 ? -0.12 : 0.14) : 0))
  const el = useRef<HTMLDivElement>(null),
    pos = useRef(q.pos)
  useLayoutEffect(() => {
    const start = pos.current,
      steps = (q.pos + 24 - start) % 24
    pos.current = q.pos
    if (!el.current || !steps || still) return
    const ferry = steps === 12 && (start === 4 || start === 16)
    const frames: Keyframe[] = []
    const size = count > 3 ? 0.68 : 1
    for (let step = 0; step < (ferry ? 1 : steps); step++) {
      const [a, b] = coord((start + step) % 24),
        [c, d] = coord((start + step + (ferry ? 12 : 1)) % 24)
      for (let k = 0; k <= 7; k++) {
        const t = k / 7,
          lift = 4 * t * (1 - t)
        frames.push({
          left: percent(0.5 + a + (c - a) * t + dx),
          top: percent(0.34 + b + (d - b) * t - lift * (ferry ? 0.55 : 0.31)),
          transform:
            'translate(-50%,-50%) rotate(' +
            (c - a) * lift * 6 +
            'deg) scale(' +
            size * (1 + 0.22 * lift) +
            ')',
        })
      }
    }
    const jump = el.current.animate(frames, {
      duration: ferry ? 830 : Math.min(1360, steps * 189),
      easing: 'linear',
    })
    return () => jump.cancel()
  }, [q.pos, still])
  return (
    <div
      className={'hh-token' + (q.id === s.who ? ' active-piece' : '')}
      ref={el}
      style={{ left, top, width: count > 3 ? '4.7%' : count === 3 ? '5.5%' : '6.5%' }}
    >
      <Piece n={i} />
    </div>
  )
}

export function useHarborEffects(p: GameProps, s: Harbor) {
  const [sound] = useState(() => new Sound())
  const [beats, set] = useState<(Beat & { serial: number })[]>([])
  const seq = useRef(0)
  useEffect(() => {
    sound.music('market', 0.64)
    return () => sound.close()
  }, [sound])
  useEffect(() => {
    sound.volume(p.paused ? 0 : p.volume)
    sound.intensity = s.auction || s.deal ? 0.83 : 0.43
  }, [p.paused, p.volume, s, sound])
  useEffect(() => {
    if (!p.volume || p.paused) return
    const ctx = sound.ctx
    if (!ctx) return
    const birds = ctx.createGain()
    birds.gain.value = p.volume * 0.034
    birds.connect(ctx.destination)
    const call = window.setInterval(() => {
      if (ctx.state !== 'running' || document.hidden) return
      for (const delay of [0, 0.34]) {
        const start = ctx.currentTime + delay
        const oscillator = ctx.createOscillator(),
          voice = ctx.createGain()
        oscillator.type = 'triangle'
        oscillator.frequency.setValueAtTime(795, start)
        oscillator.frequency.exponentialRampToValueAtTime(delay ? 1180 : 1320, start + 0.085)
        oscillator.frequency.exponentialRampToValueAtTime(710, start + 0.26)
        voice.gain.setValueAtTime(0, start)
        voice.gain.linearRampToValueAtTime(0.55, start + 0.068)
        voice.gain.exponentialRampToValueAtTime(0.001, start + 0.27)
        oscillator.connect(voice).connect(birds)
        oscillator.start(start)
        oscillator.stop(start + 0.28)
      }
    }, 16900)
    return () => {
      clearInterval(call)
      birds.disconnect()
    }
  }, [sound.ctx, p.volume, p.paused])
  useEffect(() => {
    sound.play('dice', { gain: 0.8 })
  }, [s.roll, sound])
  useEffect(() => {
    if (s.over) sound.play('cheer')
  }, [!!s.over, sound])
  useEffect(() => {
    const unsub = p.subscribe((b: Beat & { type?: string }) => {
      if (b.type !== 'beat') return
      sound.play(sounds[b.k], { gain: sounds[b.k] === 'splash' ? 0.4 : 0.69 })
      const serial = ++seq.current
      set((prev) => [...prev.slice(-9), { ...b, serial }])
    })
    return () => {
      unsub()
    }
  }, [p.subscribe, sound])
  useEffect(() => {
    if (!beats.length) return
    const t = setTimeout(() => set([]), 3200)
    return () => clearTimeout(t)
  }, [beats])
  return {
    sound,
    beats,
    unlock: () => {
      sound.unlock()
      sound.loop('water', 'sea', { gain: 0.084 })
    },
  }
}

export function Board({
  s,
  focus,
  select,
  hover,
  still,
  children,
}: {
  s: Harbor
  focus: number
  select: (i: number) => void
  hover: (i: number) => void
  still: boolean
  children: ReactNode
}) {
  const side = useRef<HTMLDivElement>(null)
  const turn = s.sailors.find((q) => q.id === s.who)!
  const dest = s.action === 'move' ? s.dice.map((n) => forecast(s, turn.id, n).i) : []
  const night = s.round / s.max > 0.76
  useEffect(() => {
    if (still || !side.current || s.action === 'move') return
    const [x, y] = coord(turn.pos)
    const camera = side.current.animate(
      [
        { transform: 'none' },
        { transform: `translate(${(3 - x) * 0.41}%,${(3 - y) * 0.38}%) scale(1.026)`, offset: 0.45 },
        { transform: 'none' },
      ],
      { duration: 1050, easing: 'ease-in-out' },
    )
    return () => camera.cancel()
  }, [turn.pos, s.who, s.action === 'move', still])
  return (
    <div className="hh-board" ref={side}>
      <div className="hh-bay">
        <Port tide={s.round} total={s.max} />
        <div className="hh-mark">
          <span>Est. 1894</span>
          <strong>Port Sol</strong>
        </div>
        <div className="hh-tide">
          {s.fog >= s.round
            ? 'Fog · Half rent'
            : s.fest < 0
              ? 'Each lap pays ¤120'
              : 'Festival · ' + districts[s.fest] + ' ×1.5'}
        </div>
        {children}
      </div>
      {places.map((name, i) => {
        const [x, y] = coord(i),
          d = district(i),
          lot = s.lots[i],
          owner = s.sailors.findIndex((a) => a.id === lot.owner)
        const berth = !price(i)
        const color = berth ? '#153e49' : paints[d]
        return (
          <button
            key={i}
            aria-label={'Inspect ' + name}
            style={{ gridColumn: x + 1, gridRow: y + 1, '--district': color } as React.CSSProperties}
            className={
              'hh-lot' +
              (berth ? ' berth' : '') +
              (focus === i ? ' selected' : '') +
              (dest.includes(i) ? ' route' : '')
            }
            onPointerEnter={(e) => {
              if (e.pointerType !== 'touch') hover(i)
            }}
            onPointerLeave={() => hover(-1)}
            onFocus={() => hover(i)}
            onBlur={() => hover(-1)}
            onClick={() => select(i)}
          >
            <Mini key={lot.level + '-' + lot.owner} i={i} level={lot.level} night={night} />
            <span>
              <b>{name}</b>
              {!berth && <em>{lot.owner ? 'R' + rent(s, i) : '¤' + price(i)}</em>}
            </span>
            {owner !== -1 && (
              <span className="hh-flag" style={{ background: pennants[owner] }}>
                <Flag size={12} fill="currentColor" />
                {lot.level + 1}
              </span>
            )}
            {!berth && s.fest === d && <Star className="hh-fest" size={15} fill="#ffce47" />}
            {dest.includes(i) && <span className="hh-stop">{s.dice[dest.indexOf(i)]}</span>}
          </button>
        )
      })}
      {s.sailors.map((q) => (
        <Token s={s} q={q} key={q.id} still={still} />
      ))}
    </div>
  )
}

export function Effects({
  beats,
  s,
  still,
}: {
  beats: (Beat & { serial: number })[]
  s: Harbor
  still: boolean
}) {
  const card = beats.findLast((b) => b.k === 'card' || b.k === 'goal')
  const data = card?.k === 'card' ? cards[card.id] : card?.k === 'goal' ? goals[card.id] : null
  const seat = (id: string) => s.sailors.findIndex((p) => p.id === id)
  const bin = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!bin.current || still) return
    for (const b of beats) {
      if (b.k !== 'pay') continue
      const el = bin.current.querySelector<HTMLElement>('[data-coin="' + b.serial + '"]')
      if (!el || el.dataset.flew) continue
      el.dataset.flew = '1'
      const spot = (id: string) => {
        const r = bin
          .current!.parentElement!.querySelector(id ? '[data-holder="' + seat(id) + '"]' : '.hh-port')!
          .getBoundingClientRect()
        return [r.x + r.width * 0.5, r.y + r.height * 0.5]
      }
      const [x, y] = spot(b.from),
        [u, v] = spot(b.to)
      el.style.left = x + 'px'
      el.style.top = y + 'px'
      el.animate(
        [
          { opacity: 1, transform: 'scale(.7)' },
          {
            opacity: 1,
            transform: `translate(${(u - x) * 0.5}px,${(v - y) * 0.5 - 65}px) rotateY(360deg) scale(1.25)`,
          },
          { opacity: 0, transform: `translate(${u - x}px,${v - y}px) rotateY(720deg)` },
        ],
        980,
      )
    }
  }, [beats, still])
  return (
    <div ref={bin} className="hh-effects">
      {beats.map((b) =>
        b.k === 'pay' ? (
          <i key={b.serial} data-coin={b.serial}>
            ¤{b.n}
          </i>
        ) : null,
      )}
      {card && data && 'who' in card && (
        <section key={card.serial}>
          <small>{s.sailors[seat(card.who)].name}</small>
          <h3>{data.title}</h3>
          {data.text}
        </section>
      )}
    </div>
  )
}
