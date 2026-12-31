import * as T from 'three'
import type { Body } from './body'
import { axle, reach, swatches, widths } from './data'

export type BrushHit = { point: T.Vector3; x: number; y: number }

// Only the compact stroke history crosses the network. The texture lives on this car's material.
export class Paintwork {
  private panels: T.Mesh[] = []
  private ray = new T.Raycaster()
  private rendered = ''
  private context?: CanvasRenderingContext2D
  private base: number

  constructor(private body: Body) {
    this.base = body.paint.color.getHex()
    body.root.traverse((o) => {
      if (o instanceof T.Mesh && o.material === body.paint && o.geometry.hasAttribute('uv'))
        this.panels.push(o)
    })
    this.panels.push(...body.glass)
  }

  hit(origin: T.Vector3, direction: T.Vector3): BrushHit | undefined {
    this.ray.set(origin, direction)
    this.ray.far = reach
    const hit = this.ray.intersectObjects(this.panels, false)[0]
    if (!hit?.uv || (hit.object as T.Mesh).material !== this.body.paint) return
    // Raycaster doesn't see the shader's wheel-arch cutout.
    const p = hit.object.worldToLocal(hit.point.clone())
    if (p.y > 0.1 && Math.abs(p.x) > 0.5 && Math.hypot(p.y - 0.35, Math.abs(p.z) - axle) < 0.405) return
    return { point: hit.point, x: Math.floor(hit.uv.x * 1024), y: Math.floor(hit.uv.y * 1024) }
  }

  draw(history: string) {
    if (history === this.rendered) return
    const paint = this.body.paint
    if (!this.context) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1024
      this.context = canvas.getContext('2d')!
      const texture = new T.CanvasTexture(canvas)
      texture.flipY = false
      texture.colorSpace = T.SRGBColorSpace
      texture.anisotropy = 4
      paint.map = texture
      paint.color.setHex(0xffffff)
      paint.needsUpdate = true
    }
    const c = this.context
    const start = history.startsWith(this.rendered) ? this.rendered.length : 0
    const colorHex = (v: number) => '#' + v.toString(16).padStart(6, '0')
    if (!start) {
      c.fillStyle = colorHex(this.base)
      c.fillRect(0, 0, 1024, 1024)
      c.lineCap = 'round'
    }
    // Replay only the new tail. A changed prediction or a wash redraws from a clean coat.
    let prev = start ? parseInt(history.slice(start - 5, start), 36) : 0
    for (let i = start; i < history.length; i += 5) {
      const n = parseInt(history.slice(i, i + 5), 36),
        style = n >>> 21,
        x = (n >>> 10) & 1023,
        y = n & 1023,
        px = (prev >>> 10) & 1023,
        py = prev & 1023,
        join = (n >>> 20) & 1 && i && Math.hypot(x - px, y - py) < 95
      c.strokeStyle = colorHex(swatches[Math.floor(style / widths.length)] ?? this.base)
      c.lineWidth = widths[style % widths.length]
      c.beginPath()
      c.moveTo(join ? px : x, join ? py : y)
      c.lineTo(x, y)
      c.stroke()
      prev = n
    }
    this.rendered = history
    paint.map!.needsUpdate = true
  }
}
