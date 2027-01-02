import { useState } from 'react'
import { Play, User, Users } from 'lucide-react'
import type { Privacy } from '../../packages/contracts'
import type { GameOptions, Manifest } from '../../packages/game-sdk'
import { getGame } from '../../packages/contracts/catalog'
import { isCareerSave, isPlayerSave } from '../../packages/contracts/progress'
import { available } from '../../games/pulso/bench/choices'
import { supportsSolo } from './solo-protocol'
import { Guide, roomSettings } from './goals/guide'
import type { UI } from './panels'

export const doors: [Privacy, string][] = [
  ['private', 'Only people I invite'],
  ['friends', 'My friends'],
  ['public', 'Anyone'],
]
const solo = (game: Manifest, options: GameOptions) => game.limits(options)[0] === 1
// Starting options for one person. Some modes need company, and practice exists for those games.
export function aloneOptions(game: Manifest): GameOptions {
  return game.practice ? { ...game.defaults, mode: 'practice' } : game.defaults
}
export const playsAlone = (game: Manifest) => solo(game, aloneOptions(game))

// The settings of one game as simple selects. A group never sees the one-player modes.
export function GameSettings({
  game,
  options,
  change,
  group,
  size = 1,
}: {
  game: Manifest
  options: GameOptions
  change: (options: GameOptions) => void
  group: boolean
  size?: number
}) {
  const fits = (key: string, value: string | number) => {
    if (key !== 'mode') return true
    const [min, max] = game.limits({ ...options, mode: value })
    return group ? max > 1 && max >= size : min === 1
  }
  return (
    <div className="setupFields">
      {roomSettings(game, options).map((s) => {
        const choices = s.choices.filter((c) => fits(s.key, c.value) || options[s.key] === c.value)
        if (choices.length < 2) return null
        return (
          <label key={s.key}>
            {s.label}
            <select
              value={String(options[s.key])}
              onChange={(e) => {
                const next = {
                  ...options,
                  [s.key]: s.choices.find((c) => String(c.value) === e.target.value)!.value,
                }
                if (game.id === 'pulso' && !available(next.project, next.world)) next.project = 'alarm'
                change(next)
              }}
            >
              {choices.map((c) => (
                <option value={c.value} key={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        )
      })}
    </div>
  )
}

// "Play": by yourself, or with the door open for friends.
export function PlayPanel({ ui }: { ui: UI }) {
  const {
    state: { me, browserGames },
    panel,
    send,
    close,
    go,
  } = ui
  const game = getGame(panel!.value!)!
  const alone = playsAlone(game),
    company = game.max > 1
  const [friends, setFriends] = useState(!alone)
  const [options, update] = useState(() => (alone ? aloneOptions(game) : game.defaults))
  const [door, setDoor] = useState<Privacy>('private')
  const canLocal = supportsSolo(game.id)
  const [local, setLocal] = useState(true)
  const [browser, setBrowser] = useState(!!browserGames)
  const choose = (on: boolean) => {
    if (on === friends) return
    setFriends(on)
    update(on ? game.defaults : aloneOptions(game))
  }
  const hosted = canLocal && browser && door === 'private'
  const [min] = game.limits(options)
  const saved = me.cloud && (isPlayerSave(game.id) || isCareerSave(game.id))
  function start() {
    close()
    if (!friends) {
      if (canLocal && local) ui.startSolo(game.id as Parameters<UI['startSolo']>[0], options)
      else send({ type: 'create', game: game.id, options, privacy: 'private', direct: true })
      return
    }
    send({ type: 'party', game: game.id, options, privacy: door, peerHosted: hosted })
    if (min === 1) send({ type: 'launch' })
    else go('party')
  }
  return (
    <>
      <img className="playArt" src={game.cover} alt="" />
      <div className="who" role="radiogroup" aria-label="Who is playing?">
        <button role="radio" aria-checked={!friends} disabled={!alone} onClick={() => choose(false)}>
          <User />
          <span>
            Just me
            <small>{alone ? 'Nobody can join' : 'This game needs ' + game.min + ' players'}</small>
          </span>
        </button>
        <button role="radio" aria-checked={friends} disabled={!company} onClick={() => choose(true)}>
          <Users />
          <span>
            Friends can join
            <small>{company ? 'Up to ' + game.max + ' players' : 'One player only'}</small>
          </span>
        </button>
      </div>
      <GameSettings game={game} options={options} change={update} group={friends} />
      {friends && (
        <label>
          Who can join
          <select value={door} onChange={(e) => setDoor(e.target.value as Privacy)}>
            {doors.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
      )}
      {canLocal && (!friends || door === 'private') && (
        <details className="advanced">
          <summary>Connection</summary>
          <label>
            Where the game runs
            <select
              value={friends ? (browser ? 'browser' : 'online') : local ? 'local' : 'online'}
              onChange={(e) => (friends ? setBrowser : setLocal)(e.target.value !== 'online')}
            >
              {friends ? (
                <option value="browser">In my browser</option>
              ) : (
                <option value="local">On this device</option>
              )}
              <option value="online">On the Ronda server</option>
            </select>
          </label>
          <small>
            {friends && browser
              ? 'Keep this tab open, because your browser runs the game for everyone.'
              : !friends && local
                ? 'No network delay. Leaving or reloading ends the round.'
                : 'The server runs the game and you can reconnect to it.'}{' '}
            {saved
              ? 'Your progress is also saved to your account.'
              : friends || !local
                ? ''
                : 'Saves stay in this browser.'}
          </small>
        </details>
      )}
      <Guide ui={ui} game={game.id} options={options} />
      <button className="primary setupPlay" data-first onClick={start}>
        <Play fill="currentColor" />
        {friends && min > 1 ? 'Open the party' : 'Play'}
      </button>
    </>
  )
}
