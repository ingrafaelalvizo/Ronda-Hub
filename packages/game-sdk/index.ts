export type Player = { id: string; name: string; avatar: number; handle: string }
export type GameOptions = Record<string, string | number | boolean>
export type Score = { id: string; points: number; detail: string }
export type GameProps = {
  me: Player // for a spectator, the player they follow
  spectating?: boolean
  players: Player[]
  matchId: string
  leaderId: string
  options: GameOptions
  state: any // initial and later authoritative snapshots
  send: (action: unknown) => void
  subscribe: (listener: (event: any) => void) => () => void
  now: () => number // estimated server time, epoch ms
  ping: number
  volume: number // 0..1
  paused: boolean // hub overlay open, disable controls
  reducedMotion: boolean
  friendIds?: string[]
  mutedIds?: string[]
  reportPending?: (message: string) => void
  reportPlayer?: (id: string, reason: string) => void
  leave: () => void
  notify: (message: string) => void
}
export type GameContext = {
  matchId: string
  ownerId: string
  options: GameOptions
  players: () => Player[]
  canHear?: (listenerId: string, senderId: string) => boolean
  now: () => number
  emit: (event: unknown, to?: string) => void
  changed: () => void // schedule new per-player views
  finish: (scores: Score[]) => void
  load: () => any
  loadCreature?: (playerId: string) => unknown
  saveCreature?: (playerId: string, creature: unknown) => void
  workshopCar?: (playerId: string) => number[] | undefined
  ownsAudio: (playerId: string, audioId: string) => boolean
  hasAudio: (audioId: string) => boolean
  save: (project: unknown) => void
}
export type GameServer = {
  join: (player: Player) => void
  leave: (id: string) => void
  action: (id: string, data: unknown) => void
  view: (id: string) => unknown
  // What a spectator following this player may see. Without it they share the player's view.
  watch?: (id: string) => unknown
  // For tables that never end: true between rounds, when a spectator can take a seat.
  open?: () => boolean
  tick?: (dt: number) => void // seconds fixed 1/60
  busy?: () => boolean // block game switch when recording etc.
  canUpload?: (id: string) => boolean
  scores?: () => Score[]
  dispose: () => void
}
export type Setting = { key: string; label: string; choices: { value: string | number; label: string }[] }
export type Manifest = {
  id: string
  name: string
  version: string
  protocol: 1
  published: boolean
  integration: 'native' | 'sdk' | 'link'
  cover: string
  es: { tag: string; description: string; controls: string; duration: string }
  en: { tag: string; description: string; controls: string; duration: string }
  min: number
  max: number
  practice: boolean
  lateJoin: boolean
  spectator: boolean
  devices: string[]
  permissions: string[]
  capabilities: string[]
  settings: Setting[]
  defaults: GameOptions
  validate: (options: GameOptions) => boolean
  limits: (options: GameOptions) => [number, number]
}
