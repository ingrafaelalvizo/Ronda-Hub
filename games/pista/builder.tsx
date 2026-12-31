// Track table interface and the build phase of a track party.
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Check,
  Eraser,
  FlipHorizontal2,
  FolderOpen,
  Play,
  Redo2,
  RotateCw,
  Save,
  Trash2,
  TriangleAlert,
  Undo2,
  WandSparkles,
  Waypoints,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Btn, Coach, Modal, Panel, Prompts, Slot, Tabs } from '../common/ui'
import { Clock, Dot, PieceIcon, themeNames, Thumb } from './bits'
import { surfaces } from './car'
import { themes } from './draft'
import type { Show } from './game'
import { hex, palettes } from './look'
import type { View } from './net'
import { kits } from './party'
import { decorKinds, kinds, maxPieces, top } from './track'

type Group = 'road' | 'curve' | 'height' | 'stunt' | 'hazard' | 'decor'
const groups: { value: Group; label: string }[] = [
  { value: 'road', label: 'Road' },
  { value: 'curve', label: 'Curves' },
  { value: 'height', label: 'Height' },
  { value: 'stunt', label: 'Stunts' },
  { value: 'hazard', label: 'Hazards' },
  { value: 'decor', label: 'Scenery' },
]
export function Builder({ show, view }: { show: Show; view: View }) {
  const e = show.editor,
    { course } = show,
    data = show.dataOf('draft')?.data
  const [group, setGroup] = useState<Group>('road'),
    [files, setFiles] = useState(false),
    [name, setName] = useState(view.draft.name)
  useEffect(() => setName(view.draft.name), [view.draft.name])
  const others = view.seats.filter((s) => s.id !== show.id && !s.bot && s.where === 'edit'),
    started = !!data?.pieces.some((p) => kinds[p.k].start)
  return (
    <>
      <Slot at="left" className="bench">
        <Panel className="palette">
          <Tabs<Group> value={group} set={setGroup} list={groups} />
          <div className="scroll pieces" key={group}>
            {group === 'decor'
              ? decorKinds.map((d, i) => (
                  <Btn key={d.id} on={e.tool === 'decor' && e.decor === i} onClick={() => e.pickDecor(i)}>
                    {d.name}
                  </Btn>
                ))
              : kinds.map(
                  (k, i) =>
                    k.group === group &&
                    (!k.start || !started) && (
                      <button
                        type="button"
                        key={k.id}
                        className={e.tool === 'piece' && e.kind === i ? 'is-on' : ''}
                        onClick={(ev) => {
                          show.w.audio.unlock()
                          show.w.audio.play('pick')
                          e.choose(i)
                          if (ev.detail) ev.currentTarget.blur()
                        }}
                      >
                        <PieceIcon k={i} m={e.kind === i ? e.mirror : 0} />
                        <b>{k.name}</b>
                      </button>
                    ),
                )}
          </div>
        </Panel>
      </Slot>
      <Slot at="right" className="bench">
        <Panel className="sheet">
          <input
            className="name"
            value={name}
            maxLength={24}
            aria-label="Track name"
            onChange={(ev) => setName(ev.target.value)}
            onBlur={() => name !== view.draft.name && show.w.send({ type: 'name', name })}
            onKeyDown={(ev) => ev.key === 'Enter' && ev.currentTarget.blur()}
          />
          <div className="themes" role="radiogroup" aria-label="Landscape">
            {themes.map((t) => (
              <button
                type="button"
                key={t}
                role="radio"
                aria-checked={view.draft.theme === t}
                aria-label={themeNames[t]}
                title={themeNames[t]}
                className={view.draft.theme === t ? 'is-on' : ''}
                style={{
                  background: `linear-gradient(${hex(palettes[t].sky.top)} 45%, ${hex(palettes[t].grass[1])} 46%)`,
                }}
                onClick={() => show.w.send({ type: 'theme', theme: t })}
              />
            ))}
          </div>
          {course?.closed ? (
            <div className="state is-good">
              <Check size={18} /> Closed loop, ready to race
            </div>
          ) : (
            <div className="state">
              <TriangleAlert size={18} />
              <span>{course?.issues.length ? course.issues[0].text : 'Place a start line first.'}</span>
            </div>
          )}
          {!!course && course.issues.length > 1 && (
            <small>And {course.issues.length - 1} more marked on the map</small>
          )}
          {started && !course?.closed && (
            <Btn tone="primary" icon={<WandSparkles size={17} />} onClick={() => e.finish()}>
              Finish the loop
            </Btn>
          )}
          <dl>
            <dt>Length</dt>
            <dd>{Math.round(course?.length ?? 0)} m</dd>
            <dt>Pieces</dt>
            <dd>
              {view.draft.pieces} of {maxPieces}
            </dd>
            <dt>Here now</dt>
            <dd>
              {others.length
                ? others.map((s) => (
                    <span key={s.id}>
                      <Dot color={s.color} />
                      {s.name}
                    </span>
                  ))
                : 'Only you'}
            </dd>
          </dl>
          <Btn
            icon={<Play size={17} />}
            disabled={!view.draft.pieces}
            onClick={() => show.w.send({ type: 'go', to: 'drive', track: 'draft' })}
          >
            Test drive
          </Btn>
          <Btn icon={<Waypoints size={17} />} k="T" on={e.tool === 'drive'} onClick={() => e.use('drive')}>
            Drive from a piece
          </Btn>
          <Btn icon={<FolderOpen size={17} />} onClick={() => setFiles(true)}>
            Save and load
          </Btn>
          <Btn icon={<ArrowLeft size={17} />} onClick={() => show.w.send({ type: 'go', to: 'garage' })}>
            Garage
          </Btn>
        </Panel>
      </Slot>
      <Slot at="bottom" className="toolbar">
        {e.hint && !e.good && <div className="why">{e.hint}</div>}
        <div>
          <Btn icon={<RotateCw size={18} />} k="R" tip="Rotate" onClick={() => e.rotate()} />
          <Btn
            icon={<FlipHorizontal2 size={18} />}
            k="F"
            tip="Mirror"
            on={!!e.mirror}
            onClick={() => e.flip()}
          />
          <span className="level">
            <Btn
              icon={<ArrowDown size={16} />}
              aria-label="Lower"
              disabled={!e.level}
              onClick={() => e.raise(-1)}
            />
            <span>
              <small>Height</small>
              <b>{e.level}</b>
            </span>
            <Btn
              icon={<ArrowUp size={16} />}
              aria-label="Higher"
              disabled={e.level >= top}
              onClick={() => e.raise(1)}
            />
          </span>
          <Btn className={'surface s' + e.surface} k="G" tip="Surface" onClick={() => e.paint()}>
            {surfaces[e.surface]}
          </Btn>
          <Btn
            icon={<Eraser size={18} />}
            k="X"
            tip="Erase"
            on={e.tool === 'erase'}
            onClick={() => e.use('erase')}
          />
          <Btn
            icon={<Undo2 size={18} />}
            k="Z"
            tip="Undo"
            disabled={!view.undo}
            onClick={() => show.w.send({ type: 'undo' })}
          />
          <Btn
            icon={<Redo2 size={18} />}
            k="Y"
            tip="Redo"
            disabled={!view.redo}
            onClick={() => show.w.send({ type: 'redo' })}
          />
        </div>
      </Slot>
      <Slot at="bottom" className="tips">
        <Coach
          id="pista-build"
          steps={[
            { text: 'Pick a piece on the left. The green ghost shows where it goes.', done: view.undo > 0 },
            {
              keys: 'Space',
              text: 'or a click adds the piece to the open end. F mirrors it.',
              done: view.undo > 2,
            },
            {
              text: 'Press Finish the loop when you run out of ideas.',
              done: !!course?.closed && view.undo > 3,
            },
          ]}
        />
        <Prompts
          list={[
            ['LMB', 'Place, or drag to move'],
            ['RMB', 'Drag to turn the view'],
            ['W A S D', 'Move'],
            ['Q E', 'Height'],
            ['Backspace', 'Remove last'],
          ]}
        />
      </Slot>
      {files && <Files show={show} view={view} close={() => setFiles(false)} />}
    </>
  )
}
function Files({ show, view, close }: { show: Show; view: View; close: () => void }) {
  const load = (track: string) => {
    show.w.send({ type: 'load', track })
    window.setTimeout(() => show.editor.frame(), 300)
    close()
  }
  return (
    <Modal wide title="Save and load" close={close}>
      <h4>Saved tracks</h4>
      <div className="cards">
        {Array.from({ length: 6 }, (_, n) => {
          const t = view.shelf.find((s) => s.id === 'slot' + n)
          return (
            <div key={n} className="card is-file">
              {t ? <Thumb show={show} track={t} /> : <span className="thumb is-empty">{n + 1}</span>}
              <b>{t?.name ?? 'Empty'}</b>
              <span>
                <Btn
                  size="small"
                  icon={<Save size={14} />}
                  onClick={() => {
                    show.w.send({ type: 'store', n })
                    close()
                  }}
                >
                  {t ? 'Replace' : 'Save here'}
                </Btn>
                {t && (
                  <Btn size="small" onClick={() => load(t.id)}>
                    Load
                  </Btn>
                )}
              </span>
            </div>
          )
        })}
      </div>
      <h4>Start from</h4>
      <div className="chips">
        <Btn size="small" icon={<Trash2 size={14} />} onClick={() => load('empty')}>
          Empty table
        </Btn>
        <Btn size="small" onClick={() => load('starter')}>
          Small oval
        </Btn>
        {view.shelf
          .filter((t) => !t.id.startsWith('slot'))
          .map((t) => (
            <Btn key={t.id} size="small" onClick={() => load(t.id)}>
              {t.name}
            </Btn>
          ))}
      </div>
      <p className="hint">Loading replaces the track on the table. You can undo it.</p>
    </Modal>
  )
}
export function Party({ show, view }: { show: Show; view: View }) {
  const e = show.editor,
    me = view.seats.find((s) => s.id === show.id)!
  return (
    <>
      <Slot at="top" row className="squad">
        <span className="round">
          <b>
            Round {view.round} of {view.rounds}
          </b>
          <Clock show={show} until={view.until} />
        </span>
        {view.seats.map((s) => (
          <span key={s.id} className={s.picks ? '' : 'is-ready'}>
            <Dot color={s.color} />
            <b>{s.name}</b>
            <small>{s.picks ? 'Choosing' : 'Done'}</small>
          </span>
        ))}
      </Slot>
      <Slot at="bottom" className="hand">
        {me.picks ? (
          <>
            <p>
              {e.kit < 0
                ? `Add ${me.picks} ${me.picks > 1 ? 'pieces' : 'piece'} to the track. Everybody races on it, you too.`
                : e.spots.length
                  ? 'Click a marker on the track to place it.'
                  : 'No room left for this one. Pick another.'}
            </p>
            <div>
              {view.hand.map((k, i) => (
                <button
                  type="button"
                  key={k}
                  className={'kit mean' + kits[k].mean + (e.kit === k ? ' is-on' : '')}
                  onClick={(ev) => (show.w.audio.unlock(), e.take(k), ev.detail && ev.currentTarget.blur())}
                >
                  <em>{i + 1}</em>
                  <PieceIcon k={kitPiece(kits[k].id)} />
                  <b>{kits[k].name}</b>
                  <small>{kits[k].note}</small>
                  <span aria-label={`Danger ${kits[k].mean} of 3`}>
                    {[1, 2, 3].map((n) => (
                      <i key={n} className={n <= kits[k].mean ? 'is-on' : ''} />
                    ))}
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <p>Waiting for the others. Drag to look around.</p>
        )}
      </Slot>
    </>
  )
}
const same: Record<string, string> = {
  ice: 'long',
  mud: 'long',
  dodge: 'bend',
  bank: 'banked',
  icebend: 'curve',
  mudbend: 'curve',
}
const kitPiece = (id: string) =>
  Math.max(
    0,
    kinds.findIndex((k) => k.id === (same[id] ?? id)),
  )
