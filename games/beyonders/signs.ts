// Every word, icon, arrow and painted line on a deck, drawn in one call from one small distance field picture.
import * as T from 'three'
import type { SpotKind } from './data'
import { services } from './services'

export type Mark = {
  m: T.Matrix4
  name: string // 'word:jobs', 'icon:jobs', 'both:jobs', 'arrow', 'solid' or any text that is in `texts`
  h: number
  w?: number // width of 'solid', widest allowed for words
  color: number
  glow: number
  align: -1 | 0 | 1
  float?: boolean // turns toward the viewer
  rise?: number // metres above the anchor, grows together with the sign
}
export type Floor = { pts: { x: number; z: number }[]; color: number; w: number }

// Outlines on a 24 by 24 grid, the same ones the panels use (lucide, ISC licence).
const icons: Record<string, string> = {
  rocket:
    'M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2zM9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15l-3-3',
  wrench:
    'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z',
  'log-in': 'm10 17 5-5-5-5M15 12H3M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4',
  target:
    'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M18 12a6 6 0 1 1-12 0a6 6 0 1 1 12 0M13 12a1 1 0 1 1-2 0a1 1 0 1 1 2 0',
  crosshair: 'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M22 12h-4M6 12H2M12 6V2M12 22v-4',
  shirt:
    'M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z',
  cross:
    'M4 9a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h4a1 1 0 0 1 1 1v4a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2v-4a1 1 0 0 1 1-1h4a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-4a1 1 0 0 1-1-1V4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4a1 1 0 0 1-1 1z',
  martini: 'M8 22h8M12 11v11M19 3l-7 8-7-8Z',
  music: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0M21 16a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  'gamepad-2':
    'M6 11h4M8 9v4M15 12h.01M18 10h.01M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z',
  map: 'M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0zM15 5.764v15M9 3.236v15',
  coins:
    'M13.744 17.736a6 6 0 1 1-7.48-7.48M15 6h1v4M6.134 14.768l.866-.5 2 3.464M22 8a6 6 0 1 1-12 0a6 6 0 1 1 12 0',
  lock: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM7 11V7a5 5 0 0 1 10 0v4',
  package:
    'M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73zM12 22V12M3.29 7L12 12L20.71 7M7.5 4.27l9 5.15',
  bed: 'M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9',
  arrow: 'M4 12l8-8l8 8M12 4v17',
}
const texts = ['CONCORD', 'LANTERN', 'SYNOD', 'HANGAR', ...'0123456789']
const size = 512,
  row = 42,
  cap = 30, // letter height in the picture
  face = `"Barlow Condensed", "Bahnschrift", "DIN Condensed", "Arial Narrow", Arial, sans-serif`
type Cell = { u: number; v: number; w: number; h: number; aspect: number }
let atlas: { map: T.DataTexture; cells: Map<string, Cell> } | undefined

