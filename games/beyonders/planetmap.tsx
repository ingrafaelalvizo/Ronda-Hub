// The map. On a planet it shows that planet, in a station its floor plan, anywhere else the galaxy.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Crosshair, Globe2, Locate, MapPin, Minus, Orbit, Plus, X } from 'lucide-react'
import { clamp } from '../common/net'
import { Btn } from '../common/ui'
import { planets, stations, type Deck, type PlanetId, type Side, type SpotKind, type StationId } from './data'
import { decks, zoneAt } from './decks'
import { GalaxyBody } from './galaxy'
import { ground, half, side, step, type Ground } from './ground'
import type { Link } from './link'
import { isSeen, useFrame, usePick, type Live } from './live'
import { paints } from './planet-terrain'
import { tracked } from './scene'
import { services } from './services'
import { Sheet, Sub, ink, metres, sideNames, type Page } from './sheet'
import { F, type View } from './wire'

// ---- A canvas you can drag and zoom ----
type Eye = { x: number; z: number; s: number; w: number; h: number } // centre in metres, pixels per metre
type Hit = { id: string; x: number; z: number; r: number } // r in pixels
type Board = { me: () => void; zoom: (k: number) => void; to: (x: number, z: number) => void }
const sx = (e: Eye, x: number) => (x - e.x) * e.s + e.w / 2,
  sy = (e: Eye, z: number) => (z - e.z) * e.s + e.h / 2
function MapBoard({
  live,
  bounds,
  near,
  start,
  draw,
  hits,
  pick,
  label,
  board,
}: {
  live: Live
  bounds: [x0: number, z0: number, x1: number, z1: number]
  near: number // most pixels per metre
  start?: number // pixels per metre at first, otherwise everything fits
  draw: (g: CanvasRenderingContext2D, e: Eye, t: number, over: string) => void
  hits: () => Hit[]
  pick?: (x: number, z: number, hit?: string) => void
  label: string
  board: React.RefObject<Board | null>
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    eye = useRef<Eye>(undefined),
    aim = useRef<{ x: number; z: number; s: number }>(undefined),
    drag = useRef<{ x: number; y: number; far: number }>(undefined),
    over = useRef(''),
    last = useRef(0)
  const wide = bounds[2] - bounds[0],
    tall = bounds[3] - bounds[1]
  const fit = (e: Eye) => Math.min(e.w / wide, e.h / tall)
  const hold = (a: { x: number; z: number; s: number }, e: Eye) => {
    a.s = clamp(a.s, fit(e), near)
    const px = Math.max(0, wide / 2 - e.w / 2 / a.s),
      pz = Math.max(0, tall / 2 - e.h / 2 / a.s),
      cx = (bounds[0] + bounds[2]) / 2,
      cz = (bounds[1] + bounds[3]) / 2
    a.x = clamp(a.x, cx - px, cx + px)
    a.z = clamp(a.z, cz - pz, cz + pz)
  }
  // Pointer position in map metres, whatever size the interface is drawn at.
  const at = (c: { clientX: number; clientY: number }) => {
    const b = ref.current!.getBoundingClientRect(),
      e = eye.current!,
      x = ((c.clientX - b.left) / b.width) * e.w,
      y = ((c.clientY - b.top) / b.height) * e.h
    return { px: x, py: y, x: (x - e.w / 2) / e.s + e.x, z: (y - e.h / 2) / e.s + e.z }
  }
  const find = (px: number, py: number) => {
    let best: Hit | undefined,
      top = 1e9
    for (const h of hits()) {
      const d = Math.hypot(sx(eye.current!, h.x) - px, sy(eye.current!, h.z) - py)
      if (d < h.r + 5 && d < top) {
        top = d
        best = h
      }
    }
    return best
  }
  const zoomAt = (k: number, px: number, py: number) => {
    const e = eye.current!,
      a = aim.current!,
      s = clamp(a.s * k, fit(e), near),
      // The point under the pointer stays where it is.
      x = a.x + (px - e.w / 2) / a.s,
      z = a.z + (py - e.h / 2) / a.s
    Object.assign(a, { s, x: x - (px - e.w / 2) / s, z: z - (py - e.h / 2) / s })
    hold(a, e)
  }
  useEffect(() => {
    board.current = {
      me: () =>
        Object.assign(aim.current!, {
          x: live.v.me.x,
          z: live.v.me.z,
          s: Math.max(aim.current!.s, near / 4),
        }),
      zoom: (k) => zoomAt(k, eye.current!.w / 2, eye.current!.h / 2),
      to: (x, z) => Object.assign(aim.current!, { x, z }),
    }
    const c = ref.current!,
      wheel = (e: WheelEvent) => {
        e.preventDefault()
        if (!eye.current) return
        const p = at(e)
        zoomAt(Math.exp(-e.deltaY * 0.0016), p.px, p.py)
      }
    c.addEventListener('wheel', wheel, { passive: false })
    return () => c.removeEventListener('wheel', wheel)
  })
  useFrame((t, dt) => {
    const c = ref.current
    if (!c) return
    const w = c.clientWidth,
      h = c.clientHeight
    if (!w || !h) return
    if (!eye.current) {
      const s = start ?? 0
      eye.current = { x: 0, z: 0, s, w, h }
      aim.current = { x: start ? live.v.me.x : 0, z: start ? live.v.me.z : 0, s }
      hold(aim.current, eye.current)
      Object.assign(eye.current, aim.current)
    }
    const e = eye.current,
      a = aim.current!,
      moved = Math.abs(a.x - e.x) * e.s + Math.abs(a.z - e.z) * e.s > 0.2 || Math.abs(a.s / e.s - 1) > 0.001
    if (e.w !== w || e.h !== h) {
      e.w = w
      e.h = h
      last.current = 0
    }
    hold(a, e)
    // Smooth while it moves, otherwise as often as news arrives.
    if (!moved && t - last.current < 0.05) return
    last.current = t
    const k = drag.current ? 1 : 1 - Math.exp(-dt * 16)
    e.x += (a.x - e.x) * k
    e.z += (a.z - e.z) * k
    e.s *= (a.s / e.s) ** k
    const r = Math.min(2, (c.getBoundingClientRect().width / w) * devicePixelRatio)
    if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) {
      c.width = Math.round(w * r)
      c.height = Math.round(h * r)
    }
    const g = c.getContext('2d')!
    g.setTransform(r, 0, 0, r, 0, 0)
    draw(g, e, t, over.current)
  })
  return (
    <canvas
      ref={ref}
      tabIndex={0}
      role="application"
      aria-label={label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { x: e.clientX, y: e.clientY, far: 0 }
      }}
      onPointerMove={(e) => {
        if (!eye.current) return
        const d = drag.current,
          p = at(e)
        if (d) {
          const b = ref.current!.getBoundingClientRect(),
            k = eye.current.w / b.width / aim.current!.s,
            dx = e.clientX - d.x,
            dy = e.clientY - d.y
          d.far += Math.abs(dx) + Math.abs(dy)
          d.x = e.clientX
          d.y = e.clientY
          if (d.far > 5) {
            aim.current!.x -= dx * k
            aim.current!.z -= dy * k
            hold(aim.current!, eye.current)
          }
        } else {
          over.current = find(p.px, p.py)?.id ?? ''
          e.currentTarget.style.cursor = over.current ? 'pointer' : 'crosshair'
        }
      }}
      onPointerUp={(e) => {
        const d = drag.current
        drag.current = undefined
        if (!d || d.far > 5 || !pick || e.button) return
        const p = at(e)
        pick(p.x, p.z, find(p.px, p.py)?.id)
      }}
      onPointerLeave={() => (over.current = '')}
      onKeyDown={(e) => {
        const a = aim.current
        if (!a || !eye.current) return
        const m = 60 / a.s,
          go = { ArrowLeft: [-m, 0], ArrowRight: [m, 0], ArrowUp: [0, -m], ArrowDown: [0, m] }[e.key]
        if (go) {
          a.x += go[0]
          a.z += go[1]
        } else if (e.key === '+' || e.key === '=') zoomAt(1.4, eye.current.w / 2, eye.current.h / 2)
        else if (e.key === '-') zoomAt(1 / 1.4, eye.current.w / 2, eye.current.h / 2)
        else if (e.key === 'Enter') pick?.(a.x, a.z, find(eye.current.w / 2, eye.current.h / 2)?.id)
        else return
        e.preventDefault()
      }}
    />
  )
}
function Tools({ board }: { board: React.RefObject<Board | null> }) {
  return (
    <div className="by-maptools">
      <button type="button" aria-label="Zoom in" onClick={() => board.current?.zoom(1.6)}>
        <Plus />
      </button>
      <button type="button" aria-label="Zoom out" onClick={() => board.current?.zoom(1 / 1.6)}>
        <Minus />
      </button>
      <button type="button" aria-label="Show where I am" onClick={() => board.current?.me()}>
        <Locate />
      </button>
    </div>
  )
}

