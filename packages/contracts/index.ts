import type { Player, GameOptions, Score } from '../game-sdk/index'
import type { SyncStatus } from './progress'

export type Privacy = 'public' | 'friends' | 'private'
export type Phase = 'lobby' | 'playing' | 'finished'
export type Presence = 'online' | 'away' | 'party' | 'lobby' | 'playing' | 'offline'
export interface Stats {
  played: number
  best: number
  last: number
  detail: string
  achievements: string[]
}
export interface User extends Player {
  registered: boolean
  cloud?: boolean
  favorites: string[]
  recent: string[]
  stats: Record<string, Stats>
}
export interface Friend extends Player {
  presence: Presence
  game?: string
  action?: 'join' | 'ask' | 'wait' | 'full'
}
export interface Member extends Player {
  online: boolean
  ready: boolean
  waiting: boolean
}
// What the party leader has on the table. browser: the leader's own tab runs the simulation.
export interface Choice {
  game: string
  options: GameOptions
  browser: boolean
}
export interface Party {
  id: string
  leader: string
  members: Member[]
  code: string // works for as long as the party exists, or until the owner asks for a new one
  privacy: Privacy
  pick?: Choice
  ideas: Record<string, string> // member id to the game they would like next
  requests: Player[]
  live?: { game: string; phase: Phase; count: number; spectate: boolean } // where the others are playing
  last?: { game: string; options: GameOptions; results: (Score & { name: string })[] }
}
export interface PublicRoom {
  id: string
  host: Player
  game?: string // a party may still be choosing
  phase: Phase
  count: number
  max: number
}
export interface Room {
  id: string
  leader: string
  peerHost?: string // present when this player's browser runs the simulation
  game: string
  privacy: Privacy
  phase: Phase
  options: GameOptions
  members: Member[]
  max: number
  code: string
  requests: Player[]
  watching: Record<string, string> // spectator id to the player they follow
  matchId?: string
  results?: Score[]
  startedAt?: number
}
export interface Invitation {
  from: Player
  code: string
  game?: string // undefined for a party invitation
}
export interface HubState {
  me: User
  googleSignIn?: boolean // accounts by email or Google are available here
  sync?: SyncStatus // only for those accounts
  temporary?: boolean
  browserGames?: boolean // supported games run in the host player's browser unless they choose otherwise
  friends: Friend[]
  incoming: Player[]
  outgoing: Player[]
  blocked: Player[]
  muted: string[]
  invitations: Invitation[]
  rooms: PublicRoom[]
  party?: Party
  room?: Room
}

export const quickMessages = [
  'Hello!',
  'Ready!',
  'Good game',
  'Another round',
  'One second',
  '👏',
  '🔥',
  '❤️',
] as const
export type HubAction =
  | { type: 'profile'; name: string; avatar: number }
  | { type: 'favorite'; game: string; value: boolean }
  | { type: 'away'; value: boolean }
  | { type: 'friend'; handle: string }
  | {
      type: 'social'
      action: 'accept' | 'reject' | 'remove' | 'block' | 'unblock' | 'mute' | 'unmute' | 'report'
      id: string
      reason?: string
    }
  | {
      type: 'create'
      game: string
      privacy?: Privacy
      options?: GameOptions
      direct?: boolean
      max?: number
      peerHosted?: boolean
    }
  | { type: 'options'; privacy?: Privacy; options?: GameOptions; max?: number }
  | { type: 'join'; code: string; withParty?: boolean } // party code joins group + current room, room code joins just room unless withParty
  | { type: 'public'; room: string }
  | { type: 'access'; id: string } // join by friend id, or request access
  | { type: 'approve'; id: string; allow: boolean }
  | { type: 'invite'; id: string; target: 'room' | 'party' }
  | { type: 'decline'; code: string }
  | { type: 'renew'; target: 'room' | 'party' } // invalidate previous code
  | { type: 'ready'; value: boolean }
  | { type: 'start' } // start from lobby or rematch from finished
  | { type: 'end' } // leader ends round
  | { type: 'leave' } // leave room only
  | { type: 'party'; game?: string; options?: GameOptions; privacy?: Privacy; peerHosted?: boolean }
  | { type: 'open'; privacy: Privacy } // who may walk into the party
  | { type: 'pick'; game: string; options?: GameOptions; peerHosted?: boolean } // leader puts a game on the table
  | { type: 'suggest'; game: string } // members, the same game again takes it back
  | { type: 'launch' } // leader starts the picked game with everybody
  | { type: 'gather' } // leader ends the game and brings everybody back to the party
  | { type: 'rejoin' } // enter the game the party is playing
  | { type: 'watch'; id: string } // spectators choose whose view they follow
  | { type: 'leaveParty' }
  | { type: 'transfer'; target: 'room' | 'party'; id: string }
  | { type: 'kick'; target: 'room' | 'party'; id: string; reason: string }
  | { type: 'quick'; index: number }

// JSON WebSocket /ws. game payload is private to the active module.
export type ClientMessage =
  | HubAction
  | { type: 'ping'; time: number }
  | { type: 'game'; matchId: string; data: unknown }
  | { type: 'peer'; roomId: string; to: string; data: string }
  | { type: 'peerFinish'; matchId: string; scores: Score[] }
  | { type: 'token'; idToken: string } // answers a token request, or renews it before it expires
  | { type: 'seen'; n: number } // the last numbered message that arrived, so the server never builds up a queue
  | { type: 'resume'; tickets: string[] } // first message of a new connection, always answered with `resumed`
export type ServerMessage =
  | { type: 'state'; state: HubState }
  | { type: 'peer'; roomId: string; from: string; data: string; n?: number }
  // `at` is the server's clock when it made the view. `eyes` is the player whose view a spectator gets. Without it the view is the receiver's own.
  | { type: 'view'; matchId: string; state: unknown; eyes?: string; at?: number; n?: number }
  | { type: 'pong'; time: number; now: number }
  | { type: 'game'; matchId: string; data: unknown; n?: number }
  | { type: 'error' | 'notice'; message: string }
  | { type: 'quick'; from: Player; index: number }
  // A signed copy of this player's party or room. Another server instance can rebuild it from there.
  | { type: 'keep'; id: string; ticket: string }
  | { type: 'hello'; server: string } // first message of every connection. Each server process has its own name.
  | { type: 'resumed' }
  // This connection is about to reach the host's time limit, so open the next one now. `seek`: somebody of the
  // party is missing here and may have ended up on another instance.
  | { type: 'renew'; seek?: boolean }
  | { type: 'token' } // the server needs a fresh Firebase ID token from this player

// Same-origin HTTP with cookie. GET /api/me, JSON POST /api/guest {name,avatar},
// /api/login {handle,password}, /api/register {password}, /api/logout {}.
// A newer socket supersedes the older one (close 4001). Expired session closes 4003.
// /api/firebase {idToken} opens an account session. offer: this guest has progress of their own on the server.
// fresh: the account had none. /api/carry {guest} answers the offer. /api/progress holds the saves.
export type SessionResponse = { me: User | null; error?: string; offer?: boolean; fresh?: boolean }
