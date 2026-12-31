import { useEffect, useRef, useState } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { Banner, Feed, Hud, useFeed } from '../common/ui'
import { Stage } from '../common/stage'
import type { Driver } from './course'
import { Rocket, Shield, Zap, PackageOpen } from 'lucide-react'
import { powers } from './pickups'
import { gates } from './metro'
import {
  Chain,
  Lessons,
  Lights,
  NextGate,
  Place,
  Podium,
  RouteMap,
  Showroom,
  Standing,
  Tach,
  clock,
  nameOf,
} from './hud'
import { scene } from './scene'
import type { RaceView } from './server'
import './style.css'
type Note = { id: number; title: string; sub?: string; tone?: 'good' | 'bad' | 'accent' }
function Item({ me, p }: { me: Driver; p: GameProps }) {
  const kind = me.item,
    ItemIcon = kind === 'rocket' ? Rocket : kind === 'shield' ? Shield : kind === 'pulse' ? Zap : PackageOpen
  const active =
    me.barrier > 0
      ? 'Shield · ' + me.barrier.toFixed(1) + 's'
      : me.air > 0
        ? 'Airborne'
        : me.surge > 0
          ? 'Rocket · ' + me.surge.toFixed(1) + 's'
          : ''
  return (
    <button
      type="button"
      className={'cr-item ' + kind}
      disabled={!kind || !!me.wreck}
      onClick={(e) => {
        p.send({ type: 'item' })
        e.currentTarget.blur()
      }}
    >
      <ItemIcon size={28} />
      <span>
        <b>{kind ? powers[kind].name : active || 'Item slot'}</b>
        <small>{kind ? active || powers[kind].effect : 'Drive through a crate'}</small>
      </span>
      {kind && <kbd>F</kbd>}
    </button>
  )
}
export default function Race(p: GameProps) {
  const s = p.state as RaceView,
    me = s.a.find((j: Driver) => j.id === p.me.id)
  const latest = useRef(p)
  latest.current = p
  const [feed, push] = useFeed(3.2, 4),
    [note, say] = useState<Note>()
  const splits = useRef(new Map<number, number>())
  const { subscribe } = p
  useEffect(() => {
    let next = 0,
      timer = 0
    const show = (title: string, sub?: string, tone?: Note['tone'], hold = 1.7) => {
      say({ id: ++next, title, sub, tone })
      window.clearTimeout(timer)
      timer = window.setTimeout(() => say(undefined), hold * 1000)
    }
    const off = subscribe((e) => {
      if (e?.type !== 'race') return
      const { current } = latest,
        view = current.state as RaceView,
        who = (id: string) => nameOf(current, id, view.a),
        self = e.id === current.me.id
      if (e.kind === 'perfect' && self) show('Perfect start', undefined, 'good', 1.2)
      if (e.kind === 'takedown') {
        if (e.by === current.me.id) show('Takedown', who(e.id) + ' is out of the way. Nitro +45', 'accent')
        else if (self) show('Wrecked', 'By ' + who(e.by), 'bad')
        else push(who(e.by) + ' took down ' + who(e.id), 'info')
      }
      if (e.kind === 'wreck' && self) show('Wrecked', undefined, 'bad')
      if (e.kind === 'finish') {
        if (self) show('Finish', clock(view.t), 'accent', 3)
        else push(who(e.id) + ' finished in place ' + e.n, 'info')
      }
      if (e.kind === 'photo') show('Photo finish', undefined, 'accent', 2.4)
      if (e.kind === 'gate' || e.kind === 'lap' || e.kind === 'best') {
        const cp = view.a.find((j) => j.id === e.id)?.cp ?? 0,
          mark = e.kind === 'gate' ? e.n : -1 - Math.ceil(cp / 100) - cp
        if (!splits.current.has(mark)) splits.current.set(mark, view.t)
        else if (self && e.kind === 'gate' && e.n % 3 === 0)
          push('+' + (view.t - splits.current.get(mark)!).toFixed(2) + ' s to the leader')
      }
      if (!self) return
      if (e.kind === 'lap' || e.kind === 'best') {
        const laps = Number(current.options.laps),
          lap = (view.a.find((j) => j.id === e.id)?.lap ?? 0) + 1
        show(
          lap >= laps - 0 ? 'Final lap' : 'Lap ' + (lap + 1),
          (e.kind === 'best' ? 'Best lap ' : '') + clock(e.n),
          'accent',
        )
      }
      if (e.kind === 'pass') push('Close call. Nitro +14', 'good')
      if (e.kind === 'crate') push('Item ready · press F', 'good')
      if (e.kind === 'slowed') show('Pulse hit', who(e.by) + ' slowed you down', 'bad', 0.95)
      if (e.kind === 'pulse')
        show(e.n ? 'Pulse hit ×' + e.n : 'No rivals in range', 'Reach cars within 32 m', 'accent', 1)
      if (e.kind === 'launch') push('Launch pad · Nitro +16', 'good')
      if (e.kind === 'can') push('Nitro +34', 'good')
      if (e.kind === 'bank') push('Chain banked: ' + Math.round(e.n), 'good')
      if (e.kind === 'lost') push('Chain lost', 'bad')
    })
    return () => {
      off()
      window.clearTimeout(timer)
    }
  }, [subscribe, push])
  if (!me) return null
  const city = p.options.arena === 'city',
    practice = p.options.mode === 'practice',
    laps = Number(p.options.laps),
    racing = s.phase === 'race'
  const parked = me.speed < 0.5 && !me.finish && me.cp === 0 && s.phase !== 'podium' && (practice || !racing)
  const showroom = s.phase === 'garage' || parked
  return (
    <div className={'arc race ' + s.phase + (me.turbo ? ' boosting' : '')}>
      <Stage p={p} build={scene} />
      <Hud skin="glass" className="cr" accent="#ffc83d">
        {!showroom && s.phase !== 'podium' && (
          <div className="cr-left">
            <Place s={s} me={me} laps={laps} sectors={city ? gates.length : 8} />
            {s.a.length > 1 && <Standing p={p} s={s} me={me} />}
            {s.record > 0 && <div className="cr-record">Ghost {clock(s.record)}</div>}
            {racing && !city && !practice && p.options.pickups !== 'off' && !me.finish && (
              <Item me={me} p={p} />
            )}
            {me.damage > 20 && <div className="cr-record bad">Body {Math.round(100 - me.damage)}%</div>}
          </div>
        )}
        {s.phase !== 'podium' && !showroom && <RouteMap p={p} s={s} me={me} />}
        {city && racing && !me.finish && !showroom && <NextGate me={me} laps={laps} />}
        {racing && !me.finish && <Chain me={me} />}
        {s.phase !== 'podium' && <Tach me={me} />}
        {showroom && <Showroom p={p} s={s} me={me} />}
        {s.phase !== 'garage' && <Lights left={-s.t} />}
        {note && s.phase !== 'podium' && (
          <Banner id={note.id} title={note.title} sub={note.sub} tone={note.tone} />
        )}
        <div className="cr-feed">
          <Feed list={feed} />
        </div>
        {racing && !me.finish && !showroom && (
          <div className="cr-help">
            <Lessons
              me={me}
              city={city}
              free={practice}
              items={!city && !practice && p.options.pickups !== 'off'}
            />
          </div>
        )}
        {s.phase === 'podium' && <Podium p={p} s={s} me={me} />}
        {s.slow && <div className="cr-photo" />}
      </Hud>
    </div>
  )
}
