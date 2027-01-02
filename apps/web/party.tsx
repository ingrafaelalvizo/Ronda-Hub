import { useState } from 'react'
import {
  Check,
  Copy,
  Crown,
  DoorOpen,
  Eye,
  Gamepad2,
  Lightbulb,
  Link,
  LoaderCircle,
  Play,
  RotateCcw,
  Search,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import type { Party, Privacy } from '../../packages/contracts'
import type { Manifest } from '../../packages/game-sdk'
import { games, getGame } from '../../packages/contracts/catalog'
import { supportsSolo } from './solo-protocol'
import { Guide, roomLabels } from './goals/guide'
import { doors, GameSettings } from './setup'
import { inviteLink, type UI } from './panels'
import { Avatar, Icon, copy } from './ui'

const count = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's')

export function PartyView({ ui }: { ui: UI }) {
  const { party, me } = ui.state
  if (!party) return <NoParty ui={ui} />
  const owner = party.leader === me.id
  return (
    <div className="party" data-view={owner ? 'owner' : 'member'}>
      <div className="partyMain">
        <div className="partyHead">
          <h1>
            {owner ? 'Your party' : party.members.find((m) => m.id === party.leader)?.name + '’s party'}
          </h1>
          <p>
            {owner
              ? 'Pick a game, set it up and press Start. Everyone comes along.'
              : 'The owner picks the game. Say what you want to play and tell them you’re ready.'}
          </p>
        </div>
        {party.live && <Live ui={ui} live={party.live} />}
        {owner ? <Table ui={ui} party={party} /> : <Waiting ui={ui} party={party} />}
        {party.last && <LastRound last={party.last} />}
        <Shelf ui={ui} party={party} owner={owner} />
      </div>
      <Roster ui={ui} party={party} owner={owner} />
    </div>
  )
}

function NoParty({ ui }: { ui: UI }) {
  return (
    <div className="noParty">
      <Users size={44} />
      <h1>Play together</h1>
      <p>
        One person owns the party and picks the games. Everyone else joins with a code and stays together from
        one game to the next.
      </p>
      <div className="row wrapline">
        <button className="primary" onClick={() => ui.send({ type: 'party' })}>
          <UserPlus />
          Create party
        </button>
        <button className="soft" onClick={() => ui.open('join')}>
          Join with code
        </button>
      </div>
    </div>
  )
}

// The party is in a game and this player stepped out of it, or came too late for a seat.
function Live({ ui, live }: { ui: UI; live: NonNullable<Party['live']> }) {
  return (
    <div className="liveGame">
      <i />
      <span>
        <b>{getGame(live.game)?.name}</b> is on now with {count(live.count, 'player')}
      </span>
      <button className="primary" onClick={() => ui.send({ type: 'rejoin' })}>
        {live.spectate ? <Eye /> : <Play fill="currentColor" />}
        {live.spectate ? 'Watch until the next round' : 'Join the game'}
      </button>
    </div>
  )
}

function Table({ ui, party }: { ui: UI; party: Party }) {
  const { send } = ui
  const pick = party.pick,
    game = pick && getGame(pick.game)
  const size = party.members.length
  if (!game)
    return (
      <div className="table bare">
        <Gamepad2 size={40} />
        <div>
          <h2>Pick a game</h2>
          <p>Choose one below. Your friends see it right away.</p>
        </div>
      </div>
    )
  const [min, max] = game.limits(pick.options)
  const ready = party.members.filter((m) => m.ready && m.id !== party.leader).length
  const change = (options = pick.options, peerHosted = pick.browser) =>
    send({ type: 'pick', game: game.id, options, peerHosted })
  return (
    <section className="table" aria-label="Picked game">
      <div className="tableArt">
        <img src={game.cover} alt="" />
        <h2>{game.name}</h2>
      </div>
      <div className="tableSetup">
        <p>{game.en.description}</p>
        <GameSettings game={game} options={pick.options} change={change} group size={size} />
        {supportsSolo(game.id) && party.privacy === 'private' && (
          <details className="advanced">
            <summary>Connection</summary>
            <label>
              Where the game runs
              <select
                value={pick.browser ? 'browser' : 'online'}
                onChange={(e) => change(pick.options, e.target.value === 'browser')}
              >
                <option value="online">On the Ronda server</option>
                <option value="browser">In my browser</option>
              </select>
            </label>
          </details>
        )}
        <div className="row wrapline">
          <button
            className="primary big"
            disabled={size < min || size > max || !!party.live}
            onClick={() => send({ type: 'launch' })}
          >
            <Play fill="currentColor" />
            Start game
          </button>
          <small role="status">
            {party.live
              ? 'Finish the current game first.'
              : size < min
                ? 'Needs ' + count(min - size, 'more player') + '. Share your code.'
                : size > max
                  ? 'This mode has ' + max + ' seats. Pick another mode.'
                  : size === 1
                    ? 'You can start now. Friends can join later.'
                    : ready + ' of ' + (size - 1) + ' ready'}
          </small>
        </div>
      </div>
    </section>
  )
}

