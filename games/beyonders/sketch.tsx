// Small pictures of real models: faces, weapons and ships. Drawn once on the processor into a tiny depth buffer,
// so the interface needs no second 3D context while you play.
import { useEffect, useRef } from 'react'
import type { BufferGeometry } from 'three'
import { sculpt, weaponShape } from './avatar'
import type { Fit, Tool } from './data'
import { colorSlots, type Look } from './look'
import { stillShip } from './ship'

type Shot = {
  w: number
  h: number
  yaw: number
  pitch: number
  at?: [x: number, y: number, tall: number] // centre and height in metres, after turning
  slots?: number[]
  flat?: string // one color: a silhouette with a hint of form
}
const unit = 0.000303527 // 1/255 as a linear value, how `slot` colors are packed
const linear = (n: number) => {
  const c = n / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
// Bright parts roll off, so white armor keeps its folds.
const gamma = (c: number) => {
  const v = c / (1 + 0.42 * c)
  return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055)
}
function draw(g: BufferGeometry, o: Shot) {
  const k = o.w > 300 ? 1.5 : 2, // drawn larger, then shrunk, for smooth edges
    W = o.w * k,
    H = o.h * k,
    P = g.getAttribute('position').array,
    N = g.getAttribute('normal').array,
    C = g.getAttribute('color').array,
    S = g.getAttribute('surf')?.array,
    I = g.index!.array,
    n = P.length / 3,
    X = new Float32Array(n),
    Y = new Float32Array(n),
    Z = new Float32Array(n),
    L = new Float32Array(n),
    cy = Math.cos(o.yaw),
    sy = Math.sin(o.yaw),
    cp = Math.cos(o.pitch),
    sp = Math.sin(o.pitch),
    slots = o.slots?.map((c) => [linear(c >> 16), linear((c >> 8) & 255), linear(c & 255)])
  // Colors that belong to a part of the outfit are stored as a shade and a slot number.
  const T = Float32Array.from(C as ArrayLike<number>)
  if (slots)
    for (let q = 0; q < T.length; q += 3) {
      if (T[q] <= 0.002) continue
      const shade = T[q + 1] / T[q] / unit,
        no = T[q + 2] / T[q] / unit,
        p = slots[Math.round(no) - 1]
      if (shade > 10.6 || no < 0.6 || no > 10.6 || !p) continue
      const m = (0.4 + 0.1 * Math.round(shade)) * T[q]
      for (let e = 0; e < 3; e++) T[q + e] = p[e] * m
    }
  let x0 = 1e9,
    x1 = -1e9,
    y0 = 1e9,
    y1 = -1e9
  for (let i = 0; i < n; i++) {
    const q = i * 3,
      x = P[q] * cy - P[q + 2] * sy,
      z = P[q] * sy + P[q + 2] * cy,
      y = P[q + 1] * cp + z * sp,
      nx = N[q] * cy - N[q + 2] * sy,
      nz = N[q] * sy + N[q + 2] * cy,
      ny = N[q + 1] * cp + nz * sp,
      nd = nz * cp - N[q + 1] * sp
    // The camera stands on the -z side, so what faces it has a negative depth normal.
    X[i] = -x
    Y[i] = y
    Z[i] = z * cp - P[q + 1] * sp
    const key = Math.max(0, nx * 0.5 + ny * 0.62 - nd * 0.6),
      rim = Math.max(0, -nx * 0.85 + ny * 0.2 + nd * 0.35)
    L[i] = 0.16 + 0.95 * key + 0.5 * rim * rim
    if (-x < x0) x0 = -x
    if (-x > x1) x1 = -x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  const tall = o.at?.[2] ?? Math.max((y1 - y0) * 1.06, (((x1 - x0) * 1.04) / W) * H),
    s = H / tall,
    mx = o.at?.[0] ?? (x0 + x1) / 2,
    my = o.at?.[1] ?? (y0 + y1) / 2,
    deep = new Float32Array(W * H).fill(1e9),
    image = new ImageData(W, H),
    D = image.data,
    one = o.flat ? parseInt(o.flat.slice(1), 16) : 0
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t],
      b = I[t + 1],
      c = I[t + 2],
      ax = (X[a] - mx) * s + W / 2,
      ay = (my - Y[a]) * s + H / 2,
      bx = (X[b] - mx) * s + W / 2,
      by = (my - Y[b]) * s + H / 2,
      dx = (X[c] - mx) * s + W / 2,
      dy = (my - Y[c]) * s + H / 2,
      area = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax)
    if (Math.abs(area) < 1e-6) continue
    const l = Math.max(0, Math.ceil(Math.min(ax, bx, dx) - 0.5)),
      r = Math.min(W - 1, Math.floor(Math.max(ax, bx, dx) - 0.5)),
      u = Math.max(0, Math.ceil(Math.min(ay, by, dy) - 0.5)),
      d = Math.min(H - 1, Math.floor(Math.max(ay, by, dy) - 0.5))
    if (l > r || u > d) continue
    const qa = a * 3,
      qb = b * 3,
      qc = c * 3,
      glow = S ? S[qa + 2] : 0
    for (let y = u; y <= d; y++)
      for (let x = l; x <= r; x++) {
        const px = x + 0.5,
          py = y + 0.5,
          wb = ((px - ax) * (dy - ay) - (py - ay) * (dx - ax)) / area,
          wc = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / area,
          wa = 1 - wb - wc
        if (wa < 0 || wb < 0 || wc < 0) continue
        const z = wa * Z[a] + wb * Z[b] + wc * Z[c],
          i = y * W + x
        if (z >= deep[i]) continue
        deep[i] = z
        const light = wa * L[a] + wb * L[b] + wc * L[c]
        if (o.flat) {
          const m = 0.62 + 0.42 * Math.min(1, light)
          D[i * 4] = (one >> 16) * m
          D[i * 4 + 1] = ((one >> 8) & 255) * m
          D[i * 4 + 2] = (one & 255) * m
        } else {
          const m = light * 1.5 + Math.min(1.6, glow)
          for (let e = 0; e < 3; e++)
            D[i * 4 + e] = gamma((wa * T[qa + e] + wb * T[qb + e] + wc * T[qc + e]) * m)
        }
        D[i * 4 + 3] = 255
      }
  }
  const big = document.createElement('canvas'),
    out = document.createElement('canvas')
  big.width = W
  big.height = H
  big.getContext('2d')!.putImageData(image, 0, 0)
  out.width = o.w
  out.height = o.h
  const ctx = out.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(big, 0, 0, o.w, o.h)
  return out
}

