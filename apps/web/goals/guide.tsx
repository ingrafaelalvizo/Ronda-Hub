import { useEffect, useRef, useState } from 'react'
import { Award, ChevronDown, Target, Trophy, TriangleAlert } from 'lucide-react'
import type { Manifest, GameOptions } from '../../../packages/game-sdk'
import type { UI } from '../panels'
import { action } from './action'
import { creative } from './creative'
import { hackathon } from './hackathon'
import { blackjack } from './blackjack'
import { poker, roulette, plinko } from './casino'
import { goals as ocean } from '../../../games/ocean/goals'
import { goals as cavern } from '../../../games/cavern/goals'
import { goals as beyonders } from '../../../games/beyonders/goals'
import { goals as mechanic } from '../../../games/mechanic/goals'
import { goals as hospital } from '../../../games/hospital/goals'
import { goals as buddy } from '../../../games/buddy/goals'
import { workshop, available } from '../../../games/pulso/bench/choices'
import type { Goal, GoalReader } from './types'

export const readers: Record<string, GoalReader> = {
  ...creative,
  ...action,
  hackathon,
  blackjack,
  poker,
  roulette,
  plinko,
  ocean,
  cavern,
  beyonders,
  mechanic,
  hospital,
  buddy,
}

// Apply the same choices to setup, party ballots and the lobby recap.
export function roomSettings(game: Manifest, options: GameOptions) {
  const mode = options.mode
  return game.settings
    .filter(({ key }) => {
      if (game.id === 'studio16')
        return key === 'mode' || key === (mode === 'concert' ? 'arrangement' : 'bars')
      if (game.id === 'pulso') {
        if (key === 'mode') return true
        if (!workshop(mode)) return key === 'mission' && mode === 'team'
        return key !== 'mission' && (key !== 'seed' || options.project !== 'free')
      }
      if (game.id === 'aleta') {
        if (key === 'training') return mode === 'practice'
        if (key === 'mates') return mode !== 'practice'
      }
      if (game.id === 'distrito') {
        if (key === 'exercise') return mode === 'practice'
        if (key === 'fill') return mode !== 'practice'
        if (key === 'bots') return mode === 'practice' || Number(options.fill) > 0
      }
      if (game.id === 'hackathon' && key === 'bots') return options.chairs !== '0'
      if (game.id === 'costa' && key === 'pickups') return mode === 'race'
      if (game.id === 'pista' && key === 'races') return mode === 'grand'
      return true
    })
    .map((s) => {
      if (game.id === 'pulso' && s.key === 'project')
        return { ...s, choices: s.choices.filter((c) => available(c.value, options.world)) }
      return s
    })
}
export function roomLabels(game: Manifest, options: GameOptions) {
  return roomSettings(game, options).map((s) => ({
    name: s.label,
    value: s.choices.find((c) => c.value === options[s.key])!.label,
  }))
}

// These are local, cosmetic achievements. They never contribute to server match results.
const cache = new Map<string, Set<string>>()
export function earned(id: string, game: string) {
  const key = 'ronda:medals:' + id + ':' + game
  if (!cache.has(key)) {
    let items: string[] = []
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '[]')
      if (Array.isArray(saved)) items = saved.filter((t) => typeof t === 'string')
    } catch {
      /* Play without persistent storage. */
    }
    cache.set(key, new Set(items))
  }
  return { key, titles: cache.get(key)! }
}
function useGuide(ui: UI, game: string, options: GameOptions, live: boolean) {
  // Fifth Line sends frames between full views. Read them locally without
  // re-rendering the WebGL client or the rest of the hub for every frame.
  const [frame, setFrame] = useState<any>()
  useEffect(() => {
    if (!live || game !== 'fifth-line') return
    let last = -Infinity
    return ui.subscribe((e) => {
      if (e?.type === 'frame' && e.snapshot?.now - last >= 100) {
        last = e.snapshot.now
        setFrame(e.snapshot)
      }
    })
  }, [live, game, ui.subscribe])
  const state = frame?.now > ui.snapshot?.now ? frame : ui.snapshot
  return readers[game]({ state: live ? state : undefined, id: ui.state.me.id, options, now: ui.now() })
}

