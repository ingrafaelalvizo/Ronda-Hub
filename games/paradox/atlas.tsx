// Level map of the campaign.
import { Lock, Play, Star } from 'lucide-react'
import { memo, useEffect, useState } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { Btn, Panel, Slot } from '../common/ui'
import { solidTile, tile, type Chamber } from './format'
import { chambers } from './levels'
import { clockText, css, suits } from './theme'
import type { Best, View } from './wire'

export const DuckIcon = ({ on }: { on?: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    className={'px-duck' + (on ? ' is-on' : '')}
    aria-label={on ? 'Rubber duck found' : 'Rubber duck missing'}
  >
    <path d="M15.5 3a4.5 4.5 0 0 0-4.4 5.5c-1.7.9-3.7.9-6.1-.7-.6-.4-1.4 0-1.4.8C3.6 16 7 20 12.2 20c4.6 0 7.8-2.8 7.8-6.6 0-1.5-.5-2.700-1.2-3.7l2.9-.9c.6-.2.6-1 .1-1.3l-1.900-1A4.5 4.5 0 0 0 15.5 3Zm.9 3a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z" />
  </svg>
)
export const starCount = (bits: number) => (bits & 1) + ((bits >> 1) & 1) + ((bits >> 2) & 1)
// Blueprint of a chamber, drawn as one path per kind of tile.
const Blueprint = memo(function Blueprint({ c }: { c: Chamber }) {
  let solid = '',
    panel = '',
    slime = ''
  for (let y = 0; y < c.h; y++)
    for (let x = 0, n = 0; x < c.w; x += n) {
      const t = c.tiles[y * c.w + x]
      for (n = 1; x + n < c.w && c.tiles[y * c.w + x + n] === t; n++);
      const run = `M${x} ${c.h - 1 - y}h${n}v1h-${n}z`
      if (t === tile.panel) panel += run
      else if (solidTile[t]) solid += run
      else if (t === tile.acid) slime += run
    }
  const spot = (k: string) => c.parts.find((p) => p.k === k),
    a = spot('start'),
    b = spot('exit')
  return (
    <svg className="px-plan" viewBox={`0 0 ${c.w} ${c.h}`} aria-hidden>
      <path d={solid} opacity=".42" />
      <path d={panel} fill="#eef4ff" />
      <path d={slime} fill="#8ff03a" />
      {a && <circle cx={a.x + 0.5} cy={c.h - a.y - 0.6} r=".75" fill="#ff6a3d" />}
      {b && <rect x={b.x} y={c.h - b.y - 3} width="2" height="3" fill="#5ee6a8" />}
    </svg>
  )
})
export const Atlas = memo(function Atlas({ p, v }: { p: GameProps; v: View }) {
  const best = v.best ?? {},
    done = chambers.reduce((n, c, i) => (best[c.id] ? i : n), -1)
  const [picked, pick] = useState(Math.min(done + 1, chambers.length - 1))
  const go = () => p.send({ type: 'pick', n: picked })
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (p.paused || (e.target as Element)?.closest?.('button:not([aria-pressed=true]),input')) return
      if (e.code === 'Enter') go()
      const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 5, ArrowUp: -5 }[e.code]
      if (d) pick((n) => Math.max(0, Math.min(chambers.length - 1, done + 2, n + d)))
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const c = chambers[picked],
    b: Best | undefined = best[c.id],
    total = chambers.reduce((n, c) => n + starCount(best[c.id]?.stars ?? 0), 0)
  return (
    <>
      <Slot at="top-left" className="px-atlas">
        <header>
          <h1>Paradox Lab</h1>
          <span>
            <Star /> {total} of {chambers.length * 3}
          </span>
          <span>
            <DuckIcon on /> {chambers.filter((c) => best[c.id]?.duck).length} of {chambers.length}
          </span>
        </header>
        <ol>
          {chambers.map((c, i) => {
            const b = best[c.id],
              locked = i > done + 2
            return (
              <li key={c.id}>
                <button
                  type="button"
                  disabled={locked}
                  aria-pressed={i === picked}
                  aria-label={c.name}
                  className={'px-node' + (b ? ' is-done' : '') + (i === picked ? ' is-on' : '')}
                  style={{ '--hue': css(c.hue) } as React.CSSProperties}
                  onClick={(e) => {
                    pick(i)
                    if (e.detail) e.currentTarget.blur()
                  }}
                  onDoubleClick={go}
                >
                  <b>{locked ? <Lock /> : String(i + 1).padStart(2, '0')}</b>
                  <i>
                    {[1, 2, 4].map((k) => (
                      <Star key={k} className={b && b.stars & k ? 'is-on' : ''} />
                    ))}
                  </i>
                </button>
              </li>
            )
          })}
        </ol>
        <Panel className="px-pick" key={c.id} style={{ '--hue': css(c.hue) } as React.CSSProperties}>
          <Blueprint c={c} />
          <h2>{c.name}</h2>
          <p>{c.lead}</p>
          <dl>
            <div>
              <dt>Best time</dt>
              <dd>{b ? clockText(b.t) : 'None yet'}</dd>
            </div>
            <div>
              <dt>Time star</dt>
              <dd>{clockText(c.goals.time)}</dd>
            </div>
            <div>
              <dt>Rubber duck</dt>
              <dd>{b?.duck ? 'Found' : 'Hidden'}</dd>
            </div>
          </dl>
          <Btn tone="primary" size="large" icon={<Play />} onClick={go} sound="go" k="Enter">
            Enter chamber
          </Btn>
        </Panel>
      </Slot>
      <Slot at="bottom-right" className="px-crew ui-quiet">
        {v.who.map(([id, slot]) => (
          <span key={id} style={{ color: css(suits[slot % 4]) }}>
            {p.players.find((q) => q.id === id)?.name}
          </span>
        ))}
      </Slot>
    </>
  )
})
