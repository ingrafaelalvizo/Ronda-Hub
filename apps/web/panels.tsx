import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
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
  Lightbulb,
  Ticket,
} from 'lucide-react'
import type { Friend } from '../../packages/contracts'
import type { Manifest, Player } from '../../packages/game-sdk'
import { quickMessages } from '../../packages/contracts'
import { getGame } from '../../packages/contracts/catalog'
import type { Hub } from './network'
import { remember, session, signOutEverywhere } from './account'
import { CarryPanel, SignIn, SyncLine } from './signin'
import { clearRecords, syncRecords } from './saves'
import { earned, Guide } from './goals/guide'
import { PlayPanel } from './setup'
import { Avatar, Icon, Faces, Modal, copy } from './ui'
import { qualities, readQuality, saveQuality, type Quality } from '../../games/common/quality'

const labels = {
  profile: 'My profile',
  account: 'Your account',
  carry: 'Your guest games',
  login: 'Sign in with a player ID',
  upgrade: 'Save my account',
  friends: 'Friends',
  activity: 'Notifications',
  invite: 'Invite',
  join: 'Join with code',
  settings: 'Settings',
  members: 'Players in this game',
  game: 'How to play',
  play: 'Play',
  change: 'Pick another game',
  goals: 'Goals and controls',
  exit: 'Leave game',
  menu: 'Game menu',
  quick: 'Quick chat',
  help: 'Help',
  browse: 'Open games',
  friend: 'Profile',
  recent: 'Recently played',
  history: 'Saved versions',
}
export type Panel = { name: keyof typeof labels; value?: string }
export type Tab = 'games' | 'party'
export type UI = Hub & {
  tab: Tab
  go: (tab: Tab) => void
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
export const inviteLink = (code: string) => location.origin + '/#/join/' + code + '/party'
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
  return f.action && !ui.state.room && !ui.state.party ? (
    <button
      className="soft compact"
      disabled={f.action === 'full'}
      onClick={() => {
        ui.send({ type: 'access', id: f.id })
        ui.close()
      }}
    >
      {{ join: 'Join', ask: 'Ask to join', wait: 'Watch', full: 'Full' }[f.action]}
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
    state: { incoming, room, party, invitations },
    send,
  } = ui
  const requests = [...(party?.requests ?? []), ...(room?.requests ?? [])]
  return (
    <>
      {!incoming.length && !requests.length && !invitations.length && <p>No pending notifications.</p>}
      {requests.map((p) => (
        <PlayerLine key={p.id} p={p} sub="Wants to join you">
          <button className="soft compact" onClick={() => send({ type: 'approve', id: p.id, allow: true })}>
            Allow
          </button>
          <Icon label="Deny access" onClick={() => send({ type: 'approve', id: p.id, allow: false })}>
            <X />
          </Icon>
        </PlayerLine>
      ))}
      <Requests ui={ui} />
      {invitations.map((i) => (
        <PlayerLine
          p={i.from}
          sub={i.game ? 'Invites you to ' + getGame(i.game)?.name : 'Invites you to their party'}
          key={i.code}
        >
          <button className="soft compact" onClick={() => ui.open('join', i.code)}>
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
function Requests({ ui }: { ui: UI }) {
  return ui.state.incoming.map((p) => (
    <PlayerLine p={p} key={p.id} sub="Friend request">
      <button
        className="soft compact"
        onClick={() => ui.send({ type: 'social', id: p.id, action: 'accept' })}
      >
        Accept
      </button>
      <Icon label="Decline" onClick={() => ui.send({ type: 'social', id: p.id, action: 'reject' })}>
        <X />
      </Icon>
    </PlayerLine>
  ))
}
function Friends({ ui }: { ui: UI }) {
  const { friends, incoming } = ui.state
  const [tab, choose] = useState<'all' | 'add'>(
    ui.panel?.value === 'add' || (!friends.length && !incoming.length) ? 'add' : 'all',
  )
  const id = useId(),
    bar = useRef<HTMLDivElement>(null)
  const swap = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const next = e.key === 'Home' ? 'all' : e.key === 'End' ? 'add' : tab === 'all' ? 'add' : 'all'
    choose(next)
    bar.current?.querySelector<HTMLButtonElement>(`[data-tab=${next}]`)?.focus()
  }
  return (
    <>
      <div className="tabs" role="tablist" aria-label="Friends" ref={bar} onKeyDown={swap}>
        {(['all', 'add'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={id + t}
            data-tab={t}
            aria-selected={tab === t}
            aria-controls={id + 'panel'}
            tabIndex={tab === t ? 0 : -1}
            onClick={() => choose(t)}
          >
            {t === 'all' ? `My friends (${friends.length})` : 'Add friends'}
          </button>
        ))}
      </div>
      <div className="friendTab" role="tabpanel" id={id + 'panel'} aria-labelledby={id + tab}>
        {tab === 'all' ? <FriendList ui={ui} add={() => choose('add')} /> : <AddFriends ui={ui} />}
      </div>
    </>
  )
}
// Everybody you know, the ones you can play with first.
function FriendList({ ui, add }: { ui: UI; add: () => void }) {
  const {
    state: { friends, party, room, incoming },
    send,
    open,
  } = ui
  const [find, search] = useState('')
  const want = find.trim().toLowerCase(),
    list = friends
      .filter((f) => (f.name + ' ' + f.handle).toLowerCase().includes(want))
      .sort((a, b) => a.name.localeCompare(b.name))
  const groups = [
    ['Playing now', list.filter((f) => f.presence !== 'offline' && f.game)],
    ['Online', list.filter((f) => f.presence !== 'offline' && !f.game)],
    ['Offline', list.filter((f) => f.presence === 'offline')],
  ] as const
  return (
    <>
      <Requests ui={ui} />
      {!friends.length && !incoming.length && (
        <>
          <p>You have no friends here yet.</p>
          <button className="primary" onClick={add}>
            <UserPlus />
            Add a friend
          </button>
        </>
      )}
      {friends.length > 7 && (
        <input
          aria-label="Search friends"
          placeholder="Search your friends"
          value={find}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {!!friends.length && !list.length && <p>Nobody matches “{find.trim()}”.</p>}
      {groups.map(
        ([name, people]) =>
          !!people.length && (
            <section className="friendGroup" key={name} aria-label={name}>
              <h3>
                {name} <small>{people.length}</small>
              </h3>
              {people.map((f) => (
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
                    {(party || room) &&
                      f.presence !== 'offline' &&
                      ![...(party?.members ?? []), ...(room?.members ?? [])].some((m) => m.id === f.id) && (
                        <button className="soft compact" onClick={() => send({ type: 'invite', target: party ? 'party' : 'room', id: f.id })}>
                          Invite
                        </button>
                      )}
                    <Icon label={'Profile of ' + f.name} onClick={() => open('friend', f.id)}>
                      <ChevronRight />
                    </Icon>
                  </div>
                </div>
              ))}
            </section>
          ),
      )}
    </>
  )
}
function AddFriends({ ui }: { ui: UI }) {
  const {
    state: { me, outgoing, blocked },
    send,
    notify,
  } = ui
  const [handle, change] = useState('')
  return (
    <>
      <p>Enter a friend’s ID, or send them yours. You can also add players from a room.</p>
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
      <button className="soft" onClick={() => copy(me.handle, notify)}>
        My ID · @{me.handle}
        <Copy />
      </button>
      <Requests ui={ui} />
      {outgoing.map((p) => (
        <PlayerLine key={p.id} p={p} sub="Request sent" />
      ))}
      {blocked.map((p) => (
        <PlayerLine key={p.id} p={p} sub="Blocked">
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
// Every invitation leads into the party. A player who is alone in a game gets a party first.
function Invite({ ui }: { ui: UI }) {
  const {
    state: { me, room, party, friends },
    open,
    send,
    notify,
  } = ui
  const c = party ?? (room && room.leader !== me.id ? room : undefined)
  const target = party ? 'party' : 'room'
  if (!c) return <p>Creating party…</p>
  const expired = c.expires < Date.now()
  const game = room && getGame(room.game)
  return (
    <>
      <p>
        {room?.phase === 'playing' && game
          ? game.lateJoin
            ? 'Friends join this game right away.'
            : 'Friends watch this round and play from the next one.'
          : 'Friends join your party and stay with you from game to game.'}
      </p>
      <div className="spread codeBlock">
        <div>
          <small>Party code</small>
          <b data-testid="invite-code">{c.code}</b>
        </div>
        <Icon label="Copy code" onClick={() => copy(c.code, notify)}>
          <Copy />
        </Icon>
      </div>
      <button className="primary" disabled={expired} onClick={() => copy(inviteLink(c.code), notify)}>
        <Link />
        Copy invite link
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
            New code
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
        <button className="link" onClick={() => open('friends', 'add')}>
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
        // A party that nobody joined yet must not stand in the way of a friend's.
        if (party?.members.length === 1) send({ type: 'leaveParty' })
        send({ type: 'join', code: code.trim().toUpperCase(), withParty: true })
      }}
    >
      <label>
        Invite code
        <input
          autoCapitalize="characters"
          required
          data-first={panel?.value ? undefined : ''}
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
      <small>You join their party and whatever it is playing.</small>
      <button className="primary" data-first={panel?.value ? '' : undefined}>
        <Ticket />
        Join
      </button>
    </form>
  )
}
function Profile({ ui }: { ui: UI }) {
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
      <SyncLine ui={ui} />
      {ui.state.googleSignIn && !me.registered && !room && (
        <div className="accountPair">
          <button className="soft" onClick={() => open('account', 'create')}>
            Create account
          </button>
          <button className="soft" onClick={() => open('account', 'signin')}>
            Sign in
          </button>
        </div>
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
      {!me.registered && ui.state.googleSignIn ? null : !me.registered && ui.state.temporary ? (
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
                if (me.cloud) await syncRecords(me.id)
                await signOutEverywhere(!!me.cloud)
                if (me.cloud) clearRecords()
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
          remember(undefined)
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
function Members({ ui }: { ui: UI }) {
  const {
    state: { me, room, party },
    open,
    send,
  } = ui
  if (!room) return null
  const target = party ? 'party' : 'room',
    leads = (party ?? room).leader === me.id && !ui.route?.detached
  return (
    <>
      <HostConnection ui={ui} />
      {room.members.map((p) => (
        <PlayerLine key={p.id} p={p} sub={p.waiting ? 'Watching' : undefined}>
          {p.id === room.leader && <Crown color="#f8c96e" />}
          {room.peerHost === me.id && p.id !== me.id && p.online && !p.waiting && (
            <small>{ui.route?.direct.includes(p.id) ? 'Direct' : 'Relay'}</small>
          )}
          {p.id !== me.id && (
            <>
              <Icon label="View profile" onClick={() => open('friend', p.id)}>
                <Users />
              </Icon>
              {leads && (
                <>
                  {!room.peerHost && (
                    <Icon label="Make owner" onClick={() => send({ type: 'transfer', id: p.id, target })}>
                      <Crown />
                    </Icon>
                  )}
                  <Icon
                    label="Kick"
                    onClick={() => {
                      const reason = prompt('Reason for removal')
                      if (!reason) return
                      if (party?.members.some((m) => m.id === p.id))
                        send({ type: 'kick', id: p.id, target: 'party', reason })
                      if (room.leader === me.id) send({ type: 'kick', id: p.id, target: 'room', reason })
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
    </>
  )
}
// One way out of a game for everybody: the owner brings the party along, others step out alone.
function Exit({ ui }: { ui: UI }) {
  const {
    state: { room: r, party, me },
    send,
    close,
  } = ui
  if (!r) return null
  const owner = party?.leader === me.id && !ui.route?.detached,
    playing = r.phase === 'playing'
  const casino = getGame(r.game)?.capabilities.includes('casino')
  const leave = () => {
    send({ type: 'leave' })
    close()
  }
  return (
    <>
      <p>
        {owner
          ? playing
            ? 'End the game and take everyone back to the party to pick another one, or step out alone.'
            : 'Take everyone back to the party to pick another game.'
          : party
            ? 'You go back to the party. You can return while the game is on.'
            : 'You go back to the home page.'}{' '}
        {r.peerHost === me.id && 'The game runs in your browser, so it ends for everyone.'}
      </p>
      {ui.pending && (
        <>
          <p role="alert">{ui.pending}</p>
          <button className="primary" onClick={close}>
            Stay and wait
          </button>
        </>
      )}
      {owner && (
        <button
          className={ui.pending ? 'soft' : 'primary'}
          onClick={() => {
            send({ type: 'gather' })
            close()
          }}
        >
          <Users />
          Back to the party with everyone
        </button>
      )}
      {(!owner || (r.peerHost !== me.id && r.members.length > 1)) && (
        <button className={ui.pending || owner ? 'soft' : 'primary'} onClick={leave}>
          {ui.pending ? 'Leave anyway' : owner ? 'Leave alone' : party ? 'Back to the party' : 'Leave game'}
        </button>
      )}
      {playing && !party && !ui.local && r.leader === me.id && r.members.length > 1 && !casino && (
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
// The two ways into a game. In a party the owner picks it and the others suggest it.
export function GameActions({ ui, game }: { ui: UI; game: Manifest }) {
  const {
    state: { party, me },
    send,
    open,
    close,
    go,
  } = ui
  const visit = () => {
    close()
    go('party')
  }
  if (party) {
    const owner = party.leader === me.id,
      tooMany = party.members.length > game.max
    return (
      <button
        className="primary"
        disabled={tooMany}
        onClick={() => {
          send({ type: owner ? 'pick' : 'suggest', game: game.id })
          visit()
        }}
      >
        {owner ? <Gamepad2 /> : <Lightbulb />}
        {tooMany ? 'Party too large' : owner ? 'Pick for the party' : 'Suggest to the party'}
      </button>
    )
  }
  return (
    <>
      <button className="primary" onClick={() => open('play', game.id)}>
        <Play fill="currentColor" />
        Play
      </button>
      {game.max > 1 && (
        <button
          className="glass"
          onClick={() => {
            send({ type: 'party', game: game.id })
            visit()
          }}
        >
          <Users />
          Create party
        </button>
      )}
    </>
  )
}
export function Panels({ ui }: { ui: UI }) {
  const {
    state: { room: r, party, me, rooms },
    open,
    close,
    send,
    go,
  } = ui
  const { name, value } = ui.panel!
  const game = getGame(value || '')
  const title = name === 'game' || name === 'play' ? game!.name : labels[name]
  return (
    <Modal title={title} close={close}>
      {name === 'settings' && <SettingsPanel ui={ui} />}
      {name === 'join' && <Join ui={ui} />}
      {name === 'invite' && <Invite ui={ui} />}
      {name === 'profile' && <Profile ui={ui} />}
      {name === 'account' && <SignIn ui={ui} start={value === 'signin' ? 'signin' : 'create'} />}
      {name === 'carry' && <CarryPanel ui={ui} />}
      {(name === 'login' || name === 'upgrade') && <Auth ui={ui} login={name === 'login'} />}
      {name === 'friends' && <Friends ui={ui} />}
      {name === 'friend' && <FriendInfo ui={ui} />}
      {name === 'activity' && <Activity ui={ui} />}
      {name === 'history' && game && <History ui={ui} game={game.id} />}
      {name === 'play' && <PlayPanel ui={ui} />}
      {name === 'goals' && r && (
        <>
          <Guide ui={ui} game={r.game} options={r.options} live={r.phase === 'playing'} />
          <button className="primary" onClick={close}>
            Back to {getGame(r.game)?.name}
          </button>
        </>
      )}
      {name === 'members' && <Members ui={ui} />}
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
            <PlayerLine
              key={c.id}
              p={c.host}
              sub={(getGame(c.game ?? '')?.name ?? 'Picking a game') + ' · ' + c.count + '/' + c.max}
            >
              <button
                className="soft compact"
                disabled={c.max <= c.count || !!party}
                onClick={() => send({ type: 'public', room: c.id })}
              >
                {c.max <= c.count ? 'Full' : 'Join'}
              </button>
            </PlayerLine>
          ))
        ) : (
          <>
            <p>Nobody has an open game right now. Create a party that anyone can join.</p>
            <button
              className="primary"
              disabled={!!party}
              onClick={() => {
                send({ type: 'party', privacy: 'public' })
                go('party')
                close()
              }}
            >
              <UserPlus />
              Create an open party
            </button>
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
              <GameActions ui={ui} game={game} />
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
      {name === 'menu' && r && (
        <>
          <p>
            {r.phase === 'playing' ? 'The game continues while this menu is open.' : 'The round is over.'}
          </p>
          {ui.local ? (
            <small>Running on this device.</small>
          ) : ui.route?.detached ? (
            <HostConnection ui={ui} />
          ) : (
            <>
              <button className="soft" onClick={() => open('members')}>
                <Users />
                Players in this game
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
      {(name === 'exit' || name === 'change') && <Exit ui={ui} />}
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