export function GoalBar({ ui }: { ui: UI }) {
  const r = ui.state.room!
  const full = r.phase === 'playing'
  const goal = useGuide(ui, r.game, r.options, full)
  const { key, titles } = earned(ui.state.me.id, r.game)
  const [award, awardNow] = useState('')
  const hide = useRef<number>(0)
  useEffect(() => () => clearTimeout(hide.current), [])
  useEffect(() => {
    if (!full || !ui.snapshot) return
    const fresh = goal.medals.filter(([title, , got]) => got && !titles.has(title))
    if (!fresh.length) return
    fresh.forEach(([title]) => titles.add(title))
    try {
      localStorage.setItem(key, JSON.stringify([...titles]))
    } catch {
      /* Session only */
    }
    awardNow(fresh.map(([t]) => t).join(' + '))
    clearTimeout(hide.current)
    hide.current = window.setTimeout(() => awardNow(''), 3400)
  }, [goal, full, ui.snapshot, key, titles])
  const danger = full && goal.urgent
  const showAward = award && !danger
  const Badge = danger ? TriangleAlert : showAward ? Trophy : Target
  const text = showAward ? 'Achievement · ' + award : full ? goal.next : goal.win
  return (
    <button
      className={'goalBar' + (danger ? ' urgent' : showAward ? ' won' : '')}
      aria-label="Goals and controls"
      title={goal.win + ' ' + text}
      onClick={() => ui.open('goals', r.game)}
    >
      <Badge />
      <span>
        <b>{danger || (showAward ? 'Unlocked' : full ? 'Next' : 'Goal')}</b>
        <span>{text}</span>
      </span>
      {!showAward && goal.progress && full && <em>{goal.progress}</em>}
      <ChevronDown />
      <span role="status" className="goalAnnounce">
        {award && 'Unlocked ' + award}
      </span>
    </button>
  )
}
function GuideInfo({ goal, medals }: { goal: Goal; medals: Set<string> }) {
  return (
    <div className="guideInfo">
      <div className="guideKeys">
        {goal.controls.map(([binding, act]) => (
          <div key={binding + act}>
            <kbd>{binding}</kbd>
            {act}
          </div>
        ))}
      </div>
      <div className="spread">
        <b>Achievements</b>
        <small>Saved in this browser</small>
      </div>
      {goal.medals.map(([name, description]) => (
        <div className={'guideMedal' + (medals.has(name) ? ' earned' : '')} key={name}>
          <Award />
          <div>
            <b>{name}</b>
            <small>{description}</small>
          </div>
          {medals.has(name) && <span>Earned</span>}
        </div>
      ))}
    </div>
  )
}
export function Guide({
  ui,
  game,
  options,
  live = false,
  recap = false,
}: {
  ui: UI
  game: string
  options: GameOptions
  live?: boolean
  recap?: boolean
}) {
  const goal = useGuide(ui, game, options, live)
  const { titles } = earned(ui.state.me.id, game)
  const count = goal.medals.filter(([t]) => titles.has(t)).length
  const info = <GuideInfo goal={goal} medals={titles} />
  return (
    <div className="gameGuide">
      {!recap && (
        <div className="guideIntro">
          <div>
            <Target />
            <b>{goal.win}</b>
          </div>
          <div>
            <span>{live ? 'Next' : 'Start'}</span> {goal.next}
          </div>
          {live && (goal.urgent || goal.progress) && (
            <b>{[goal.urgent, goal.progress].filter(Boolean).join(' · ')}</b>
          )}
        </div>
      )}
      {live ? (
        info
      ) : (
        <details>
          <summary>
            <ChevronDown /> Controls &amp; achievements{' '}
            <span>
              <Trophy /> {count} / {goal.medals.length}
            </span>
          </summary>
          {info}
        </details>
      )}
    </div>
  )
}