// Distance to the nearest lit pixel along one line, run over columns and then rows.
function sweep(
  f: Float64Array,
  n: number,
  from: number,
  step: number,
  v: Int32Array,
  z: Float64Array,
  d: Float64Array,
) {
  let k = 0
  v[0] = 0
  z[0] = -1e20
  z[1] = 1e20
  for (let q = 1; q < n; q++) {
    const at = f[from + q * step] + q * q
    let s = 0
    do {
      const r = v[k]
      s = (at - f[from + r * step] - r * r) / (q - r) / 2
    } while (s <= z[k] && --k > -1)
    k++
    v[k] = q
    z[k] = s
    z[k + 1] = 1e20
  }
  k = 0
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++
    const r = v[k]
    d[q] = (q - r) * (q - r) + f[from + r * step]
  }
  for (let q = 0; q < n; q++) f[from + q * step] = d[q]
}
function draw() {
  if (atlas) return atlas
  const k = 2,
    n = size * k,
    canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const g = canvas.getContext('2d', { willReadFrequently: true })!,
    cells = new Map<string, Cell>()
  g.fillStyle = '#000'
  g.fillRect(0, 0, n, n)
  g.scale(k, k)
  g.fillStyle = g.strokeStyle = '#fff'
  g.lineCap = g.lineJoin = 'round'
  g.textBaseline = 'alphabetic'
  let x = 0,
    y = 0
  const place = (name: string, w: number, paint: (x: number, y: number) => void) => {
    if (x + w > size) {
      x = 0
      y += row
    }
    cells.set(name, { u: x / size, v: y / size, w: w / size, h: row / size, aspect: w / row })
    paint(x, y)
    x += w
  }
  g.font = '700 42px ' + face
  const words = [
    ...Object.entries(services).map(([k, s]) => ['word:' + k, s.label]),
    ...texts.map((t) => [t, t]),
  ]
  for (const [name, text] of words) {
    const w = Math.min(230, g.measureText(text).width + text.length * 1.5)
    place(name, Math.ceil(w) + 12, (x, y) => {
      g.save()
      g.beginPath()
      g.rect(x, y, w + 12, row)
      g.clip()
      if ('letterSpacing' in g) g.letterSpacing = '1.5px'
      g.fillText(text, x + 6, y + (row + cap) / 2, w)
      g.restore()
    })
  }
  const seen = new Set(Object.values(services).map((s) => s.icon))
  for (const name of [...seen, 'arrow'])
    place(name, row, (x, y) => {
      g.save()
      g.translate(x + 6, y + 6)
      g.scale((row - 12) / 24, (row - 12) / 24)
      g.lineWidth = name === 'arrow' ? 4 : 2.5
      const p = new Path2D(icons[name])
      g.stroke(p)
      if (name === 'cross') g.fill(p)
      g.restore()
    })
  const px = g.getImageData(0, 0, n, n).data,
    inside = new Float64Array(n * n),
    outside = new Float64Array(n * n),
    a = new Int32Array(n),
    b = new Float64Array(n + 1),
    c = new Float64Array(n)
  for (let i = 0; i < n * n; i++) {
    const t = px[i * 4] / 255
    outside[i] = t >= 0.5 ? 0 : 1e12
    inside[i] = t >= 0.5 ? 1e12 : 0
  }
  for (const f of [inside, outside]) {
    for (let i = 0; i < n; i++) sweep(f, n, i, n, a, b, c)
    for (let i = 0; i < n; i++) sweep(f, n, i * n, 1, a, b, c)
  }
  const out = new Uint8Array(size * size)
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      let s = 0
      for (let q = 0; q < k; q++)
        for (let p = 0; p < k; p++) {
          const at = (j * k + q) * n + i * k + p
          s += Math.sqrt(inside[at]) - Math.sqrt(outside[at])
        }
      out[j * size + i] = Math.max(0, Math.min(255, 128 + (s / k / k / k) * 21))
    }
  const map = new T.DataTexture(out, size, size, T.RedFormat)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 8
  map.needsUpdate = true
  return (atlas = { map, cells })
}

