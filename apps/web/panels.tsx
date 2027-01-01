import { useEffect, useState, type ReactNode } from 'react'
import {
  Copy,
  Crown,
  DoorOpen,
  Gamepad2,
  Link,
  Lock,
  Play,
  RotateCcw,
  Settings,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  X,
  ChevronRight,
  Ticket,
} from 'lucide-react'
import type { Privacy, Friend } from '../../packages/contracts'
import type { Player } from '../../packages/game-sdk'
import { quickMessages } from '../../packages/contracts'
import { games, getGame } from '../../packages/contracts/catalog'
import { session, type Hub } from './network'
import { supportsSolo } from './solo-protocol'
import { earned, Guide, roomLabels, roomSettings } from './goals/guide'
import { available } from '../../games/pulso/bench/choices'
import { Avatar, Icon, Faces, Modal, copy } from './ui'
import { qualities, readQuality, saveQuality, type Quality } from '../../games/common/quality'

const labels = {
  profile: 'My profile',
  login: 'Sign in',
  upgrade: 'Save my account',
  friends: 'Friends',
  activity: 'Notifications',
  invite: 'Invite',
  join: 'Join with code',
  settings: 'Settings',
  party: 'Your party',
  members: 'Players in room',
  game: 'How to play',
  options: 'Create room',
  setup: 'Game setup',
  proposal: 'Set up a party vote',
  goals: 'Goals and controls',
  exit: 'Leave room',
  menu: 'Room menu',
  quick: 'Quick chat',
  switch: 'Switch games',
  help: 'Help',
  browse: 'Public rooms',
  friend: 'Profile',
  recent: 'Recently played',
  history: 'Saved versions',
}
export type Panel = { name: keyof typeof labels; value?: string }
export type UI = Hub & {
  open: (name: Panel['name'], value?: string) => void
  close: () => void
  panel?: Panel
  volume: number
  setVolume: (v: number) => void
  reduced: boolean
  setReduced: (v: boolean) => void
  pending: string
  reportPending: (message: string) => void
}
const presence = {
  lobby: 'In room',
  playing: 'Playing',
  party: 'In a party',
  online: 'Online',
  away: 'Away',
  offline: 'Offline',
}
const link = (code: string, party = false) => location.origin + '/#/join/' + code + (party ? '/party' : '')
function PlayerLine({ p, children, sub }: { p: Player; children?: ReactNode; sub?: string }) {
  return (
    <div className="spread line">
      <div className="row">
        <Avatar user={p} />
        <span>
          {p.name}
          <small>{sub || '@' + p.handle}</small>
        </span>
      </div>
      <div className="row">{children}</div>
    </div>
  )
}
function Access({ f, ui }: { f: Friend; ui: UI }) {
  return f.action && !ui.state.room ? (
    <button
      className="soft compact"
      disabled={f.action === 'full'}
      onClick={() => {
        ui.send({ type: 'access', id: f.id })
        ui.close()
      }}
    >
      {{ join: 'Join', ask: 'Request access', wait: 'Wait for round', full: 'Room full' }[f.action]}
    </button>
  ) : null
}
function SettingsPanel({ ui }: { ui: UI }) {
  const [quality, set] = useState(readQuality)
  const setQuality = (q: Quality) => {
    saveQuality(q)
    set(q)
  }
  return (
    <>
      <label className="spread">
        <span className="row">
          <Volume2 />
          Game volume
        </span>
        {Math.round(ui.volume * 100)} %
      </label>
      <input
        type="range"
        aria-label="Volume"
        min="0"
        max="1"
        step="0.01"
        value={ui.volume}
        onChange={(e) => ui.setVolume(Number(e.target.value))}
      />
      <label className="check">
        <input type="checkbox" checked={ui.reduced} onChange={(e) => ui.setReduced(e.target.checked)} />
        Reduce motion
      </label>
      <label className="spread">
        Graphics quality
        <select
          aria-label="Graphics quality"
          value={quality}
          onChange={(e) => setQuality(e.target.value as Quality)}
        >
          {qualities.map((q) => (
            <option key={q.value} value={q.value}>
              {q.label}
            </option>
          ))}
        </select>
      </label>
      <p>
        Use a keyboard and mouse on desktop. Some games support touch. The studio also supports an optional
        microphone and MIDI input. A gamepad works in most action games.
      </p>
      <button className="soft" onClick={() => ui.open('profile')}>
        Profile and account
      </button>
    </>
  )
}
type Revision = { id: string; title: string; at: string }
function History({ ui, game }: { ui: UI; game: string }) {
  const [list, setList] = useState<Revision[]>()
  const [choice, choose] = useState<Revision>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const url = '/api/history/' + game
  useEffect(() => {
    const abort = new AbortController()
    void fetch(url, { signal: abort.signal })
      .then((r) => r.json())
      .then((d) => {
        if (d.error) throw Error(d.error)
        setList(d.revisions)
      })
      .catch((e) => {
        if (!abort.signal.aborted) setError(e.message)
      })
    return () => abort.abort()
  }, [url])
  async function restore(id: string) {
    setPending(true)
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const d = await r.json()
      if (!r.ok) throw Error(d.error)
      ui.notify('Version restored. Choose Play to open it.')
      ui.close()
    } catch (e) {
      setError((e as Error).message)
      setPending(false)
    }
  }
  if (error) return <p>{error}</p>
  if (!list) return <p>Loading versions…</p>
  if (!list.length) return <p>Your last 20 versions will appear here once you start a project.</p>
  if (choice)
    return (
      <>
        <p>
          Restore <strong>{choice.title}</strong> from {new Date(choice.at).toLocaleString('en-US')}. Close
          the previous room first. Your restored version will retain the current permissions.
        </p>
        <button className="primary" disabled={pending} onClick={() => restore(choice.id)}>
          Restore version
        </button>
        <button className="soft" disabled={pending} onClick={() => choose(undefined)}>
          Cancel
        </button>
      </>
    )
  return (
    <>
      <p>Play opens your latest project. You can restore any earlier version here.</p>
      {list.map((r, i) => (
        <div className="spread line" key={r.id}>
          <div>
            {r.title}
            <small>
              {new Date(r.at).toLocaleString('en-US')} · #{r.id}
            </small>
          </div>
          {i === 0 ? (
            <span className="tag">Current</span>
          ) : (
            <button className="soft compact" onClick={() => choose(r)}>
              Restore
            </button>
          )}
        </div>
      ))}
    </>
  )
}
function Activity({ ui }: { ui: UI }) {
  const {
    state: { incoming, room, invitations },
    send,
  } = ui
  return (
    <>
      {!incoming.length && !room?.requests.length && !invitations.length && <p>No pending notifications.</p>}
      {room?.requests.map((p) => (
        <PlayerLine key={p.id} p={p} sub="Wants to join your room">
          <button className="soft compact" onClick={() => send({ type: 'approve', id: p.id, allow: true })}>
            Allow
          </button>
          <Icon label="Deny access" onClick={() => send({ type: 'approve', id: p.id, allow: false })}>
            <X />
          </Icon>
        </PlayerLine>
      ))}
      {incoming.map((p) => (
        <PlayerLine p={p} key={p.id} sub="Friend request">
          <button
            className="soft compact"
            onClick={() => send({ type: 'social', id: p.id, action: 'accept' })}
          >
            Accept
          </button>
          <Icon label="Decline" onClick={() => send({ type: 'social', id: p.id, action: 'reject' })}>
            <X />
          </Icon>
        </PlayerLine>
      ))}
      {invitations.map((i) => (
        <PlayerLine
          p={i.from}
          sub={i.game ? 'Room of ' + getGame(i.game)?.name : 'Party invitation'}
          key={i.code}
        >
          <button className="soft compact" onClick={() => ui.open('join', i.code + (i.game ? '' : '/party'))}>
            View invitation
          </button>
          <Icon label="Decline invitation" onClick={() => send({ type: 'decline', code: i.code })}>
            <X />
          </Icon>
        </PlayerLine>
      ))}
    </>
  )
}
function Friends({ ui }: { ui: UI }) {
  const {
    state: { friends, me, incoming, outgoing, blocked },
    send,
    notify,
    open,
  } = ui
  const [handle, change] = useState('')
  return (
    <>
      <button className="soft" onClick={() => copy(me.handle, notify)}>
        My ID · @{me.handle}
        <Copy />
      </button>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          send({ type: 'friend', handle })
          change('')
        }}
      >
        <input
          required
          aria-label="Friend ID"
          placeholder="Your friend’s ID"
          maxLength={40}
          value={handle}
          onChange={(e) => change(e.target.value)}
        />
        <button className="primary">
          <UserPlus />
          Add
        </button>
      </form>
      {!!incoming.length && (
        <button className="link" onClick={() => open('activity')}>
          View requests ({incoming.length})
        </button>
      )}
      {!friends.length && !outgoing.length && (
        <p>Copy your ID to share it, or enter a friend’s ID. You can also add players from a room.</p>
      )}
      {friends.map((f) => (
        <div className="spread line" key={f.id}>
          <button className="row" onClick={() => open('friend', f.id)}>
            <Avatar user={f} online={f.presence !== 'offline'} />
            <span>
              {f.name}
              <small>
                {presence[f.presence]} {getGame(f.game || '')?.name}
              </small>
            </span>
          </button>
          <div className="row">
            <Access f={f} ui={ui} />
            <Icon label={'Profile of ' + f.name} onClick={() => open('friend', f.id)}>
              <ChevronRight />
            </Icon>
          </div>
        </div>
      ))}
      {outgoing.map((p) => (
        <PlayerLine key={p.id} p={p} sub="Request sent" />
      ))}
      {blocked.map((p) => (
        <PlayerLine key={p.id} p={p}>
          <button
            className="soft compact"
            onClick={() => send({ type: 'social', id: p.id, action: 'unblock' })}
          >
            Unblock
          </button>
        </PlayerLine>
      ))}
    </>
  )
}
function Invite({ ui }: { ui: UI }) {
  const {
    state: { me, room, party, friends },
    open,
    send,
    panel,
    notify,
  } = ui
  const target = panel?.value === 'party' ? 'party' : 'room'
  const c = target === 'room' ? room : party
  const [withParty, together] = useState(target === 'party')
  if (!c) return <p>Creating party…</p>
  const expired = c.expires < Date.now()
  return (
    <>
      <p>
        {withParty
          ? 'This invite adds players to your party so you can switch games together.'
          : 'This invite grants room access. Guests can choose to join the party.'}
      </p>
      {target === 'room' && (
        <label className="check">
          <input type="checkbox" checked={withParty} onChange={(e) => together(e.target.checked)} />
          Include party invite
        </label>
      )}
      <div className="spread codeBlock">
        <div>
          <small>Code for {target === 'party' ? 'party' : 'room'}</small>
          <b data-testid="invite-code">{c.code}</b>
        </div>
        <Icon label="Copy code" onClick={() => copy(c.code, notify)}>
          <Copy />
        </Icon>
      </div>
      <button className="primary" disabled={expired} onClick={() => copy(link(c.code, withParty), notify)}>
        <Link />
        Copy link
      </button>
      <div className="spread">
        <small>
          {expired
            ? 'Code expired'
            : 'Expires at ' +
              new Date(c.expires).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
        </small>
        {c.leader === me.id && (
          <button className="link" onClick={() => send({ type: 'renew', target })}>
            <RotateCcw />
            Renew code
          </button>
        )}
      </div>
      {friends
        .filter((f) => f.presence !== 'offline' && !c.members.some((m) => m.id === f.id))
        .map((f) => (
          <PlayerLine key={f.id} p={f}>
            <button className="soft compact" onClick={() => send({ type: 'invite', target, id: f.id })}>
              Invite
            </button>
          </PlayerLine>
        ))}
      {!friends.length && (
        <button className="link" onClick={() => open('friends')}>
          <UserPlus />
          Add friends
        </button>
      )}
    </>
  )
}
function Join({ ui }: { ui: UI }) {
  const {
    state: { me, party },
    send,
    panel,
  } = ui
  const [code, setCode] = useState(panel?.value?.split('/')[0] || '')
  const [withParty, setParty] = useState(/\/(party|grupo)$/.test(panel?.value || ''))
  const [name, setName] = useState(me.name),
    [avatar, setAvatar] = useState(me.avatar)
  const [initialGroup] = useState(party?.id)
  useEffect(() => {
    if (party && party.id !== initialGroup) ui.close()
  }, [party?.id, initialGroup])
  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault()
        if (name !== me.name || avatar !== me.avatar) send({ type: 'profile', name, avatar })
        send({ type: 'join', code: code.trim().toUpperCase(), withParty })
      }}
    >
      <label>
        Invite code
        <input
          autoCapitalize="characters"
          required
          minLength={6}
          maxLength={6}
          placeholder="ABC123"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
      </label>
      <label>
        Your nickname
        <input required maxLength={24} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <Faces index={avatar} onChange={setAvatar} />
      <label className="check">
        <input type="checkbox" checked={withParty} onChange={(e) => setParty(e.target.checked)} />
        Also join the room’s party
      </label>
      <small>
        {withParty ? 'You can vote to switch games together.' : 'Using a party code joins that party.'}
      </small>
      <button className="primary">
        <Ticket />
        Join
      </button>
    </form>
  )
}
function Options({ ui }: { ui: UI }) {
  const {
    state: { room: r, party, me },
    panel,
    send,
    close,
  } = ui
  const game = getGame(panel!.value!)!
  const propose = panel?.name === 'proposal' || (!r && !!party && party.leader !== me.id)
  const current = !propose ? r : undefined
  const [waiting, setWaiting] = useState(false)
  const setup = panel?.name === 'setup' && !waiting
  const size = current?.members.length ?? party?.members.length ?? 1
  const [options, update] = useState(() => {
    const base = current?.options ?? game.defaults
    return game.practice && setup && size === 1 && (!current || current.phase === 'lobby')
      ? { ...base, mode: 'practice' }
      : base
  })
  const [privacy, priv] = useState<Privacy>(current?.privacy ?? 'private')
  const [max, capacity] = useState(Math.min(current?.max ?? game.max, game.limits(options)[1]))
  const [min, limit] = game.limits(options)
  const start = !propose && (setup || limit === 1) && size >= min
  const localGame =
    setup && start && !party && (!current || ui.local) && supportsSolo(game.id) ? game.id : undefined
  const [local, setLocal] = useState(
    () => ui.local || !me.registered || ['galaxykeepers', 'distrito', 'fifth-line'].includes(game.id),
  )
  const [browser, setBrowser] = useState(panel?.name === 'options')
  const canHost = !current && !propose && limit > 1 && supportsSolo(game.id)
  const peerHosted = canHost && browser && privacy === 'private'
  const seats = setup || propose ? limit : max
  const canFit = seats >= size
  const settings = roomSettings(game, options)
  return (
    <>
      <div className="spread">
        <h3>{game.name}</h3>
        <small>{limit === 1 ? 'Solo' : min + '–' + limit + ' players'}</small>
      </div>
      <Guide ui={ui} game={game.id} options={options} />
      <div className="setupFields">
        {(localGame || canHost) && !ui.local && (
          <label>
            {setup ? 'Connection' : 'Room host'}
            <select
              value={peerHosted ? 'browser' : localGame && local ? 'local' : 'online'}
              onChange={(e) => {
                setLocal(e.target.value === 'local')
                setBrowser(e.target.value === 'browser')
              }}
            >
              {localGame && <option value="local">This device · solo</option>}
              {canHost && privacy === 'private' && <option value="browser">My browser · invite only</option>}
              <option value="online">{setup ? 'Online room' : 'Ronda server'}</option>
            </select>
          </label>
        )}
        {settings.map((s) => (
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
                update(next)
                const [minNext, limitNext] = game.limits(next)
                if (limitNext !== limit) capacity(limitNext)
                else if (max < minNext) capacity(minNext)
              }}
            >
              {s.choices.map((c) => (
                <option value={c.value} key={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        ))}
        {limit > 1 && !setup && !propose && (
          <>
            <label>
              Privacy
              <select
                value={privacy}
                disabled={!!current?.peerHost}
                onChange={(e) => priv(e.target.value as Privacy)}
              >
                <option value="private">Invite only</option>
                <option value="friends">Host’s friends</option>
                <option value="public">Public</option>
              </select>
            </label>
            <label>
              Seats
              <select value={max} onChange={(e) => capacity(+e.target.value)}>
                {Array.from({ length: limit - min + 1 }, (_, i) => (
                  <option key={i}>{min + i}</option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>
      {peerHosted && (
        <small>
          You host from this tab. Friends can join over the internet. Direct connections share network
          addresses. Keep the tab open. Saves stay in your browser.
        </small>
      )}
      {localGame && local && !peerHosted && (
        <small>
          Play without network delay. Saves stay in this browser. Leaving or reloading ends the round.
        </small>
      )}
      {!canFit ? (
        <small>Choose a mode with space for all {size} players.</small>
      ) : (
        size < min && (
          <small>
            Invite {min - size} more {min - size === 1 ? 'player' : 'players'} in the lobby to start this
            mode.
          </small>
        )
      )}
      {game.capabilities.includes('history') && (
        <small>
          Your latest project will open.{' '}
          {game.id !== 'studio16'
            ? 'Other players can see your designs.'
            : privacy === 'public'
              ? 'Anyone who joins can listen to and edit your tracks.'
              : 'Your guests can listen to and edit your tracks.'}
        </small>
      )}
      <button
        className="primary setupPlay"
        disabled={!canFit || (ui.local && !localGame)}
        onClick={() => {
          const values = {
            options,
            privacy: limit === 1 ? ('private' as const) : privacy,
            max: current ? max : seats,
          }
          if (localGame && local && !peerHosted) ui.startSolo(localGame, options)
          else if (propose) send({ type: 'propose', game: game.id, options })
          else if (current) {
            send({ type: 'options', ...values })
            if (setup && start) send({ type: 'start' })
          } else send({ type: 'create', game: game.id, ...values, direct: start, peerHosted })
          close()
        }}
      >
        {start && setup && <Play fill="currentColor" />}
        {propose
          ? 'Suggest to party'
          : current && !setup
            ? 'Save changes'
            : start
              ? setup
                ? options.mode === 'practice'
                  ? 'Practice solo'
                  : 'Start game'
                : 'Play'
              : current
                ? 'Save changes'
                : 'Create room'}
      </button>
      {setup && !current && !propose && game.max > 1 && (
        <button
          className="soft"
          onClick={() => {
            if (limit === 1) {
              const next = {
                ...options,
                mode: game.id === 'distrito' ? options.exercise : game.defaults.mode,
              }
              update(next)
              capacity(game.limits(next)[1])
            }
            setBrowser(true)
            setWaiting(true)
          }}
        >
          <Users /> Create room and invite friends
        </button>
      )}
    </>
  )
}
function Profile({ ui }: { ui: UI }) {
  const [signingIn, setSigningIn] = useState(false)
  const {
    state: { me, room },
    send,
    open,
    close,
    notify,
  } = ui
  const [name, setName] = useState(me.name),
    [avatar, setAvatar] = useState(me.avatar)
  return (
    <>
      <button className="soft" onClick={() => copy(me.handle, notify)}>
        @{me.handle}
        <Copy />
      </button>
      <label>
        Nickname
        <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
      </label>
      <Faces index={avatar} onChange={setAvatar} />
      <button
        className="primary"
        disabled={!name.trim()}
        onClick={() => {
          send({ type: 'profile', name, avatar })
          close()
        }}
      >
        Save profile
      </button>
      {me.cloud && (
        <small>
          Google profile · Your nickname, avatar and one OceanSurvival creature sync here. Leave the room
          while alive to save your animal.
        </small>
      )}
      {ui.state.googleSignIn && !me.registered && !room && (
        <>
          <button
            className="soft"
            disabled={signingIn}
            onClick={async () => {
              setSigningIn(true)
              try {
                const { googleLogin } = await import('./firebase')
                await googleLogin()
                location.reload()
              } catch (error) {
                const code = (error as { code?: string }).code
                ui.notify(
                  code === 'auth/popup-blocked'
                    ? 'Allow pop-ups and try again.'
                    : code
                      ? 'Google sign-in was not completed.'
                      : (error as Error).message,
                )
                setSigningIn(false)
              }
            }}
          >
            {signingIn ? 'Signing in…' : 'Continue with Google'}
          </button>
          <small>
            Switch to a cloud profile for your nickname, avatar and one OceanSurvival creature. Guest projects
            and friends stay on this server.
          </small>
        </>
      )}
      {Object.entries(me.stats)
        .filter(([id]) => getGame(id))
        .map(([id, s]) => (
          <div key={id} className="line">
            <h3>{getGame(id)?.name}</h3>
            <small>
              Rounds · {s.played} · Best · {s.best}
            </small>
            <small>{s.detail}</small>
            {[...s.achievements, ...earned(me.id, id).titles].map((a) => (
              <span className="tag" key={a}>
                {a}
              </span>
            ))}
          </div>
        ))}
      {!me.registered && ui.state.temporary ? (
        <small>
          Guest play is temporary here. A server restart can end your room and reset local progress.
        </small>
      ) : !me.registered ? (
        <>
          <small>
            Your guest profile lives in this browser. Add a password to keep friends and projects across
            devices.
          </small>
          <button className="soft" onClick={() => open('upgrade')}>
            <Lock />
            Save my account
          </button>
          {!room && (
            <button className="link" onClick={() => open('login')}>
              I have an account
            </button>
          )}
        </>
      ) : (
        !room && (
          <button
            className="link"
            onClick={async () => {
              try {
                await session('logout', {})
                location.reload()
              } catch (e) {
                notify((e as Error).message)
              }
            }}
          >
            Sign out
          </button>
        )
      )}
    </>
  )
}
function Auth({ ui, login }: { ui: UI; login: boolean }) {
  const [handle, setHandle] = useState(login ? '' : ui.state.me.handle),
    [password, setPassword] = useState('')
  const [pending, busy] = useState(false)
  return (
    <form
      className="fields"
      onSubmit={async (e) => {
        e.preventDefault()
        busy(true)
        try {
          await session(login ? 'login' : 'register', login ? { handle, password } : { password })
          location.reload()
        } catch (e) {
          ui.notify((e as Error).message)
          busy(false)
        }
      }}
    >
      <label>
        Player ID
        <input
          readOnly={!login}
          required
          autoComplete="username"
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
        />
      </label>
      <label>
        Password
        <input
          type="password"
          minLength={8}
          maxLength={128}
          required
          autoComplete={login ? 'current-password' : 'new-password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <small>
        {login
          ? 'If this guest profile has no password, signing in will replace it.'
          : 'Keep your ID and password safe. This local server cannot email recovery links.'}
      </small>
      <button className="primary" disabled={pending}>
        {login ? 'Sign in' : 'Create account'}
      </button>
    </form>
  )
}
export function HostConnection({ ui }: { ui: UI }) {
  const { room, me } = ui.state
  const route = ui.route
  if (!room?.peerHost || !route) return null
  const host = room.members.find((p) => p.id === room.peerHost)
  return (
    <div className="hostConnection">
      <strong>
        {room.peerHost === me.id
          ? 'You’re hosting from this tab'
          : (host?.name ?? 'A friend') + ' is hosting'}
      </strong>
      {route.detached ? (
        <small>The lobby disconnected. Direct play continues until the round ends.</small>
      ) : room.peerHost === me.id ? (
        <small>Keep this tab open. Closing it ends the game for everyone.</small>
      ) : (
        <>
          <small>
            Direct play can reduce lag and shares your network address with the host. The website can relay
            your game if a direct connection fails.
          </small>
          <div className="row wrapline">
            {route.choice !== true && (
              <button className="primary compact" onClick={() => ui.chooseDirect?.(true)}>
                Connect directly
              </button>
            )}
            {route.choice !== false && (
              <button className="soft compact" onClick={() => ui.chooseDirect?.(false)}>
                Use relay
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
function Members({ ui, group }: { ui: UI; group: boolean }) {
  const {
    state: { me, room, party },
    open,
    send,
    close,
  } = ui
  const target = group ? 'party' : 'room',
    c = group ? party : room
  if (!c)
    return (
      <>
        <p>Start a party to switch games without sharing new codes.</p>
        <button
          className="primary"
          onClick={() => {
            send({ type: 'party' })
            open('invite', 'party')
          }}
        >
          Create party
        </button>
      </>
    )
  return (
    <>
      {!group && <HostConnection ui={ui} />}
      {c.members.map((p) => (
        <PlayerLine key={p.id} p={p}>
          {p.id === c.leader && <Crown color="#f8c96e" />}
          {!group && room?.peerHost === me.id && p.id !== me.id && p.online && !p.waiting && (
            <small>{ui.route?.direct.includes(p.id) ? 'Direct' : 'Relay'}</small>
          )}
          {p.id !== me.id && (
            <>
              <Icon label="View profile" onClick={() => open('friend', p.id)}>
                <Users />
              </Icon>
              {c.leader === me.id && !ui.route?.detached && (
                <>
                  {(group || !room?.peerHost) && (
                    <Icon label="Make leader" onClick={() => send({ type: 'transfer', id: p.id, target })}>
                      <Crown />
                    </Icon>
                  )}
                  <Icon
                    label="Kick"
                    onClick={() => {
                      const reason = prompt('Reason for removal')
                      if (reason) send({ type: 'kick', id: p.id, target, reason })
                    }}
                  >
                    <UserMinus />
                  </Icon>
                </>
              )}
            </>
          )}
        </PlayerLine>
      ))}
      {!ui.route?.detached && (
        <button className="primary" onClick={() => open('invite', target)}>
          <UserPlus />
          Invite
        </button>
      )}
      {group && (
        <>
          <button className="soft" onClick={() => open('switch')}>
            Suggest game
          </button>
          <button
            className="link"
            onClick={() => {
              send({ type: 'leaveParty' })
              close()
            }}
          >
            Leave party
          </button>
        </>
      )}
    </>
  )
}
function FriendInfo({ ui }: { ui: UI }) {
  const {
    state: { me, friends, party, room, muted },
    panel,
    send,
    close,
  } = ui
  const f = friends.find((x) => x.id === panel?.value)
  const p = f || [...(party?.members ?? []), ...(room?.members ?? [])].find((x) => x.id === panel?.value)
  if (!p) return <p>That player left.</p>
  const id = p.id,
    silent = muted.includes(id)
  return (
    <>
      <PlayerLine p={p}>{f && <Access f={f} ui={ui} />}</PlayerLine>
      {id !== me.id && (
        <>
          {f ? (
            <button
              className="soft"
              onClick={() => {
                send({ type: 'social', action: 'remove', id })
                close()
              }}
            >
              Remove friend
            </button>
          ) : (
            <button className="primary" onClick={() => send({ type: 'friend', handle: p.handle })}>
              Add friend
            </button>
          )}
          <button
            className="soft"
            onClick={() => send({ type: 'social', action: silent ? 'unmute' : 'mute', id })}
          >
            {silent ? 'Unmute messages' : 'Mute messages'}
          </button>
          <div className="spread">
            <button
              className="link"
              onClick={() => {
                send({ type: 'social', action: 'block', id })
                close()
              }}
            >
              Block
            </button>
            <button
              className="link"
              onClick={() => {
                const reason = prompt('What happened?')
                if (reason) send({ type: 'social', action: 'report', id, reason })
              }}
            >
              Report
            </button>
          </div>
        </>
      )}
    </>
  )
}
export function Vote({ ui }: { ui: UI }) {
  const {
    state: { party: g, me },
    send,
  } = ui
  const vote = g!.vote!
  const [now, tick] = useState(ui.now)
  useEffect(() => {
    const t = setInterval(() => tick(ui.now()), 300)
    return () => clearInterval(t)
  }, [ui.now])
  const voted = me.id in vote.votes
  return (
    <div className="vote">
      <b>Play {getGame(vote.game)?.name}?</b>
      <small>{roomLabels(getGame(vote.game)!, vote.options).join(' · ')}</small>
      <small>
        {Math.max(0, Math.ceil((vote.until - now) / 1000))} s ·{' '}
        {Object.values(vote.votes).filter(Boolean).length} in favor · A tie keeps this game
      </small>
      {!voted ? (
        <div className="row">
          {[true, false].map((yes) => (
            <button
              key={String(yes)}
              className={yes ? 'primary' : 'soft'}
              onClick={() => send({ type: 'vote', voteId: vote.id, yes })}
            >
              {yes ? 'Yes' : 'No'}
            </button>
          ))}
        </div>
      ) : (
        <small>Vote recorded</small>
      )}
    </div>
  )
}
export function Panels({ ui }: { ui: UI }) {
  const {
    state: { room: r, party, me, rooms },
    open,
    close,
    send,
  } = ui
  const { name, value } = ui.panel!
  const game = getGame(value || '')
  const title = name === 'options' && r ? 'Room settings' : name === 'game' ? game!.name : labels[name]
  return (
    <Modal title={title} close={close}>
      {name === 'settings' && <SettingsPanel ui={ui} />}
      {name === 'join' && <Join ui={ui} />}
      {name === 'invite' && <Invite ui={ui} />}
      {name === 'profile' && <Profile ui={ui} />}
      {(name === 'login' || name === 'upgrade') && <Auth ui={ui} login={name === 'login'} />}
      {name === 'friends' && <Friends ui={ui} />}
      {name === 'friend' && <FriendInfo ui={ui} />}
      {name === 'activity' && <Activity ui={ui} />}
      {name === 'history' && game && <History ui={ui} game={game.id} />}
      {(name === 'options' || name === 'setup' || name === 'proposal') && <Options ui={ui} />}
      {name === 'goals' && r && (
        <>
          <Guide ui={ui} game={r.game} options={r.options} live={r.phase === 'playing'} />
          <button className="primary" onClick={close}>
            Back to {getGame(r.game)?.name}
          </button>
        </>
      )}
      {(name === 'party' || name === 'members') && <Members ui={ui} group={name === 'party'} />}
      {name === 'recent' &&
        (me.recent.some(getGame) ? (
          me.recent.filter(getGame).map((id) => (
            <button className="soft" key={id} onClick={() => open('game', id)}>
              {getGame(id)?.name}
              <ChevronRight />
            </button>
          ))
        ) : (
          <p>Your recent matches will appear here.</p>
        ))}
      {name === 'browse' &&
        (rooms.length ? (
          rooms.map((c) => (
            <PlayerLine key={c.id} p={c.host} sub={getGame(c.game)?.name + ' · ' + c.count + '/' + c.max}>
              <button
                className="soft compact"
                disabled={c.max <= c.count}
                onClick={() => send({ type: 'public', room: c.id })}
              >
                {c.max <= c.count ? 'Full' : 'Join'}
              </button>
            </PlayerLine>
          ))
        ) : (
          <>
            <p>No public rooms yet. Create a public room for others to join.</p>
            {games.map((g) => (
              <button className="soft" key={g.id} onClick={() => open('options', g.id)}>
                Create room for {g.name}
              </button>
            ))}
          </>
        ))}
      {(name === 'game' || name === 'help') && game && (
        <>
          {name === 'game' && (
            <img
              className="preview"
              src={'/' + game.id + '.jpg'}
              alt={'Playing ' + game.name}
              onError={(e) => {
                e.currentTarget.src = game.cover
              }}
            />
          )}
          <p>{game.en.description}</p>
          <small>
            {game.devices.includes('touch') ? 'Mouse or touchscreen' : 'Keyboard and mouse'} · {game.min}–
            {game.max} players · {game.en.duration}
          </small>
          {name === 'help' && r && (
            <Guide ui={ui} game={r.game} options={r.options} live={r.phase === 'playing'} />
          )}
          <p>{game.en.controls}</p>
          {name === 'game' && (
            <>
              {game.practice && (!party || party.members.length === 1) ? (
                <button className="primary" onClick={() => open('setup', game.id)}>
                  <Play fill="currentColor" />
                  Practice solo
                </button>
              ) : (
                <button className="primary" onClick={() => open('setup', game.id)}>
                  Set up game
                </button>
              )}
              <button className="soft" onClick={() => open('options', game.id)}>
                <Users />
                Create room with friends
              </button>
              {game.capabilities.includes('history') && (
                <button className="link" onClick={() => open('history', game.id)}>
                  <RotateCcw />
                  Saved versions
                </button>
              )}
            </>
          )}
        </>
      )}
      {name === 'switch' && (
        <>
          <p>A majority vote switches games. A tie keeps the current game.</p>
          {games
            .filter((g) => g.id !== r?.game)
            .map((g) => (
              <button
                key={g.id}
                className="soft"
                disabled={(party?.members.length ?? 0) > g.max}
                onClick={() => open('proposal', g.id)}
              >
                <Gamepad2 />
                {g.name}
              </button>
            ))}
        </>
      )}
      {name === 'menu' && r && (
        <>
          <p>
            {r.phase === 'playing'
              ? 'The game continues while this menu is open.'
              : 'Set up your party before starting.'}
          </p>
          {ui.local ? (
            <small>Running on this device. Return home to start an online room.</small>
          ) : ui.route?.detached ? (
            <HostConnection ui={ui} />
          ) : (
            <>
              <button className="soft" onClick={() => open('members')}>
                <Users />
                Players in room
              </button>
              <button className="soft" onClick={() => open('party')}>
                <Gamepad2 />
                Your party
              </button>
              <button className="soft" onClick={() => open('friends')}>
                <UserPlus />
                Friends
              </button>
            </>
          )}
          <button className="soft" onClick={() => open('settings')}>
            <Settings />
            Settings
          </button>
          <button className="link" onClick={() => open('exit')}>
            <DoorOpen />
            Leave
          </button>
        </>
      )}
      {name === 'exit' && r && (
        <>
          <p>
            {party ? 'You will return home and stay in the party.' : 'You will return home.'}{' '}
            {r.peerHost === me.id
              ? 'Leaving closes this room for everyone.'
              : r.phase === 'playing' && r.members.length > 1
                ? 'The others can keep playing if you leave.'
                : ''}
          </p>
          {ui.pending && (
            <>
              <p role="alert">{ui.pending}</p>
              <button className="primary" onClick={close}>
                Stay and wait
              </button>
            </>
          )}
          <button
            className={ui.pending ? 'soft' : 'primary'}
            onClick={() => {
              send({ type: 'leave' })
              close()
            }}
          >
            {ui.pending ? 'Leave anyway' : 'Leave for home'}
          </button>
          {r.phase === 'playing' &&
            !ui.local &&
            r.leader === me.id &&
            !getGame(r.game)?.capabilities.includes('casino') && (
              <button
                className="soft"
                onClick={() => {
                  send({ type: 'end' })
                  close()
                }}
              >
                End round for everyone
              </button>
            )}
          <button className="link" onClick={close}>
            Cancel
          </button>
        </>
      )}
      {name === 'quick' && (
        <div className="row wrapline">
          {quickMessages.map((m, index) => (
            <button
              className="soft"
              key={m}
              onClick={() => {
                send({ type: 'quick', index })
                close()
              }}
            >
              {m}
            </button>
          ))}
        </div>
      )}
      {ui.msg && (
        <div className="notice" role="status">
          {ui.msg}
        </div>
      )}
    </Modal>
  )
}
