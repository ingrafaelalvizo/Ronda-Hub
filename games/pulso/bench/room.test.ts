import { describe, expect, it } from 'vitest'
import type { GameContext, GameOptions, Player, Score } from '../../../packages/game-sdk'
import { manifest } from '../manifest'
import pulso from '../server'
import { make } from './engine'
import { projects } from './projects'
import { limit, maxParts, slots, type BenchAction, type BenchView } from './types'

const person = (id: string): Player => ({ id, name: 'Maker ' + id, handle: id, avatar: 0 })
function room(options: GameOptions = {}, saved?: unknown, ids = ['a', 'b']) {
  let now = 50_000
  const users = new Map(ids.map((id) => [id, person(id)]))
  const saves: unknown[] = [],
    finishes: Score[][] = [],
    events: { data: unknown; to?: string }[] = []
  const ctx: GameContext = {
    matchId: 'workbench',
    ownerId: 'a',
    options: {
      ...manifest.defaults,
      mode: 'workshop',
      project: 'free',
      seed: 'blank',
      timer: '0',
      world: 'real',
      ...options,
    },
    now: () => now,
    players: () => [...users.values()],
    emit: (data, to) => events.push({ data: structuredClone(data), to }),
    finish: (rows) => finishes.push(structuredClone(rows)),
    changed() {},
    load: () => structuredClone(saved),
    save: (value) => saves.push(structuredClone(value)),
    hasAudio: () => false,
    ownsAudio: () => false,
  }
  const api = pulso(ctx)
  for (const p of users.values()) api.join(p)
  const view = (id = 'a') => structuredClone(api.view(id)) as BenchView
  const act = (id: string, a: BenchAction & { epoch?: number }) => api.action(id, a)
  const place = (id: string, kind: string, x = 0, y = 0) => act(id, { type: 'place', kind, x, y })
  const wire = (id: string, from: number, to: number, input = 0, out = 0) =>
    act(id, { type: 'wire', wire: { from, to, input, out } })
  const join = (id: string) => {
    const p = person(id)
    users.set(id, p)
    api.join(p)
  }
  const leave = (id: string) => {
    users.delete(id)
    api.leave(id)
  }
  const tick = (frames = 1) => {
    for (let i = 0; i < frames; i++) {
      now += 1000 / 60
      api.tick!(1 / 60)
    }
  }
  const jump = (ms: number) => {
    now += ms
  }
  return { api, act, view, place, wire, events, saves, finishes, join, leave, tick, jump }
}

