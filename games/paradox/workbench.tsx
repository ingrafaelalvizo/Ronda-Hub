// Editor interface of the sandbox.
import { Copy, Eraser, FolderOpen, MousePointer2, Play, Redo2, Save, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { Btn, Modal, Panel, Prompts, Slot, Tabs } from '../common/ui'
import type { Dir, Kind, Part } from './format'
import { chambers } from './levels'
import type { Link, Tool } from './link'
import { signals } from './set'
import { css } from './theme'
import type { View } from './wire'

const tiles: [number, string, string][] = [
  [1, 'Dark metal', '#5b6884'],
  [2, 'Portal panel', '#f0f3f8'],
  [3, 'Glass', '#a9ddf5'],
  [4, 'Platform', '#c4ccda'],
  [7, 'Ladder', '#ffc04a'],
  [5, 'Acid', '#8df53a'],
  [6, 'Spikes', '#dfe5ef'],
  [8, 'Bounce gel', '#1f9dff'],
  [9, 'Slide gel', '#ff7a1e'],
]
type Entry = [name: string, part: Partial<Part> & { k: Kind }]
const parts: Record<string, Entry[]> = {
  Basics: [
    ['Entrance', { k: 'start' }],
    ['Exit', { k: 'exit' }],
    ['Checkpoint', { k: 'check' }],
    ['Rubber duck', { k: 'duck' }],
    ['Cube', { k: 'cube' }],
    ['Mirror cube', { k: 'mirror' }],
    ['Hanging cube', { k: 'hang', h: 3 }],
    ['Ball', { k: 'ball' }],
    ['Crew pad', { k: 'crew' }],
    ['Sign', { k: 'sign', say: 'Hello' }],
  ],
  Switches: [
    ['Floor plate', { k: 'plate' }],
    ['Lever', { k: 'lever' }],
    ['Timed button', { k: 'timer', t: 5 }],
    ['Laser sensor', { k: 'sensor' }],
    ['Orb catcher', { k: 'catcher' }],
    ['Door', { k: 'door' }],
  ],
  Machines: [
    ['Lift', { k: 'lift' }],
    ['Conveyor', { k: 'belt' }],
    ['Gravity field', { k: 'field' }],
    ['Fan', { k: 'fan' }],
    ['Crusher', { k: 'crusher' }],
    ['Laser', { k: 'laser' }],
    ['Orb launcher', { k: 'orb' }],
    ['Portal scrubber', { k: 'scrub' }],
  ],
}
const names = Object.fromEntries(Object.values(parts).flatMap((l) => l.map(([n, p]) => [p.k, n])))
const dirs: Dir[] = ['up', 'down', 'left', 'right']
// Editable numbers per kind: key, label, step, lowest and highest value.
type Field = [
  key: 'w' | 'h' | 's' | 't' | 'n' | 'dx' | 'dy',
  label: string,
  step: number,
  lo: number,
  hi: number,
]
const fields: Partial<Record<Kind, Field[]>> = {
  exit: [
    ['w', 'Width', 1, 1, 4],
    ['h', 'Height', 1, 2, 5],
  ],
  plate: [
    ['w', 'Width', 1, 1, 6],
    ['n', 'Weight', 1, 1, 4],
  ],
  timer: [['t', 'Seconds', 1, 1, 20]],
  catcher: [['t', 'Seconds, 0 stays on', 1, 0, 20]],
  door: [
    ['w', 'Width', 1, 1, 8],
    ['h', 'Height', 1, 1, 8],
  ],
  hang: [['h', 'Rope', 1, 1, 8]],
  lift: [
    ['w', 'Width', 1, 2, 6],
    ['dx', 'Travel across', 1, -20, 20],
    ['dy', 'Travel up', 1, -14, 14],
    ['s', 'Speed', 1, 1, 8],
    ['t', 'Pause', 0.5, 0, 6],
  ],
  belt: [
    ['w', 'Length', 1, 1, 20],
    ['s', 'Speed', 1, -8, 8],
  ],
  field: [
    ['w', 'Width', 1, 1, 20],
    ['h', 'Height', 1, 1, 16],
  ],
  fan: [
    ['w', 'Width', 1, 1, 8],
    ['h', 'Height', 1, 1, 16],
    ['s', 'Strength', 1, 4, 14],
  ],
  crusher: [
    ['w', 'Width', 1, 1, 6],
    ['h', 'Drop', 1, 1, 12],
    ['t', 'Rhythm', 0.5, 1.5, 8],
  ],
  orb: [
    ['t', 'Rhythm', 0.5, 1.5, 12],
    ['s', 'Speed', 1, 3, 12],
  ],
  scrub: [
    ['w', 'Width', 1, 1, 12],
    ['h', 'Height', 1, 1, 12],
  ],
}
const aimed: Kind[] = ['field', 'fan', 'laser', 'orb'],
  driven: Kind[] = ['door', 'lift', 'belt', 'field', 'fan', 'laser', 'orb', 'crusher']
const same = (a: Tool, b: Tool) => JSON.stringify(a) === JSON.stringify(b)
export function Workbench({ p, v, link }: { p: GameProps; v: View; link: Link }) {
  const [tab, setTab] = useState('Blocks'),
    [store, openStore] = useState(false)
  const map = link.map
  const use = (tool: Tool) => {
    link.tool = tool
    link.touch()
  }
  const picked = map?.parts.find(
    (q) => q.k === link.picked?.k && q.x === link.picked.x && q.y === link.picked.y,
  )
  const [name, setName] = useState(map?.name ?? '')
  useEffect(() => setName(map?.name ?? ''), [map?.name])
  if (!map) return null
  const change = (o: Partial<Part>) => p.send({ type: 'put', part: { ...picked, ...o } })
  return (
    <>
      <Slot at="top-left" className="px-bench">
        <Panel>
          <Tabs
            value={tab}
            set={setTab}
            list={['Blocks', ...Object.keys(parts)].map((value) => ({ value, label: value }))}
          />
          <div className="px-swatches">
            {tab === 'Blocks'
              ? tiles.map(([t, label, color]) => (
                  <Btn
                    key={t}
                    on={same(link.tool, { mode: 'tile', tile: t })}
                    onClick={() => use({ mode: 'tile', tile: t })}
                    icon={<i style={{ background: color }} />}
                  >
                    {label}
                  </Btn>
                ))
              : parts[tab].map(([label, part]) => (
                  <Btn
                    key={part.k}
                    on={same(link.tool, { mode: 'part', part })}
                    onClick={() => use({ mode: 'part', part })}
                  >
                    {label}
                  </Btn>
                ))}
          </div>
          {tab !== 'Blocks' && tab !== 'Basics' && (
            <div className="px-signals">
              <span>Signal</span>
              {Object.keys(signals)
                .slice(0, 8)
                .map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={link.signal === k}
                    aria-label={'Signal ' + k}
                    style={{ '--c': css(signals[k]) } as CSSProperties}
                    onClick={() => {
                      link.signal = k
                      link.touch()
                    }}
                  >
                    {k}
                  </button>
                ))}
            </div>
          )}
          <footer>
            <Btn
              size="small"
              on={link.tool.mode === 'pick'}
              icon={<MousePointer2 />}
              onClick={() => use({ mode: 'pick' })}
              k="V"
            >
              Select
            </Btn>
            <Btn
              size="small"
              on={link.tool.mode === 'cut'}
              icon={<Eraser />}
              onClick={() => use({ mode: 'cut' })}
              k="X"
            >
              Erase
            </Btn>
          </footer>
        </Panel>
      </Slot>
      <Slot at="top-right" className="px-file">
        <Panel>
          <input
            aria-label="Chamber name"
            value={name}
            maxLength={28}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name !== map.name && p.send({ type: 'name', name })}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          <div className="px-row">
            <Btn size="small" icon={<Undo2 />} tip="Undo" onClick={() => p.send({ type: 'undo' })} />
            <Btn size="small" icon={<Redo2 />} tip="Redo" onClick={() => p.send({ type: 'redo' })} />
            <Btn size="small" icon={<FolderOpen />} onClick={() => openStore(true)}>
              Chambers
            </Btn>
          </div>
          <div className="px-row">
            {(['w', 'h'] as const).map((k) => (
              <Stepper
                key={k}
                label={k === 'w' ? 'Width' : 'Height'}
                value={map[k]}
                step={k === 'w' ? 4 : 2}
                lo={k === 'w' ? 16 : 10}
                hi={k === 'w' ? 60 : 30}
                set={(n) => p.send({ type: 'size', w: map.w, h: map.h, [k]: n })}
              />
            ))}
          </div>
          <Btn
            tone="primary"
            size="large"
            icon={<Play />}
            k="Enter"
            sound="go"
            onClick={() => p.send({ type: 'test' })}
          >
            Test play
          </Btn>
          {v.proven && <small className="px-proven">Finished once since the last change</small>}
        </Panel>
        {picked && (
          <Panel title={names[picked.k] ?? 'Machine'} className="px-inspect">
            {fields[picked.k]?.map(([k, label, step, lo, hi]) => (
              <Stepper
                key={k}
                label={label}
                value={picked[k] ?? 0}
                step={step}
                lo={lo}
                hi={hi}
                set={(n) => change({ [k]: n } as Partial<Part>)}
              />
            ))}
            {aimed.includes(picked.k) && (
              <div className="px-row">
                {dirs.map((d) => (
                  <Btn key={d} size="small" on={picked.d === d} aria-label={d} onClick={() => change({ d })}>
                    {{ up: '↑', down: '↓', left: '←', right: '→' }[d]}
                  </Btn>
                ))}
              </div>
            )}
            {picked.to && <Signals label="Sends" value={picked.to} set={(to) => to && change({ to })} />}
            {driven.includes(picked.k) && (
              <Signals label="Needs" value={picked.if} any set={(rule) => change({ if: rule })} />
            )}
            {picked.k === 'sign' && (
              <input
                aria-label="Sign text"
                defaultValue={picked.say}
                maxLength={60}
                onBlur={(e) => change({ say: e.target.value })}
              />
            )}
            <Btn
              size="small"
              icon={<Trash2 />}
              onClick={() => {
                p.send({ type: 'cut', x: picked.x, y: picked.y })
                link.picked = undefined
                link.touch()
              }}
            >
              Remove
            </Btn>
          </Panel>
        )}
      </Slot>
      <Slot at="bottom">
        <Prompts
          list={[
            ['LMB', 'Draw or place'],
            ['RMB', 'Erase'],
            ['W A S D', 'Move the view'],
            ['Z', 'Undo'],
            ['Y', 'Redo'],
          ]}
          hold={25}
        />
      </Slot>
      {store && <Store p={p} v={v} close={() => openStore(false)} />}
    </>
  )
}
function Stepper({
  label,
  value,
  step,
  lo,
  hi,
  set,
}: {
  label: string
  value: number
  step: number
  lo: number
  hi: number
  set: (n: number) => void
}) {
  return (
    <div className="px-step">
      <span>{label}</span>
      <Btn
        size="small"
        aria-label={'Less ' + label}
        disabled={value <= lo}
        onClick={() => set(Math.max(lo, value - step))}
      >
        −
      </Btn>
      <b>{value}</b>
      <Btn
        size="small"
        aria-label={'More ' + label}
        disabled={value >= hi}
        onClick={() => set(Math.min(hi, value + step))}
      >
        +
      </Btn>
    </div>
  )
}
function Signals({
  label,
  value,
  any,
  set,
}: {
  label: string
  value?: string
  any?: boolean
  set: (k?: string) => void
}) {
  // Several needed signals join with a plus.
  const on: string[] = value?.match(/[a-j]/g) ?? []
  return (
    <div className="px-signals">
      <span>{label}</span>
      {Object.keys(signals)
        .slice(0, 8)
        .map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={on.includes(k)}
            aria-label={label + ' signal ' + k}
            style={{ '--c': css(signals[k]) } as CSSProperties}
            onClick={() => {
              if (!any) return set(k)
              const next = on.includes(k) ? on.filter((o) => o !== k) : [...on, k].slice(0, 5)
              set(next.length ? next.join('+') : undefined)
            }}
          >
            {k}
          </button>
        ))}
    </div>
  )
}
function Store({ p, v, close }: { p: GameProps; v: View; close: () => void }) {
  const leader = p.leaderId === p.me.id
  return (
    <Modal title="Chambers" close={close} wide>
      <h3 className="px-sub">Save slots</h3>
      <div className="px-slots">
        {v.slots?.map((name, n) => (
          <Panel key={n} title={name ?? 'Empty slot'}>
            <div className="px-row">
              <Btn size="small" icon={<Save />} onClick={() => p.send({ type: 'keep', n })} sound="place">
                {name ? 'Replace' : 'Save here'}
              </Btn>
              <Btn
                size="small"
                disabled={!name}
                onClick={() => {
                  p.send({ type: 'fetch', n })
                  close()
                }}
              >
                Open
              </Btn>
              {leader && name && (
                <Btn
                  size="small"
                  tone="ghost"
                  icon={<Trash2 />}
                  aria-label={'Delete ' + name}
                  onClick={() => p.send({ type: 'forget', n })}
                />
              )}
            </div>
          </Panel>
        ))}
      </div>
      <h3 className="px-sub">Start from</h3>
      <div className="px-remix">
        <Btn
          onClick={() => {
            p.send({ type: 'clean' })
            close()
          }}
        >
          Empty room
        </Btn>
        {chambers.map((c) => (
          <Btn
            key={c.id}
            icon={<Copy />}
            onClick={() => {
              p.send({ type: 'remix', id: c.id })
              close()
            }}
          >
            {c.name}
          </Btn>
        ))}
      </div>
    </Modal>
  )
}
