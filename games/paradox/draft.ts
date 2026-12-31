// Pointer and key handling of the chamber editor, plus its grid and cursor in the scene.
import * as T from 'three'
import type { World } from '../common/stage'
import { clamp } from '../common/net'
import { fill, solidTile, type Chamber, type Part } from './format'
import type { Link } from './link'
import type { View } from './wire'

const tints = [
  0xff6a5e, 0x8fa3c8, 0xffffff, 0xa9ddf5, 0xc4ccda, 0x9cff3d, 0xe4e8f0, 0xffc04a, 0x1f9dff, 0xff7a1e,
]
export class Draft {
  private group = new T.Group()
  private grid?: T.LineSegments
  private size = ''
  private box: T.Mesh<T.BoxGeometry, T.MeshBasicMaterial>
  private wet: T.InstancedMesh
  private fresh: { x: number; y: number; t: number; at: number }[] = []
  private stroke?: { button: number; last?: [number, number]; first: boolean }
  private queue: [number, number, number][] = []
  private flushed = 0
  private spot = { x: 20, y: 9, set: false }
  private told = 0
  private now = 0
  private map?: Chamber
  constructor(
    private w: World,
    private link: Link,
  ) {
    const material = new T.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.3,
      depthTest: false,
    })
    this.box = new T.Mesh(new T.BoxGeometry(1, 1, 1), material)
    this.box.renderOrder = 50
    this.wet = new T.InstancedMesh(
      new T.BoxGeometry(0.96, 0.96, 1.6),
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.75 }),
      240,
    )
    this.wet.setColorAt(0, new T.Color())
    this.wet.frustumCulled = false
    this.group.add(this.box, this.wet)
    this.group.visible = false
    w.scene.add(this.group)
  }
  private get brush() {
    const { tool } = this.link
    return this.stroke?.button === 2 ? ({ mode: 'cut' } as const) : tool
  }
  key(k: string) {
    const { w, link } = this
    if (k === 'KeyZ') w.send({ type: 'undo' })
    if (k === 'KeyY') w.send({ type: 'redo' })
    if (k === 'Enter') w.send({ type: 'test' })
    if (k === 'KeyV') link.tool = { mode: 'pick' }
    if (k === 'KeyX') link.tool = { mode: 'cut' }
    if (k === 'Delete' && link.picked) {
      w.send({ type: 'cut', x: link.picked.x, y: link.picked.y })
      link.picked = undefined
    }
    link.touch()
  }
  pointer(x: number, y: number, phase: 'down' | 'move' | 'up' | 'cancel', button: number) {
    const map = this.map
    if (!map) return
    if (phase === 'up' || phase === 'cancel') {
      this.flush()
      this.stroke = undefined
      return
    }
    if (phase === 'down' && (button === 0 || button === 2)) this.stroke = { button, first: true }
    const cx = Math.floor(x),
      cy = Math.floor(y),
      { stroke } = this
    if (!stroke || cx < 0 || cy < 0 || cx >= map.w || cy >= map.h) return
    const tool = this.brush,
      hit = this.under(cx, cy)
    if (tool.mode === 'tile' || (tool.mode === 'cut' && !(phase === 'down' && hit))) {
      this.line(cx, cy, tool.mode === 'tile' ? tool.tile : 0)
      return
    }
    if (phase !== 'down') return
    if (tool.mode === 'cut' && hit) {
      this.w.send({ type: 'cut', x: hit.x, y: hit.y })
      this.w.sfx('remove', undefined, { gain: 0.5 })
      this.stroke = undefined
    }
    if (tool.mode === 'pick') {
      this.link.picked = hit
      this.link.touch()
      this.w.sfx(hit ? 'click' : 'back', undefined, { gain: 0.6 })
    }
    if (tool.mode === 'part') {
      const part = { ...tool.part, x: cx, y: cy } as Part,
        { signal } = this.link
      if (fill(part).to) part.to = signal
      if (part.k === 'door') part.if = signal
      this.w.send({ type: 'put', part })
      this.link.picked = fill(part)
      this.link.touch()
      this.w.sfx('place', undefined, { gain: 0.8 })
    }
  }
  private under(x: number, y: number) {
    return this.map?.parts.findLast(
      (p) =>
        x >= p.x &&
        y >= p.y &&
        x < p.x + (p.w ?? 1) &&
        y < p.y + (['lift', 'plate', 'belt', 'crusher'].includes(p.k) ? 1 : (p.h ?? 1)),
    )
  }
  private line(x: number, y: number, t: number) {
    const s = this.stroke!,
      [x0, y0] = s.last ?? [x, y],
      n = Math.max(Math.abs(x - x0), Math.abs(y - y0), 1)
    for (let i = s.last ? 1 : 0; i <= n; i++) {
      const cx = Math.round(x0 + ((x - x0) * i) / n),
        cy = Math.round(y0 + ((y - y0) * i) / n)
      if (this.queue.some((c) => c[0] === cx && c[1] === cy) || this.map!.tiles[cy * this.map!.w + cx] === t)
        continue
      this.queue.push([cx, cy, t])
      this.fresh.push({ x: cx, y: cy, t, at: this.now })
      this.w.sfx(t ? 'tap' : 'pop', undefined, { gain: 0.35, rate: 1.2 })
    }
    s.last = [x, y]
  }
  private flush() {
    if (!this.queue.length) return
    this.w.send({ type: 'paint', cells: this.queue.splice(0, 200), start: this.stroke?.first !== false })
    if (this.stroke) this.stroke.first = false
    this.flushed = this.now
  }
  // Camera of the editor: keys pan, the wheel zooms.
  view(map: Chamber, fit: number, aspect: number, dt: number) {
    if (!this.spot.set) Object.assign(this.spot, { x: map.w / 2, y: map.h / 2, set: true })
    const { w, spot } = this
    spot.x = clamp(spot.x + w.steer * dt * 20, 0, map.w)
    spot.y = clamp(spot.y + w.throttle * dt * 16, 0, map.h)
    return { x: spot.x, y: spot.y + (aspect > 1 ? -0.8 : 0), d: fit * 1.12 }
  }
  frame(v: View, x: number, y: number, map: Chamber, _dt: number, t: number) {
    this.now = t
    this.map = map
    const on = v.phase === 'edit'
    this.group.visible = on
    if (!on) {
      this.stroke = undefined
      return
    }
    const size = map.w + 'x' + map.h
    if (size !== this.size) {
      this.size = size
      this.spot.set = false
      this.grid?.geometry.dispose()
      const points: number[] = []
      for (let i = 0; i <= map.w; i++) points.push(i, 0, 0, i, map.h, 0)
      for (let i = 0; i <= map.h; i++) points.push(0, i, 0, map.w, i, 0)
      const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3))
      if (this.grid) this.grid.geometry = g
      else {
        this.grid = new T.LineSegments(
          g,
          new T.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.16, depthWrite: false }),
        )
        this.group.add(this.grid)
      }
    }
    if (t - this.flushed > 0.09) this.flush()
    const cx = Math.floor(x),
      cy = Math.floor(y),
      inside = cx >= 0 && cy >= 0 && cx < map.w && cy < map.h,
      tool = this.brush
    this.box.visible = inside
    let w = 1,
      h = 1,
      color = 0xffffff
    if (tool.mode === 'part') {
      const p = fill({ x: 0, y: 0, ...tool.part } as Part)
      w = p.w ?? 1
      h = ['lift', 'plate', 'belt', 'crusher'].includes(p.k) ? 1 : (p.h ?? 1)
    } else if (tool.mode === 'tile') color = tints[tool.tile]
    else if (tool.mode === 'cut') color = 0xff5a4d
    this.box.material.color.setHex(color)
    this.box.material.opacity = 0.32 + Math.sin(t * 5) * 0.06
    this.box.position.set(cx + w / 2, cy + h / 2, 0)
    this.box.scale.set(w, h, solidTile[1] * 1.7)
    this.fresh = this.fresh.filter((f) => t - f.at < 0.45)
    this.fresh.slice(-240).forEach((f, i) => {
      this.wet.setMatrixAt(i, m.makeTranslation(f.x + 0.5, f.y + 0.5, 0))
      this.wet.setColorAt(i, c.setHex(tints[f.t]))
    })
    this.wet.count = Math.min(240, this.fresh.length)
    this.wet.visible = this.wet.count > 0
    this.wet.instanceMatrix.needsUpdate = true
    this.wet.instanceColor!.needsUpdate = true
    if (t - this.told > 0.12 && v.who.length > 1) {
      this.told = t
      this.w.send({ type: 'cursor', x, y })
    }
  }
}
const m = new T.Matrix4(),
  c = new T.Color()
