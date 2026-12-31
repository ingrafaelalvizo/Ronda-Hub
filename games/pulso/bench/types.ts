import type { Board, Readings, Wire, World } from './engine'
import type { Mount } from './fittings'
import type { TestView } from './field/trial'

export type Blueprint = { name: string; board: Board; project: string }
export type Maker = {
  id: string
  name: string
  tint: number
  ready: boolean
  voted: boolean
  total: number
  title: string
  online: boolean
}
export type BenchView = Blueprint & {
  field?: TestView
  workshop: true
  phase: 'build' | 'review' | 'exhibit' | 'results'
  versus: boolean
  world: World
  owner: string
  viewing: string
  until: number
  makers: Maker[]
  epoch: number
  undo: boolean
  redo: boolean
  running: boolean
  elapsed: number
  readings: Readings
  hint?: Wire
  slots: (string | null)[]
  passed: boolean
  edits: number
  built: number
  votesFor?: string
}
export type BenchAction =
  | { type: 'drive'; id: number }
  | { type: 'pedals'; mask: number }
  | { type: 'garage' | 'retry' | 'freeze' }
  | { type: 'place'; kind: string; x: number; y: number; mount?: Mount }
  | { type: 'mount'; id: number; mount: Mount }
  | { type: 'move'; id: number; x: number; y: number }
  | { type: 'cursor'; x: number; y: number }
  | { type: 'wire'; wire: Wire }
  | { type: 'cut'; to: number; input: number }
  | { type: 'remove' | 'copy' | 'flip'; id: number }
  | { type: 'value'; id: number; value: number }
  | { type: 'save' | 'open' | 'insert'; slot: number }
  | { type: 'name'; name: string }
  | { type: 'import'; data: unknown; append: boolean }
  | { type: 'project'; key: string; seed: string }
  | { type: 'look' | 'vote'; player: string }
  | {
      type:
        'undo' | 'redo' | 'run' | 'reset' | 'step' | 'ready' | 'reveal' | 'results' | 'finish' | 'continue'
    }
export const colors = ['#f0b641', '#61e7cd', '#f28b83', '#bbabfd']
export const slots = 12
export const maxParts = 256,
  maxWires = 512
export const limit = 12000
