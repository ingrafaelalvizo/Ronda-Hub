import { useState, useEffect, lazy, Suspense, Component, type ComponentType, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bell,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  Compass,
  Crown,
  DoorOpen,
  Gamepad2,
  Heart,
  Menu,
  MessageCircle,
  Minus,
  Music2,
  Play,
  Plus,
  Settings2,
  Settings,
  Ticket,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Crosshair,
  ArrowLeft,
  Monitor,
  Earth,
  Lock,
  LoaderCircle,
  WifiOff,
  Trophy,
  Search,
  Brush,
  Rocket,
  CarFront,
  CircuitBoard,
  Plane,
  Waves,
  Flag,
  Dices,
  Spade,
  Club,
  Disc3,
  Pyramid,
  Mic,
  Layers,
  Code2,
  Castle,
  Orbit,
  Fish,
  HeartPulse,
  Wrench,
  X,
} from 'lucide-react'
import { games, getGame } from '../../packages/contracts/catalog'
import { dayNumber, featuredFirst } from '../../packages/contracts/rotation'
import type { GameProps, Manifest } from '../../packages/game-sdk'
import { useHub } from './network'
import { Avatar, Icon, Modal } from './ui'
import { HostConnection, Panels, Vote, type Panel, type UI } from './panels'
import { pendingCarry } from './account'
import { signInLink } from './signin'
import { GoalBar, Guide, roomLabels } from './goals/guide'
import '@fontsource-variable/outfit'
import '@fontsource-variable/space-grotesk'
import '@fontsource/press-start-2p/latin-400.css'
import '@fontsource/barlow-condensed/latin-900-italic.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import './catalog.css'
import './goals/guide.css'
import './signin.css'