// ---- One picture per idle moment ----
type Job = { key: string; first?: boolean; make: () => HTMLCanvasElement }
const done = new Map<string, HTMLCanvasElement>(),
  wait = new Map<string, Set<() => void>>(),
  line: Job[] = []
let busy = false
const idle = (f: () => void) =>
  'requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 160 }) : setTimeout(f, 60)
function next() {
  const j = line.shift()
  if (!j) return void (busy = false)
  try {
    done.set(j.key, j.make())
  } catch (e) {
    console.error(e)
    done.set(j.key, document.createElement('canvas'))
  }
  if (done.size > 64) done.delete(done.keys().next().value!)
  const list = wait.get(j.key)
  wait.delete(j.key)
  list?.forEach((f) => f())
  idle(next)
}
function order(job: Job, ready: () => void) {
  let list = wait.get(job.key)
  if (!list) {
    wait.set(job.key, (list = new Set()))
    if (job.first) line.unshift(job)
    else line.push(job)
  }
  list.add(ready)
  if (!busy) {
    busy = true
    idle(next)
  }
  return () => void list.delete(ready)
}
function Picture({
  job,
  w,
  h,
  className,
  label,
}: {
  job: Job
  w: number
  h: number
  className: string
  label?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const show = () => {
      const c = ref.current,
        from = done.get(job.key)
      if (!c || !from) return
      const g = c.getContext('2d')!
      g.clearRect(0, 0, c.width, c.height)
      if (from.width) g.drawImage(from, 0, 0)
      c.dataset.ready = ''
    }
    if (done.has(job.key)) return show()
    return order(job, show)
    // The key names everything the picture depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.key])
  return (
    <canvas
      ref={ref}
      width={w}
      height={h}
      className={'by-sketch ' + className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  )
}
const colors = (l: Look) => colorSlots.map((c) => l.colors[c])
// Head and shoulders of a character, as they really look.
export function Bust({
  look,
  bare,
  label,
  big,
}: {
  look: Look
  bare?: boolean
  label?: string
  big?: boolean
}) {
  const l = bare ? { ...look, helmet: 'none' as const } : look,
    w = big ? 340 : 96,
    h = big ? 364 : 108
  return (
    <Picture
      className="is-bust"
      label={label}
      w={w}
      h={h}
      job={{
        key: 'bust' + w + JSON.stringify(l),
        make() {
          const { g } = sculpt(l, null, false, true),
            c = draw(g, {
              w,
              h,
              yaw: 0.5,
              pitch: 0.06,
              at: big ? [0, 1.5, 0.86] : [0, 1.62, 0.52],
              slots: colors(l),
            })
          g.dispose()
          return c
        },
      }}
    />
  )
}
export function Arm({
  tool,
  look,
  w = 220,
  h = 74,
  tint,
}: {
  tool: Tool
  look: Look
  w?: number
  h?: number
  tint?: string
}) {
  return (
    <Picture
      className="is-arm"
      w={w}
      h={h}
      job={{
        first: !!tint,
        key: ['arm', tool, w, h, tint, look.hilt, tint ? '' : colors(look).join()].join('/'),
        make() {
          const g = weaponShape(look, tool),
            c = draw(g, { w, h, yaw: Math.PI / 2, pitch: 0.12, slots: colors(look), flat: tint })
          g.dispose()
          return c
        },
      }}
    />
  )
}
export function ShipPic({ fit, w = 420, h = 200 }: { fit: Fit; w?: number; h?: number }) {
  return (
    <Picture
      className="is-ship"
      w={w}
      h={h}
      job={{
        key: ['ship', w, h, fit.hull, JSON.stringify(fit.paint)].join('/'),
        make() {
          const g = stillShip(fit.hull, fit.paint, true),
            c = draw(g, { w, h, yaw: 0.95, pitch: 0.36 })
          g.dispose()
          return c
        },
      }}
    />
  )
}
