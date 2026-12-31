// Interface elements pinned to points of the chamber. Plain DOM, moved every frame without React.
import * as T from 'three'
import type { World } from '../common/stage'

// Text comes from other players, so it only ever becomes a text node. A key turns into a key cap.
export type Piece = string | { key: string }
type Tag = { el: HTMLElement; text: string; seen: boolean }
const v = new T.Vector3()
export class Tags {
  private list = new Map<string, Tag>()
  private host?: HTMLElement
  constructor(private w: World) {}
  begin(host: HTMLElement | null) {
    if (host && host !== this.host) {
      this.host = host
      this.list.clear()
      host.replaceChildren()
    }
    for (const t of this.list.values()) t.seen = false
  }
  // `clampTo` keeps the tag on screen and marks it when its point is outside.
  pin(id: string, kind: string, pieces: Piece[], x: number, y: number, clampTo = false, style = '') {
    if (!this.host) return
    let t = this.list.get(id)
    if (!t) {
      t = { el: document.createElement('div'), text: '', seen: true }
      this.host.append(t.el)
      this.list.set(id, t)
    }
    const text = pieces.map((p) => (typeof p === 'string' ? p : '\n' + p.key + '\n')).join('')
    if (t.text !== text) {
      t.text = text
      t.el.replaceChildren(
        ...pieces.map((p) => {
          if (typeof p === 'string') return document.createTextNode(p)
          const cap = document.createElement('kbd')
          cap.className = 'ui-key'
          cap.textContent = p.key
          return cap
        }),
      )
    }
    t.seen = true
    v.set(x, y, 0).project(this.w.camera)
    let px = (v.x * 0.5 + 0.5) * this.host.clientWidth,
      py = (0.5 - v.y * 0.5) * this.host.clientHeight,
      far = false
    if (clampTo) {
      const mx = 46,
        my = 70,
        cx = Math.min(this.host.clientWidth - mx, Math.max(mx, px)),
        cy = Math.min(this.host.clientHeight - my, Math.max(my, py))
      far = Math.hypot(cx - px, cy - py) > 4
      px = cx
      py = cy
    }
    const name = 'px-tag is-' + kind + (far ? ' is-far' : '')
    if (t.el.className !== name) t.el.className = name
    t.el.style.cssText = `transform:translate(${px.toFixed(1)}px,${py.toFixed(1)}px);${style}`
  }
  end() {
    for (const [id, t] of this.list)
      if (!t.seen) {
        t.el.remove()
        this.list.delete(id)
      }
  }
}
export const cap = (key: string): Piece => ({ key })
