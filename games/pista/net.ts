// Messages shared by server and client.
import type { Car } from './car'
import type { Ring } from './party'
import type { Body } from './physics'
import type { Theme, TrackData } from './track'

export type Phase = 'shop' | 'build' | 'race' | 'photo' | 'podium' | 'final'
export type Where = 'garage' | 'drive' | 'edit' | 'race'
export type SeatView = {
  id: string
  name: string
  color: number
  bot: boolean
  here: boolean // connected
  car: Car
  ready: boolean
  vote: string
  where: Where
  track: string
  points: number
  picks: number // kits left to place
  n: number // index in car snapshots
}
export type Shelf = {
  id: string
  name: string
  theme: Theme
  length: number
  medals: number[]
  mine: { time: number; medal: number } | null
  top: { name: string; time: number }[]
  ok: boolean
  rev: number
}
export type Result = {
  id: string
  place: number
  time: number // 0 when not finished
  best: number
  points: number
  notes: string[]
  drift: number
  resets: number
}
export type View = {
  mode: 'grand' | 'party' | 'trial' | 'free'
  phase: Phase
  until: number // server time, 0 without a limit
  round: number
  rounds: number
  laps: number
  host: string
  stage: string // track of the race
  revs: Record<string, number>
  seats: SeatView[]
  shelf: Shelf[]
  results: Result[]
  gap: number // seconds between the first two cars
  award: string
  hand: number[]
  ring: Ring | null // party track
  slots: (Car | null)[]
  undo: number
  redo: number
  draft: { name: string; theme: Theme; pieces: number }
}
// Fixed order of a car in a snapshot. Numbers are rounded.
export const carKeys = [
  'n',
  'x',
  'y',
  'z',
  'qx',
  'qy',
  'qz',
  'qw',
  'steer',
  'rpm',
  'spin',
  'slip',
  'gear',
  'flags',
  'floor',
  'at',
  'lap',
  'prog',
  'drift',
  'c0',
  'c1',
  'c2',
  'c3',
  'hold',
] as const
export type CarSnap = Record<(typeof carKeys)[number], number>
export const flagBits = { brake: 1, burst: 2, out: 4, done: 8, gas: 16, safe: 32 }
export type Cursor = { id: string; x: number; z: number; y: number; k: number; d: number; m: number }
export type Event =
  | { type: 'cars'; t: number; list: number[][] }
  | { type: 'me'; ack: number; body: Body; track: string; rev: number; run: number }
  | { type: 'track'; id: string; rev: number; data: TrackData }
  | {
      type: 'ghosts'
      id: string
      list: { uid: string; name: string; time: number; car: Car; ghost: number[] }[]
    }
  | { type: 'lap'; id: string; time: number; best: boolean; medal: number; record: boolean }
  | { type: 'done'; id: string; place: number; time: number }
  | { type: 'bump'; a: string; b: string; v: number }
  | { type: 'near'; id: string }
  | { type: 'trap'; id: string; by: string }
  | { type: 'kit'; by: string; kit: number }
  | { type: 'horn'; id: string }
  | { type: 'cursor'; c: Cursor }
  | { type: 'warn'; text: string }
  | { type: 'info'; text: string }
export const medalNames = ['', 'Bronze', 'Silver', 'Gold', "Builder's"] as const
// 4 builder's, 3 gold, 2 silver, 1 bronze
export const medalOf = (time: number, medals: number[]): number =>
  !medals.length || !time
    ? 0
    : time <= medals[0]
      ? 4
      : time <= medals[1]
        ? 3
        : time <= medals[2]
          ? 2
          : time <= medals[3]
            ? 1
            : 0
export const lapText = (s: number) =>
  s > 0
    ? `${Math.floor(s / 60)}:${(Math.floor((s % 60) * 1000) / 1000).toFixed(3).padStart(6, '0')}`
    : '-:--.---'