// ---- Drawing helpers ----
const face = "'Barlow Condensed', 'Arial Narrow', sans-serif",
  bone = '#ece8de'
function text(
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  soft = false,
) {
  g.font = soft ? `500 ${size}px 'Outfit Variable', sans-serif` : `700 ${size}px ${face}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  g.lineWidth = 3.4
  g.strokeStyle = '#08090bd9'
  g.strokeText(s, x, y)
  g.fillStyle = color
  g.fillText(s, x, y)
}
// Names wait until every mark is drawn. The ones that matter most come first, and a name that finds no free
// space above, below or beside its mark stays away until the pointer is over it.
type Tag = { s: string; x: number; y: number; size: number; color: string; gap: number; top: number }
class Tags {
  private list: Tag[] = []
  add(s: string, x: number, y: number, size: number, color: string, gap: number, top = 0) {
    this.list.push({ s, x, y, size, color, gap, top })
  }
  draw(g: CanvasRenderingContext2D, x: number, y: number) {
    const taken: [number, number, number, number][] = [[x, y, 11, 11]] // you
    for (const t of this.list.sort((a, b) => b.top - a.top)) {
      g.font = `700 ${t.size}px ${face}`
      const w = g.measureText(t.s).width / 2 + 3,
        h = t.size / 2 + 1,
        up = t.gap + h
      for (const [dx, dy] of [
        [0, up],
        [0, -up],
        [t.gap + w, 0],
        [-t.gap - w, 0],
      ]) {
        const x = t.x + dx,
          y = t.y + dy
        if (t.top < 9 && taken.some((o) => Math.abs(o[0] - x) < o[2] + w && Math.abs(o[1] - y) < o[3] + h))
          continue
        taken.push([x, y, w, h])
        text(g, t.s, x, y, t.size, t.color)
        break
      }
    }
    this.list = []
  }
}
const tags = new Tags()
function arrow(g: CanvasRenderingContext2D, x: number, y: number, yaw: number, size: number, color: string) {
  g.save()
  g.translate(x, y)
  g.rotate(-yaw)
  g.beginPath()
  g.moveTo(0, -size)
  g.lineTo(size * 0.72, size * 0.8)
  g.lineTo(0, size * 0.42)
  g.lineTo(-size * 0.72, size * 0.8)
  g.closePath()
  g.lineWidth = 3
  g.strokeStyle = '#08090b'
  g.stroke()
  g.fillStyle = color
  g.fill()
  g.restore()
}
function diamond(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath()
  g.moveTo(x, y - r)
  g.lineTo(x + r, y)
  g.lineTo(x, y + r)
  g.lineTo(x - r, y)
  g.closePath()
}
function pinAt(g: CanvasRenderingContext2D, x: number, y: number) {
  g.beginPath()
  g.arc(x, y - 15, 7.5, Math.PI * 0.86, Math.PI * 0.14)
  g.lineTo(x, y)
  g.closePath()
  g.lineWidth = 3
  g.strokeStyle = '#08090b'
  g.stroke()
  g.fillStyle = '#8fe3ff'
  g.fill()
  g.beginPath()
  g.arc(x, y - 15, 2.6, 0, 6.3)
  g.fillStyle = '#08090b'
  g.fill()
}
function people(g: CanvasRenderingContext2D, e: Eye, v: View, live: Live, t: number) {
  for (const a of v.a) {
    if (a.k !== 'player' || a.f & F.dead) continue
    const x = sx(e, a.x),
      y = sy(e, a.z)
    if (a.f & F.down) {
      g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 7)
      g.fillStyle = '#ff6a52'
      g.fillRect(x - 2, y - 8, 4, 16)
      g.fillRect(x - 8, y - 2, 16, 4)
      g.globalAlpha = 1
    } else arrow(g, x, y, a.a, 8, a.f & F.hostile ? '#ff6a52' : '#a9e5b4')
    tags.add(a.u ?? 'Player', x, y, 14, a.f & F.down ? '#ff9683' : bone, 9, a.f & F.down ? 8 : 5)
  }
  const x = sx(e, v.me.x),
    y = sy(e, v.me.z),
    wide = 0.62,
    far = 58,
    cone = g.createRadialGradient(x, y, 6, x, y, far)
  cone.addColorStop(0, '#fff4d680')
  cone.addColorStop(1, '#fff4d600')
  g.fillStyle = cone
  g.beginPath()
  g.moveTo(x, y)
  g.arc(x, y, far, -v.me.yaw - Math.PI / 2 - wide, -v.me.yaw - Math.PI / 2 + wide)
  g.fill()
  // A filled disc, so you never look like the mouse pointer.
  g.beginPath()
  g.arc(x, y, 9.5, 0, 6.3)
  g.lineWidth = 3
  g.strokeStyle = '#08090b'
  g.stroke()
  g.fillStyle = '#fff'
  g.fill()
  g.save()
  g.translate(x, y)
  g.rotate(-v.me.yaw)
  g.beginPath()
  g.moveTo(0, -6)
  g.lineTo(4.8, 4.4)
  g.lineTo(0, 1.8)
  g.lineTo(-4.8, 4.4)
  g.closePath()
  g.fillStyle = '#16191b'
  g.fill()
  g.restore()
  tags.draw(g, x, y)
}

// ---- Planet ---- The base picture comes from the same heights and roads the game walks on, painted once in slices.
const rgb = (n: number) => [n >> 16, (n >> 8) & 255, n & 255] as const
const wet: Record<PlanetId, [number, number]> = {
  solace: [0x3e7f96, 0x1c4660],
  kharat: [0, 0],
  veyra: [0x4b7263, 0x223f3a],
  nerith: [0x3b7c8a, 0x12303f],
  morrow: [0xffa040, 0xc93a12],
  hyoth: [0, 0],
}
const size = side * 2
type Sheet2 = { c: HTMLCanvasElement; done: number; houses: Map<string, Path2D>; wait: Set<() => void> }
const sheets = new Map<PlanetId, Sheet2>()
function chart(id: PlanetId): Sheet2 {
  const old = sheets.get(id)
  if (old) return old
  const c = document.createElement('canvas'),
    o: Sheet2 = { c, done: 0, houses: new Map(), wait: new Set() }
  c.width = c.height = size
  sheets.set(id, o)
  // Two planets are plenty to keep.
  if (sheets.size > 2) sheets.delete(sheets.keys().next().value!)
  const g = ground(id),
    q = c.getContext('2d')!,
    p = paints[id],
    base = rgb(p.base),
    base2 = rgb(p.base2),
    biome = rgb(p.biome),
    rock = rgb(p.rock),
    high = rgb(p.high),
    path = rgb(p.path),
    shore = rgb(p.shore),
    shallow = rgb(wet[id][0]),
    deep = rgb(wet[id][1]),
    water = g.water ?? -1e9,
    H = g.heights,
    R = g.roads,
    out: [number, number, number] = [0, 0, 0],
    blend = (a: readonly number[], k: number) => {
      for (let i = 0; i < 3; i++) out[i] += (a[i] - out[i]) * k
    }
  // The ground mask costs a lot of noise, so it is read every 8 cells and stretched.
  const coarse = Math.ceil(side / 8) + 1,
    mask = new Float32Array(coarse * coarse).fill(-1)
  const maskAt = (i: number, j: number) => {
    const u = i >> 3,
      w = j >> 3,
      a = (i & 7) / 8,
      b = (j & 7) / 8,
      get = (m: number, n: number) => {
        const k = n * coarse + m
        if (mask[k] < 0) {
          const ii = Math.min(side - 1, m * 8),
            jj = Math.min(side - 1, n * 8)
          mask[k] = clamp(g.shape.mask(ii * step - half, jj * step - half, H[jj * side + ii]), 0, 1)
        }
        return mask[k]
      }
    return (
      (get(u, w) * (1 - a) + get(u + 1, w) * a) * (1 - b) +
      (get(u, w + 1) * (1 - a) + get(u + 1, w + 1) * a) * b
    )
  }
  const at = (x: number, y: number) => {
    // Heights at twice the grid, so slopes and shores stay smooth.
    const i = Math.min(side - 1.001, x / 2),
      j = Math.min(side - 1.001, y / 2),
      a = i | 0,
      b = j | 0,
      u = i - a,
      w = j - b,
      k = b * side + a
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - w) + (H[k + side] * (1 - u) + H[k + side + 1] * u) * w
  }
  const line = (y: number, D: Uint8ClampedArray, o: number) => {
    const j = Math.min(side - 1, y >> 1)
    for (let x = 0; x < size; x++) {
      const i = Math.min(side - 1, x >> 1),
        h = at(x, y),
        dx = at(Math.min(size - 2, x + 2), y) - at(Math.max(0, x - 2), y),
        dz = at(x, Math.min(size - 2, y + 2)) - at(x, Math.max(0, y - 2)),
        // Light from the north west, as on paper maps.
        light = clamp(0.86 + (dx * 0.62 + dz * 0.78) * -0.085 * -1, 0.42, 1.45),
        steep = Math.hypot(dx, dz) / 8
      if (h < water) {
        const k = clamp((water - h) / (g.lava ? 3 : 14), 0, 1)
        out[0] = shallow[0]
        out[1] = shallow[1]
        out[2] = shallow[2]
        blend(deep, Math.sqrt(k))
        if (water - h < 0.5) blend([236, 232, 222], 0.35)
      } else {
        out[0] = base[0]
        out[1] = base[1]
        out[2] = base[2]
        blend(base2, clamp(h / 70, 0, 1))
        blend(biome, maskAt(i, j) * 0.8)
        blend(rock, clamp((steep - 0.45) / 0.5, 0, 0.9))
        blend(high, clamp((h - p.highAt[0]) / (p.highAt[1] - p.highAt[0]), 0, 1))
        if (water > -1e8) blend(shore, clamp(1 - (h - water) / 2.2, 0, 1) * 0.8)
        const r = R[j * side + i] / 255
        if (r > 0.1) blend(path, clamp(r * 1.25, 0, 0.9))
        for (let n = 0; n < 3; n++) out[n] *= light
        // Height lines every 12 metres, the fourth one stronger.
        const band = h / 12,
          near = Math.abs(band - Math.round(band)) * 12,
          w = Math.max(0.35, steep * 2)
        if (near < w && Math.round(band) > 0) blend([12, 12, 12], Math.round(band) % 4 ? 0.16 : 0.34)
      }
      // A dark, used print: a little less color, edges that fall into shadow.
      const grey = out[0] * 0.3 + out[1] * 0.58 + out[2] * 0.12,
        rim = Math.max(Math.abs(x - size / 2), Math.abs(y - size / 2)) / (size / 2),
        k = (g.lava && h < water ? 0.95 : 0.66) * (1 - 0.72 * clamp((rim - 0.8) / 0.18, 0, 1)),
        n = o + x * 4
      D[n] = (out[0] * 0.78 + grey * 0.22) * k + 5
      D[n + 1] = (out[1] * 0.78 + grey * 0.22) * k + 5
      D[n + 2] = (out[2] * 0.78 + grey * 0.22) * k + 6
      D[n + 3] = 255
    }
  }
  let y = 0
  const slice = () => {
    const from = performance.now()
    // About one frame's worth at a time, so the game under the map keeps moving.
    while (y < size && performance.now() - from < 7) {
      const rows = Math.min(8, size - y),
        d = q.createImageData(size, rows)
      for (let n = 0; n < rows; n++) line(y + n, d.data, n * size * 4)
      q.putImageData(d, 0, y)
      y += rows
    }
    o.done = y / size
    if (y < size) return void setTimeout(slice, 4)
    // Trees as specks.
    const k = size / (side * step)
    for (const t of g.plants) {
      if (t.kind === 'bush' || t.kind === 'fern' || t.kind === 'reed' || t.kind === 'scrub') continue
      q.fillStyle =
        t.kind === 'boulder' || t.kind === 'basalt' || t.kind === 'stack' ? '#0e0d0c66' : '#0b120b80'
      const r = clamp(t.s * (t.kind === 'giant' || t.kind === 'stack' ? 3.2 : 0.9), 0.6, 4)
      q.fillRect((t.x + half) * k - r / 2, (t.z + half) * k - r / 2, r, r)
    }
    for (const f of o.wait) f()
    o.wait.clear()
  }
  slice()
  return o
}
// Walls and roofs of one town or site, straight from what blocks your step.
function houses(o: Sheet2, g: Ground, m: { id: string; x: number; z: number; r: number }) {
  let p = o.houses.get(m.id)
  if (p) return p
  p = new Path2D()
  for (const s of g.solids(m.x, m.z, m.r + 12)) {
    if (s.y1 - s.y0 < 0.5) continue
    if (s.r !== undefined) {
      if (s.r < 0.8) continue
      p.moveTo(s.x + s.r, s.z)
      p.arc(s.x, s.z, s.r, 0, 6.3)
      continue
    }
    const w = s.w! / 2,
      d = s.d! / 2
    if (Math.max(w, d) < 1) continue
    const c = Math.cos(s.yaw ?? 0),
      q = Math.sin(s.yaw ?? 0)
    ;[
      [-w, -d],
      [w, -d],
      [w, d],
      [-w, d],
    ].forEach(([u, v], i) => {
      const x = s.x + u * c + v * q,
        z = s.z - u * q + v * c
      if (i) p!.lineTo(x, z)
      else p!.moveTo(x, z)
    })
    p.closePath()
  }
  o.houses.set(m.id, p)
  return p
}
const enemy = (v: View, link: Link, s: Side) =>
  v.me.heat.includes(s) ||
  s === 'pirate' ||
  (link.profile!.faction !== 'hunter' && s !== 'free' && s !== link.profile!.faction && s !== 'hunter')
function PlanetMap({ live, link, id }: { live: Live; link: Link; id: PlanetId }) {
  const board = useRef<Board>(null),
    [at, pick] = useState(''),
    [, wake] = useState(0),
    o = useMemo(() => chart(id), [id]),
    g = ground(id),
    faction = link.profile!.faction
  useEffect(() => {
    if (o.done >= 1) return
    const f = () => wake((n) => n + 1)
    o.wait.add(f)
    return () => void o.wait.delete(f)
  }, [o])
  const towns = usePick(live, (v) => v.towns.filter((t) => t.id.startsWith(id + ':'))),
    job = usePick(live, (v) => {
      const j = tracked(v),
        s = j?.steps[j.now]
      return j && s
        ? { title: j.title, text: s.text, at: s.at?.place === v.me.place ? { x: s.at.x, z: s.at.z } : null }
        : null
    }),
    pos = usePick(live, (v) => [Math.round(v.me.x / 5) * 5, Math.round(v.me.z / 5) * 5]),
    pin = usePick(live, () => link.pin ?? null)
  const hits = useCallback((): Hit[] => {
    return [
      ...g.towns.map((t) => ({ id: t.id, x: t.x, z: t.z, r: 14 })),
      ...g.sites.filter((s) => s.kind !== 'pad').map((s) => ({ id: s.id, x: s.x, z: s.z, r: 10 })),
      { id: 'pad', x: g.pad.x, z: g.pad.z, r: 12 },
    ]
  }, [g])
  const draw = (q: CanvasRenderingContext2D, e: Eye, t: number, over: string) => {
    const v = live.v
    q.fillStyle = '#0b0c0e'
    q.fillRect(0, 0, e.w, e.h)
    q.imageSmoothingEnabled = true
    q.imageSmoothingQuality = 'high'
    q.drawImage(o.c, sx(e, -half), sy(e, -half), half * 2 * e.s, half * 2 * e.s)
    // Grid every 200 metres.
    q.strokeStyle = '#ece8de17'
    q.lineWidth = 1
    q.beginPath()
    for (let m = -1200; m <= 1200; m += 200) {
      q.moveTo(sx(e, m), 0)
      q.lineTo(sx(e, m), e.h)
      q.moveTo(0, sy(e, m))
      q.lineTo(e.w, sy(e, m))
    }
    q.stroke()
    if (e.s > 0.55 && o.done >= 1) {
      q.save()
      q.translate(e.w / 2 - e.x * e.s, e.h / 2 - e.z * e.s)
      q.scale(e.s, e.s)
      q.fillStyle = '#d9d2c2'
      q.strokeStyle = '#0c0c0c'
      q.lineWidth = 0.7
      q.globalAlpha = clamp((e.s - 0.55) * 3, 0, 0.82)
      for (const m of [...g.towns, ...g.sites])
        if (
          Math.abs(sx(e, m.x) - e.w / 2) < e.w / 2 + m.r * e.s &&
          Math.abs(sy(e, m.z) - e.h / 2) < e.h / 2 + m.r * e.s
        ) {
          const p = houses(o, g, m)
          q.fill(p)
          q.stroke(p)
        }
      q.restore()
    }
    // Danger: enemies you can see and ground that shoots at you.
    const glow = (x: number, z: number, r: number, k: number, most = 1e9) => {
      const X = sx(e, x),
        Y = sy(e, z),
        R = Math.min(most, r * e.s),
        c = q.createRadialGradient(X, Y, 0, X, Y, R)
      c.addColorStop(0, `rgba(255,70,45,${0.36 * k})`)
      c.addColorStop(0.6, `rgba(255,70,45,${0.15 * k})`)
      c.addColorStop(1, 'rgba(255,70,45,0)')
      q.fillStyle = c
      q.fillRect(X - R, Y - R, R * 2, R * 2)
    }
    for (const m of g.towns) {
      const s = v.towns.find((i) => i.id === m.id)
      if (s && enemy(v, link, s.side)) glow(m.x, m.z, 170, 1)
    }
    for (const a of v.a) if (a.f & F.hostile && !(a.f & F.down)) glow(a.x, a.z, 60, 0.45, 34)
    for (const a of v.a)
      if (a.f & F.hostile && !(a.f & F.down)) {
        q.fillStyle = '#ff5f48'
        q.beginPath()
        q.arc(sx(e, a.x), sy(e, a.z), 3, 0, 6.3)
        q.fill()
      }
    for (const c of v.c) {
      q.fillStyle = c.d ? '#a9e5b4' : '#e9dcb8'
      q.save()
      q.translate(sx(e, c.x), sy(e, c.z))
      q.rotate(-c.a)
      q.fillRect(-2.6, -4.6, 5.2, 9.2)
      q.restore()
    }
    const goal = job?.at
    // Landing pad.
    const px = sx(e, g.pad.x),
      py = sy(e, g.pad.z)
    q.lineWidth = 2
    q.strokeStyle = q.fillStyle = bone
    q.beginPath()
    q.arc(px, py, 8, 0, 6.3)
    q.stroke()
    q.beginPath()
    q.arc(px, py, 2.4, 0, 6.3)
    q.fill()
    if (over === 'pad' || e.s > 0.45) tags.add('Landing pad', px, py, 14, bone, 10, over === 'pad' ? 9 : 4)
    for (const s of g.sites) {
      if (s.kind === 'pad') continue
      const x = sx(e, s.x),
        y = sy(e, s.z),
        known = isSeen(id, s.id)
      q.lineWidth = 1.8
      if (!known) {
        text(q, '?', x, y, over === s.id ? 20 : 16, '#cfcbc0')
        continue
      }
      q.fillStyle = '#0c0e10'
      q.strokeStyle = s.kind === 'camp' || s.kind === 'nest' ? '#ef9a70' : '#d8d2bd'
      q.beginPath()
      if (s.kind === 'camp' || s.kind === 'nest') {
        q.moveTo(x, y - 7)
        q.lineTo(x + 7, y + 5)
        q.lineTo(x - 7, y + 5)
      } else q.rect(x - 5, y - 5, 10, 10)
      q.closePath()
      q.fill()
      q.stroke()
      if (over === s.id || at === s.id || e.s > 0.33)
        tags.add(s.name, x, y, 14, '#ddd8ca', 9, over === s.id ? 9 : 3)
    }
    for (const m of g.towns) {
      const s = v.towns.find((i) => i.id === m.id),
        x = sx(e, m.x),
        y = sy(e, m.z),
        c = ink[s?.side ?? 'free'],
        r = over === m.id || at === m.id ? 12 : 10
      if (s?.hot) {
        q.globalAlpha = 0.5 + 0.5 * Math.sin(t * 6)
        q.strokeStyle = '#ff6a52'
        q.lineWidth = 2
        q.beginPath()
        q.arc(x, y, r + 7, 0, 6.3)
        q.stroke()
        q.globalAlpha = 1
      }
      diamond(q, x, y, r)
      q.lineWidth = 4
      q.strokeStyle = '#08090b'
      q.stroke()
      q.fillStyle = c
      q.fill()
      if (s && s.cap > 0) {
        // Someone is taking the town.
        q.strokeStyle = ink[s.capBy]
        q.lineWidth = 3
        q.beginPath()
        q.arc(x, y, r + 6, -Math.PI / 2, -Math.PI / 2 + s.cap * Math.PI * 2)
        q.stroke()
      }
      tags.add(m.name, x, y, 17, bone, r + 3, over === m.id ? 9 : 6)
      if (s?.guards && (over === m.id || at === m.id || e.s > 0.9))
        tags.add(`${s.guards} guards`, x, y, 14, c, r + 22, 2)
    }
    if (goal) {
      const x = sx(e, goal.x),
        y = sy(e, goal.z),
        k = (t * 0.7) % 1
      q.strokeStyle = '#ffd25a'
      q.globalAlpha = 1 - k
      q.lineWidth = 2
      diamond(q, x, y, 9 + k * 16)
      q.stroke()
      q.globalAlpha = 1
      diamond(q, x, y, 8)
      q.lineWidth = 4
      q.strokeStyle = '#08090b'
      q.stroke()
      q.fillStyle = '#ffd25a'
      q.fill()
    }
    if (link.pin) {
      const x = sx(e, link.pin.x),
        y = sy(e, link.pin.z)
      q.setLineDash([5, 6])
      q.strokeStyle = '#8fe3ffb0'
      q.lineWidth = 1.6
      q.beginPath()
      q.moveTo(sx(e, v.me.x), sy(e, v.me.z))
      q.lineTo(x, y)
      q.stroke()
      q.setLineDash([])
      pinAt(q, x, y)
    }
    people(q, e, v, live, t)
    // Scale.
    const unit = e.s > 1 ? 50 : e.s > 0.45 ? 100 : 400
    q.fillStyle = bone
    q.fillRect(18, e.h - 18, unit * e.s, 2)
    q.fillRect(18, e.h - 23, 1.5, 7)
    q.fillRect(18 + unit * e.s - 1.5, e.h - 23, 1.5, 7)
    text(q, unit + ' m', 18 + (unit * e.s) / 2, e.h - 31, 13, bone)
  }
  const mark = (x: number, z: number) => {
    link.pin = { x: Math.round(x), z: Math.round(z) }
    live.tell()
  }
  const town = g.towns.find((t) => t.id === at),
    hold = towns.find((t) => t.id === at),
    site = g.sites.find((s) => s.id === at),
    chosen = town ?? (at === 'pad' ? { ...g.pad, name: 'Landing pad' } : site)
  const far = (x: number, z: number) => metres(Math.hypot(x - pos[0], z - pos[1]))
  return (
    <div className="by-mapbox">
      <div className="by-mapview">
        <MapBoard
          live={live}
          bounds={[-1230, -1230, 1230, 1230]}
          near={3.4}
          start={0.42}
          draw={draw}
          hits={hits}
          label={`Map of ${planets[id].name}. Arrow keys move it, plus and minus zoom, Enter marks the middle.`}
          board={board}
          pick={(x, z, hit) => {
            if (link.pin && !hit && Math.hypot(link.pin.x - x, link.pin.z - z) < 30) {
              link.pin = undefined
              live.tell()
              return
            }
            pick(hit ?? '')
            const h = hits().find((i) => i.id === hit)
            mark(h?.x ?? x, h?.z ?? z)
          }}
        />
        {o.done < 1 && <p className="by-reading">Reading the ground</p>}
        <Tools board={board} />
      </div>
      <aside>
        <h2>{planets[id].name}</h2>
        <p>{planets[id].line}</p>
        {chosen ? (
          <section className="by-pickcard">
            <h3>{site && !isSeen(id, site.id) ? 'Unknown place' : chosen.name}</h3>
            <p>
              {hold
                ? `${sideNames[hold.side]}${hold.guards ? `, ${hold.guards} guards` : ', no guards'}.`
                : site
                  ? isSeen(id, site.id)
                    ? {
                        outpost: 'An outpost.',
                        wreck: 'A wreck worth searching.',
                        ruin: 'Ruins older than the war.',
                        camp: 'A hostile camp.',
                        nest: 'Beasts live here.',
                        wonder: 'A wonder of this world.',
                        pad: '',
                      }[site.kind]
                    : 'Nobody has told you what is there.'
                  : 'Where you beam down.'}
              {hold?.hot && ' Under attack.'}
              {!!hold?.cages && faction !== 'separatist' && ` ${hold.cages} hostages in a cage.`}
            </p>
            <small>{far(chosen.x, chosen.z)} away</small>
          </section>
        ) : job ? (
          <section className="by-pickcard is-job">
            <h3>{job.title}</h3>
            <p>{job.text}</p>
            {job.at && (
              <>
                <small>{far(job.at.x, job.at.z)} away</small>
                <Btn
                  size="small"
                  icon={<Crosshair />}
                  onClick={() => board.current?.to(job.at!.x, job.at!.z)}
                >
                  Show it
                </Btn>
              </>
            )}
          </section>
        ) : null}
        {pin ? (
          <Btn
            size="small"
            icon={<X />}
            onClick={() => {
              link.pin = undefined
              live.tell()
            }}
          >
            Clear your mark ({far(pin.x, pin.z)})
          </Btn>
        ) : (
          <p className="by-note">
            <MapPin /> Click the map to set a mark. It shows on your compass.
          </p>
        )}
        <ul className="by-towns">
          {g.towns.map((m) => {
            const s = towns.find((i) => i.id === m.id)
            return (
              <li key={m.id}>
                <button
                  type="button"
                  aria-pressed={at === m.id}
                  onClick={() => {
                    pick(m.id)
                    board.current?.to(m.x, m.z)
                  }}
                >
                  <i style={{ background: ink[s?.side ?? 'free'] }} />
                  <span>{m.name}</span>
                  <small>{far(m.x, m.z)}</small>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="by-note">{planets[id].hazard}.</p>
        <Legend
          list={[
            ['diamond', bone, 'Town, in the color of its side'],
            ['ring', bone, 'Landing pad'],
            ['diamond', '#ffd25a', 'Mission'],
            ['tri', '#ef9a70', 'Camp or nest'],
            ['glow', '#ff5f48', 'Enemies'],
          ]}
        />
      </aside>
    </div>
  )
}
const Legend = ({
  list,
}: {
  list: [kind: 'diamond' | 'ring' | 'tri' | 'glow' | 'box', color: string, text: string][]
}) => (
  <ul className="by-legend" aria-label="Legend">
    {list.map(([k, c, t]) => (
      <li key={t}>
        <svg viewBox="0 0 16 16" aria-hidden>
          {k === 'diamond' && <path d="M8 1.5L14.5 8 8 14.5 1.5 8z" fill={c} />}
          {k === 'ring' && <circle cx="8" cy="8" r="5.5" fill="none" stroke={c} strokeWidth="2" />}
          {k === 'tri' && <path d="M8 2.5l6 10.5H2z" fill="none" stroke={c} strokeWidth="1.8" />}
          {k === 'box' && <rect x="3" y="3" width="10" height="10" fill={c} />}
          {k === 'glow' && (
            <>
              <circle cx="8" cy="8" r="7.5" fill={c} opacity="0.3" />
              <circle cx="8" cy="8" r="2.8" fill={c} />
            </>
          )}
        </svg>
        {t}
      </li>
    ))}
  </ul>
)

// ---- Station ----
const plain = (s: string) => s[0] + s.slice(1).toLowerCase()
type Plan = { floor: Path2D; furniture: Path2D; bounds: [number, number, number, number] }
const plansMade = new Map<string, Plan>()
function planOf(d: Deck): Plan {
  let p = plansMade.get(d.id)
  if (p) return p
  const floor = new Path2D(),
    furniture = new Path2D(),
    b: [number, number, number, number] = [1e9, 1e9, -1e9, -1e9]
  const box = (path: Path2D, x: number, z: number, w: number, h: number, yaw = 0) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    ;[
      [-w / 2, -h / 2],
      [w / 2, -h / 2],
      [w / 2, h / 2],
      [-w / 2, h / 2],
    ].forEach(([u, v], i) => {
      const X = x + u * c + v * s,
        Z = z - u * s + v * c
      if (path === floor) {
        b[0] = Math.min(b[0], X)
        b[1] = Math.min(b[1], Z)
        b[2] = Math.max(b[2], X)
        b[3] = Math.max(b[3], Z)
      }
      if (i) path.lineTo(X, Z)
      else path.moveTo(X, Z)
    })
    path.closePath()
  }
  for (const q of d.zones)
    if (q.r !== undefined) {
      b[0] = Math.min(b[0], q.x - q.r)
      b[1] = Math.min(b[1], q.z - q.r)
      b[2] = Math.max(b[2], q.x + q.r)
      b[3] = Math.max(b[3], q.z + q.r)
      floor.moveTo(q.x + q.r, q.z)
      floor.arc(q.x, q.z, q.r, 0, Math.PI * 2)
      if (q.r0) {
        floor.moveTo(q.x + q.r0, q.z)
        floor.arc(q.x, q.z, q.r0, 0, Math.PI * 2, true)
      }
    } else box(floor, q.x, q.z, q.w!, q.d!, q.yaw)
  for (const s of d.solids)
    if (s.r !== undefined) {
      furniture.moveTo(s.x + s.r, s.z)
      furniture.arc(s.x, s.z, s.r, 0, Math.PI * 2)
    } else box(furniture, s.x, s.z, s.w!, s.d!, s.yaw)
  p = { floor, furniture, bounds: [b[0] - 9, b[1] - 9, b[2] + 9, b[3] + 9] }
  plansMade.set(d.id, p)
  return p
}
const shownKinds: SpotKind[] = [
  'jobs',
  'shop',
  'shipyard',
  'hangar',
  'wardrobe',
  'medbay',
  'bar',
  'buyer',
  'map',
  'stage',
  'arcade',
]
function StationMap({ live, link, id }: { live: Live; link: Link; id: StationId }) {
  const d = decks[id],
    plan = planOf(d),
    board = useRef<Board>(null),
    [at, pick] = useState(''),
    spots = useMemo(
      () =>
        d.spots
          .filter((s) => shownKinds.includes(s.kind) && services[s.kind])
          .sort((a, b) => shownKinds.indexOf(a.kind) - shownKinds.indexOf(b.kind)),
      [d],
    ),
    bays = usePick(live, (v) => v.bays),
    pos = usePick(live, (v) => [Math.round(v.me.x / 2) * 2, Math.round(v.me.z / 2) * 2]),
    room = zoneAt(d, pos[0], pos[1])?.name,
    mine = bays.find((b) => b.o === live.me)
  // The closest one of every kind.
  const d2 = (s: { x: number; z: number }) => Math.hypot(s.x - pos[0], s.z - pos[1]),
    near = spots.filter((s) => !spots.some((o) => o !== s && o.kind === s.kind && d2(o) < d2(s)))
  const draw = (q: CanvasRenderingContext2D, e: Eye, t: number, over: string) => {
    const v = live.v
    q.fillStyle = '#0b0c0e'
    q.fillRect(0, 0, e.w, e.h)
    q.save()
    q.translate(e.w / 2 - e.x * e.s, e.h / 2 - e.z * e.s)
    q.scale(e.s, e.s)
    // The outline is one wide stroke under the joined floors, so rooms open into each other.
    q.lineJoin = 'round'
    q.strokeStyle = ink[stations[id].side]
    q.globalAlpha = 0.75
    q.lineWidth = 2.2
    q.stroke(plan.floor)
    q.globalAlpha = 1
    q.strokeStyle = '#0b0c0e'
    q.lineWidth = 1.1
    q.stroke(plan.floor)
    q.fillStyle = '#26292c'
    for (const z of d.zones) {
      q.beginPath()
      if (z.r !== undefined) {
        q.arc(z.x, z.z, z.r, 0, Math.PI * 2)
        if (z.r0) q.arc(z.x, z.z, z.r0, 0, Math.PI * 2, true)
      } else {
        q.save()
        q.translate(z.x, z.z)
        q.rotate(-(z.yaw ?? 0))
        q.rect(-z.w! / 2, -z.d! / 2, z.w!, z.d!)
        q.restore()
      }
      q.fill()
    }
    q.fillStyle = '#3d4145'
    q.fill(plan.furniture)
    q.lineWidth = 0.28
    d.pads?.forEach((p, i) => {
      const b = bays.find((o) => o.pad === i)
      // The big pads lie across the middle of the hall. Free ones would only confuse.
      if (!b && p.r > 20) return
      const own = b?.o === live.me
      q.strokeStyle = own ? '#ffe2a6' : b ? '#a9a79e' : '#62656a'
      q.setLineDash(b ? [] : [1.2, 1])
      q.beginPath()
      q.arc(p.x, p.z, p.r, 0, Math.PI * 2)
      q.stroke()
      q.setLineDash([])
      if (b) {
        q.save()
        q.translate(p.x, p.z)
        q.rotate(-p.yaw)
        q.fillStyle = own ? '#ffe2a6' : '#a9a79e'
        q.beginPath()
        q.moveTo(0, -p.r * 0.62)
        q.lineTo(p.r * 0.22, -p.r * 0.05)
        q.lineTo(p.r * 0.56, p.r * 0.42)
        q.lineTo(0, p.r * 0.26)
        q.lineTo(-p.r * 0.56, p.r * 0.42)
        q.lineTo(-p.r * 0.22, -p.r * 0.05)
        q.closePath()
        q.fill()
        q.restore()
      }
    })
    q.restore()
    d.pads?.forEach((p, i) => {
      const b = bays.find((o) => o.pad === i)
      if (b)
        tags.add(
          b.o === live.me ? 'Your ship' : b.u,
          sx(e, p.x),
          sy(e, p.z),
          b.o === live.me ? 17 : 14,
          b.o === live.me ? '#ffe2a6' : '#d0cdc2',
          p.r * e.s * 0.5,
          b.o === live.me ? 8 : 4,
        )
      else if (e.s > 7) text(q, 'Pad ' + (i + 1), sx(e, p.x), sy(e, p.z), 13, '#8b8c8a')
    })
    for (const s of spots) {
      const x = sx(e, s.x),
        y = sy(e, s.z),
        o = services[s.kind]!,
        big = over === s.id || at === s.id
      q.beginPath()
      q.arc(x, y, big ? 9 : 6.5, 0, 6.3)
      q.lineWidth = 3
      q.strokeStyle = '#08090b'
      q.stroke()
      q.fillStyle = o.color
      q.fill()
      tags.add(plain(o.label), x, y, big ? 18 : 16, bone, 8, big ? 9 : 7)
    }
    people(q, e, v, live, t)
  }
  const far = (x: number, z: number) => metres(Math.hypot(x - live.v.me.x, z - live.v.me.z))
  return (
    <div className="by-mapbox">
      <div className="by-mapview">
        <MapBoard
          live={live}
          bounds={plan.bounds}
          near={18}
          draw={draw}
          hits={() => spots.map((s) => ({ id: s.id, x: s.x, z: s.z, r: 12 }))}
          pick={(_x, _z, hit) => pick(hit ?? '')}
          label={`Floor plan of ${stations[id].name}. Arrow keys move it, plus and minus zoom.`}
          board={board}
        />
        <Tools board={board} />
      </div>
      <aside>
        <h2>{stations[id].name}</h2>
        <p>
          {stations[id].line}.{room && ` You are here: ${room}.`}
        </p>
        {mine && (
          <section className="by-pickcard is-job">
            <h3>{mine.u}</h3>
            <p>
              Your ship, on pad {mine.pad + 1}.{mine.h < 0.98 && ` Hull at ${Math.round(mine.h * 100)}%.`}
            </p>
            {d.pads?.[mine.pad] && (
              <small>{far(d.pads[mine.pad].board.x, d.pads[mine.pad].board.z)} away</small>
            )}
          </section>
        )}
        <ul className="by-towns is-services">
          {near.map((s) => {
            const o = services[s.kind]!
            return (
              <li key={s.id}>
                <button
                  type="button"
                  aria-pressed={at === s.id}
                  onClick={() => {
                    pick(s.id)
                    board.current?.to(s.x, s.z)
                  }}
                >
                  <i style={{ background: o.color }} />
                  <span>
                    {plain(o.label)}
                    <em>{o.what}</em>
                  </span>
                  <small>{far(s.x, s.z)}</small>
                </button>
              </li>
            )
          })}
        </ul>
      </aside>
    </div>
  )
}

export function MapSheet({ live, link, send, close }: Page) {
  const place = usePick(live, (v) => v.me.place),
    [kind, id] = place.split(':'),
    here =
      kind === 'planet'
        ? planets[id as PlanetId]?.name
        : kind === 'station'
          ? stations[id as StationId]?.name
          : '',
    [tab, set] = useState<'here' | 'galaxy'>(here ? 'here' : 'galaxy'),
    at = here ? tab : 'galaxy'
  let body: ReactNode
  if (at === 'galaxy') body = <GalaxyBody live={live} link={link} send={send} close={close} />
  else if (kind === 'planet') body = <PlanetMap key={id} live={live} link={link} id={id as PlanetId} />
  else body = <StationMap key={id} live={live} link={link} id={id as StationId} />
  return (
    <Sheet title="Map" nav="map" link={link} send={send} close={close}>
      <div className="by-mappage">
        {here && (
          <Sub
            label="Map"
            value={at}
            set={set}
            list={[
              { value: 'here', label: here, icon: kind === 'planet' ? Globe2 : MapPin },
              { value: 'galaxy', label: 'Galaxy', icon: Orbit },
            ]}
          />
        )}
        {body}
      </div>
    </Sheet>
  )
}
