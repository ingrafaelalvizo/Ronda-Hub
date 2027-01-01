// Suit display: vitals, helmet glass, rifle scope, landing report, teleporter terminal and achievements.
import { useEffect, useRef, useState } from 'react'
import { Award, LogIn, Undo2 } from 'lucide-react'
import { Btn, Modal } from '../common/ui'
import { weatherOf, weathers } from './biomes'
import { heroes, place, rules, type Place } from './data'
import { inShip, isInside } from './ground'
import { advance, load, medals, save, type Medal, type Record_ } from './medals'
import type { Game } from './scene'
import type { View } from './sim'
import { Lock, type Body } from './walk'

type Me = View['crew'][number]
// Where the suit has given way, in the order it happens.
const tears = [
  'M43 41l5 7-4 4 6 8',
  'M61 46l-6 5 5 6',
  'M36 72l6 5-3 6 5 5',
  'M62 74l-5 6 4 6',
  'M52 62l-4 6 6 3',
]
export function Vitals({ me, body }: { me: Me; body?: Body }) {
  const hp = Math.max(0, Math.min(1, me.hp / me.max)),
    run = body?.stamina ?? 1,
    round = 2 * Math.PI * 46
  return (
    <div
      className={'gk-vitals' + (hp < 0.35 ? ' is-low' : '') + (body?.tired ? ' is-tired' : '')}
      role="img"
      aria-label={`Health ${me.hp} of ${me.max}. Stamina ${Math.round(run * 100)}%`}
    >
      <svg viewBox="0 0 100 124">
        <defs>
          <clipPath id="gk-fill">
            <rect x="0" y={12 + (1 - hp) * 92} width="100" height="120" />
          </clipPath>
          <path
            id="gk-man"
            d="M50 12c7 0 11 5 11 12 0 5-2 8-4 10 9 1 14 4 16 11l5 22c1 5-5 7-7 2l-6-17-1 16 3 32c1 6-9 7-10 1l-5-27h-4l-5 27c-1 6-11 5-10-1l3-32-1-16-6 17c-2 5-8 3-7-2l5-22c2-7 7-10 16-11-2-2-4-5-4-10 0-7 4-12 11-12z"
          />
        </defs>
        <path className="arc" d="M26 103A46 46 0 1 1 74 103" />
        <path
          className="arc is-on"
          d="M26 103A46 46 0 1 1 74 103"
          style={{ strokeDasharray: `${run * round * 0.826} ${round}` }}
        />
        <use href="#gk-man" className="lost" />
        <use href="#gk-man" className="left" clipPath="url(#gk-fill)" />
        {tears.slice(0, Math.ceil(me.torn * tears.length - 0.05)).map((d) => (
          <path key={d} d={d} className="tear" />
        ))}
      </svg>
      <b>{me.hp}</b>
    </div>
  )
}
export const Glass = ({ torn }: { torn: number }) => (
  <div className="gk-glass" aria-hidden>
    {torn > 0.45 && (
      <svg viewBox="0 0 300 200" preserveAspectRatio="none" style={{ opacity: Math.min(1, torn) }}>
        <path d="M0 62l21 8 9 19 22 3M21 70l17-13 4-19M30 89l-11 22M300 148l-26-9-8-22-23-4M274 139l-13 17 3 21M266 117l12-16" />
      </svg>
    )}
  </div>
)
export const Scope = ({ zoom }: { zoom: number }) => (
  <div className="gk-scope" aria-hidden>
    <i />
    <b />
    <span>{zoom.toFixed(1)}×</span>
  </div>
)
const people: Record<string, string> = {
  moss: 'Abandoned',
  frost: '41, none responding',
  cinder: 'Evacuated',
  violet: 'Unknown',
  ossuary: 'One, deceased',
  ashwood: 'None since the fire',
  rustfall: '12 registered',
  blacktide: '0. Lights still on',
  vesper: 'Rising',
  null: 'Not listed',
  quarry: 'Automated',
  halo: '3100',
}
// Arrival report, typed across the visor while the ship goes down.
export function Report({ v, p }: { v: View; p: Place }) {
  const sky = weathers[weatherOf(p.biome, v.seed)]
  return (
    <dl className="gk-report" key={p.id + v.seed}>
      <div>
        <dt>World</dt>
        <dd>{p.name}</dd>
      </div>
      <div>
        <dt>Population</dt>
        <dd>{people[p.id] ?? 'Unknown'}</dd>
      </div>
      <div>
        <dt>Conditions</dt>
        <dd>
          {p.kind === 'danger' ? sky + '. ' : ''}
          {p.hazard || p.note}
        </dd>
      </div>
    </dl>
  )
}
export function TelePanel({ v, g, me, send }: { v: View; g: Game; me: Me; send: (a: unknown) => void }) {
  const q = v.tele,
    away = v.crew.filter((c) => !inShip(c) && (c.lock !== Lock.dead || c.recovery === 'field')),
    world = place(v.at),
    off = v.phase !== 'ground',
    busy = off || !!q.mode || q.wait > 0
  return (
    <Modal title="Teleporter" close={() => g.resume()}>
      <div className="gk-tele">
        <p className="gk-read">
          <span>Status</span>
          <b>
            {off
              ? 'Only works after landing'
              : q.mode
                ? `Charging · ${q.t.toFixed(1)}`
                : q.wait
                  ? `Recharging · ${q.wait} s`
                  : 'Ready'}
          </b>
          <i>
            <u style={{ width: `${(off ? 0 : q.mode ? 1 : 1 - q.wait / rules.teleport) * 100}%` }} />
          </i>
        </p>
        <section>
          <div>
            <h3>Bring someone back</h3>
            <p>
              {away.length
                ? `Picks one at random: ${away.map((c) => (c.id === me.id ? 'you' : c.name)).join(', ')}`
                : 'Everyone is aboard'}
            </p>
          </div>
          <Btn
            tone="primary"
            sound="relay"
            icon={<Undo2 size={16} />}
            disabled={busy || !away.length}
            onClick={() => send({ type: 'teleport', key: 'back' })}
          >
            Recall
          </Btn>
        </section>
        <section>
          <div>
            <h3>Go inside</h3>
            <p>
              {world?.kind === 'danger' || off
                ? 'Drops you in a random room, on any level. Step on the plate and stay there'
                : 'There is no facility here'}
            </p>
          </div>
          <Btn
            tone="danger"
            sound="relay"
            icon={<LogIn size={16} />}
            disabled={busy || world?.kind !== 'danger'}
            onClick={() => {
              send({ type: 'teleport', key: 'in' })
              g.resume()
            }}
          >
            Send me
          </Btn>
        </section>
        <small>One person every {rules.teleport} seconds. Large items stay behind.</small>
      </div>
    </Modal>
  )
}
export function useMedals(v: View, id: string, g: Game | null) {
  const record = useRef<Record_>(null)
  record.current ??= load()
  const [toast, setToast] = useState<Medal[]>([])
  useEffect(() => {
    if (!v.me || v.phase === 'choose') return
    const q = advance(record.current!, v, id)
    if (!q) return
    record.current = q.record
    save(q.record)
    if (!q.fresh.length) return
    g?.w.audio.play('star')
    setToast((list) => [...list, ...q.fresh])
  }, [v, id, g])
  useEffect(() => {
    if (!toast.length) return
    const t = window.setTimeout(() => setToast((list) => list.slice(1)), 4600)
    return () => window.clearTimeout(t)
  }, [toast])
  return { record: record.current, toast: toast[0] }
}
export const Toast = ({ m }: { m?: Medal }) =>
  m ? (
    <div className="gk-toast" role="status" key={m.id}>
      <Award size={26} />
      <small>Achievement</small>
      <b>{m.title}</b>
    </div>
  ) : null