describe('field tests per maker', () => {
  it('keeps a snapshot while teammates edit and clears stale controls', () => {
    const t = room({ project: 'car', seed: 'demo' })
    const id = t.view().board.parts.find((p) => p.kind === 'car')!.id
    t.act('a', { type: 'drive', id })
    t.act('b', { type: 'drive', id })
    expect(t.view().field?.peers).toHaveLength(1)
    t.act('b', { type: 'garage' })
    t.act('b', { type: 'project', key: 'robot', seed: 'demo' })
    t.act('a', { type: 'pedals', mask: 1 })
    t.tick(30)
    expect(t.view().field?.state.speed).toBeGreaterThan(0)
    expect(t.view().field?.rig.kind).toBe('car')
    t.tick(5)
    expect(t.view().field?.state.mask).toBe(0)
    t.act('a', { type: 'freeze' })
    const paused = t.view().field?.state.t
    t.tick(100)
    expect(t.view().field?.state.t).toBe(paused)
    t.act('a', { type: 'retry' })
    t.tick(5)
    expect(t.view().field?.state.t).toBe(0)
    t.act('a', { type: 'garage' })
    expect(t.view().field).toBeUndefined()
    expect(t.view().project).toBe('robot')
  })
  it('hides private trials, rejects invalid inputs and returns everyone on timer expiry', () => {
    const t = room({ mode: 'showcase', project: 'drone', seed: 'demo', timer: '300' })
    const id = t.view().board.parts.find((p) => p.kind === 'drone')!.id
    t.act('a', { type: 'drive', id })
    expect(t.view('b').field).toBeUndefined()
    t.act('b', { type: 'drive', id })
    expect(t.view().field?.peers).toHaveLength(0)
    for (const mask of [-1, NaN, 1.2, 129]) t.act('a', { type: 'pedals', mask })
    t.tick(20)
    expect(t.view().field?.state.t).toBe(0)
    t.jump(300000)
    t.tick()
    expect(t.view().phase).toBe('exhibit')
    expect(t.view().field).toBeUndefined()
    expect(t.view('b').field).toBeUndefined()
  })
})
describe('one shared workshop', () => {
  it('accepts collaborative work, simulates one board and scores only successful builds', () => {
    const x = room()
    x.place('a', 'battery', -120)
    x.place('b', 'lamp', 120)
    x.wire('b', 1, 2)
    x.wire('b', 1, 2)
    x.wire('a', 1, 2, 1)
    expect(x.view().board.wires).toEqual([{ from: 1, to: 2, input: 0, out: 0 }])
    expect(x.view('b').board).toEqual(x.view().board)
    x.act('b', { type: 'step' })
    expect(x.view().readings[2].active).toBe(true)
    x.act('a', { type: 'flip', id: 1 })
    x.act('b', { type: 'run' })
    x.tick(4)
    expect(x.view('b').readings[2].active).toBe(false)
    x.act('b', { type: 'finish' })
    expect(x.finishes).toHaveLength(0)
    x.act('a', { type: 'finish' })
    x.act('a', { type: 'finish' })
    expect(x.finishes).toHaveLength(1)
    expect(x.finishes[0]).toMatchObject([
      { id: 'a', points: 1 },
      { id: 'b', points: 2 },
    ])
  })
  it('only relays valid co-op cursors and ignores offline or unknown editors', () => {
    const x = room()
    x.act('b', { type: 'cursor', x: 90, y: 120 })
    x.act('a', { type: 'cursor', x: limit + 1, y: 0 })
    x.act('c', { type: 'cursor', x: 90, y: 120 })
    x.leave('b')
    x.act('b', { type: 'cursor', x: 90, y: 120 })
    x.place('b', 'led')
    x.place('unknown', 'led')
    expect(x.events.map((e) => e.data)).toEqual([{ type: 'hand', id: 'b', x: 90, y: 120 }])
    expect(x.view().board.parts).toHaveLength(0)
    x.join('b')
    x.join('b')
    expect(x.view().makers.map((m) => m.id)).toEqual(['a', 'b'])
    x.place('b', 'led')
    expect(x.view('b').built).toBe(1)
  })
  it('protects other makers’ edits, groups slider changes and rejects stale drags', () => {
    const x = room()
    x.place('a', 'dial')
    x.act('b', { type: 'undo' })
    expect(x.view().board.parts).toHaveLength(1)
    expect(x.events.at(-1)?.to).toBe('b')
    for (const value of [17, 28, 65]) x.act('b', { type: 'value', id: 1, value })
    const epoch = x.view().epoch
    x.act('b', { type: 'undo' })
    expect(x.view().board.parts[0].value).toBe(50)
    expect(x.view().redo).toBe(true)
    x.act('b', { type: 'move', id: 1, epoch, x: 42, y: 42 })
    expect(x.view().board.parts[0].x).toBe(0)
    expect(x.events.at(-1)?.to).toBe('b')
    x.act('b', { type: 'redo' })
    expect(x.view().board.parts[0].value).toBe(65)
    x.act('a', { type: 'undo' })
    expect(x.view().board.parts[0].value).toBe(50)
    x.place('a', 'button')
    expect(x.view().redo).toBe(false)
  })
  it('allows a collaborator to swap a project and undo the replacement', () => {
    const x = room()
    x.place('a', 'battery')
    const old = x.view()
    x.act('b', { type: 'project', key: 'alarm', seed: 'demo' })
    expect(x.view().board).toEqual(projects.alarm.build())
    x.act('b', { type: 'undo' })
    expect(x.view().board).toEqual(old.board)
    x.act('b', {
      type: 'import',
      append: false,
      data: { name: 'Circuit', board: projects.chip.build(), project: 'chip' },
    })
    expect(x.view().project).toBe('chip')
    x.act('a', { type: 'undo' })
    expect(x.view().board).toEqual(old.board)
  })
  it('runs a guided alarm repair and releases the reset button after a short pulse', () => {
    const x = room({ project: 'alarm', seed: 'kit' })
    const example = projects.alarm.build()
    const present = x.view().board.wires.length
    expect(present).toBeLessThan(example.wires.length)
    for (const wire of example.wires.slice(present)) x.act('b', { type: 'wire', wire })
    const flip = (kind: string) =>
      x.act('a', { type: 'flip', id: example.parts.find((p) => p.kind === kind)!.id })
    const siren = example.parts.find((p) => p.kind === 'siren')!
    flip('switch')
    flip('sensor')
    x.act('b', { type: 'run' })
    x.tick(6)
    expect(x.view().readings[siren.id].active).toBe(true)
    flip('sensor')
    x.tick(6)
    expect(x.view('b').passed).toBe(true)
    flip('button')
    x.tick(30)
    expect(x.view().readings[siren.id].active).toBe(false)
    expect(x.view().board.parts.find((p) => p.kind === 'button')?.on).toBe(false)
    x.act('b', { type: 'reset' })
    expect(x.view()).toMatchObject({ running: false, elapsed: 0, readings: {} })
  })
})