const modules = import.meta.glob<{ default: ComponentType<GameProps> }>([
  '../../games/*/client.tsx',
  '!../../games/{jardin,compas,orbital}/client.tsx',
])
const clients = new Map(
  games.map((game) => [game.id, lazy(modules['../../games/' + game.id + '/client.tsx'])]),
)
class GameBoundary extends Component<{ children: ReactNode; exit: () => void }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() {
    return { error: true }
  }
  render() {
    return this.state.error ? (
      <div className="loading">
        <h2>Game could not load</h2>
        <p>Your party is still here.</p>
        <button className="primary" onClick={() => location.reload()}>
          Try again
        </button>
        <button className="soft" onClick={this.props.exit}>
          Back to home
        </button>
      </div>
    ) : (
      this.props.children
    )
  }
}
const tabs = [
  { name: 'Discover', icon: Compass },
  { name: 'Favorites', icon: Heart },
  { name: 'Friends', icon: Users },
] as const
const mark = (
  <span className="brand">
    <img src="/ronda.svg" alt="" />
    Ronda
  </span>
)
const prefs = () => {
  const volume = localStorage.getItem('ronda-volume')
  return {
    volume: volume === null ? 0.77 : Number(volume),
    reduced:
      localStorage.getItem('ronda-motion') === '1' ||
      (localStorage.getItem('ronda-motion') === null &&
        matchMedia('(prefers-reduced-motion:reduce)').matches),
  }
}
export function BrandTitle({ game }: { game: Manifest }) {
  return (
    <span className={'title ' + game.id}>
      {game.id === 'studio16' ? (
        <>
          Studio <b>16</b>
        </>
      ) : (
        game.name
      )}
    </span>
  )
}
const genres = [
  { name: 'All', ids: [] },
  { name: 'Openworld', ids: ['ocean', 'beyonders', 'galaxykeepers', 'vuelo'] },
  { name: 'Horror', ids: ['galaxykeepers', 'aleta'] },
  { name: 'Art', ids: ['studio16', 'tinta', 'cabina'] },
  { name: 'Gambling', ids: ['poker', 'roulette', 'plinko', 'blackjack'] },
  {
    name: 'Roleplay',
    ids: ['mechanic', 'hospital', 'vuelo', 'hackathon', 'ocean', 'galaxykeepers', 'beyonders'],
  },
  { name: 'War', ids: ['beyonders', 'distrito', 'fifth-line', 'cielo', 'pacto'] },
  { name: 'Engineering', ids: ['mechanic', 'pulso', 'paradox'] },
  { name: 'Sports', ids: ['costa', 'mareas'] },
  { name: 'Strategy', ids: ['hackathon', 'pacto', 'borough', 'spectrum', 'poker'] },
]
const glyphs: Record<string, typeof Gamepad2> = {
  studio16: Music2,
  'fifth-line': Crosshair,
  distrito: Crosshair,
  vuelo: Plane,
  cielo: Plane,
  costa: CarFront,
  mechanic: Wrench,
  ocean: Fish,
  hospital: HeartPulse,
  galaxykeepers: Rocket,
  beyonders: Orbit,
  pulso: CircuitBoard,
  tinta: Brush,
  aleta: Waves,
  mareas: Flag,
  borough: Dices,
  spectrum: Layers,
  blackjack: Spade,
  poker: Club,
  roulette: Disc3,
  plinko: Pyramid,
  cabina: Mic,
  hackathon: Code2,
  pacto: Castle,
  paradox: Orbit,
}
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
function Poster({ game, ui, featured = false }: { game: Manifest; ui: UI; featured?: boolean }) {
  const {
    state: { me, party },
    send,
    open,
  } = ui
  const saved = me.favorites.includes(game.id)
  const Badge = glyphs[game.id] ?? Gamepad2
  const propose = party && party.leader !== me.id
  const incompatible = (party?.members.length || 1) > game.max
  return (
    <article className="poster" data-game={game.id} aria-label={game.name}>
      <img
        src={game.cover}
        alt=""
        loading={featured ? 'eager' : 'lazy'}
        fetchPriority={featured ? 'high' : 'low'}
      />
      <button
        className="posterInfo"
        onClick={() => open('game', game.id)}
        aria-label={'Details for ' + game.name}
      />
      <div className="posterHead spread">
        <span className="badge">
          <Badge />
          {game.en.tag}
        </span>
        <Icon
          className={'save icon' + (saved ? ' liked' : '')}
          label={(saved ? 'Remove from favorites · ' : 'Add to favorites · ') + game.name}
          aria-pressed={saved}
          onClick={() => send({ type: 'favorite', game: game.id, value: !saved })}
        >
          <Heart fill={saved ? 'currentColor' : 'none'} />
        </Icon>
      </div>
      <div className="posterFoot">
        <BrandTitle game={game} />
        <div className="meta">
          <span>
            <Users />
            {game.min}–{game.max} players
          </span>
          <i />
          <span>
            <Clock3 />
            {game.en.duration}
          </span>
        </div>
        <div className="row posterButtons">
          <button
            className="primary"
            disabled={incompatible}
            onClick={() => open(propose ? 'proposal' : 'setup', game.id)}
          >
            <Play fill="currentColor" />
            {incompatible ? 'Party too large' : propose ? 'Suggest' : 'Play'}
          </button>
          <button className="glass" onClick={() => open('options', game.id)}>
            <Settings2 />
            Create room
          </button>
        </div>
      </div>
    </article>
  )
}
function Console({ ui }: { ui: UI }) {
  const {
    state: { me, party, friends },
    open,
    send,
  } = ui
  const [collapsed, toggle] = useState(false)
  const members = party?.members ?? [me]
  const online = friends.filter((f) => !['offline', 'away'].includes(f.presence))
  const target =
    !ui.state.room &&
    (online.find((f) => f.action === 'join') ?? online.find((f) => f.action === 'ask' || f.action === 'wait'))
  const visibleFriends = target ? [target, ...online.filter((f) => f !== target)] : online
  return (
    <section className={'console' + (collapsed ? ' mini' : '')} aria-label="Social">
      <div className="group">
        <div className="spread">
          <button className="sectionTitle" onClick={() => open('party')}>
            <Users />
            Your party <b>{members.length}</b>
          </button>
          <Icon label={collapsed ? 'Expand party' : 'Collapse party'} onClick={() => toggle(!collapsed)}>
            {collapsed ? <Plus /> : <Minus />}
          </Icon>
        </div>
        {!collapsed && (
          <div className="spread crew">
            <div className="row">
              <button
                className="stack"
                aria-label={party ? 'Party members' : 'My avatar'}
                onClick={() => open(party ? 'party' : 'profile')}
              >
                {members.slice(0, 5).map((p) => (
                  <span key={p.id}>
                    <Avatar user={p} size={46} />
                    {(party?.leader ?? me.id) === p.id && <Crown />}
                  </span>
                ))}
                {members.length > 5 && <b>+{members.length - 5}</b>}
              </button>
              {members.length === 1 ? (
                <button className="meName" onClick={() => open('profile')}>
                  {me.name} <small>(You)</small>
                </button>
              ) : (
                <button className="soft compact" onClick={() => open('party')}>
                  View party
                </button>
              )}
            </div>
            <button
              className="soft"
              onClick={() => {
                if (!party) send({ type: 'party' })
                open('invite', 'party')
              }}
            >
              <UserPlus />
              Invite
            </button>
          </div>
        )}
      </div>
      <div className="onlinePanel">
        <div className="spread">
          <button className="sectionTitle" onClick={() => open('friends')}>
            <i />
            Friends online <b>{online.length}</b>
          </button>
          <Icon label="Show friends" onClick={() => open('friends')}>
            <ChevronRight />
          </Icon>
        </div>
        {!collapsed && (
          <div className="spread crew">
            {online.length ? (
              <div className="row onlineList">
                {visibleFriends.slice(0, 3).map((f) => (
                  <button
                    className="row"
                    key={f.id}
                    title={f.name}
                    aria-label={f.name}
                    onClick={() => open('friend', f.id)}
                  >
                    <Avatar user={f} online />
                    <span>
                      {f.name}
                      <small>{getGame(f.game || '')?.name || 'Online'}</small>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <span className="quiet">No friends online</span>
            )}
            {target ? (
              <button
                className="soft"
                title={'Room of ' + target.name}
                onClick={() => send({ type: 'access', id: target.id })}
              >
                {target.action === 'join'
                  ? 'Join'
                  : target.action === 'ask'
                    ? 'Request access'
                    : 'Wait for round'}
              </button>
            ) : (
              <button className="soft" onClick={() => open('friends')}>
                <UserPlus />
                {online.length ? 'Add' : 'Add friends'}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
function Home({ ui }: { ui: UI }) {
  const {
    state: { me, rooms, party },
    open,
    send,
  } = ui
  const [tab, select] = useState(0)
  const [query, search] = useState('')
  const [genre, filter] = useState(0)
  const [size, setSize] = useState('all')
  const [duration, setDuration] = useState('all')
  const reset = () => {
    search('')
    filter(0)
    setSize('all')
    setDuration('all')
  }
  const choose = (n: number) => {
    reset()
    select(n)
  }
  const count = party?.members.length ?? 1
  const [day, setDay] = useState(() => dayNumber())
  useEffect(() => {
    const sync = () => setDay(dayNumber())
    const timer = setInterval(sync, 15000)
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])
  const listed = games
    .filter((g) => !tab || me.favorites.includes(g.id))
    .filter((g) => !genre || genres[genre].ids.includes(g.id))
    .filter((g) =>
      normalize(
        [
          g.name,
          g.es.tag,
          g.es.description,
          g.en.tag,
          g.en.description,
          ...genres.filter((x) => x.ids.includes(g.id)).map((x) => x.name),
        ].join(' '),
      ).includes(normalize(query.trim())),
    )
    .filter(
      (g) =>
        size === 'all' ||
        (size === 'solo' && (g.min === 1 || g.practice)) ||
        (size === 'fit' && g.max >= count && (g.min <= count || (count === 1 && g.practice))) ||
        (size === 'coop' && g.capabilities.includes('collaboration')) ||
        (size === 'vs' && g.capabilities.includes('competitive')) ||
        (size === 'six' && g.max >= 6),
    )
    .filter(
      (g) =>
        duration === 'all' ||
        (duration === 'free'
          ? g.en.duration === 'Free play'
          : duration === 'short'
            ? parseInt(g.en.duration) <= 3
            : parseInt(g.en.duration) > 3),
    )
    .sort((a, b) => {
      const fit = Number(a.max < count) - Number(b.max < count)
      const ids = genres[genre].ids
      return fit || ids.indexOf(a.id) - ids.indexOf(b.id)
    })
  const showcase = !tab && !query && !genre && size === 'all' && duration === 'all'
  const ordered = showcase ? featuredFirst(listed, day) : listed
  return (
    <div className="home">
      <header>
        <div className="wrap nav">
          <button onClick={() => choose(0)} aria-label="Home">
            {mark}
          </button>
          <nav>
            {tabs.map(({ name, icon: Glyph }, i) => (
              <button
                key={name}
                aria-current={tab === i ? 'page' : undefined}
                onClick={() => (i === 2 ? open('friends') : choose(i))}
              >
                <Glyph />
                {name}
              </button>
            ))}
          </nav>
          <div className="actions row">
            <Icon label="Settings" onClick={() => open('settings')}>
              <Settings />
            </Icon>
            <Notifications ui={ui} />
            {ui.state.googleSignIn && !me.registered && (
              <div className="accountButtons">
                <button className="soft" onClick={() => open('account', 'signin')}>
                  Sign in
                </button>
                <button className="primary" onClick={() => open('account', 'create')}>
                  Create account
                </button>
              </div>
            )}
            <button className="row identity" onClick={() => open('profile')}>
              <Avatar user={me} online />
              <span>{me.name}</span>
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="heading spread">
          <h1>
            {tab ? 'Favorites' : 'What should we play?'}
            {!tab && (
              <svg viewBox="0 0 36 36" className="rays" fill="none">
                <path
                  d="M5 14L9 3 M14 20L28 10 M19 29L31 28"
                  stroke="currentColor"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </h1>
          <div className="find">
            <Search />
            <input
              type="search"
              aria-label="Search games"
              placeholder="Search games"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {query && (
              <Icon label="Clear search" onClick={() => search('')}>
                <X />
              </Icon>
            )}
          </div>
          <button className="soft code" onClick={() => open('join')}>
            <Ticket />
            Join with code
          </button>
        </div>
        <div className="peripherals">
          <Monitor />
          Use a keyboard and mouse to play.
        </div>
        <div className="filters" aria-label="Filter games">
          {genres.map((g, i) => (
            <button key={g.name} aria-pressed={genre === i} onClick={() => filter(i)}>
              {g.name}
            </button>
          ))}
          <select aria-label="Players" value={size} onChange={(e) => setSize(e.target.value)}>
            <option value="all">Players</option>
            <option value="solo">Solo</option>
            <option value="fit">Fits my party ({count})</option>
            <option value="six">6 or more</option>
            <option value="coop">Cooperative</option>
            <option value="vs">Competitive</option>
          </select>
          <select aria-label="Duration" value={duration} onChange={(e) => setDuration(e.target.value)}>
            <option value="all">Duration</option>
            <option value="short">1–3 min</option>
            <option value="long">4+ min</option>
            <option value="free">Free play</option>
          </select>
        </div>
        {showcase && (
          <section className="games featured" aria-label="Featured today">
            {ordered.slice(0, 2).map((game) => (
              <Poster key={game.id} game={game} ui={ui} featured />
            ))}
          </section>
        )}
        <Console ui={ui} />
        {!!listed.length && (
          <section className="more">
            <h2>
              {showcase ? 'More games' : genre && !query ? genres[genre].name : 'Results'}{' '}
              <small>{showcase ? listed.length - 2 : listed.length}</small>
            </h2>
            <div className="games shelf">
              {ordered.slice(showcase ? 2 : 0).map((game) => (
                <Poster key={game.id} game={game} ui={ui} />
              ))}
            </div>
          </section>
        )}
        {!listed.length && (
          <div className="empty">
            {tab && !me.favorites.some(getGame) ? (
              <>
                <Heart size={40} />
                <h2>Save your favorites</h2>
                <p>Tap the heart on a game to save it here.</p>
                <button className="primary" onClick={() => choose(0)}>
                  Discover games
                </button>
              </>
            ) : (
              <>
                <Search size={34} />
                <h2>No matches</h2>
                <button className="primary" onClick={reset}>
                  Clear filters
                </button>
              </>
            )}
          </div>
        )}
        <footer className="spread">
          <button onClick={() => open('browse')}>
            <Earth />
            Public rooms{rooms.length > 0 ? ' (' + rooms.length + ')' : ''}
            <ChevronRight />
          </button>
          <button onClick={() => open('recent')}>
            <Clock3 />
            Recently played
            <ChevronRight />
          </button>
        </footer>
      </main>
    </div>
  )
}
function Notifications({ ui: { open, state } }: { ui: UI }) {
  const total = state.invitations.length + state.incoming.length + (state.room?.requests.length ?? 0)
  return (
    <Icon label="Notifications" onClick={() => open('activity')}>
      <Bell />
      {total > 0 && <b className="noticeCount">{total}</b>}
    </Icon>
  )
}
function Lounge({ ui, game }: { ui: UI; game: Manifest }) {
  const {
    state: { me, room: r, party },
    open,
    send,
  } = ui
  if (!r) return null
  const waiting = r.phase === 'playing',
    final = r.phase === 'finished',
    host = r.leader === me.id,
    ready = !!r.members.find((m) => m.id === me.id)?.ready
  const [min] = game.limits(r.options)
  const botKey =
    game.id === 'hackathon'
      ? 'chairs'
      : game.id === 'hospital'
        ? 'staff'
        : game.id === 'distrito' && r.options.mode !== 'practice'
          ? 'fill'
          : ''
  const botSetting = game.settings.find((s) => s.key === botKey)
  const blackjack = game.id === 'blackjack'
  const casino = game.capabilities.includes('casino')
  const awarded = game.id === 'distrito' || game.id === 'pacto' || game.id === 'hackathon'
  const ranked =
    game.capabilities.includes('competitive') && !(game.id === 'pulso' && r.options.mode === 'workshop')
  const top = Math.max(...(r.results || []).map((s) => s.points))
  function total(points: number) {
    if (game.id === 'hackathon') return points + (points === 1 ? ' file' : ' files')
    if (casino) return '$' + points.toLocaleString('en-US')
    if (game.id === 'pacto' && r?.options.win === 'standing') {
      const count = Math.floor(points / 10000)
      return count + (count === 1 ? ' land' : ' lands')
    }
    return points
  }
  const tied = (r.results || []).filter((s) => s.points === top).length > 1
  return (
    <div className="lounge">
      <div className="lobbyArt">
        <img alt="" src={game.cover} />
        <div>
          <BrandTitle game={game} />
          <p>{game.en.description}</p>
          <div className="meta">
            <span>
              <Monitor />
              Keyboard and mouse
            </span>
            <i />
            <span>
              <Clock3 />
              {game.en.duration}
            </span>
          </div>
        </div>
      </div>
      <div className="lobbyPanel">
        <div className="spread">
          <h1>{waiting ? 'Next round' : final ? 'Round complete' : 'Lobby'}</h1>
          {host && !waiting && !ui.local && (
            <Icon label="Room settings" onClick={() => open('options', r.game)}>
              <Settings2 />
            </Icon>
          )}
        </div>
        <div className="row">
          <Lock />
          {ui.local
            ? 'On this device'
            : { friends: 'Friends only', private: 'Invite only', public: 'Public' }[r.privacy]}{' '}
          <span className="quiet">·</span> {r.members.length} of {r.max} players
        </div>
        {!!r.peerHost && !waiting && !final && (host || ui.route?.choice === undefined) && (
          <HostConnection ui={ui} />
        )}
        {waiting && (
          <p role="status">
            You’re in the room. This round is already underway. Your seat is saved for the next round.
          </p>
        )}
        {botSetting && !waiting && !final && (
          <div className="spread lobbyBots">
            <label htmlFor="room-bots">{game.id === 'hospital' ? 'Nurse support' : 'Team setup'}</label>
            {host ? (
              <select
                id="room-bots"
                value={String(r.options[botKey])}
                onChange={(e) => {
                  const options = { ...r.options, [botKey]: e.target.value }
                  send({ type: 'options', options, max: Math.max(r.max, game.limits(options)[0]) })
                }}
              >
                {botSetting.choices.map((c) => (
                  <option value={String(c.value)} key={String(c.value)}>
                    {c.label}
                  </option>
                ))}
              </select>
            ) : (
              <strong>{botSetting.choices.find((c) => c.value === r.options[botKey])?.label}</strong>
            )}
          </div>
        )}
        {final &&
          ranked &&
          (awarded
            ? r.results?.some((s) => s.detail.startsWith('Draw'))
            : tied && (!casino || r.results?.some((s) => s.detail.endsWith('Top stack')))) &&
          !['teams', 'duel'].includes(String(r.options.mode)) && <span>Tie for first place</span>}
        <div className="list">
          {final
            ? r.results
                ?.slice()
                .sort((a, b) => b.points - a.points)
                .map((s, i) => (
                  <div key={s.id} className="spread line">
                    <div className="row">
                      {(awarded
                        ? s.detail.startsWith('Winner')
                        : casino
                          ? s.detail.endsWith('Top stack') ||
                            (blackjack &&
                              (r.options.mode === 'practice' ||
                                (r.options.mode === 'table' && r.results?.length === 1)) &&
                              s.points > 1000)
                          : i === 0 && !tied && ranked) && <Trophy color="#f4c361" />}
                      <div>
                        {r.members.find((m) => m.id === s.id)?.name || 'Player'}
                        <small>{s.detail}</small>
                      </div>
                    </div>
                    <b>{total(s.points)}</b>
                  </div>
                ))
            : r.members.map((m) => (
                <div className="spread line" key={m.id}>
                  <div className="row">
                    <Avatar user={m} online={m.online} />
                    {m.name}
                    {m.id === r.leader && <Crown color="#f4c361" />}
                    {r.peerHost === me.id && m.id !== me.id && m.online && !m.waiting && (
                      <small>{ui.route?.direct.includes(m.id) ? 'Direct' : 'Relay'}</small>
                    )}
                  </div>
                  <small>
                    {!m.online
                      ? 'Reconnecting'
                      : waiting
                        ? m.waiting
                          ? 'Next round'
                          : 'Playing'
                        : m.ready
                          ? 'Ready'
                          : 'In room'}
                  </small>
                </div>
              ))}
        </div>
        <Guide ui={ui} game={game.id} options={r.options} recap={final} />
        <div className="row wrapline">
          {roomLabels(game, r.options).map((label, i) => (
            <span className="tag" key={i}>
              {label}
            </span>
          ))}
        </div>
        {!final && r.max > r.members.length && (
          <button className="soft" onClick={() => open('invite', 'room')}>
            <UserPlus /> Invite friends
          </button>
        )}
        {waiting ? null : host ? (
          <button
            className="primary"
            disabled={r.members.length < min}
            onClick={() => (final ? open('setup', game.id) : send({ type: 'start' }))}
          >
            <Play fill="currentColor" />
            {r.members.length < min ? 'Requires ' + min + ' players' : final ? 'Rematch' : 'Start game'}
          </button>
        ) : final ? (
          <p>Waiting for the host to start a rematch.</p>
        ) : (
          <button className="primary" onClick={() => send({ type: 'ready', value: !ready })}>
            {ready ? 'Not ready' : 'Ready up'}
          </button>
        )}
        {game.practice && r.members.length === 1 && min > 1 && host && !final && (
          <button className="soft" onClick={() => open('setup', game.id)}>
            Practice solo
          </button>
        )}
        {party && (
          <button className="soft" onClick={() => open('switch')}>
            Pick another game
          </button>
        )}
        <button className="link" onClick={() => send({ type: 'leave' })}>
          <ArrowLeft />
          Back to home
        </button>
      </div>
    </div>
  )
}
function Active({ ui }: { ui: UI }) {
  const {
    state: { room: r, me, party },
    volume,
    setVolume,
    open,
    send,
    snapshot,
    action,
    now,
    ping,
    subscribe,
    notify,
    panel,
    reduced,
    status,
  } = ui
  if (!r) return null
  const game = getGame(r.game)!,
    Client = clients.get(game.id)!
  const waiting = r.members.some((m) => m.id === me.id && m.waiting)
  const full = r.phase === 'playing' && !waiting
  const route = ui.route
  const chooseRoute = full && !!r.peerHost && r.peerHost !== me.id && route?.choice === undefined && !panel
  return (
    <div className="active">
      <div className="gamebar spread">
        <div className="row">
          <Icon label="Room menu" onClick={() => open('menu')}>
            <Menu />
          </Icon>
          <strong>{game.name}</strong>
          {ui.local ? (
            <small className="row">
              <Monitor /> Solo · local
            </small>
          ) : (
            <button className="barBtn" onClick={() => open('members')}>
              <Users />
              {r.members.length}/{r.max}
            </button>
          )}
          {route && (
            <button
              className="barBtn peerRoute"
              title={route.route === 'host' ? 'Show player connections' : 'Show connection to the host'}
              onClick={() => open('members')}
              data-testid="peer-route"
              data-route={route.route}
            >
              <i className={route.route} />
              {route.detached
                ? 'Direct only'
                : route.route === 'host'
                  ? 'Hosting'
                  : route.route === 'direct'
                    ? 'Direct'
                    : route.route === 'connecting'
                      ? 'Connecting'
                      : 'Relay'}
              {route.ping !== undefined && !route.detached && ' · ' + route.ping + ' ms'}
            </button>
          )}
          {r.max > 1 && !route?.detached && (
            <button className="barBtn" onClick={() => open('invite', 'room')}>
              <UserPlus />
              Invite
            </button>
          )}
          {party && !route?.detached && (
            <button className="barBtn" onClick={() => open('switch')}>
              <Gamepad2 />
              Switch game
            </button>
          )}
        </div>
        {!waiting && <GoalBar key={r.matchId ?? r.id} ui={ui} />}
        <div className="row">
          {!route && ping > 130 && <small>{ping} ms</small>}
          {!ui.local && !route?.detached && (
            <>
              <Icon label="Quick chat" onClick={() => open('quick')}>
                <MessageCircle />
              </Icon>
              <Notifications ui={ui} />
            </>
          )}
          <Icon label={volume > 0 ? 'Mute' : 'Unmute'} onClick={() => setVolume(volume > 0 ? 0 : 0.77)}>
            {volume > 0 ? <Volume2 /> : <VolumeX />}
          </Icon>
          <Icon label="Settings" onClick={() => open('settings')}>
            <Settings />
          </Icon>
          <Icon label="Help" onClick={() => open('help', game.id)}>
            <CircleHelp />
          </Icon>
          <button className="barBtn" onClick={() => open('exit')}>
            <DoorOpen />
            Leave
          </button>
        </div>
      </div>
      {full ? (
        <GameBoundary key={r.matchId} exit={() => send({ type: 'leave' })}>
          <Suspense fallback={<Loading message={'Loading ' + game.name + '…'} />}>
            {snapshot !== undefined ? (
              <Client
                state={snapshot}
                send={action}
                me={me}
                players={r.members}
                friendIds={ui.state.friends.map((f) => f.id)}
                mutedIds={[...ui.state.muted, ...ui.state.blocked.map((p) => p.id)]}
                reportPending={ui.reportPending}
                reportPlayer={(id, reason) => send({ type: 'social', action: 'report', id, reason })}
                matchId={r.matchId!}
                now={now}
                ping={ping}
                leaderId={r.leader}
                options={r.options}
                leave={() => open('exit')}
                notify={notify}
                subscribe={subscribe}
                volume={volume}
                paused={!!panel || !!status || chooseRoute}
                reducedMotion={reduced}
              />
            ) : (
              <Loading message="Syncing room…" />
            )}
          </Suspense>
        </GameBoundary>
      ) : (
        <Lounge ui={ui} game={game} />
      )}
      {chooseRoute && (
        <Modal title="Connect to host" close={() => ui.chooseDirect?.(false)}>
          <HostConnection ui={ui} />
        </Modal>
      )}
    </div>
  )
}
function Loading({ message }: { message: string }) {
  return (
    <div className="loading">
      {mark}
      <p className="row">
        <LoaderCircle className="spin" />
        {message}
      </p>
    </div>
  )
}
// Keep party links sent before the English release valid.
function invitation() {
  return /^#\/(?:join|unirse)\/(.+)$/.exec(location.hash)?.[1]
}
function App() {
  const hub = useHub()
  const [panel, show] = useState<Panel | undefined>(() =>
    invitation()
      ? { name: 'join', value: invitation() }
      : location.hash === signInLink
        ? { name: 'account', value: 'signin' }
        : undefined,
  )
  const open: UI['open'] = (name, value) => show({ name, value })
  const close = () => {
    show(undefined)
    if (invitation() || location.hash === signInLink) history.replaceState(null, '', location.pathname)
  }
  const [{ volume, reduced }, settings] = useState(prefs)
  const setVolume = (v: number) => {
    localStorage.setItem('ronda-volume', String(v))
    settings({ volume: v, reduced })
  }
  const setReduced = (v: boolean) => {
    localStorage.setItem('ronda-motion', v ? '1' : '0')
    settings({ volume, reduced: v })
  }
  const room = hub.state?.room
  const account = hub.state?.me.cloud
  useEffect(() => {
    if (account && !room && pendingCarry()) open('carry')
  }, [account])
  const [pending, reportPending] = useState('')
  useEffect(() => reportPending(''), [room?.matchId])
  useEffect(() => {
    if (room) close()
  }, [room?.id, room?.phase])
  useEffect(() => {
    const follow = () => {
      if (invitation() && !hub.local) open('join', invitation())
    }
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [hub.local])
  useEffect(() => {
    document.documentElement.classList.toggle('reduced', reduced)
  }, [reduced])
  if (!hub.state)
    return (
      <div className="loading">
        {mark}
        <p>{hub.status}</p>
        {hub.status !== 'Connecting…' && (
          <button className="soft" onClick={hub.retry}>
            Reconnect
          </button>
        )}
      </div>
    )
  const ui: UI = {
    ...hub,
    state: hub.state,
    panel,
    open,
    close,
    volume,
    reduced,
    setVolume,
    setReduced,
    pending,
    reportPending,
  }
  return (
    <>
      {room ? <Active ui={ui} /> : <Home ui={ui} />}
      {panel && <Panels key={panel.name + panel.value} ui={ui} />}
      {hub.state.party?.vote && <Vote ui={ui} />}
      {hub.status && (
        <div className="reconnect row">
          <WifiOff />
          {hub.status}
          <button onClick={hub.retry}>Try again</button>
        </div>
      )}
      {!panel && hub.msg && (
        <div className="toast" role="status">
          {hub.msg}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
