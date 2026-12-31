// The track table in 3D: camera, ghost piece with auto-connect, tools, friends' cursors and the party build phase.
import * as T from 'three'
import { label } from '../common/fx'
import { clamp } from './car'
import { attach, clear, validPiece, type Joint } from './course'
import { connect } from './connect'
import { apply, op, type Op } from './draft'
import { wide, type Show } from './game'
import { palettes } from './look'
import { Kit as Shapes, pose, ring as hoop, turn } from './mesh'
import type { Cursor } from './net'
import { bases, kits, places, putKit, ringPieces, type Item, type Ring } from './party'
import { landmark } from './props'
import {
  cell,
  cellsOf,
  decorKinds,
  exitOf,
  grid,
  inside,
  kindAt,
  kinds,
  overlap,
  place,
  rise,
  size,
  spot,
  top,
  world,
  type Decor,
  type Piece,
  type TrackData,
} from './track'

export type Tool = 'piece' | 'decor' | 'erase' | 'drive'
const near = 2.3 // cells within which a piece snaps to an open end
export class Editor {
  tool: Tool = 'piece'
  kind = kindAt.short
  mirror = 0
  surface = 0
  level = 0
  turn = 0
  decor = 0
  kit = -1
  hint = ''
  good = false
  data?: TrackData
  tip?: Joint
  spots: { item: Item; x: number; y: number; z: number }[] = []
  at = -1
  private group = new T.Group()
  private ghost?: T.Group
  private ghostKey = ''
  private piece?: Piece
  private plan?: Decor
  private yes = new T.MeshStandardMaterial({
    color: 0x3fe0a8,
    transparent: true,
    opacity: 0.62,
    emissive: 0x1fae7c,
    emissiveIntensity: 0.5,
    roughness: 0.4,
  })
  private no = new T.MeshStandardMaterial({
    color: 0xff5a4a,
    transparent: true,
    opacity: 0.55,
    emissive: 0xc22a1c,
    emissiveIntensity: 0.5,
    roughness: 0.4,
  })
  private grid: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  private target = new T.Vector3()
  private yaw = 0.6
  private pitch = 0.86
  private far = 130
  private want = { x: 0, z: 0, yaw: 0.6, pitch: 0.86, far: 130 }
  private mouse = { x: 0, y: 0, on: false, moved: 0 }
  private drag?: { x: number; y: number; button: number; far: number }
  private due = 0
  private loaded = ''
  private fresh: T.Group[] = []
  private friends = new Map<
    string,
    { c: Cursor; group: T.Group; key: string; name: T.Sprite; seen: number }
  >()
  private sent = 0
  private sentKey = ''
  private marks: T.Sprite[] = []
  private ends = new T.Group()
  private red?: T.Group
  private redKey = ''
  private pads?: T.InstancedMesh
  private pops: { x: number; y: number; z: number; at: number }[] = []
  private known = new Set<string>()
  private mode: 'edit' | 'build' = 'edit'
  constructor(readonly show: Show) {
    const { w } = show
    this.group.visible = false
    w.scene.add(this.group)
    this.grid = new T.Mesh(
      new T.PlaneGeometry(size * cell, size * cell).rotateX(-Math.PI / 2),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { centre: { value: new T.Vector2() }, tone: { value: new T.Color(0xffffff) } },
        vertexShader:
          'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec2 p; uniform vec2 centre; uniform vec3 tone;
          void main(){ vec2 g = abs(fract(p / ${cell.toFixed(1)}) - .5), w = fwidth(p / ${cell.toFixed(1)}); vec2 l = smoothstep(vec2(.5) - w * 1.6, vec2(.5) - w * .3, g);
          float d = length(p - centre); float a = max(l.x, l.y) * smoothstep(190., 20., d) * .5; vec2 q = abs(floor(p / ${cell.toFixed(1)}) - floor(centre / ${cell.toFixed(1)}));
          a += (max(q.x, q.y) < .5 ? .16 : 0.); gl_FragColor = vec4(tone, a); }`,
      }),
    )
    this.grid.renderOrder = 20
    this.group.add(this.grid, this.ends)
  }
  get w() {
    return this.show.w
  }
  enter(mode: 'edit' | 'build') {
    this.mode = mode
    this.group.visible = true
    this.loaded = ''
    this.due = 0
    this.kit = -1
    this.tool = 'piece'
    this.known.clear()
    this.data = structuredClone(this.show.dataOf(mode === 'edit' ? 'draft' : 'party')?.data)
    if (this.data) this.frame()
    this.yaw = this.want.yaw
    this.pitch = this.want.pitch
    this.far = this.want.far * 1.5
  }
  leave() {
    this.group.visible = false
    this.clearFresh()
    this.friends.forEach((f) => this.forget(f))
    this.friends.clear()
    this.wipeGhost()
  }
  // Fit the whole track on screen.
  frame() {
    const cells = this.data?.pieces.flatMap(cellsOf) ?? []
    let x0 = 14,
      x1 = 22,
      z0 = 14,
      z1 = 22
    if (cells.length) {
      x0 = Math.min(...cells.map((c) => c.x))
      x1 = Math.max(...cells.map((c) => c.x))
      z0 = Math.min(...cells.map((c) => c.z))
      z1 = Math.max(...cells.map((c) => c.z))
    }
    this.want.x = (world(x0) + world(x1)) / 2
    this.want.z = (world(z0) + world(z1)) / 2
    this.want.far = clamp(Math.max((x1 - x0 + 4) * cell * 0.62, (z1 - z0 + 4) * cell * 0.9), 70, 420)
    this.target.set(this.want.x, 0, this.want.z)
  }
  // A new version arrived from the server.
  changed(id: string, data: TrackData) {
    if ((id === 'draft') !== (this.mode === 'edit')) return
    const first = !this.data
    this.data = structuredClone(data)
    if (first) this.frame()
    this.due = performance.now() + (this.mode === 'build' ? 0 : 280)
    this.sketch()
    this.recount()
  }
  // Loads the full course when changes have settled. Until then new pieces are drawn on their own.
  ready(load: () => boolean) {
    const key = this.mode
    if (this.loaded === key && (!this.due || performance.now() < this.due)) return true
    if (!load()) return this.loaded === key
    this.due = 0
    this.loaded = key
    this.clearFresh()
    this.settle()
    return true
  }
  private clearFresh() {
    for (const g of this.fresh) this.free(g)
    this.fresh = []
  }
  private free(g: T.Object3D) {
    g.removeFromParent()
    g.traverse((n) => n instanceof T.Mesh && n.geometry.dispose())
  }
  private sketch() {
    const { course } = this.show
    if (!this.data || !course) return
    this.clearFresh()
    const same = (a: Piece, b: Piece) =>
      a.k === b.k && a.x === b.x && a.z === b.z && a.y === b.y && a.d === b.d && a.m === b.m
    const { theme } = this.data
    for (const p of this.data.pieces)
      if (!course.data.pieces.some((q) => same(p, q)) && this.fresh.length < 40) {
        const placed = place(p)
        const g = this.show.land.road.loose(placed, theme, palettes[theme].track[0])
        this.group.add(g)
        this.fresh.push(g)
      }
  }
  // Markers for problems and open ends of the compiled course
  private settle() {
    const { course } = this.show
    if (!course) return
    this.marks.forEach((m) => {
      m.material.map?.dispose()
      m.material.dispose()
      m.removeFromParent()
    })
    this.marks = []
    this.free(this.ends)
    this.ends = new T.Group()
    this.group.add(this.ends)
    if (this.mode === 'build') {
      for (const p of course.pieces) {
        const key = [p.k, p.x, p.z, p.by].join()
        if (p.by && !this.known.has(key) && this.known.size) {
          const o = spot(p, p.length / 2, 0)
          this.pops.push({ x: o.x, y: o.y, z: o.z, at: performance.now() })
          this.w.fx.burst('confetti', o.x, o.y + 1, o.z, { n: 40, size: 0.7, speed: 18, life: 2 })
          this.w.fx.burst('shock', o.x, o.y + 0.6, o.z, { size: 5 })
        }
      }
      this.known = new Set([
        '-',
        ...course.pieces.filter((p) => p.by).map((p) => [p.k, p.x, p.z, p.by].join()),
      ])
      return
    }
    for (const i of course.issues)
      if (i.x !== undefined) {
        const m = label('!', { color: '#fff', plate: '#e23d2b', stroke: '', size: 9 })
        m.position.set(i.x, (i.y ?? 0) + 14, i.z!)
        m.userData.y = m.position.y
        this.marks.push(m)
        this.group.add(m)
      }
    if (course.open.length) {
      const k = new Shapes(this.show.land.finishes)
      for (const j of course.open.slice(0, 8)) {
        const x = world(j.x) - [0, -1, 0, 1][j.d] * cell * 0.5,
          z = world(j.z) - [-1, 0, 1, 0][j.d] * cell * 0.5
        k.glow.put(hoop(5.2, 0.28, 40, 6), 0x18c7a4, pose(x, j.y * rise + 0.7, z))
        k.glow.put(
          turn(
            [
              [0, 0],
              [1.5, 2.6],
              [0, 2.8],
            ],
            4,
          ),
          0x18c7a4,
          pose(x, j.y * rise + 3, z),
        )
      }
      k.build(this.ends, { cast: false })
    }
    const last =
      this.tip &&
      course.open.find(
        (j) => j.x === this.tip!.x && j.z === this.tip!.z && j.y === this.tip!.y && j.d === this.tip!.d,
      )
    this.tip = last ?? course.open[0]
    this.show.touch()
  }
  // Toolbar actions
  choose(k: number) {
    this.tool = 'piece'
    this.kind = k
    if (!kinds[k].arc && !kinds[k].side && !kinds[k].up && kinds[k].id !== 'loop') this.mirror = 0
    this.mouse.moved = 0
    this.show.touch()
  }
  pickDecor(n: number) {
    this.tool = 'decor'
    this.decor = n
    this.show.touch()
  }
  use(t: Tool) {
    this.tool = this.tool === t ? 'piece' : t
    this.show.touch()
  }
  flip() {
    this.mirror ^= 1
    this.show.touch()
  }
  rotate() {
    this.turn = (this.turn + 3) % 4
    // Away from an open end the piece turns on its own. At an end it swaps direction.
    if (this.tool === 'piece' && this.joined) this.flip()
    this.show.touch()
  }
  raise(n: number) {
    this.level = clamp(this.level + n, 0, top)
    this.show.touch()
  }
  paint(s = (this.surface + 1) % 3) {
    this.surface = s
    this.show.touch()
  }
  finish() {
    const { course } = this.show,
      from = course?.open[0],
      start = this.data?.pieces.find((p) => kinds[p.k].start)
    if (!this.data || !course || !start || !from) return
    if (course.closed)
      return this.show.say({ kind: 'feed', text: 'The loop is already closed.', tone: 'good' })
    const list = connect(this.data.pieces, from, { x: start.x, z: start.z, y: start.y, d: start.d })
    if (!list?.length)
      return this.show.say({ kind: 'feed', text: 'No free way back. Make some room first.', tone: 'bad' })
    this.commit(op({ add: list }))
    this.show.say({ kind: 'feed', text: 'Loop closed', tone: 'good' })
    this.w.audio.play('success')
  }
  back() {
    const { course } = this.show,
      start = course?.pieces.findIndex((p) => p.kind.start) ?? -1
    if (!course || !this.data || start < 0) return
    // The last piece of the route, or the newest one.
    const own = course.data.pieces,
      last = [...course.way]
        .reverse()
        .find((o) => !course.pieces[o.piece].kind.start && o.piece < own.length)?.piece,
      p = course.closed || last === undefined ? this.data.pieces.at(-1) : own[last]
    if (p && !kinds[p.k].start) {
      this.commit(op({ del: [p] }))
      this.w.audio.play('remove')
    }
  }
  private commit(o: Op) {
    if (!this.data) return false
    const done = apply(this.data, o)
    if (typeof done === 'string') {
      if (done) {
        this.show.say({ kind: 'feed', text: done, tone: 'bad' })
        this.w.audio.play('error')
      }
      return false
    }
    this.w.send({ type: 'edit', ...o })
    this.sketch()
    return true
  }
  refused() {
    const t = this.show.dataOf('draft')
    if (this.mode === 'edit' && t) this.data = structuredClone(t.data)
  }
  // The end of the road where the next piece goes: the last exit that is still open.
  private get joined() {
    return !!this.piece && !!this.anchor
  }
  private anchor?: Joint
  private openEnds() {
    const list = [...(this.show.course?.open ?? [])]
    if (this.tip && !list.some((j) => j.x === this.tip!.x && j.z === this.tip!.z && j.y === this.tip!.y))
      list.unshift(this.tip)
    return list
  }
  private click() {
    const { show, w } = this
    if (this.mode === 'build') {
      const s = this.spots[this.at]
      if (s) {
        w.send({ type: 'kit', kit: s.item.kit, part: s.item.part, at: s.item.at })
        w.audio.play('snap')
        this.kit = -1
        this.recount()
      }
      return
    }
    if (this.tool === 'piece' && this.piece) {
      if (!this.good) {
        show.say({ kind: 'feed', text: this.hint || 'That does not fit here.', tone: 'bad' })
        w.audio.play('error')
        return
      }
      const p = this.piece
      if (!this.commit(op({ add: [p] }))) return
      this.tip =
        this.anchor && p.x === this.anchor.x && p.z === this.anchor.z
          ? exitOf(p)
          : this.anchor
            ? this.tip
            : exitOf(p)
      w.audio.play('snap', { rate: 0.9 + Math.random() * 0.2 })
      const o = spot(place(p), place(p).length / 2, 0)
      w.fx.burst('dust', o.x, o.y + 0.4, o.z, { n: 14, size: 3, speed: 9, area: 7 })
      this.mouse.moved = 0
    } else if (this.tool === 'decor' && this.plan) {
      if (!this.good) return void w.audio.play('error')
      if (this.commit(op({ plant: [this.plan] }))) w.audio.play('place')
    } else if (this.tool === 'erase') {
      const p = this.under(),
        d = p ? undefined : this.decorUnder()
      if (p) {
        if (this.commit(op({ del: [p] }))) w.audio.play('remove')
      } else if (d && this.commit(op({ clear: [d] }))) w.audio.play('remove')
    } else if (this.tool === 'drive') {
      const p = this.under(),
        n = p
          ? (show
              .dataOf('draft')
              ?.data.pieces.findIndex((q) => q.x === p.x && q.z === p.z && q.y === p.y && q.k === p.k) ?? -1)
          : -1
      if (n >= 0) w.send({ type: 'go', to: 'drive', track: 'draft', piece: n })
    }
  }
  // Highest piece under the pointer
  private under(): Piece | undefined {
    if (!this.data) return
    for (let y = top + 2; y >= 0; y--) {
      const p = this.w.floorPoint(this.mouse.x, this.mouse.y, y * rise + 0.5)
      if (!p) continue
      const gx = grid(p.x),
        gz = grid(p.z)
      const hit = this.data.pieces.find((q) =>
        cellsOf(q).some((c) => c.x === gx && c.z === gz && c.lo - 0.4 <= y && c.hi + 0.4 >= y),
      )
      if (hit) return hit
    }
  }
  private decorUnder() {
    const p = this.w.floorPoint(this.mouse.x, this.mouse.y, 1)
    if (!p || !this.data) return
    const at = (d: Decor) => Math.hypot((d.x - size + 0.5) * 10 - p.x, (d.z - size + 0.5) * 10 - p.z)
    return [...this.data.decor].sort((a, b) => at(a) - at(b)).find((d) => at(d) < 14)
  }
  pointer(x: number, y: number, phase: 'down' | 'move' | 'up' | 'cancel', button: number) {
    const { mouse } = this
    if (phase === 'cancel') {
      this.drag = undefined
      mouse.on = false
      return
    }
    if (phase === 'move' && !this.drag) mouse.moved += Math.hypot(x - mouse.x, y - mouse.y)
    if (phase === 'move' && this.drag) {
      const dx = x - mouse.x,
        dy = y - mouse.y,
        d = this.drag
      d.far += Math.hypot(dx, dy)
      const free = this.mode === 'build' && d.button === 0
      if (d.far > 0.03 && (d.button === 2 || free)) {
        this.want.yaw -= dx * 2.4
        this.want.pitch = clamp(this.want.pitch - dy * 1.3, 0.24, 1.45)
      } else if (d.far > 0.03 && (d.button === 1 || d.button === 0))
        this.pan(-dx * this.far * 0.62, dy * this.far * 0.5)
    }
    mouse.x = x
    mouse.y = y
    mouse.on = true
    if (phase === 'down') this.drag = { x, y, button, far: 0 }
    if (phase === 'up') {
      const d = this.drag
      this.drag = undefined
      if (d && d.far < 0.03) {
        if (d.button === 0) this.click()
        else if (d.button === 2 && this.mode === 'edit') this.rotate()
      }
    }
  }
  look(dx: number, dy: number) {
    this.want.yaw -= dx * 0.004
    this.want.pitch = clamp(this.want.pitch + dy * 0.003, 0.24, 1.45)
  }
  wheel(d: number) {
    this.want.far = clamp(this.want.far * (d > 0 ? 1.14 : 0.88), 26, 460)
  }
  private pan(right: number, ahead: number) {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw),
      most = (size * cell) / 2
    this.want.x = clamp(this.want.x + right * c - ahead * s, -most, most)
    this.want.z = clamp(this.want.z - right * s - ahead * c, -most, most)
  }
  key(k: string) {
    const { w } = this
    if (this.mode === 'build') {
      const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(k),
        hand = this.show.view.hand
      if (n >= 0 && hand[n] !== undefined) this.take(hand[n])
      else if ((k === 'Space' || k === 'Enter') && this.at >= 0) this.click()
      else if (k === 'KeyR' && this.spots.length) this.at = (this.at + 1) % this.spots.length
      return
    }
    if (k === 'KeyR') this.rotate()
    else if (k === 'KeyF') this.flip()
    else if (k === 'KeyE' || k === 'PageUp') this.raise(1)
    else if (k === 'KeyQ' || k === 'PageDown') this.raise(-1)
    else if (k === 'KeyG') this.paint()
    else if (k === 'KeyX') this.use('erase')
    else if (k === 'KeyT') this.use('drive')
    else if (k === 'KeyZ') w.send({ type: 'undo' })
    else if (k === 'KeyY') w.send({ type: 'redo' })
    else if (k === 'Backspace' || k === 'Delete') this.back()
    else if (k === 'Space' || k === 'Enter') {
      this.mouse.moved = 0
      this.preview()
      this.click()
    } else return
    w.audio.play('tick')
  }
  // Party kits
  take(kit: number) {
    this.kit = this.kit === kit ? -1 : kit
    this.w.audio.play('pick')
    this.recount()
    this.show.touch()
  }
  get ring(): Ring | undefined {
    return this.show.view.ring ?? undefined
  }
  private recount() {
    const { ring } = this
    this.at = -1
    this.spots = []
    if (this.pads) {
      this.pads.removeFromParent()
      this.pads.geometry.dispose()
      this.pads.dispose()
      this.pads = undefined
    }
    if (this.mode !== 'build' || this.kit < 0 || !ring) return
    for (const p of places(ring, this.kit)) {
      const item = { kit: this.kit, ...p, by: '?' },
        list = this.shape(item)
      if (!list.length) continue
      const mid = place(list[Math.floor(list.length / 2)]),
        o = spot(mid, list.length % 2 ? mid.length / 2 : 0, 0)
      this.spots.push({ item, x: o.x, y: o.y, z: o.z })
    }
    this.pads = new T.InstancedMesh(
      new T.CylinderGeometry(2.2, 2.2, 0.35, 24),
      new T.MeshBasicMaterial({ color: new T.Color(0.3, 2.2, 1.7) }),
      Math.max(1, this.spots.length),
    )
    this.pads.count = this.spots.length
    this.pads.frustumCulled = false
    this.group.add(this.pads)
  }
  private shape(item: Item) {
    const next = this.ring && putKit(this.ring, item)
    return next ? ringPieces(next).filter((p) => p.by === '?') : []
  }
  placed(by: string, kit: number) {
    const s = this.show.view.seats.find((q) => q.id === by)
    if (!s) return
    this.show.say({
      kind: 'feed',
      text: `${s.name} placed ${kits[kit].name.toLowerCase()}`,
      tone: by === this.show.id ? 'good' : 'info',
    })
    this.w.audio.play(by === this.show.id ? 'success' : 'place')
  }
  cursor(c: Cursor) {
    const s = this.show.view.seats.find((q) => q.id === c.id)
    if (!s || this.show.scene !== 'edit') return
    let f = this.friends.get(c.id)
    if (!f) {
      const name = label(s.name, {
        color: '#fff',
        plate: '#' + s.color.toString(16).padStart(6, '0'),
        stroke: '',
        size: 5,
      })
      this.group.add(name)
      f = { c, group: new T.Group(), key: '', name, seen: 0 }
      this.friends.set(c.id, f)
    }
    f.c = c
    f.seen = performance.now()
    const key = [c.k, c.d, c.m].join()
    if (f.key !== key) {
      f.key = key
      this.free(f.group)
      const p =
        c.k >= 0 && kinds[c.k] && !kinds[c.k].start
          ? place({ k: c.k, x: 0, z: 0, y: 0, d: clamp(c.d, 0, 3), m: c.m ? 1 : 0, s: 0 })
          : undefined
      f.group = p
        ? this.show.land.road.loose(
            p,
            'meadow',
            s.color,
            new T.MeshStandardMaterial({
              color: s.color,
              transparent: true,
              opacity: 0.4,
              emissive: s.color,
              emissiveIntensity: 0.3,
            }),
          )
        : new T.Group()
      this.group.add(f.group)
    }
  }
  private forget(f: { group: T.Group; name: T.Sprite }) {
    this.free(f.group)
    f.name.removeFromParent()
    f.name.material.map?.dispose()
    f.name.material.dispose()
  }
  private wipeGhost() {
    if (this.ghost) this.free(this.ghost)
    if (this.red) this.free(this.red)
    this.ghost = this.red = undefined
    this.ghostKey = this.redKey = ''
  }
  // Works out what a click would do right now.
  private preview() {
    this.piece = this.plan = this.anchor = undefined
    this.hint = ''
    this.good = false
    if (!this.data) return
    if (this.tool === 'piece') {
      const k = this.kind,
        spotAt = this.mouse.on ? this.w.floorPoint(this.mouse.x, this.mouse.y, this.level * rise) : undefined,
        ends = kinds[k].start ? [] : this.openEnds()
      let joint: Joint | undefined,
        best = near * cell
      // Stick to the end of the road until the pointer goes somewhere else on purpose.
      if (this.tip && ends.length && (this.mouse.moved < 0.12 || !spotAt)) joint = this.tip
      else if (spotAt)
        for (const j of ends) {
          const p = this.w.floorPoint(this.mouse.x, this.mouse.y, j.y * rise) ?? spotAt,
            d = Math.hypot(world(j.x) - p.x, world(j.z) - p.z)
          if (d < best) {
            best = d
            joint = j
          }
        }
      let p: Piece
      if (joint) {
        this.anchor = joint
        p = attach(k, this.mirror, this.surface, joint)
      } else if (spotAt)
        p = {
          k,
          x: grid(spotAt.x),
          z: grid(spotAt.z),
          y: this.level,
          d: this.turn,
          m: this.mirror,
          s: this.surface,
        }
      else return
      if (kinds[k].up && !kinds[k].arc && this.mirror && !joint) p.y = Math.max(p.y, kinds[k].up!)
      this.piece = p
      if (kinds[k].start && this.data.pieces.some((q) => kinds[q.k].start))
        this.hint = 'A track needs exactly one start line.'
      else if (!inside(p))
        this.hint =
          exitOf(p).y < 0
            ? 'The road is already on the ground. Press F to climb.'
            : exitOf(p).y > top
              ? 'That is as high as it gets.'
              : 'The edge of the map is too close.'
      else if (!validPiece(p as unknown as Record<string, unknown>)) this.hint = 'That does not fit here.'
      else if (this.data.pieces.some((q) => overlap(q, p))) this.hint = 'Something is in the way.'
      else this.good = true
    } else if (this.tool === 'decor') {
      const p = this.mouse.on ? this.w.floorPoint(this.mouse.x, this.mouse.y, 0) : undefined
      if (!p || !this.show.course) return
      const x = clamp(Math.floor(p.x / 10 + size), 2, size * 2 - 3),
        z = clamp(Math.floor(p.z / 10 + size), 2, size * 2 - 3)
      this.plan = { k: this.decor, x, z, r: this.turn }
      const room = { stand: 7.5, arch: 0, flags: 6 }[decorKinds[this.decor].id as string] ?? 6
      this.good =
        decorKinds[this.decor].id === 'arch' ||
        clear(this.show.course, (x - size + 0.5) * 10, (z - size + 0.5) * 10, room)
      if (!this.good) this.hint = 'Too close to the road.'
    }
  }
  update(dt: number, t: number) {
    const { w, want } = this,
      now = performance.now()
    // Camera
    const speed = this.far * 0.95 * dt
    this.pan(
      (w.key('KeyD', 'ArrowRight') - w.key('KeyA', 'ArrowLeft')) * speed,
      (w.key('KeyW', 'ArrowUp') - w.key('KeyS', 'ArrowDown')) * speed,
    )
    if (this.mode === 'build' && !this.drag && !w.props.reducedMotion) want.yaw += dt * 0.03
    const e = 1 - Math.exp(-dt * 7)
    this.yaw += (want.yaw - this.yaw) * e
    this.pitch += (want.pitch - this.pitch) * e
    this.far += (want.far - this.far) * e
    this.target.x += (want.x - this.target.x) * e
    this.target.z += (want.z - this.target.z) * e
    this.target.y += (this.level * rise * 0.5 - this.target.y) * e
    const cam = w.camera
    cam.up.set(0, 1, 0)
    cam.position.set(
      this.target.x + Math.sin(this.yaw) * Math.cos(this.pitch) * this.far,
      this.target.y + Math.sin(this.pitch) * this.far,
      this.target.z + Math.cos(this.yaw) * Math.cos(this.pitch) * this.far,
    )
    cam.lookAt(this.target)
    if (cam.fov !== 50) {
      cam.fov = 50
      cam.updateProjectionMatrix()
    }
    w.focus!.copy(this.target)
    w.shadowRadius = clamp(this.far * 0.95, 60, 330)
    w.look.rush = 0
    // The table is seen from far away, so the haze steps back.
    const fog = w.scene.fog as T.Fog
    fog.near = 500
    fog.far = 2600
    if (this.mode === 'build') return this.party(t)
    this.preview()
    const colour = this.good ? this.yes : this.no
    const p = this.piece,
      key = p
        ? [p.k, p.x, p.z, p.y, p.d, p.m, p.s].join()
        : this.plan
          ? 'd' + [this.plan.k, this.plan.x, this.plan.z, this.plan.r].join()
          : ''
    if (key !== this.ghostKey) {
      if (this.ghost) this.free(this.ghost)
      this.ghost = undefined
      this.ghostKey = key
      if (p) this.ghost = this.show.land.road.loose(place(p), this.data!.theme, 0xffffff, colour)
      else if (this.plan) {
        const model = landmark(decorKinds[this.plan.k].id, this.data!.theme),
          g = new T.Group()
        for (const part of [model.still, model.moving])
          for (const bag of Object.values(part ?? {})) g.add(new T.Mesh(bag.build(), colour))
        g.position.set(
          (this.plan.x - size + 0.5) * 10,
          this.plan.k === 1 ? 16 : 0.4,
          (this.plan.z - size + 0.5) * 10,
        )
        g.rotation.y = (this.plan.r * Math.PI) / 2
        this.ghost = g
      }
      if (this.ghost) this.group.add(this.ghost)
      this.show.touch()
    }
    this.ghost?.traverse((n) => n instanceof T.Mesh && (n.material = colour))
    if (this.ghost && p) this.ghost.position.y = 0.12 + Math.sin(t * 4) * 0.08
    this.yes.opacity = 0.62 + Math.sin(t * 5) * 0.1
    // Highlight for the eraser and the test drive
    const target = this.tool === 'erase' || this.tool === 'drive' ? this.under() : undefined,
      redKey = target ? this.tool + [target.x, target.z, target.y, target.k].join() : ''
    if (redKey !== this.redKey) {
      if (this.red) this.free(this.red)
      this.red = undefined
      this.redKey = redKey
      if (target) {
        this.red = this.show.land.road.loose(
          place(target),
          this.data!.theme,
          0xffffff,
          this.tool === 'erase' ? this.no : this.yes,
        )
        this.red.position.y = 0.16
        this.group.add(this.red)
      }
    }
    const hover = this.mouse.on ? w.floorPoint(this.mouse.x, this.mouse.y, this.level * rise) : undefined
    this.grid.visible = this.tool !== 'drive'
    this.grid.position.y = this.level * rise + 0.35
    if (hover) this.grid.material.uniforms.centre.value.set(hover.x, hover.z)
    this.ends.position.y = Math.sin(t * 3) * 0.4
    for (const m of this.marks) m.position.y = m.userData.y + Math.sin(t * 4) * 1.4
    // Friends
    for (const [id, f] of this.friends) {
      const s = this.show.view.seats.find((q) => q.id === id)
      if (!s || s.where !== 'edit' || now - f.seen > 9000) {
        this.forget(f)
        this.friends.delete(id)
        continue
      }
      const x = (f.c.x - 0) * cell,
        z = (f.c.z - 0) * cell,
        y = f.c.y * rise
      f.group.position.lerp(vec.set(x, y + 0.2, z), Math.min(1, dt * 12))
      f.name.position.set(
        f.group.position.x + world(0),
        f.group.position.y + 9,
        f.group.position.z + world(0),
      )
      const k = clamp(this.far / 130, 0.5, 2.4)
      f.name.scale.set(5 * k * wide(f.name), 5 * k, 1)
    }
    const mine: Cursor | undefined = p
      ? { id: '', x: p.x, z: p.z, y: p.y, k: p.k, d: p.d, m: p.m }
      : hover
        ? { id: '', x: grid(hover.x), z: grid(hover.z), y: this.level, k: -1, d: 0, m: 0 }
        : undefined
    const note = JSON.stringify(mine)
    if (mine && now - this.sent > 80 && (note !== this.sentKey || now - this.sent > 2500)) {
      this.sent = now
      this.sentKey = note
      w.send({ type: 'cursor', x: mine.x, z: mine.z, y: mine.y, k: mine.k, d: mine.d, m: mine.m })
    }
  }
  private party(t: number) {
    const { w } = this
    this.grid.visible = false
    if (this.kit >= 0 && this.mouse.on && this.mouse.moved > 0.02) {
      let best = 0.22
      const v = new T.Vector3(),
        aspect = w.camera.aspect
      let found = -1
      this.spots.forEach((s, i) => {
        v.set(s.x, s.y, s.z).project(w.camera)
        const d = Math.hypot((v.x - this.mouse.x) * aspect, v.y - this.mouse.y)
        if (d < best) {
          best = d
          found = i
        }
      })
      if (found >= 0) this.at = found
    }
    if (this.kit >= 0 && this.at < 0 && this.spots.length) this.at = Math.floor(this.spots.length / 2)
    const s = this.kit >= 0 ? this.spots[this.at] : undefined,
      key = s ? JSON.stringify(s.item) : ''
    if (key !== this.ghostKey) {
      if (this.ghost) this.free(this.ghost)
      this.ghost = undefined
      this.ghostKey = key
      if (s) {
        const g = new T.Group()
        for (const p of this.shape(s.item))
          g.add(this.show.land.road.loose(place(p), bases[this.ring!.base].theme, 0xffffff, this.yes))
        g.position.y = 0.25
        this.ghost = g
        this.group.add(g)
        w.audio.play('hover', { gain: 2 })
      }
    }
    this.yes.opacity = 0.7 + Math.sin(t * 6) * 0.14
    if (this.pads) {
      this.spots.forEach((o, i) => {
        const on = i === this.at,
          k = on ? 0.001 : 1 + Math.sin(t * 4 + i) * 0.12
        mat.compose(vec.set(o.x, o.y + 1, o.z), quat, one.set(k, 1, k))
        this.pads!.setMatrixAt(i, mat)
      })
      this.pads.instanceMatrix.needsUpdate = true
    }
  }
  dispose() {
    this.leave()
    this.yes.dispose()
    this.no.dispose()
  }
}
const vec = new T.Vector3(),
  one = new T.Vector3(),
  quat = new T.Quaternion(),
  mat = new T.Matrix4()