describe('designs and host ownership', () => {
  it('preserves parcel progress and stores an independent copy for insert and restore', () => {
    const x = room({}, { version: 2, rush: { score: 950, shift: 2 }, free: { slots: [] } })
    x.place('a', 'battery', -120)
    x.place('b', 'lamp', 120)
    x.wire('b', 1, 2)
    x.act('b', { type: 'name', name: '   <Lamp>\n ' })
    const before = x.view().board
    x.act('b', { type: 'save', slot: 0 })
    x.act('a', { type: 'save', slot: slots })
    expect(x.saves).toHaveLength(0)
    x.act('a', { type: 'save', slot: 0 })
    expect(x.view().slots[0]).toBe('Lamp')
    expect(x.view('b').slots).toEqual([])
    expect(x.saves[0]).toMatchObject({ version: 2, rush: { score: 950, shift: 2 } })
    x.act('a', { type: 'move', id: 1, x: -700, y: 0 })
    x.act('b', { type: 'open', slot: 0 })
    expect(x.view().board.parts[0].x).toBe(-700)
    x.act('a', { type: 'insert', slot: 0 })
    const b = x.view().board
    expect(new Set(b.parts.map((p) => p.id)).size).toBe(4)
    expect(b.parts[2]).toMatchObject({ x: -120, y: 176, id: 3 })
    expect(b.wires[1]).toEqual({ from: 3, out: 0, to: 4, input: 0 })
    x.act('a', { type: 'step' })
    expect(x.view().readings[4].active).toBe(true)
    x.act('a', { type: 'open', slot: 0 })
    expect(x.view().board).toEqual(before)
    const fresh = room({}, x.saves[0])
    fresh.act('a', { type: 'open', slot: 0 })
    expect(fresh.view().board).toEqual(before)
  })
  it('transfers room controls on disconnect without exposing the original library', () => {
    const x = room()
    x.place('a', 'battery')
    x.act('a', { type: 'save', slot: 0 })
    x.leave('a')
    expect(x.view('b').owner).toBe('b')
    expect(x.view('b').slots).toEqual([])
    x.place('b', 'lamp')
    x.act('b', { type: 'save', slot: 0 })
    x.act('b', { type: 'open', slot: 0 })
    x.act('b', { type: 'insert', slot: 0 })
    expect(x.saves).toHaveLength(1)
    expect(x.view('b').board.parts).toHaveLength(2)
    x.join('a')
    expect(x.view().owner).toBe('a')
    x.act('a', { type: 'open', slot: 0 })
    expect(x.view().board.parts).toHaveLength(1)
  })
  it('keeps sci-fi components on the sci-fi bench across project switches, loads and imports', () => {
    const sci = room({ world: 'sci', project: 'flyer', seed: 'demo' })
    sci.act('a', { type: 'save', slot: 0 })
    const real = room({}, sci.saves[0])
    real.act('a', { type: 'project', key: 'core', seed: 'demo' })
    real.place('a', 'suit')
    real.act('b', {
      type: 'import',
      append: false,
      data: { project: 'core', name: 'Core', board: projects.core.build() },
    })
    real.act('a', { type: 'open', slot: 0 })
    real.act('a', { type: 'insert', slot: 0 })
    expect(real.view().board.parts).toHaveLength(0)
    real.act('a', { type: 'project', key: 'camera', seed: 'demo' })
    real.act('a', { type: 'save', slot: 1 })
    const back = room({ world: 'sci' }, real.saves[0])
    back.act('a', { type: 'open', slot: 0 })
    expect(back.view().board).toEqual(projects.flyer.build())
    back.act('a', { type: 'open', slot: 1 })
    expect(back.view().board).toEqual(projects.camera.build())
  })
  it('validates workshop world combinations, timers and room limits', () => {
    const options = {
      ...manifest.defaults,
      mode: 'workshop',
      world: 'sci',
      project: 'core',
      seed: 'kit',
      timer: '0',
    }
    expect(manifest.validate(options)).toBe(true)
    expect(manifest.validate({ ...options, world: 'real' })).toBe(false)
    expect(manifest.validate({ ...options, timer: '-1' })).toBe(false)
    expect(manifest.limits(options)).toEqual([1, 4])
    expect(manifest.limits({ ...options, mode: 'showcase' })).toEqual([2, 4])
  })
  it('preserves sparse imports, new parts and their wiring through a save and reload', () => {
    const x = room()
    const source = make('battery', 99_999_999, -150, 0)
    const lamp = make('lamp', 3, 150, 0)
    const board = { parts: [source, lamp], wires: [{ from: source.id, out: 0, to: lamp.id, input: 0 }] }
    x.act('a', { type: 'import', append: false, data: { name: 'Sparse design', board } })
    expect(x.view().board.parts).toHaveLength(2)
    x.place('a', 'voltmeter', 150, 160)
    const [battery, light, meter] = x.view().board.parts
    x.wire('a', battery.id, meter.id)
    x.act('a', { type: 'save', slot: 0 })
    const restored = room({}, x.saves[0])
    restored.act('a', { type: 'open', slot: 0 })
    expect(restored.view().board).toEqual(x.view().board)
    restored.act('a', { type: 'step' })
    expect(restored.view().readings[light.id].active).toBe(true)
    expect(restored.view().readings[meter.id].out[0]).toBe(12)
  })
  it('rejects malformed state atomically and clamps legitimate settings', () => {
    const x = room()
    x.place('a', 'dial')
    const original = x.view()
    const p = make('battery', 1, 0, 0),
      q = make('lamp', 2, 250, 0)
    const wire = { from: 1, out: 0, to: 2, input: 0 }
    for (const board of [
      null,
      { parts: [null], wires: [] },
      { parts: [p, p], wires: [] },
      { parts: [p], wires: [wire] },
      { parts: [p, q], wires: [wire, wire] },
      { parts: [p, q], wires: [{ ...wire, input: 1 }] },
      { parts: [{ ...p, x: Infinity }], wires: [] },
      { parts: [{ ...p, kind: 'unknown' }], wires: [] },
      { parts: Array.from({ length: maxParts + 1 }, (_, id) => ({ ...p, id })), wires: [] },
    ])
      x.act('b', { type: 'import', append: false, data: { board } })
    for (const action of [
      undefined,
      [],
      null,
      'move',
      { type: 'wire', wire: {} },
      { type: 'move', id: 1, x: NaN, y: 3 },
      { type: 'value', id: 1, value: Infinity },
    ]) {
      x.api.action('a', action)
    }
    expect(x.view().board).toEqual(original.board)
    expect(x.view().epoch).toBe(original.epoch)
    x.act('a', { type: 'value', id: 1, value: 9999 })
    expect(x.view().board.parts[0].value).toBe(100)
    x.act('b', { type: 'move', id: 1, x: 0, y: limit })
    x.act('b', { type: 'import', append: true, data: { board: { parts: [p], wires: [] } } })
    expect(x.view().board.parts).toHaveLength(1)
  })
})

