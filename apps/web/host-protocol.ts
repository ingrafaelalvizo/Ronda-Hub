import type { Player, Score } from '../../packages/game-sdk'
import type { SoloStart } from './solo-protocol'

// These commands are private to the host page and its worker. The host page
// supplies the authenticated sender ID, separate from any in-game target.
// saves holds the progress that each player brought along, by player id.
export type Watching = Record<string, string> // spectator id to the player they follow
export type HostStart = Omit<SoloStart, 'progress'> & {
  players: Player[]
  saves?: Record<string, unknown>
  watching?: Watching
}
export type HostRequest =
  | HostStart
  | { type: 'players'; players: Player[]; saves?: Record<string, unknown>; watching?: Watching }
  | { type: 'action'; id: string; data: unknown }
  | { type: 'received'; id: string }
  | { type: 'refresh'; id: string }
  | { type: 'leave' }
export type HostReply =
  | { type: 'view'; id: string; json: string; eyes?: string }
  | { type: 'event'; id: string; data: unknown }
  | { type: 'save'; data: unknown }
  | { type: 'progress'; id: string; data: unknown }
  | { type: 'finish'; scores: Score[] }
  | { type: 'error' | 'closed' }
