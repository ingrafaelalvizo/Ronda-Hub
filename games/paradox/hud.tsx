// Interface while a chamber is on screen: title, goals, tips, votes, results and match scores.
import { Check, Hammer, Map as MapIcon, Repeat, RotateCcw, SkipForward, Star } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import {
  Bar,
  Btn,
  Coach,
  Countdown,
  Feed,
  Panel,
  Prompts,
  Scores,
  Slot,
  useFeed,
  type Row,
  type Step,
} from '../common/ui'
import { rules, type Rule } from './arenas'
import { DuckIcon } from './atlas'
import type { Chamber } from './format'
import { chambers } from './levels'
import { numberOf, type Link } from './link'
import { clockText, css, portals, suits } from './theme'
import type { View } from './wire'

type Props = { p: GameProps; v: View; link: Link }
const goalText: Record<Rule, [string, string]> = {
  dodge: ['Portal dodgeball', 'Hit friends with a ball. One point per hit.'],
  king: ['King of the light', 'Stand alone in the golden light.'],
  heist: ['Cube heist', 'Keep cubes in your own corner until time runs out.'],
}
const nameOf = (p: GameProps, id: string) => p.players.find((q) => q.id === id)?.name ?? 'Explorer'
export function Overlays({ p, v, link }: Props) {
  const map = link.map,
    [feed, push] = useFeed(4)
  useEffect(() => {
    link.onNote = (n) => {
      const who = n.slot === undefined ? undefined : v.who.find((w) => w[1] === n.slot)
      push(
        <>
          {who && <b style={{ color: css(suits[n.slot! % 4]) }}>{nameOf(p, who[0])} </b>}
          {n.text}
        </>,
        n.tone,
      )
    }
    return () => void (link.onNote = undefined)
  })
  if (!map) return null
  return (
    <>
      {v.phase !== 'clear' && v.phase !== 'end' && <Title key={v.key + v.run} map={map} v={v} />}
      {(v.phase === 'play' || v.phase === 'ready') && <Status v={v} map={map} p={p} link={link} />}
      {v.phase === 'play' && <Help v={v} map={map} link={link} />}
      {v.votes && <Votes p={p} v={v} />}
      {v.phase === 'clear' && v.result && <Clear p={p} v={v} map={map} />}
      {(v.phase === 'score' || v.phase === 'end') && <Standings p={p} v={v} />}
      {v.phase === 'ready' && v.left < 3 && (
        <div className="px-count">
          <Countdown left={Math.max(0.01, v.left)} />
        </div>
      )}
      {link.hold > 0 && (
        <div className="px-hold">
          <Bar value={link.hold} label="Restart chamber" />
        </div>
      )}
      <Slot at="left">
        <Feed list={feed} />
      </Slot>
    </>
  )
}
// Title card. Leaves by itself.
function Title({ map, v }: { map: Chamber; v: View }) {
  const [open, set] = useState((v.world?.time ?? 0) < 1)
  useEffect(() => {
    const id = window.setTimeout(() => set(false), 4200)
    return () => window.clearTimeout(id)
  }, [])
  if (!open) return null
  const party = v.mode === 'party' ? goalText[rules[map.id]] : undefined
  return (
    <div className="px-title" role="status">
      <small>
        {v.rounds
          ? `Round ${v.round} of ${v.rounds}`
          : map.id === 'custom'
            ? 'Test run'
            : `Chamber ${numberOf(map.id)}`}
      </small>
      <h1>{party ? party[0] : map.name}</h1>
      <p>
        {party
          ? party[1]
          : v.mode === 'race'
            ? 'Same chamber for everyone. First to the exit wins.'
            : map.lead}
      </p>
    </div>
  )
}
function Status({ v, map, p, link }: Props & { map: Chamber }) {
  const me = v.world?.me,
    [echoes, shots] = me?.used ?? [0, 0]
  const match = v.mode === 'race' || v.mode === 'party'
  const time = v.world?.time ?? 0
  const rows: Row[] = v.who.map(([id, slot, points, round]) => ({
    id,
    name: nameOf(p, id),
    value: v.mode === 'party' ? round : points,
    sub: v.mode === 'party' ? points + ' total' : undefined,
    me: id === p.me.id,
    color: css(suits[slot % 4]),
  }))
  return (
    <>
      <Slot at="top-left" className="px-status ui-quiet">
        <strong>
          <em>
            {map.id === 'custom'
              ? 'Test'
              : v.mode === 'campaign'
                ? numberOf(map.id)
                : `${v.round}/${v.rounds}`}
          </em>
          {map.name}
        </strong>
        {match ? (
          v.phase === 'play' && (
            <span className={'px-clock' + (v.left < 10 ? ' is-late' : '')}>{clockText(v.left)}</span>
          )
        ) : (
          <div className="px-goals">
            <span className={time > map.goals.time ? 'is-off' : ''}>
              <Star />
              {clockText(time)} <small>/ {clockText(map.goals.time)}</small>
            </span>
            {map.tools.includes('e') && (
              <span className={echoes > map.goals.echoes ? 'is-off' : ''}>
                Echoes {echoes} <small>/ {map.goals.echoes}</small>
              </span>
            )}
            {map.tools.includes('p') && (
              <span className={shots > map.goals.portals ? 'is-off' : ''}>
                Portals {shots} <small>/ {map.goals.portals}</small>
              </span>
            )}
          </div>
        )}
        {map.tools.includes('p') && (
          <div className="px-shots" aria-label="Your portal colors">
            {portals[v.slot % 4].map((c, i) => (
              <i
                key={i}
                style={{
                  background: css(c),
                  opacity: v.world?.g.some((g) => g[0] === v.slot && g[1] === i) ? 1 : 0.35,
                }}
              />
            ))}
          </div>
        )}
      </Slot>
      <Slot at="top-right">
        {!match && (
          <div className="px-tools">
            {v.mode === 'sandbox' ? (
              <Btn icon={<Hammer />} onClick={() => p.send({ type: 'edit' })}>
                Back to editor
              </Btn>
            ) : (
              <Btn icon={<MapIcon />} onClick={() => p.send({ type: 'map' })}>
                Map
              </Btn>
            )}
            <Btn icon={<RotateCcw />} onClick={() => p.send({ type: 'restart' })}>
              Restart
            </Btn>
          </div>
        )}
        {match && (
          <Panel>
            <Scores rows={rows.sort((a, b) => Number(b.value) - Number(a.value))} />
          </Panel>
        )}
      </Slot>
      {!!v.world?.gather && v.who.length > 1 && (
        <Slot at="top" className="px-gather">
          <Panel tone="accent">
            <b>Everyone to the exit</b> The door closes in {Math.ceil(v.world.gather)} s
          </Panel>
        </Slot>
      )}
      {v.mode === 'race' && v.world?.done && (
        <Slot at="top" className="px-done">
          <Panel>
            <Check /> You made it. Waiting for the others.
          </Panel>
        </Slot>
      )}
    </>
  )
}
function Help({ v, map, link }: { v: View; map: Chamber; link: Link }) {
  const { moved } = link,
    state = v.world?.state ?? [],
    lit = (k: string) => map.parts.some((q, i) => q.k === k && state[i] > 0)
  const steps: Record<string, Step[]> = {
    'clock-in': [
      { keys: 'A D', text: 'Run', done: moved.run },
      { keys: 'Space', text: 'Jump. Hold longer to jump higher', done: moved.jump },
      { keys: 'E', text: 'Stand next to the cube and grab it', done: moved.grab },
      { keys: 'E', text: 'Drop the cube on the glowing plate', done: lit('plate') },
    ],
    'through-the-wall': [
      { keys: '◐', text: 'Point at a white panel and shoot a portal', done: moved.shot },
      {
        keys: '◑',
        text: 'Shoot the second portal on another white panel',
        done: (v.world?.g.filter((g) => g[0] === v.slot).length ?? 0) > 1,
      },
      {
        text: 'Walk into one and leave through the other',
        done: !!v.world?.a.some((a) => a[0] === v.slot && a[13] > 1),
      },
    ],
    'yesterdays-help': [
      { keys: 'Q', text: 'Start recording, stand on the plate, then press again', done: moved.echo },
      {
        text: 'Your echo repeats every step. Walk through while it holds the door',
        done: lit('door') && moved.echo,
      },
      { keys: 'C', text: 'Replay the echo from its start whenever you need it', done: !!v.world?.done },
    ],
  }
  const list: [string, string][] = [
    ['A D', 'Move'],
    ['Space', 'Jump'],
    ['E', 'Use, grab'],
  ]
  if (map.tools.includes('p')) list.push(['LMB RMB', 'Portals'])
  if (map.tools.includes('e') && v.mode !== 'party')
    list.push(['Q', 'Record echo'], ['C', 'Replay'], ['X', 'Erase'])
  if (map.parts.some((q) => q.k === 'mirror')) list.push(['F', 'Turn mirror'])
  list.push(['R', v.mode === 'party' ? 'Respawn' : 'Respawn, hold to restart'])
  if (v.who.length > 1)
    list.push(
      ['G', 'Ping'],
      ...(v.mode === 'campaign' ? ([['T', 'Go to friend']] as [string, string][]) : []),
    )
  list.push(['1 – 6', 'Emotes'])
  const tips = v.mode === 'campaign' ? steps[map.id] : undefined
  return (
    <>
      {tips && (
        <Slot at="top" className="px-coach">
          <Coach key={map.id} id={'paradox-' + map.id} steps={tips} />
        </Slot>
      )}
      <Slot at="bottom" className="px-help">
        <Prompts list={list} hold={9} />
      </Slot>
    </>
  )
}
function Votes({ p, v }: { p: GameProps; v: View }) {
  const { kind, by, need, left } = v.votes!
  if (need < 2) return null
  return (
    <Slot at="right">
      <Panel title={kind === 'restart' ? 'Restart the chamber?' : 'Back to the map?'} aside={left + ' s'}>
        <div className="px-vote">
          {v.who.map(([id, slot]) => (
            <i
              key={id}
              title={nameOf(p, id)}
              style={{ background: by.includes(slot) ? css(suits[slot % 4]) : undefined }}
            />
          ))}
          <span>
            {by.length} of {need} votes
          </span>
        </div>
        {!by.includes(v.slot) && (
          <Btn tone="primary" onClick={() => p.send({ type: kind })}>
            Agree
          </Btn>
        )}
      </Panel>
    </Slot>
  )
}
function Goal({ on, title, children }: { on: boolean; title: string; children: ReactNode }) {
  return (
    <li className={on ? 'is-on' : ''}>
      <Star />
      <b>{title}</b>
      <span>{children}</span>
    </li>
  )
}
function Clear({ p, v, map }: { p: GameProps; v: View; map: Chamber }) {
  const r = v.result!,
    last = v.key === chambers.at(-1)!.id,
    ref = useRef(false)
  const next = () => {
    if (ref.current) return
    ref.current = true
    p.send(v.mode === 'sandbox' ? { type: 'edit' } : { type: 'next' })
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Enter' && !p.paused && !(e.target as Element)?.closest?.('button,input')) next()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const { goals, tools } = map
  return (
    <div className="px-clear">
      <section role="dialog" aria-label="Chamber results">
        <small>{map.id === 'custom' ? 'Your chamber works' : `Chamber ${numberOf(map.id)} complete`}</small>
        <h1>{map.name}</h1>
        <ul>
          <Goal on title="Escaped">
            {r.crew > 1 ? `${r.crew} explorers` : 'Solo'}
          </Goal>
          <Goal on={!!(r.stars & 2)} title={r.record ? 'New best time' : 'Fast'}>
            {clockText(r.time)} of {clockText(goals.time)}
          </Goal>
          <Goal on={!!(r.stars & 4)} title={tools ? 'Thrifty' : 'Careful'}>
            {tools
              ? [
                  tools.includes('e') && `${r.echoes} of ${goals.echoes * r.crew} echoes`,
                  tools.includes('p') && `${r.portals} of ${goals.portals * r.crew} portals`,
                ]
                  .filter(Boolean)
                  .join(', ')
              : r.falls
                ? `${r.falls} ${r.falls === 1 ? 'fall' : 'falls'}`
                : 'No falls'}
          </Goal>
        </ul>
        {map.parts.some((q) => q.k === 'duck') && (
          <p className="px-find">
            <DuckIcon on={r.duck} />{' '}
            {r.duck ? 'You found the rubber duck' : 'A rubber duck is still hiding here'}
          </p>
        )}
        <footer>
          <Btn icon={<Repeat />} onClick={() => p.send({ type: 'restart' })}>
            Again
          </Btn>
          {v.mode === 'campaign' && (
            <Btn icon={<MapIcon />} onClick={() => p.send({ type: 'map' })}>
              Map
            </Btn>
          )}
          <Btn
            tone="primary"
            size="large"
            icon={v.mode === 'sandbox' ? <Hammer /> : <SkipForward />}
            onClick={next}
            sound="go"
            k="Enter"
          >
            {v.mode === 'sandbox' ? 'Back to editor' : last ? 'Finish' : 'Next chamber'}
          </Btn>
        </footer>
      </section>
    </div>
  )
}
function Standings({ p, v }: { p: GameProps; v: View }) {
  const list = [...v.who].sort((a, b) => b[2] - a[2] || b[3] - a[3]),
    end = v.phase === 'end',
    top = list[0]?.[2] ?? 0,
    winners = list.filter((w) => w[2] === top)
  return (
    <div className="px-clear">
      <section role="status">
        <small>{end ? 'Final result' : `Round ${v.round} of ${v.rounds}`}</small>
        <h1>{end ? (winners.length > 1 ? 'A draw' : `${nameOf(p, winners[0][0])} wins`) : 'Scores'}</h1>
        <ol className="px-ranks">
          {list.map(([id, slot, points, round], i) => (
            <li
              key={id}
              className={id === p.me.id ? 'is-me' : ''}
              style={
                { '--c': css(suits[slot % 4]), animationDelay: 0.1 + i * 0.12 + 's' } as React.CSSProperties
              }
            >
              <em>{i + 1}</em>
              <b>{nameOf(p, id)}</b>
              {!end && (
                <span>
                  {v.mode === 'race' ? (round ? '+' + round : 'Did not finish') : `${round} this round`}
                </span>
              )}
              <strong>{points}</strong>
            </li>
          ))}
        </ol>
        <p>
          {end
            ? 'Back to the room in a moment'
            : v.round >= v.rounds
              ? 'Final result next'
              : `Next round in ${Math.ceil(v.left)} s`}
        </p>
      </section>
    </div>
  )
}