export function MedalPanel({ r, close }: { r: Record_; close: () => void }) {
  const won = medals.filter((m) => (r.best[m.id] ?? 0) >= m.goal).length
  return (
    <Modal title={`Achievements · ${won} of ${medals.length}`} wide close={close}>
      <ul className="gk-medals">
        {medals.map((m) => {
          const n = r.best[m.id] ?? 0
          return (
            <li key={m.id} className={n >= m.goal ? 'is-won' : ''}>
              <Award size={20} />
              <b>{m.title}</b>
              <span>{m.note}</span>
              {m.goal > 1 && (
                <i title={`${n} of ${m.goal}`}>
                  <u style={{ width: `${(n / m.goal) * 100}%` }} />
                </i>
              )}
              {m.goal > 1 && (
                <small>
                  {n} / {m.goal}
                </small>
              )}
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}
export const whereIs = (c: Me, v: View) =>
  c.lock === Lock.dead
    ? c.recovery === 'abyss'
      ? 'No revival'
      : c.recovery === 'aboard'
        ? 'Dead, aboard'
        : c.recovery === 'field'
          ? 'Dead, outside'
          : 'Dead, lost'
    : c.lock === Lock.down
      ? `Down ${Math.ceil(c.bleed)} s`
      : c.lock === Lock.held && !c.giantGrab
        ? 'Caught'
        : c.lock === Lock.seat
          ? c.post
            ? 'Turret'
            : 'Helm'
          : v.phase !== 'ground'
            ? heroes[c.hero].name
            : inShip(c)
              ? 'Ship'
              : isInside(c.x)
                ? 'Inside'
                : 'Outside'