describe('no deadline by default', () => {
  it('keeps both activities editable with no timer after an arbitrary idle period', () => {
    for (const mode of ['workshop', 'showcase']) {
      const x = room({ mode })
      x.jump(24 * 60 * 60 * 1000)
      x.tick()
      x.place('a', 'lamp')
      expect(x.view()).toMatchObject({ phase: 'build', until: 0, built: 1 })
    }
  })
  it('honors the timed boundary before accepting an edit, then lets the host resume co-op', () => {
    const x = room({ timer: '300' })
    expect(x.view().until).toBe(350000)
    x.jump(299999)
    x.place('b', 'lamp')
    x.jump(1)
    x.place('a', 'battery')
    expect(x.view()).toMatchObject({ phase: 'review', until: 0 })
    expect(x.view().board.parts).toHaveLength(1)
    x.act('b', { type: 'continue' })
    expect(x.view().phase).toBe('review')
    x.act('a', { type: 'continue' })
    expect(x.view()).toMatchObject({ phase: 'build', until: 0 })
    x.place('a', 'battery')
    expect(x.view('b').board.parts).toHaveLength(2)
  })
  it('auto-reveals both private builds on a timed tick', () => {
    const x = room({ mode: 'showcase', timer: '600' })
    x.place('a', 'lamp')
    x.place('b', 'switch')
    x.jump(600000)
    x.tick()
    expect(x.view()).toMatchObject({ phase: 'exhibit', until: 0, viewing: 'b' })
    expect(x.view('b')).toMatchObject({ phase: 'exhibit', until: 0, viewing: 'a' })
  })
})

