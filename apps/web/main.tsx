import { useState, useEffect, lazy, Suspense, Component, type ComponentType, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  Eye,
  ChevronRight,
  CircleHelp,
  Clock3,
  Crown,
  DoorOpen,
  Gamepad2,
  Heart,
  Laugh,
  Menu,
  MessageCircle,
  Music2,
  Play,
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
  Mountain,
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
import { GameActions, HostConnection, Panels, type Panel, type Tab, type UI } from './panels'
import { PartyView } from './party'
import { playsAlone } from './setup'
import { pendingCarry } from './account'
import { signInLink } from './signin'
import { GoalBar, Guide } from './goals/guide'
import '@fontsource-variable/outfit'
import '@fontsource-variable/space-grotesk'
import '@fontsource/press-start-2p/latin-400.css'
import '@fontsource/barlow-condensed/latin-900-italic.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import './catalog.css'
import './goals/guide.css'
import './signin.css'
import './party.css'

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
  { name: 'Openworld', ids: ['cavern', 'ocean', 'beyonders', 'galaxykeepers', 'vuelo'] },
  { name: 'Horror', ids: ['cavern', 'galaxykeepers', 'aleta'] },
  { name: 'Silly', ids: ['buddy', 'hospital', 'mechanic', 'mareas'] },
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
  cavern: Mountain,
  hospital: HeartPulse,
  buddy: Laugh,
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
    state: { me },
    send,
    open,
  } = ui
  const saved = me.favorites.includes(game.id)
  const Badge = glyphs[game.id] ?? Gamepad2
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
        {featured && <p>{game.en.description}</p>}
        <div className="meta">
          <span>
            <Users />
            {game.max === 1 ? '1 player' : game.min + '–' + game.max + ' players'}
          </span>
          <i />
          <span>
            <Clock3 />
            {game.en.duration}
          </span>
        </div>
        <div className="row posterButtons">
          <GameActions ui={ui} game={game} />
        </div>
      </div>
    </article>
  )
}
// Friends who can be joined right now.
function FriendsOnline({ ui }: { ui: UI }) {
  const {
    state: { friends, party },
    open,
    send,
  } = ui
  const online = friends
    .filter((f) => !['offline', 'away'].includes(f.presence))
    .sort((a, b) => Number(!!b.action) - Number(!!a.action))
  if (!online.length) return null
  const verbs = { join: 'Join', ask: 'Ask to join', wait: 'Watch', full: 'Full' }
  return (
    <section className="onlineStrip" aria-label="Friends online">
      {online.slice(0, 6).map((f) => (
        <div key={f.id}>
          <button className="row" aria-label={f.name} onClick={() => open('friend', f.id)}>
            <Avatar user={f} size={34} online />
            <span>
              {f.name}
              <small>{getGame(f.game || '')?.name || 'Online'}</small>
            </span>
          </button>
          {f.action && !party && (
            <button
              className="soft compact"
              disabled={f.action === 'full'}
              onClick={() => send({ type: 'access', id: f.id })}
            >
              {verbs[f.action]}
            </button>
          )}
        </div>
      ))}
    </section>
  )
}
function PartyBar({ ui }: { ui: UI }) {
  const {
    state: { party },
    go,
  } = ui
  if (!party) return null
  const game = getGame(party.live?.game ?? party.pick?.game ?? '')
  return (
    <button className="partyBar" onClick={() => go('party')}>
      <span className="stack">
        {party.members.slice(0, 5).map((p) => (
          <span key={p.id}>
            <Avatar user={p} size={34} />
          </span>
        ))}
      </span>
      <span>
        Your party
        <small>{game ? (party.live ? 'Playing ' : 'Up next: ') + game.name : 'No game picked yet'}</small>
      </span>
      <b>
        Open party <ChevronRight />
      </b>
    </button>
  )
}
function Home({ ui }: { ui: UI }) {
  const {
    state: { me, rooms, party },
    open,
    tab,
    go,
  } = ui
  const [query, search] = useState('')
  const [genre, filter] = useState('All')
  const [size, setSize] = useState('all')
  const reset = () => {
    search('')
    filter('All')
    setSize('all')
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
  const favorites = genre === 'Favorites'
  const ids = genres.find((g) => g.name === genre)?.ids ?? []
  const listed = games
    .filter((g) => (favorites ? me.favorites.includes(g.id) : !ids.length || ids.includes(g.id)))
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
        (size === 'solo' && playsAlone(g)) ||
        (size === 'fit' && g.max >= count) ||
        (size === 'six' && g.max >= 6),
    )
    .sort((a, b) => Number(a.max < count) - Number(b.max < count) || ids.indexOf(a.id) - ids.indexOf(b.id))
  const showcase = genre === 'All' && !query && size === 'all'
  const ordered = showcase ? featuredFirst(listed, day) : listed
  return (
    <div className="home">
      <header>
        <div className="wrap nav">
          <button onClick={() => go('games')} aria-label="Home">
            {mark}
          </button>
          <nav>
            <button aria-current={tab === 'games' ? 'page' : undefined} onClick={() => go('games')}>
              <Gamepad2 />
              Games
            </button>
            <button aria-current={tab === 'party' ? 'page' : undefined} onClick={() => go('party')}>
              <Users />
              Party
              {party && <b data-testid="party-size">{party.members.length}</b>}
            </button>
            <button onClick={() => open('friends')}>
              <Heart />
              Friends
            </button>
          </nav>
          <div className="actions row">
            <button className="soft code" onClick={() => open('join')}>
              <Ticket />
              Join with code
            </button>
            <Notifications ui={ui} />
            <Icon label="Settings" onClick={() => open('settings')}>
              <Settings />
            </Icon>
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
      {tab === 'party' ? (
        <main className="wrap">
          <PartyView ui={ui} />
        </main>
      ) : (
        <main className="wrap">
          {showcase && (
            <section className="games featured" aria-label="Featured today">
              <Poster game={ordered[0]} ui={ui} featured />
            </section>
          )}
          <FriendsOnline ui={ui} />
          <div className="peripherals">
            <Monitor />
            Use a keyboard and mouse to play.
          </div>
          <div className="browse">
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
            <div className="filters" aria-label="Filter games">
              {genres.map((g) => (
                <button key={g.name} aria-pressed={genre === g.name} onClick={() => filter(g.name)}>
                  {g.name}
                </button>
              ))}
              <button
                aria-label="Favorites"
                title="Favorites"
                aria-pressed={favorites}
                onClick={() => filter('Favorites')}
              >
                <Heart />
              </button>
            </div>
            <select aria-label="Players" value={size} onChange={(e) => setSize(e.target.value)}>
              <option value="all">Any group</option>
              <option value="solo">Playable alone</option>
              <option value="fit">Fits my party ({count})</option>
              <option value="six">6 or more</option>
            </select>
          </div>
          {listed.length ? (
            <section className="games shelf" aria-label="Games">
              {ordered.slice(showcase ? 1 : 0).map((game) => (
                <Poster key={game.id} game={game} ui={ui} />
              ))}
            </section>
          ) : (
            <div className="empty">
              {favorites && !me.favorites.some(getGame) ? (
                <>
                  <Heart size={40} />
                  <h2>Save your favorites</h2>
                  <p>Tap the heart on a game to save it here.</p>
                </>
              ) : (
                <>
                  <Search size={34} />
                  <h2>No matches</h2>
                </>
              )}
              <button className="primary" onClick={reset}>
                Show all games
              </button>
            </div>
          )}
          <footer className="spread">
            <button onClick={() => open('browse')}>
              <Earth />
              Open games{rooms.length > 0 ? ' (' + rooms.length + ')' : ''}
              <ChevronRight />
            </button>
            <button onClick={() => open('recent')}>
              <Clock3 />
              Recently played
              <ChevronRight />
            </button>
          </footer>
          <PartyBar ui={ui} />
        </main>
      )}
    </div>
  )
}
function Notifications({ ui: { open, state } }: { ui: UI }) {
  const total =
    state.invitations.length +
    state.incoming.length +
    (state.room?.requests.length ?? 0) +
    (state.party?.requests.length ?? 0)
  return (
    <Icon label="Notifications" onClick={() => open('activity')}>
      <Bell />
      {total > 0 && <b className="noticeCount">{total}</b>}
    </Icon>
  )
}
// Between rounds: who won, and one clear next step.
function Lounge({ ui, game }: { ui: UI; game: Manifest }) {
  const {
    state: { me, room: r, party },
    open,
    send,
  } = ui
  if (!r) return null
  const final = r.phase === 'finished',
    host = r.leader === me.id,
    owner = party?.leader === me.id,
    boss = r.members.find((m) => m.id === (party?.leader ?? r.leader))?.name ?? 'the owner'
  const [min] = game.limits(r.options)
  const blackjack = game.id === 'blackjack'
  const casino = game.capabilities.includes('casino')
  const awarded = game.id === 'distrito' || game.id === 'pacto' || game.id === 'hackathon'
  const ranked =
    game.capabilities.includes('competitive') && !(game.id === 'pulso' && r.options.mode === 'workshop')
  const top = Math.max(...(r.results || []).map((s) => s.points))
  function total(points: number) {
    if (game.id === 'hackathon') return points + (points === 1 ? ' file' : ' files')
    if (game.id === 'cavern') return points + ' m'
    if (casino) return '$' + points.toLocaleString('en-US')
    if (game.id === 'pacto' && r?.options.win === 'standing') {
      const count = Math.floor(points / 10000)
      return count + (count === 1 ? ' land' : ' lands')
    }
    return points.toLocaleString('en-US')
  }
  const tied = (r.results || []).filter((s) => s.points === top).length > 1
  return (
    <div className="lounge">
      <div className="lobbyArt">
        <img alt="" src={game.cover} />
        <div>
          <BrandTitle game={game} />
          <p>{game.en.description}</p>
        </div>
      </div>
      <div className="lobbyPanel">
        <h1>{final ? 'Round complete' : 'Ready to play'}</h1>
        {!!r.peerHost && <HostConnection ui={ui} />}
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
                  </div>
                </div>
              ))}
        </div>
        <Guide ui={ui} game={game.id} options={r.options} recap={final} />
        {host ? (
          <button
            className="primary big"
            disabled={r.members.length < min}
            onClick={() =>
              ui.local ? ui.replay?.() : send(owner && party.pick ? { type: 'launch' } : { type: 'start' })
            }
          >
            <Play fill="currentColor" />
            {r.members.length < min ? 'Needs ' + min + ' players' : final ? 'Play again' : 'Start game'}
          </button>
        ) : (
          <p role="status">Waiting for {boss} to pick what comes next.</p>
        )}
        {owner ? (
          <button className="soft big" onClick={() => send({ type: 'gather' })}>
            <Gamepad2 />
            Pick another game
          </button>
        ) : (
          <button className="link" onClick={() => send({ type: 'leave' })}>
            <ArrowLeft />
            {party ? 'Back to the party' : 'Back to games'}
          </button>
        )}
        {!party && !ui.local && game.max > 1 && (
          <button className="link" onClick={() => invite(ui)}>
            <UserPlus /> Invite friends
          </button>
        )}
      </div>
    </div>
  )
}
// Inviting from inside a game turns the group into a party, so that it stays together afterwards.
function invite(ui: UI) {
  const { room, party, me } = ui.state
  if (!party && room?.leader === me.id) ui.send({ type: 'party' })
  ui.open('invite')
}
// A spectator looks over somebody's shoulder until the next round.
function Spectating({ ui }: { ui: UI }) {
  const { room: r, me } = ui.state
  const playing = r!.members.filter((m) => !m.waiting)
  const at = playing.findIndex((m) => m.id === r!.watching[me.id])
  const step = (by: number) =>
    ui.send({ type: 'watch', id: playing[(at + by + playing.length) % playing.length].id })
  if (at < 0) return null
  const casino = getGame(r!.game)?.capabilities.includes('casino')
  return (
    <div className="spectating" role="status">
      {playing.length > 1 && (
        <Icon label="Previous player" onClick={() => step(-1)}>
          <ChevronLeft />
        </Icon>
      )}
      <Eye />
      <span>
        Watching <b>{playing[at].name}</b>
        <small>{casino ? 'You get a seat when this round ends' : 'You play from the next round'}</small>
      </span>
      {playing.length > 1 && (
        <Icon label="Next player" onClick={() => step(1)}>
          <ChevronRight />
        </Icon>
      )}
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
  const playing = r.phase === 'playing'
  // The client of a spectator shows the game as the followed player sees it, without controls.
  const eyes = waiting ? r.members.find((m) => m.id === r.watching[me.id]) : me
  const route = ui.route
  const chooseRoute = playing && !!r.peerHost && r.peerHost !== me.id && route?.choice === undefined && !panel
  const owner = party?.leader === me.id && !route?.detached
  return (
    <div className="active">
      <div className="gamebar spread">
        <div className="row">
          <Icon label="Game menu" onClick={() => open('menu')}>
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
          {!ui.local && game.max > 1 && !route?.detached && (
            <button className="barBtn" onClick={() => invite(ui)}>
              <UserPlus />
              Invite
            </button>
          )}
          {owner && (
            <button className="barBtn" onClick={() => open('change')}>
              <Gamepad2 />
              Change game
            </button>
          )}
        </div>
        {playing && waiting ? <Spectating ui={ui} /> : <GoalBar key={r.matchId ?? r.id} ui={ui} />}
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
      {playing ? (
        <GameBoundary key={r.matchId + (eyes?.id ?? '')} exit={() => send({ type: 'leave' })}>
          <Suspense fallback={<Loading message={'Loading ' + game.name + '…'} />}>
            {snapshot !== undefined && eyes ? (
              <Client
                state={snapshot}
                send={waiting ? ignore : action}
                me={eyes}
                spectating={waiting}
                players={r.members.filter((m) => !m.waiting)}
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
                paused={waiting || !!panel || !!status || chooseRoute}
                reducedMotion={reduced}
              />
            ) : (
              <Loading message="Syncing game…" />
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
const ignore = () => {}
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
  const party = hub.state?.party
  const [tab, go] = useState<Tab>('games')
  // Joining a party, or coming back from its game, leads to the party tab.
  useEffect(() => {
    if (party?.id) go('party')
  }, [party?.id, room?.id])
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
    tab,
    go,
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
