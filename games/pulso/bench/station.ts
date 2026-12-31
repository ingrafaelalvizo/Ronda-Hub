import { catalog, connectable, Engine, make, type Readings, type World } from './engine'
import { allowed, coordinate, insert, setting, tidy, wireOf } from './design'
import type { BenchAction, Blueprint } from './types'
import { limit, maxParts, maxWires } from './types'
import { projects } from './projects'
import { pose, detached, cleanMount, supported } from './fittings'

type History = { by: string; plan: Blueprint; group?: string }
export class Station {
  engine = new Engine()
  undo: History[] = []
  redo: History[] = []
  epoch = 1
  elapsed = 0
  passed = false
  readings: Readings = {}
  next = 1
  running = false
  get hint() {
    if (!projects[this.plan.project] || this.passed) return
    const example = projects[this.plan.project].build()
    const b = this.plan.board
    if (!example.parts.every((p) => b.parts.some((q) => p.id === q.id && p.kind === q.kind))) return
    return example.wires.find((w) => !b.wires.some((q) => q.input === w.input && q.to === w.to))
  }
  buttons = new Map<number, number>()
  constructor(
    public plan: Blueprint,
    readonly world: World,
  ) {
    this.reset()
  }
  reset() {
    this.elapsed = 0
    this.engine = new Engine()
    this.readings = {}
    this.buttons.clear()
    this.next = Math.max(this.next, ...this.plan.board.parts.map((p) => p.id + 1))
    for (const p of this.plan.board.parts) if (p.kind === 'button') p.on = false
  }
  step() {
    for (const [id, release] of this.buttons) {
      if (this.elapsed < release) continue
      this.buttons.delete(id)
      const p = this.plan.board.parts.find((p) => p.id === id)
      if (p) p.on = false
    }
    this.elapsed += 1 / 30
    this.readings = this.engine.step(this.plan.board, 1 / 30)
    if (!this.passed) {
      const goal = projects[this.plan.project]
      if (goal?.done(this.plan.board, this.readings)) this.passed = true
    }
  }
  remember(by: string, group?: string) {
    const prev = this.undo.at(-1)
    if (!group || prev?.by !== by || prev.group !== group) {
      this.undo.push({ plan: structuredClone(this.plan), by, group })
      if (this.undo.length > 48) this.undo.shift()
    }
    this.redo.length = 0
  }
  travel(by: string, undo: boolean) {
    const top = (undo ? this.undo : this.redo).pop()
    if (!top) return
    ;(undo ? this.redo : this.undo).push({ plan: this.plan, by })
    this.plan = top.plan
    this.passed = false
    this.epoch++
    this.reset()
  }
  load(by: string, data: Blueprint, append = false) {
    const board = append ? insert(this.plan.board, data.board, this.next) : data.board
    if (!board) return 'No space. Try opening this design on an empty bench.'
    this.remember(by)
    this.plan = append ? { ...this.plan, board } : structuredClone(data)
    this.epoch++
    this.running = false
    this.passed = false
    this.reset()
  }
  edit(by: string, a: BenchAction): string | undefined {
    const board = this.plan.board
    const p = 'id' in a ? board.parts.find((p) => p.id === a.id) : undefined
    switch (a.type) {
      case 'name': {
        const name = tidy(a.name)
        if (!name || name === this.plan.name) return ''
        this.remember(by)
        this.plan.name = name
        break
      }
      case 'place':
      case 'copy': {
        if (board.parts.length >= maxParts) return 'Bench full. Save this assembly to use in another project.'
        if (a.type === 'place' && (!allowed(a.kind, this.world) || !coordinate(a.x) || !coordinate(a.y)))
          return 'Check the part and its position.'
        if (a.type === 'copy' && !p) return ''
        const part =
          a.type === 'place'
            ? make(a.kind, this.next++, a.x, a.y)
            : { ...p!, id: this.next++, x: Math.min(limit, p!.x + 208), y: p!.y }
        if (a.type === 'place' && a.mount !== undefined) {
          part.mount = cleanMount(a.mount)
          if (!part.mount || !supported([...board.parts, part])) return 'Choose a flat mounting surface.'
        }
        if (a.type === 'copy' && p!.mount) part.mount = detached(p!, board.parts, 2)
        this.remember(by)
        if (part.kind === 'button') part.on = false
        board.parts.push(part)
        break
      }
      case 'mount': {
        const mount = cleanMount(a.mount)
        if (!p || !mount || !supported(board.parts.map((n) => (n === p ? { ...n, mount } : n))))
          return 'Choose a flat mounting surface.'
        this.remember(by)
        p.mount = mount
        break
      }
      case 'move':
        if (!p || !coordinate(a.x) || !coordinate(a.y)) return ''
        this.remember(by)
        p.mount ??= pose(p)
        p.x = a.x
        p.y = a.y
        break
      case 'remove':
        if (!p) return ''
        this.remember(by)
        for (const child of board.parts)
          if (child.mount?.parent === p.id) child.mount = detached(child, board.parts)
        board.parts = board.parts.filter((q) => q !== p)
        board.wires = board.wires.filter((w) => w.from !== p.id && w.to !== p.id)
        delete this.readings[p.id]
        break
      case 'wire': {
        const w = wireOf(a.wire)
        if (!w) return 'Choose two ports.'
        const wires = board.wires.filter((q) => q.to !== w.to || q.input !== w.input)
        if (wires.length >= maxWires) return 'Cable limit reached.'
        const problem = connectable({ ...board, wires }, w)
        if (problem) return problem
        if (
          board.wires.some(
            (q) => q.to === w.to && q.input === w.input && q.from === w.from && q.out === w.out,
          )
        )
          return ''
        this.remember(by)
        board.wires = [...wires, w]
        break
      }
      case 'cut': {
        const i = board.wires.findIndex((w) => w.to === a.to && w.input === a.input)
        if (i < 0) return ''
        this.remember(by)
        board.wires.splice(i, 1)
        break
      }
      case 'value': {
        if (!p) return ''
        const v = setting(p, a.value)
        if (v === p.value) return ''
        this.remember(by, 'value' + p.id)
        p.value = v
        break
      }
      case 'flip':
        if (!p || !catalog[p.kind].toggle) return ''
        if (p.kind === 'button') {
          p.on = true
          this.buttons.set(p.id, this.elapsed + 0.24)
        } else {
          this.remember(by)
          p.on = !p.on
        }
        break
      default:
        return ''
    }
  }
}