// One quad list for a whole deck. Words keep their own width, so this needs the picture first.
export function signGeometry(marks: Mark[], floors: Floor[]): T.BufferGeometry {
  const { cells } = draw(),
    P: number[] = [],
    U: number[] = [],
    C: number[] = [],
    B: number[] = [],
    I: number[] = [],
    v = new T.Vector3(),
    o = new T.Vector3(),
    col = new T.Color()
  const quad = (q: Mark, x: number, w: number, cell?: Cell) => {
    const n = P.length / 3
    col.setHex(q.color).multiplyScalar(q.glow)
    o.setFromMatrixPosition(q.m)
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      v.set(x + a * w, (b - 0.5) * q.h, 0)
      if (q.float) {
        P.push(o.x, o.y, o.z)
        B.push(v.x, v.y + (q.rise ?? 0))
      } else {
        v.applyMatrix4(q.m)
        P.push(v.x, v.y, v.z)
        B.push(0, 0)
      }
      // Solid paint reads a spot far outside the picture.
      U.push(cell ? cell.u + a * cell.w : -1, cell ? cell.v + (1 - b) * cell.h : -1)
      C.push(col.r, col.g, col.b)
    }
    I.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  for (const q of marks) {
    if (q.name === 'solid') {
      quad(q, -(q.w ?? q.h) / 2, q.w ?? q.h)
      continue
    }
    const [how, kind] = q.name.split(':') as [string, SpotKind | undefined],
      icon = kind && services[kind]?.icon,
      parts = (
        how === 'icon'
          ? [icon]
          : how === 'both'
            ? [icon, 'word:' + kind]
            : /^\d+$/.test(q.name)
              ? [...q.name]
              : [q.name]
      )
        .map((n) => cells.get(n ?? ''))
        .filter((c) => c !== undefined),
      long = parts.reduce((s, c) => s + c.aspect * q.h * 0.96, 0),
      fit = q.w ? Math.min(1, q.w / long) : 1,
      wide = long * fit,
      slim = fit < 1 ? { ...q, h: q.h * fit } : q
    let x = q.align < 0 ? 0 : q.align > 0 ? -wide : -wide / 2
    for (const c of parts) {
      quad(slim, x, c.aspect * slim.h, c)
      x += c.aspect * slim.h * 0.96
    }
  }
  // Painted lines with mitred corners.
  for (const f of floors) {
    const { pts, w } = f
    col.setHex(f.color).multiplyScalar(0.6)
    const first = P.length / 3
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)],
        la = Math.hypot(p.x - a.x, p.z - a.z) || 1,
        lb = Math.hypot(b.x - p.x, b.z - p.z) || 1,
        ax = i ? (p.x - a.x) / la : (b.x - p.x) / lb,
        az = i ? (p.z - a.z) / la : (b.z - p.z) / lb,
        bx = i < pts.length - 1 ? (b.x - p.x) / lb : ax,
        bz = i < pts.length - 1 ? (b.z - p.z) / lb : az,
        nx = -(az + bz),
        nz = ax + bx,
        k = w / Math.max(0.5, (nx * nx + nz * nz) / 2)
      for (const s of [-0.5, 0.5]) {
        P.push(p.x + nx * k * s, 0.016, p.z + nz * k * s)
        U.push(-1, -1)
        B.push(0, 0)
        C.push(col.r, col.g, col.b)
      }
      if (i) {
        const n = first + i * 2
        I.push(n - 2, n, n - 1, n - 1, n, n + 1)
      }
    })
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(U, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(C, 3))
  g.setAttribute('board', new T.Float32BufferAttribute(B, 2))
  g.setIndex(I)
  return g
}
export const signMaterial = (power: { value: number }, air: { haze: T.Color; thick: number }) =>
  new T.ShaderMaterial({
    uniforms: {
      map: { value: draw().map },
      power,
      haze: { value: air.haze },
      thick: { value: air.thick },
    },
    side: T.DoubleSide,
    alphaToCoverage: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -6,
    vertexShader: `attribute vec3 color; attribute vec2 board; varying vec2 u; varying vec3 c; varying float far;
      void main(){ u = uv; c = color; vec4 m = modelViewMatrix * vec4(position, 1.); far = -m.z;
        if (board.x != 0. || board.y != 0.) {
          // Floating signs grow a little with distance and step aside when somebody stands at the desk.
          float k = (1. + clamp((far - 12.) * .028, 0., 1.5)) * smoothstep(.9, 2.2, far);
          m.xyz += (viewMatrix * vec4(0., 1., 0., 0.)).xyz * board.y * k + vec3(board.x * k, 0., 0.);
        }
        gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform sampler2D map; uniform float power, thick; uniform vec3 haze; varying vec2 u; varying vec3 c; varying float far;
      void main(){ float a = 1.;
        if (u.x > -.5) { float d = texture2D(map, u).r, w = max(fwidth(d), .004); a = clamp((d - .5) / w + .5, 0., 1.); if (a < .02) discard; }
        gl_FragColor = vec4(mix(haze, c * power, exp(-far * thick * .5)), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