function Waiting({ ui, party }: { ui: UI; party: Party }) {
  const { me } = ui.state
  const pick = party.pick,
    game = pick && getGame(pick.game)
  const owner = party.members.find((m) => m.id === party.leader)?.name ?? 'The owner'
  const ready = !!party.members.find((m) => m.id === me.id)?.ready
  if (!game)
    return (
      <div className="table bare">
        <LoaderCircle size={36} className="spin" />
        <div>
          <h2>{owner} is picking a game</h2>
          <p>Suggest one below while you wait.</p>
        </div>
      </div>
    )
  return (
    <section className="table" aria-label="Picked game">
      <div className="tableArt">
        <img src={game.cover} alt="" />
        <h2>{game.name}</h2>
      </div>
      <div className="tableSetup">
        <p>{game.en.description}</p>
        <div className="row wrapline">
          {roomLabels(game, pick.options).map(({ name, value }) => (
            <span className="tag" key={name}>
              {name} <b>{value}</b>
            </span>
          ))}
        </div>
        <Guide ui={ui} game={game.id} options={pick.options} />
        {!party.live && (
          <div className="row wrapline">
            <button
              className={ready ? 'soft big' : 'primary big'}
              aria-pressed={ready}
              onClick={() => ui.send({ type: 'ready', value: !ready })}
            >
              <Check />
              {ready ? 'You’re ready' : 'I’m ready'}
            </button>
            <small role="status">Waiting for {owner} to start</small>
          </div>
        )}
      </div>
    </section>
  )
}

function LastRound({ last }: { last: NonNullable<Party['last']> }) {
  const game = getGame(last.game)
  const ranked = [...last.results].sort((a, b) => b.points - a.points)
  if (!game || !ranked.length) return null
  return (
    <details className="lastRound">
      <summary>
        <Trophy />
        Last round · {game.name}
      </summary>
      {ranked.map((s) => (
        <div className="spread line" key={s.id}>
          <span>
            {s.name}
            <small>{s.detail}</small>
          </span>
          <b>{s.points.toLocaleString('en-US')}</b>
        </div>
      ))}
    </details>
  )
}

