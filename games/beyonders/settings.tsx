// Settings for this game only. Every change applies at once and stays in this browser.
import { useEffect, useRef, useState } from 'react'
import { Gamepad2, LayoutPanelTop, Monitor, RotateCcw, Volume2 } from 'lucide-react'
import { Btn } from '../common/ui'
import { qualities, readQuality, saveQuality, type Quality } from '../common/quality'
import type { Link } from './link'
import { usePrefs } from './live'
import {
  actions,
  fixed,
  keyName,
  limits,
  prefs,
  resetPrefs,
  setPrefs,
  type ActionId,
  type Prefs,
} from './prefs'
import { Keys, Sheet, Sub, style } from './sheet'

type Range = keyof typeof limits
type Flag = { [K in keyof Prefs]: Prefs[K] extends boolean ? K : never }[keyof Prefs]
const percent = (v: number) => Math.round(v * 100) + '%'
function Slide({
  k,
  name,
  text,
  note,
}: {
  k: Range
  name: string
  text?: (v: number) => string
  note?: string
}) {
  const v = usePrefs()[k],
    [, lo, hi] = limits[k]
  return (
    <label className="by-set">
      <span>
        {name}
        {note && <small>{note}</small>}
      </span>
      <input
        type="range"
        min={lo}
        max={hi}
        step={(hi - lo) / 40 > 0.9 ? 1 : 0.05}
        value={v}
        style={style({ '--at': (v - lo) / (hi - lo) })}
        onChange={(e) => setPrefs({ [k]: +e.target.value })}
      />
      <output>{(text ?? percent)(v)}</output>
    </label>
  )
}
function Switch({ k, name, note }: { k: Flag; name: string; note?: string }) {
  const on = usePrefs()[k]
  return (
    <label className="by-set is-switch">
      <span>
        {name}
        {note && <small>{note}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={on}
        onChange={(e) => setPrefs({ [k]: e.target.checked })}
      />
    </label>
  )
}
function Pick<V extends string>({
  name,
  note,
  value,
  set,
  list,
}: {
  name: string
  note?: string
  value: V
  set: (v: V) => void
  list: [V, string][]
}) {
  return (
    <div className="by-set is-pick">
      <span>
        {name}
        {note && <small>{note}</small>}
      </span>
      <div role="group" aria-label={name}>
        {list.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => set(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}
type Line = [keys: string, text: string] | ActionId
const groups: [string, Line[]][] = [
  [
    'On foot',
    [
      ['W A S D', 'Move'],
      ['Shift', 'Run'],
      ['Space', 'Jump. Hunters hold it to fly'],
      ['C', 'Crouch'],
      ['LMB', 'Fire or strike'],
      ['RMB', 'Aim, or block with a saber'],
      ['Wheel', 'Camera distance'],
      'aid',
      'vent',
      'power1',
      'power2',
      'draw',
      'drop',
      'helmet',
      'sit',
      'view',
      'beam',
      ['1', 'Take your weapon out or hide it'],
      ['2 3 4 5', 'Wave, cheer, dance, salute'],
    ],
  ],
  [
    'Flying a ship',
    [
      ['Mouse', 'Steer'],
      ['W S', 'Throttle'],
      ['A D', 'Roll. Tap twice to dodge'],
      ['Shift', 'Boost'],
      ['C', 'Drift'],
      ['LMB', 'Fire'],
      ['RMB', 'Lock a target, then launch a missile'],
      ['T', 'Lock the target ahead'],
      ['R', 'Repair the hull'],
      ['Z', 'Autopilot to your mission or course'],
      ['@aid', 'Hold to board, dock, scan or land'],
      ['@beam', 'Hail the ship ahead'],
      ['@view', 'Cockpit or chase view'],
      ['@draw', 'Cancel a jump'],
      ['F', 'Leave the seat'],
    ],
  ],
  [
    'On a turret',
    [
      ['Mouse', 'Aim'],
      ['LMB', 'Fire'],
      ['F', 'Leave the turret'],
    ],
  ],
  [
    'Driving',
    [
      ['W S', 'Drive and brake'],
      ['A D', 'Steer'],
      ['Shift', 'Boost'],
      ['LMB', 'Mounted gun'],
      ['F', 'Get off'],
    ],
  ],
  ['Menus', ['kit', 'map', 'jobs', 'crew', 'look', 'help', ['Esc', 'Close a menu or free the mouse']]],
]
const allowed = /^(Key[A-Z]|Digit[5-9]|F[1-4]|Mouse[34])$/
const fixedFor: Record<string, string> = {
  KeyW: 'moving',
  KeyA: 'moving',
  KeyS: 'moving',
  KeyD: 'moving',
  Space: 'jumping',
  ShiftLeft: 'running',
  ShiftRight: 'running',
  KeyC: 'crouching',
  KeyF: 'leaving a seat',
  Tab: 'the browser',
  Mouse0: 'firing',
  Mouse2: 'aiming',
}
export function bindError(id: ActionId, code: string, keys: Record<ActionId, string>) {
  if (fixedFor[code] || fixed.includes(code))
    return `${code === 'Space' || code.startsWith('Shift') ? code.replace(/Left|Right/, '') : keyName(code)} is used for ${fixedFor[code] ?? 'the game'}`
  if (!allowed.test(code)) return 'Use a letter, 5 to 9, F1 to F4 or a side button of the mouse'
  const other = (Object.keys(keys) as ActionId[]).find((k) => k !== id && keys[k] === code)
  return other ? { swap: other } : undefined
}
function Controls() {
  const p = usePrefs(),
    [wait, listen] = useState<ActionId>(),
    [note, say] = useState<{ id: ActionId; text: string; bad?: boolean }>(),
    hold = useRef(wait)
  hold.current = wait
  useEffect(() => {
    if (!wait) return
    const take = (code: string) => {
      const keys = prefs().keys,
        e = bindError(wait, code, keys)
      if (typeof e === 'string') return say({ id: wait, text: e, bad: true })
      // A key in use changes places with the old one, so nothing is left without a key.
      setPrefs({ keys: { ...keys, ...(e ? { [e.swap]: keys[wait] } : {}), [wait]: code } })
      say({
        id: wait,
        text: e ? `"${actions[e.swap][0]}" moved to ${keyName(keys[wait])}` : 'Saved',
      })
      listen(undefined)
    }
    const key = (e: KeyboardEvent) => {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (e.key === 'Escape') {
          say(undefined)
          return listen(undefined)
        }
        if (!e.repeat) take(e.code)
      },
      mouse = (e: MouseEvent) => {
        if (e.button === 0 && !(e.target as Element).closest('[data-wait]')) return listen(undefined)
        if (e.button === 0) return
        e.preventDefault()
        e.stopPropagation()
        take('Mouse' + e.button)
      },
      stop = (e: Event) => e.preventDefault()
    window.addEventListener('keydown', key, true)
    window.addEventListener('mousedown', mouse, true)
    window.addEventListener('mouseup', stop, true)
    window.addEventListener('contextmenu', stop, true)
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('mousedown', mouse, true)
      // The side buttons go back a page when released.
      window.setTimeout(() => window.removeEventListener('mouseup', stop, true), 400)
      window.setTimeout(() => window.removeEventListener('contextmenu', stop, true), 400)
    }
  }, [wait])
  return (
    <>
      <h3>Mouse</h3>
      <Slide k="sense" name="Look speed" text={(v) => v.toFixed(2)} />
      <Slide k="aimSense" name="Look speed while aiming" text={(v) => v.toFixed(2)} />
      <Switch k="invertY" name="Invert up and down" />
      <Pick
        name="Aim"
        value={p.aimToggle ? 'toggle' : 'hold'}
        set={(v) => setPrefs({ aimToggle: v === 'toggle' })}
        list={[
          ['hold', 'Hold the button'],
          ['toggle', 'Press to switch'],
        ]}
      />
      <Pick
        name="Crouch"
        value={p.crouchToggle ? 'toggle' : 'hold'}
        set={(v) => setPrefs({ crouchToggle: v === 'toggle' })}
        list={[
          ['hold', 'Hold the key'],
          ['toggle', 'Press to switch'],
        ]}
      />
      <p className="by-note by-keynote">
        Click a framed key to change it, then press the new one. Esc cancels. Movement and flight keys are
        fixed.
      </p>
      <div className="by-binds">
        {groups.map(([title, list]) => (
          <section key={title}>
            <h3>{title}</h3>
            {list.map((l) =>
              typeof l === 'string' ? (
                <div key={l} className="by-bind">
                  <span>{actions[l][0]}</span>
                  <button
                    type="button"
                    data-wait={wait === l || undefined}
                    className={wait === l ? 'is-wait' : ''}
                    aria-label={`${actions[l][0]}: ${keyName(p.keys[l])}. Change`}
                    onClick={(e) => {
                      e.currentTarget.blur()
                      say(undefined)
                      listen(wait === l ? undefined : l)
                    }}
                  >
                    {wait === l ? 'Press a key' : keyName(p.keys[l])}
                  </button>
                  {note?.id === l && (
                    <small role="status" className={note.bad ? 'is-bad' : ''}>
                      {note.text}
                    </small>
                  )}
                </div>
              ) : (
                <div key={l[0] + l[1]} className="by-bind">
                  <span>{l[1]}</span>
                  <Keys k={l[0]} />
                </div>
              ),
            )}
          </section>
        ))}
      </div>
    </>
  )
}
// The crosshair as it looks over a dark and a bright place.
function Sight({ kind, fov }: { kind: Prefs['sight']; fov: number }) {
  const s = 70 / fov,
    line = (c: string, w: number) => (
      <g fill="none" stroke={c} strokeWidth={w} strokeLinecap="round">
        {kind === 'dot' && <circle cx="150" cy="66" r="1.6" fill={c} />}
        {kind === 'cross' && <path d="M150 54v7M150 71v7M138 66h7M155 66h7" />}
        {kind === 'circle' && (
          <>
            <circle cx="150" cy="66" r="11" />
            <circle cx="150" cy="66" r="0.8" fill={c} />
          </>
        )}
      </g>
    )
  return (
    <svg className="by-sightview" viewBox="0 0 300 132" role="img" aria-label="Preview of the sight">
      <defs>
        <linearGradient id="by-dusk" x1="0" x2="1" y1="0" y2="0.3">
          <stop offset="0" stopColor="#1a1d20" />
          <stop offset="0.5" stopColor="#5a4a3c" />
          <stop offset="1" stopColor="#c79a62" />
        </linearGradient>
      </defs>
      <rect width="300" height="132" fill="url(#by-dusk)" />
      <g transform={`translate(150 74) scale(${s}) translate(-150 -74)`}>
        <path d="M-80 92L20 70l60 16 70-10 80 14 150-26v100H-80z" fill="#16130f" />
        <path d="M30 78V50h24v-9h10v9h16v28zM214 82V44l16-10 16 10v38z" fill="#0f0d0b" />
        <path d="M146 92V74l-3-2v-7l4-2v-4h6v4l4 2v7l-3 2v18z" fill="#2a2320" />
      </g>
      {line('#05070aa8', 4.4)}
      {line('#f6f3ea', 2)}
    </svg>
  )
}
function Picture() {
  const p = usePrefs(),
    [q, set] = useState<Quality>(readQuality)
  return (
    <>
      <h3>Sight</h3>
      <Sight kind={p.sight} fov={p.fov} />
      <Pick
        name="Style"
        value={p.sight}
        set={(sight) => setPrefs({ sight })}
        list={[
          ['dot', 'Dot'],
          ['cross', 'Cross'],
          ['circle', 'Circle'],
        ]}
      />
      <h3>Camera</h3>
      <Slide k="fov" name="Field of view" text={(v) => Math.round(v) + '°'} />
      <Slide k="shake" name="Camera shake" note="Explosions, hits and hard landings" />
      <Switch k="startFirst" name="Start in first person" />
      <h3>Light</h3>
      <Switch k="mood" name="Area colors" note="Every place has its own light and mood" />
      <Switch k="bloom" name="Glow" note="Light spills from blades, shots and lamps" />
      <Pick
        name="Graphics quality"
        note="Shared with the other games"
        value={q}
        set={(v) => {
          saveQuality(v)
          set(v)
        }}
        list={qualities.map((o) => [o.value, o.value === 'auto' ? 'Auto' : o.label])}
      />
    </>
  )
}
type Tab = 'sound' | 'controls' | 'picture' | 'interface'
export function SettingsSheet({
  link,
  send,
  close,
  start,
  alone,
}: {
  link: Link
  send: (d: unknown) => void
  close: () => void
  start?: Tab
  alone?: boolean // opened from the start or death screen, where the other menus have nothing to show
}) {
  const [tab, set] = useState<Tab>(start ?? 'controls'),
    [sure, ask] = useState(false)
  useEffect(() => {
    if (!sure) return
    const id = window.setTimeout(() => ask(false), 3500)
    return () => window.clearTimeout(id)
  }, [sure])
  return (
    <Sheet title="Settings" nav={alone ? undefined : 'settings'} link={link} send={send} close={close}>
      <div className="by-settings">
        <div>
          <Sub
            label="Settings"
            value={tab}
            set={set}
            list={[
              { value: 'controls', label: 'Controls', icon: Gamepad2 },
              { value: 'picture', label: 'Picture', icon: Monitor },
              { value: 'sound', label: 'Sound', icon: Volume2 },
              { value: 'interface', label: 'Interface', icon: LayoutPanelTop },
            ]}
          />
          <Btn
            size="small"
            tone={sure ? 'danger' : 'ghost'}
            icon={<RotateCcw />}
            onClick={() => {
              if (sure) resetPrefs()
              ask(!sure)
            }}
          >
            {sure ? 'Reset everything?' : 'Reset settings'}
          </Btn>
        </div>
        <div className="by-page" role="tabpanel" key={tab}>
          {tab === 'sound' && (
            <>
              <h3>Volume</h3>
              <Slide k="master" name="Overall" />
              <Slide k="music" name="Music" />
              <Slide k="effects" name="Effects and voices" />
              <p className="by-note">The speaker in the top bar mutes every game at once.</p>
            </>
          )}
          {tab === 'controls' && <Controls />}
          {tab === 'picture' && <Picture />}
          {tab === 'interface' && (
            <>
              <h3>Size and presence</h3>
              <Slide k="hud" name="Interface size" />
              <Slide
                k="hudFade"
                name="When nothing happens"
                note="How visible the gauges stay after a few calm seconds"
              />
              <h3>Help</h3>
              <Switch k="hints" name="Hints" note="First steps and key reminders" />
            </>
          )}
        </div>
      </div>
    </Sheet>
  )
}