describe('showcase', () => {
  it('starts the exhibit when the last ready maker reconnects', () => {
    const x = room({ mode: 'showcase', seed: 'demo', project: 'alarm' })
    x.act('a', { type: 'ready' })
    x.leave('a')
    x.act('b', { type: 'ready' })
    expect(x.view('b').phase).toBe('build')
    x.join('a')
    expect(x.view()).toMatchObject({ phase: 'exhibit', viewing: 'b' })
    expect(x.view('b')).toMatchObject({ phase: 'exhibit', viewing: 'a' })
  })
  it('isolates drafts, freezes ready designs and restores a returning player’s own station', () => {
    const x = room({ mode: 'showcase' })
    x.act('a', { type: 'ready' })
    expect(x.view().makers[0].ready).toBe(false)
    x.place('a', 'lamp')
    x.place('b', 'switch')
    x.act('a', { type: 'name', name: 'Beacon' })
    x.act('b', { type: 'name', name: 'Power button' })
    x.act('b', { type: 'look', player: 'a' })
    x.act('b', { type: 'reveal' })
    x.act('b', { type: 'cursor', x: 1, y: 3 })
    expect(x.events.filter((e) => !e.to)).toEqual([])
    expect(x.view().makers[1].title).toBe('Private bench')
    expect(x.view('b')).toMatchObject({ phase: 'build', viewing: 'b', name: 'Power button' })
    expect(x.view('b').board.parts[0].kind).toBe('switch')
    x.act('b', { type: 'ready' })
    x.place('b', 'sensor')
    x.act('b', { type: 'undo' })
    x.leave('b')
    x.act('a', { type: 'reveal' })
    expect(x.view().phase).toBe('build')
    x.join('b')
    expect(x.view('b').board.parts).toHaveLength(1)
    expect(x.view('b').makers[1].ready).toBe(true)
    x.act('b', { type: 'ready' })
    x.place('b', 'sensor')
    expect(x.view('b').board.parts).toHaveLength(2)
    expect(x.view().board.parts).toHaveLength(1)
  })
  it('reveals the other invention, preserves private ballots and awards a two-player tie', () => {
    const x = room({ mode: 'showcase' })
    x.place('a', 'lamp')
    x.place('b', 'switch')
    x.act('a', { type: 'ready' })
    x.act('b', { type: 'ready' })
    expect(x.view()).toMatchObject({ phase: 'exhibit', viewing: 'b' })
    expect(x.view().board.parts[0].kind).toBe('switch')
    expect(x.view('b').board.parts[0].kind).toBe('lamp')
    x.place('a', 'camera')
    x.act('a', { type: 'look', player: 'a' })
    expect(x.view().board.parts).toHaveLength(1)
    x.act('a', { type: 'finish' })
    x.act('a', { type: 'vote', player: 'missing' })
    expect(x.view().votesFor).toBeUndefined()
    x.act('a', { type: 'vote', player: 'a' })
    expect(x.view().votesFor).toBe('a')
    expect(x.view('b').votesFor).toBeUndefined()
    expect(x.view('b').makers.map((m) => m.total)).toEqual([0, 0])
    x.act('b', { type: 'results' })
    expect(x.view().phase).toBe('exhibit')
    x.act('b', { type: 'vote', player: 'b' })
    expect(x.view().phase).toBe('results')
    expect(x.view().makers.map((m) => m.total)).toEqual([1, 1])
    x.act('b', { type: 'vote', player: 'a' })
    x.act('b', { type: 'finish' })
    expect(x.finishes).toHaveLength(0)
    x.act('a', { type: 'finish' })
    expect(x.finishes[0]).toMatchObject([
      { id: 'a', points: 1 },
      { id: 'b', points: 1 },
    ])
  })
  it('allows a decisive two-player result and counts one ballot per player', () => {
    const x = room({ mode: 'showcase', seed: 'demo', project: 'alarm' })
    x.act('a', { type: 'reveal' })
    x.act('a', { type: 'results' })
    expect(x.view().phase).toBe('exhibit')
    x.act('a', { type: 'vote', player: 'a' })
    x.act('a', { type: 'vote', player: 'b' })
    x.act('b', { type: 'vote', player: 'b' })
    expect(x.view().makers.map((m) => m.total)).toEqual([0, 2])
    x.act('a', { type: 'finish' })
    expect(x.finishes[0]).toMatchObject([
      { id: 'a', points: 0 },
      { id: 'b', points: 2 },
    ])
  })
})