function Shelf({ ui, party, owner }: { ui: UI; party: Party; owner: boolean }) {
  const { me } = ui.state
  const [query, search] = useState('')
  const size = party.members.length
  const fans = (g: Manifest) => party.members.filter((m) => party.ideas[m.id] === g.id)
  const list = games
    .filter((g) => (g.name + ' ' + g.en.tag).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => fans(b).length - fans(a).length || Number(a.max < size) - Number(b.max < size))
  return (
    <section className="partyShelf">
      <div className="spread">
        <h2>{owner ? 'Choose the game' : 'Suggest a game'}</h2>
        <div className="find">
          <Search />
          <input
            type="search"
            aria-label="Search games"
            placeholder="Search games"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
      </div>
      <div className="tiles">
        {list.map((g) => {
          const mine = party.ideas[me.id] === g.id,
            picked = party.pick?.game === g.id,
            friends = fans(g)
          return (
            <button
              key={g.id}
              className="tile"
              data-pick={g.id}
              aria-pressed={owner ? picked : mine}
              disabled={g.max < size}
              onClick={() => {
                if (!owner) return ui.send({ type: 'suggest', game: g.id })
                ui.send({ type: 'pick', game: g.id, peerHosted: !!ui.state.temporary && supportsSolo(g.id) })
                window.scrollTo({ top: 0, behavior: ui.reduced ? 'auto' : 'smooth' })
              }}
            >
              <img src={g.cover} alt="" loading="lazy" />
              <b>{g.name}</b>
              <small>{g.max < size ? 'Up to ' + g.max + ' players' : g.en.tag}</small>
              {!!friends.length && (
                <span className="fans" title={friends.map((f) => f.name).join(', ')}>
                  <Lightbulb />
                  {friends.map((f) => (
                    <Avatar key={f.id} user={f} size={22} />
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}

function Roster({ ui, party, owner }: { ui: UI; party: Party; owner: boolean }) {
  const { send, open, notify } = ui
  const { me, friends } = ui.state
  const expired = party.expires < Date.now()
  const around = friends.filter((f) => f.presence !== 'offline' && !party.members.some((m) => m.id === f.id))
  return (
    <aside className="roster" aria-label="Party">
      <div className="codeCard">
        <small>{expired ? 'Code expired' : 'Party code'}</small>
        <div className="spread">
          <b data-testid="invite-code">{party.code}</b>
          <Icon label="Copy code" onClick={() => copy(party.code, notify)}>
            <Copy />
          </Icon>
        </div>
        <button className="primary" disabled={expired} onClick={() => copy(inviteLink(party.code), notify)}>
          <Link />
          Copy invite link
        </button>
        {owner && (
          <button className="link" onClick={() => send({ type: 'renew', target: 'party' })}>
            <RotateCcw />
            New code
          </button>
        )}
      </div>
      {owner ? (
        <label className="door">
          Who can join
          <select
            value={party.privacy}
            onChange={(e) => send({ type: 'open', privacy: e.target.value as Privacy })}
          >
            {doors.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {party.requests.map((p) => (
        <div className="spread line asks" key={p.id}>
          <span className="row">
            <Avatar user={p} size={34} />
            {p.name} wants to join
          </span>
          <span className="row">
            <button className="soft compact" onClick={() => send({ type: 'approve', id: p.id, allow: true })}>
              Allow
            </button>
            <Icon label="Deny access" onClick={() => send({ type: 'approve', id: p.id, allow: false })}>
              <X />
            </Icon>
          </span>
        </div>
      ))}
      <h3>
        Players <b>{party.members.length}</b>
      </h3>
      <ul>
        {party.members.map((m) => (
          <li key={m.id} className="spread">
            <button className="row" onClick={() => open(m.id === me.id ? 'profile' : 'friend', m.id)}>
              <Avatar user={m} size={38} online={m.online} />
              <span>
                {m.name}
                {m.id === me.id && ' (you)'}
                <small>
                  {m.id === party.leader
                    ? 'Owner'
                    : !m.online
                      ? 'Reconnecting'
                      : m.ready
                        ? 'Ready'
                        : 'Not ready yet'}
                </small>
              </span>
            </button>
            <span className="row">
              {m.id === party.leader ? <Crown color="#f8c96e" /> : m.ready ? <Check color="#c2fa67" /> : null}
              {owner && m.id !== me.id && (
                <>
                  <Icon
                    label={'Make ' + m.name + ' the owner'}
                    onClick={() => send({ type: 'transfer', target: 'party', id: m.id })}
                  >
                    <Crown />
                  </Icon>
                  <Icon
                    label={'Remove ' + m.name}
                    onClick={() => {
                      const reason = prompt('Reason for removal')
                      if (reason) send({ type: 'kick', id: m.id, target: 'party', reason })
                    }}
                  >
                    <UserMinus />
                  </Icon>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
      {!!around.length && (
        <>
          <h3>Friends online</h3>
          <ul>
            {around.map((f) => (
              <li key={f.id} className="spread">
                <span className="row">
                  <Avatar user={f} size={34} online />
                  {f.name}
                </span>
                <button
                  className="soft compact"
                  onClick={() => send({ type: 'invite', target: 'party', id: f.id })}
                >
                  Invite
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <button className="link" onClick={() => send({ type: 'leaveParty' })}>
        <DoorOpen />
        Leave party
      </button>
    </aside>
  )
}
