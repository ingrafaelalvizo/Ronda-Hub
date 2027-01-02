// Five dollhouse rooms. Each one is built on first use and hidden when the players move on.
import * as T from 'three'
import type { Root, World } from '../common/stage'
import type { Sfx, Mood } from '../common/audio'
import { room } from './data'
import { badge, words } from './toys'

// Rooms are drawn at nine units half width and scaled to fit the play plane.
const W = 9.05,
  H = 10.42,
  fit = (room.w + 0.05) / W,
  B = -3.3, // back wall
  F = 5 // front edge of the floor
type Scene = {
  sky: number
  sun: [number, number, number]
  light: number
  power: number
  hemi: [number, number, number]
  exposure: number
  mood: Mood
  floor: Sfx
  build: (w: World, g: Root) => ((dt: number, t: number) => void) | void
}
function tile(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, rx = 1, ry = 1) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(rx, ry)
  t.anisotropy = 8
  return t
}
const cloth = (map: T.Texture, o: T.MeshStandardMaterialParameters = {}) =>
  new T.MeshStandardMaterial({ map, roughness: 0.85, ...o })
// Box that is open to the camera.
function shell(w: World, g: Root, wall: T.Material, side: T.Material, floor: T.Material, top: T.Material) {
  const put = (m: T.Material, sx: number, sy: number, x: number, y: number, z: number, rx = 0, ry = 0) => {
    const q = w.mesh(g, new T.PlaneGeometry(sx, sy), m)
    q.position.set(x, y, z)
    q.rotation.set(rx, ry, 0)
    q.castShadow = false
    return q
  }
  const d = F - B
  put(wall, W * 2, H, 0, H / 2, B)
  put(side, d, H, -W, H / 2, (F + B) / 2, 0, Math.PI / 2)
  put(side, d, H, W, H / 2, (F + B) / 2, 0, -Math.PI / 2)
  put(top, W * 2, d, 0, H, (F + B) / 2, Math.PI / 2)
  return put(floor, W * 2, d, 0, 0, (F + B) / 2, -Math.PI / 2)
}
// Cut edge of the dollhouse in front.
function frame(w: World, g: Root, c: number, o = {}) {
  const parts = [-1, 1].map((k) =>
    w.part(g, c, k * (W + 0.26), H / 2, (F + B) / 2, 0.44, H + 0.9, F - B, 'box', o),
  )
  parts.push(w.part(g, c, 0, H + 0.26, (F + B) / 2, W * 2 + 0.9, 0.44, F - B, 'box', o))
  parts.push(w.part(g, c, 0, -0.24, (F + B) / 2, W * 2 + 0.9, 0.46, F - B, 'box', o))
  // Solid base. Smoke and water that leave the room fall behind it.
  parts.push(
    w.part(g, new T.Color(c).multiplyScalar(0.55).getHex(), 0, -2.6, F - 0.35, W * 2 + 1.5, 4.3, 0.7, 'box', {
      ...o,
      bevel: 0.05,
    }),
  )
  // The missing front lets the light in, so the walls must not block it.
  for (const p of parts) p.castShadow = false
}
const planks = (a: string, b: string, line: string) =>
  tile(
    512,
    512,
    (g) => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? a : b
        g.fillRect(i * 64, 0, 64, 512)
        g.globalAlpha = 0.2
        g.strokeStyle = line
        for (let k = 0; k < 7; k++) {
          g.beginPath()
          const x = i * 64 + 6 + k * 8.5
          g.moveTo(x, 0)
          g.bezierCurveTo(x + 5, 170, x - 5, 330, x, 512)
          g.stroke()
        }
        g.globalAlpha = 1
        g.fillStyle = line
        g.fillRect(i * 64, 0, 2, 512)
        g.fillRect(i * 64, (i * 197) % 512, 64, 3)
      }
    },
    3,
    1.3,
  )

export const open = (id: string, w: World, g: Root) => {
  g.scale.setScalar(fit)
  return scenes[id].build(w, g)
}
export const scenes: Record<string, Scene> = {
  toys: {
    sky: 0x2b2440,
    sun: [-5, 9, 9],
    light: 0xffe7c2,
    power: 2.9,
    hemi: [0xfff1dc, 0xc98f6b, 1.35],
    exposure: 1,
    mood: 'cozy',
    floor: 'step',
    build(w, g) {
      const paper = tile(
        256,
        256,
        (c) => {
          c.fillStyle = '#f7d9a8'
          c.fillRect(0, 0, 256, 256)
          c.fillStyle = '#f2cd94'
          for (let i = 0; i < 4; i++) c.fillRect(i * 64, 0, 32, 256)
          c.fillStyle = '#e8a86a'
          for (const [x, y] of [
            [48, 40],
            [176, 40],
            [112, 168],
            [240, 168],
          ]) {
            c.beginPath()
            for (let i = 0; i < 10; i++) {
              const a = (i * Math.PI) / 5 - Math.PI / 2,
                r = i % 2 ? 6 : 14
              c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
            }
            c.fill()
          }
        },
        7,
        4,
      )
      const sidePaper = paper.clone()
      sidePaper.repeat.set(3, 4)
      shell(
        w,
        g,
        cloth(paper),
        cloth(sidePaper),
        cloth(planks('#c98a52', '#bd7d47', '#7a4a24'), { roughness: 0.45 }),
        new T.MeshStandardMaterial({ color: 0xfff4e0 }),
      )
      frame(w, g, 0x7c3f2c)
      w.part(g, 0xfff6e6, 0, 0.35, B + 0.07, W * 2, 0.7, 0.14)
      for (const k of [-1, 1]) w.part(g, 0xfff6e6, k * (W - 0.07), 0.35, (F + B) / 2, 0.14, 0.7, F - B)
      // Rug.
      const rug = w.mesh(g, new T.CylinderGeometry(3.7, 3.7, 0.05, 64), 0xe8505b, { rough: 1, detail: 0.8 })
      rug.position.set(0, 0.01, 0.9)
      for (const [r, c, y] of [
        [3.15, 0xffe3b3, 0.016],
        [2.6, 0x2f8f9d, 0.022],
        [1.2, 0xffc93c, 0.028],
      ] as const) {
        const q = w.mesh(g, new T.CylinderGeometry(r, r, 0.05, 64), c, { rough: 1, detail: 0.8 })
        q.position.set(0, y, 0.9)
      }
      // Window with a slow sky.
      const sky = tile(512, 512, (c) => {
        const f = c.createLinearGradient(0, 0, 0, 512)
        f.addColorStop(0, '#5db7f0')
        f.addColorStop(1, '#d5f1ff')
        c.fillStyle = f
        c.fillRect(0, 0, 512, 512)
        c.fillStyle = '#ffffffee'
        for (const [x, y, s] of [
          [90, 130, 1],
          [330, 90, 1.3],
          [240, 290, 0.8],
          [440, 330, 1],
        ])
          for (let i = 0; i < 5; i++) {
            c.beginPath()
            c.ellipse(x + (i - 2) * 26 * s, y + (i % 2) * -14 * s, 30 * s, 22 * s, 0, 0, 7)
            c.fill()
          }
      })
      const pane = w.mesh(
        g,
        new T.PlaneGeometry(3.6, 3.2),
        new T.MeshStandardMaterial({
          map: sky,
          emissive: 0xffffff,
          emissiveMap: sky,
          emissiveIntensity: 0.75,
          roughness: 1,
        }),
      )
      pane.position.set(-4.9, 6.7, B + 0.03)
      pane.castShadow = false
      for (const [x, y, sx, sy] of [
        [-4.9, 8.4, 4.2, 0.24],
        [-4.9, 5, 4.5, 0.3],
        [-6.8, 6.7, 0.24, 3.6],
        [-3, 6.7, 0.24, 3.6],
        [-4.9, 6.7, 0.12, 3.3],
        [-4.9, 6.7, 3.6, 0.12],
      ])
        w.part(g, 0xffffff, x, y, B + 0.14, sx, sy, 0.24)
      for (const k of [-1, 1])
        for (let i = 0; i < 4; i++)
          w.part(
            g,
            0x2f8f9d,
            -4.9 + k * (1.75 + i * 0.2),
            6.6,
            B + 0.3 + (i % 2) * 0.1,
            0.24,
            4,
            0.2,
            'tube',
            { rough: 1 },
          )
      w.part(g, 0x7c3f2c, -4.9, 8.75, B + 0.4, 5.4, 0.13, 0.13, 'box')
      // Shelves with books, blocks and a globe.
      for (const y of [4.3, 6.9]) {
        w.part(g, 0x9a5b2e, 5, y, B + 0.55, 5, 0.18, 1.1, 'box', { rough: 0.5 })
        for (const x of [3, 7]) w.part(g, 0x7c3f2c, x, y - 0.26, B + 0.4, 0.14, 0.4, 0.7)
      }
      const books = [0xe8505b, 0x3b8eea, 0xffc93c, 0x49b675, 0xa26bd8, 0xff8a3c, 0x2f8f9d]
      for (let i = 0; i < 9; i++) {
        const h = 0.9 + ((i * 37) % 5) * 0.09
        const b = w.part(g, books[i % 7], 3 + i * 0.25, 4.4 + h / 2, B + 0.5, 0.22, h, 0.7)
        if (i === 8) b.rotation.z = -0.22
      }
      for (const [x, y, c, s] of [
        [5.9, 4.68, 0x3b8eea, 'A'],
        [6.5, 4.68, 0xe8505b, 'B'],
        [6.2, 5.23, 0xffc93c, 'C'],
      ] as const) {
        w.part(g, c, x, y, B + 0.55, 0.55, 0.55, 0.55)
        const l = w.mesh(g, new T.PlaneGeometry(0.42, 0.42), words(s, '#ffffff', undefined, 128, 128))
        l.position.set(x, y, B + 0.84)
      }
      w.part(g, 0x3b8eea, 3.7, 7.55, B + 0.55, 0.95, 0.95, 0.95, 'orb', { rough: 0.3 })
      for (const [x, y] of [
        [3.55, 7.7],
        [3.9, 7.45],
        [3.65, 7.3],
      ])
        w.part(g, 0x49b675, x, y, B + 0.94, 0.36, 0.26, 0.2, 'orb')
      w.part(g, 0x7c3f2c, 3.7, 7.04, B + 0.55, 0.6, 0.1, 0.6, 'tube')
      // Toy train on the top shelf.
      for (let i = 0; i < 3; i++) {
        const x = 5.1 + i * 0.85
        w.part(g, [0xe8505b, 0xffc93c, 0x49b675][i], x, 7.3, B + 0.55, 0.7, 0.4, 0.5)
        for (const k of [-0.2, 0.2]) w.part(g, 0x2b2733, x + k, 7.1, B + 0.82, 0.24, 0.24, 0.08, 'orb')
      }
      w.part(g, 0x2b2733, 4.95, 7.66, B + 0.55, 0.16, 0.34, 0.16, 'tube')
      // Bunting.
      for (let i = 0; i < 15; i++) {
        const u = i / 14,
          m = w.mesh(g, new T.ConeGeometry(0.3, 0.55, 3), books[i % 7], { rough: 1 })
        m.scale.z = 0.12
        m.position.set(-8 + u * 16, 9.7 - Math.sin(u * Math.PI * 2) ** 2 * 0.5, B + 0.25)
        m.rotation.z = Math.PI
      }
      // Toy box and three balls.
      w.part(g, 0x3b8eea, 7.2, 0.65, B + 1, 2.6, 1.3, 1.5, 'box', { rough: 0.5, bevel: 0.08 })
      const star = w.mesh(g, new T.PlaneGeometry(1.9, 0.6), words('TOYS', '#ffe14d'))
      star.position.set(7.2, 0.66, B + 1.77)
      const lid = w.part(g, 0x2b6fc0, 7.2, 1.62, B + 0.32, 2.7, 0.16, 1.5)
      lid.rotation.x = -1.1
      for (const [x, y, c, s] of [
        [6.5, 1.45, 0xe8505b, 0.7],
        [7.3, 1.5, 0xffc93c, 0.6],
        [7.9, 1.4, 0x49b675, 0.66],
      ])
        w.part(g, c, x, y, B + 1.05, s, s, s, 'orb', { rough: 0.35 })
      return (_, t) => {
        sky.offset.x = t * 0.004
      }
    },
  },
  lab: {
    sky: 0x18222e,
    sun: [5, 11, 8],
    light: 0xf2f7ff,
    power: 2.7,
    hemi: [0xe8f3ff, 0x8fa2b8, 1.3],
    exposure: 1,
    mood: 'factory',
    floor: 'stepMetal',
    build(w, g) {
      const tiles = tile(
        256,
        256,
        (c) => {
          c.fillStyle = '#e6edf3'
          c.fillRect(0, 0, 256, 256)
          c.fillStyle = '#dbe4ec'
          c.fillRect(0, 0, 128, 128)
          c.fillRect(128, 128, 128, 128)
          c.strokeStyle = '#b6c5d2'
          c.lineWidth = 4
          c.strokeRect(0, 0, 128, 128)
          c.strokeRect(128, 128, 128, 128)
        },
        6,
        3.5,
      )
      const side = tiles.clone()
      side.repeat.set(2.7, 3.5)
      const belt = tile(
        256,
        256,
        (c) => {
          c.fillStyle = '#39404d'
          c.fillRect(0, 0, 256, 256)
          c.fillStyle = '#454d5c'
          for (let i = 0; i < 8; i++) c.fillRect(i * 32, 0, 14, 256)
          c.fillStyle = '#ffd23f'
          c.beginPath()
          c.moveTo(150, 60)
          c.lineTo(90, 128)
          c.lineTo(150, 196)
          c.lineTo(126, 196)
          c.lineTo(66, 128)
          c.lineTo(126, 60)
          c.fill()
        },
        8,
        1,
      )
      shell(
        w,
        g,
        cloth(tiles, { roughness: 0.3 }),
        cloth(side, { roughness: 0.3 }),
        cloth(belt, { roughness: 0.6 }),
        new T.MeshStandardMaterial({ color: 0xcfd9e3 }),
      )
      frame(w, g, 0x2f3d4f, { metal: 0.5, rough: 0.4 })
      for (let i = -9; i < 9; i++)
        w.part(g, i % 2 ? 0xffd23f : 0x22222a, i + 0.5, 0.25, B + 0.08, 1, 0.5, 0.14)
      // Giant impact target.
      const mark = w.mesh(
        g,
        new T.CircleGeometry(2.5, 64),
        new T.MeshStandardMaterial({ map: badge(), transparent: true, roughness: 0.6 }),
      )
      mark.position.set(0, 4.9, B + 0.05)
      mark.castShadow = false
      // Observation window with two scientists.
      w.part(g, 0x2f3d4f, -5.9, 6.6, B + 0.1, 4.6, 2.9, 0.3)
      w.part(g, 0x0e2236, -5.9, 6.6, B + 0.24, 4.2, 2.5, 0.1, 'box', { rough: 0.1 })
      const heads: Root[] = []
      for (const [x, c] of [
        [-6.8, 0xffd9b8],
        [-5, 0xb97a50],
      ]) {
        const s = w.group(g, x, 5.6, B + 0.4)
        w.part(s, 0xffffff, 0, 0.35, 0, 1, 0.9, 0.2, 'orb')
        w.part(s, c, 0, 1.15, 0, 0.72, 0.76, 0.24, 'orb')
        w.part(s, 0x3a2b24, 0, 1.46, 0, 0.76, 0.36, 0.26, 'orb')
        for (const k of [-0.15, 0.15])
          w.part(s, 0x9fe3ff, k, 1.17, 0.12, 0.24, 0.24, 0.06, 'orb', { rough: 0.1, glow: 0.5 })
        w.part(s, 0xe9d7ae, 0.5, 0.4, 0.12, 0.42, 0.56, 0.04)
        heads.push(s)
      }
      // Monitors.
      const dots: T.Mesh[] = []
      for (const [x, y] of [
        [4.3, 7.3],
        [6.9, 7.3],
        [5.6, 5.5],
      ]) {
        w.part(g, 0x2b3442, x, y, B + 0.3, 2.3, 1.5, 0.4, 'box', { rough: 0.35 })
        w.part(g, 0x0c2a33, x, y, B + 0.51, 2, 1.2, 0.04, 'box', { glow: 0.6 })
        for (let i = 0; i < 12; i++)
          dots.push(
            w.part(g, 0x54f0c0, x - 0.88 + i * 0.16, y, B + 0.55, 0.1, 0.3, 0.02, 'box', {
              glow: 1.8,
              bevel: 0,
            }),
          )
      }
      for (const k of [-1, 1]) {
        w.part(g, 0xffb02e, k * (W - 0.35), 2.2, B + 1, 0.5, 4.4, 0.5, 'box', { rough: 0.4 })
        w.part(g, 0xffb02e, k * (W - 1.15), 4.3, B + 1, 1.9, 0.42, 0.42, 'box', { rough: 0.4 })
        w.part(g, 0x3a3d49, k * (W - 0.35), 4.3, B + 1, 0.8, 0.8, 0.8, 'orb', { metal: 0.6 })
        w.part(g, 0x3a3d49, k * (W - 2.1), 3.9, B + 1, 0.3, 0.7, 0.3, 'tube', { metal: 0.6 })
      }
      for (const x of [-5, 0, 5]) w.part(g, 0xffffff, x, H - 0.1, -0.5, 3, 0.16, 0.6, 'box', { glow: 1.5 })
      return (dt, t) => {
        belt.offset.x = (belt.offset.x + dt * 1.6 * 0.442) % 1
        heads.forEach((h, i) => (h.position.y = 5.6 + Math.sin(t * 1.4 + i * 2) * 0.05))
        dots.forEach(
          (d, i) => (d.scale.y = 0.12 + Math.abs(Math.sin(t * (1.3 + (i % 5) * 0.4) + i * 0.8)) * 0.8),
        )
      }
    },
  },
  rink: {
    sky: 0x0e1c3a,
    sun: [-3, 12, 7],
    light: 0xe8f4ff,
    power: 2.6,
    hemi: [0xd3ecff, 0x7fa8d8, 1.25],
    exposure: 1,
    mood: 'party',
    floor: 'glass',
    build(w, g) {
      const iceMap = tile(512, 512, (c) => {
        c.fillStyle = '#cfeefb'
        c.fillRect(0, 0, 512, 512)
        c.strokeStyle = '#ffffffb0'
        for (let i = 0; i < 46; i++) {
          c.lineWidth = 1 + (i % 3)
          c.beginPath()
          c.arc((i * 137) % 512, (i * 211) % 512, 40 + ((i * 53) % 130), i, i + 0.9)
          c.stroke()
        }
        c.fillStyle = '#e8505b'
        c.fillRect(250, 0, 12, 512)
      })
      const night = tile(256, 512, (c) => {
        const f = c.createLinearGradient(0, 0, 0, 512)
        f.addColorStop(0, '#16285a')
        f.addColorStop(1, '#3d74b8')
        c.fillStyle = f
        c.fillRect(0, 0, 256, 512)
      })
      shell(
        w,
        g,
        cloth(night),
        cloth(night),
        cloth(iceMap, { roughness: 0.06, metalness: 0.05 }),
        new T.MeshStandardMaterial({ color: 0x14244e }),
      )
      frame(w, g, 0xe9f4ff, { rough: 0.3 })
      // Crowd on the stands.
      const colors = [0xe8505b, 0xffc93c, 0x49b675, 0xa26bd8, 0xff8a3c, 0x54d6ff],
        fans: Root[] = []
      for (let r = 0; r < 3; r++) {
        w.part(g, 0x274a86, 0, 2.5 + r * 1.1, B + 1 - r * 0.45, W * 2, 1.1, 0.5)
        for (let i = 0; i < 12; i++) {
          const f = w.group(g, -8.1 + i * 1.47 + (r % 2) * 0.5, 3.3 + r * 1.1, B + 1 - r * 0.45)
          w.part(f, colors[(i * 5 + r) % 6], 0, 0, 0, 0.66, 0.8, 0.4, 'orb')
          w.part(f, [0xffd9b8, 0xb97a50, 0xf0c090][(i + r) % 3], 0, 0.5, 0.04, 0.46, 0.46, 0.4, 'orb')
          w.part(f, colors[(i * 3 + r + 2) % 6], 0, 0.67, 0.02, 0.5, 0.24, 0.44, 'orb')
          fans.push(f)
        }
      }
      // Boards.
      w.part(g, 0xffffff, 0, 1.05, B + 1.35, W * 2, 2.1, 0.2, 'box', { rough: 0.25 })
      w.part(g, 0x3b8eea, 0, 2.14, B + 1.35, W * 2, 0.16, 0.3)
      w.part(g, 0xffc93c, 0, 0.14, B + 1.47, W * 2, 0.28, 0.06)
      ;[
        ['OUCH! COLA', '#e8505b'],
        ['SOFT LANDINGS LTD', '#2b6fc0'],
        ['STITCH & SONS', '#3b8f5a'],
      ].forEach(([s, c], i) => {
        const m = w.mesh(g, new T.PlaneGeometry(4.6, 1.15), words(s, c))
        m.position.set(-5.7 + i * 5.7, 1.15, B + 1.47)
        m.castShadow = false
      })
      // Icicles and lights.
      for (let i = 0; i < 28; i++) {
        const h = 0.4 + ((i * 29) % 11) * 0.09,
          m = w.part(
            g,
            0xd8f4ff,
            -8.7 + i * 0.645,
            H - h / 2,
            B + 0.5 + ((i * 7) % 5) * 0.4,
            0.22,
            h,
            0.22,
            'cone',
            { rough: 0.05, opacity: 0.85 },
          )
        m.rotation.z = Math.PI
      }
      for (let i = 0; i < 11; i++)
        w.part(
          g,
          colors[i % 6],
          -8 + i * 1.6,
          8.6 - Math.abs(Math.sin(i * 0.9)) * 0.35,
          B + 0.6,
          0.2,
          0.26,
          0.2,
          'orb',
          { glow: 2.4 },
        )
      return (_, t) =>
        fans.forEach(
          (f, i) =>
            (f.position.y = 3.3 + Math.floor(i / 12) * 1.1 + Math.max(0, Math.sin(t * 5 - i * 0.52)) * 0.22),
        )
    },
  },
  castle: {
    sky: 0x6cc6ff,
    sun: [-6, 10, 8],
    light: 0xfff3d6,
    power: 3,
    hemi: [0xe6f6ff, 0xffb5c9, 1.4],
    exposure: 1,
    mood: 'market',
    floor: 'pop',
    build(w, g) {
      const rubber = { rough: 0.16 }
      const plain = new T.MeshStandardMaterial({
        color: 0x8fd8ff,
        emissive: 0x6cc6ff,
        emissiveIntensity: 0.5,
      })
      const hills = w.mesh(g, new T.PlaneGeometry(60, 30), plain)
      hills.position.set(0, 8, -12)
      hills.castShadow = false
      for (const [x, y, s] of [
        [-7, 9.4, 1.2],
        [5.5, 8.5, 1.4],
        [0, 10.4, 1],
      ])
        for (let i = 0; i < 4; i++)
          w.part(g, 0xffffff, x + i * 1.1 * s, y + (i % 2) * 0.4, -10, 1.9 * s, 1.3 * s, 0.6, 'orb', {
            rough: 1,
            glow: 0.25,
          })
      // Inflated floor.
      for (let i = 0; i < 16; i++) {
        const m = w.mesh(
          g,
          new T.CapsuleGeometry(0.62, F - B - 1, 8, 20),
          i % 2 ? 0xff5d8f : 0xffc93c,
          rubber,
        )
        m.rotation.x = Math.PI / 2
        m.position.set(-8.55 + i * 1.14, -0.55, (F + B) / 2)
      }
      // Wall of tubes with windows of sky between the battlements.
      for (let i = 0; i < 15; i++) {
        const tall = i % 2 ? 6.6 : 5.6,
          m = w.mesh(g, new T.CapsuleGeometry(0.64, tall, 8, 22), [0x8b6bff, 0x54c6ff][i % 2], rubber)
        m.position.set(-8.4 + i * 1.2, tall / 2, B - 0.3)
      }
      for (const k of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const m = w.mesh(g, new T.CapsuleGeometry(0.62, 8.8, 8, 20), i % 2 ? 0xff5d8f : 0xffc93c, rubber)
          m.position.set(k * (W + 0.56), 4.9, B + 0.7 + i * 1.15)
        }
        const roof = w.mesh(g, new T.ConeGeometry(1.5, 2, 28), 0xe8505b, rubber)
        roof.position.set(k * (W - 0.4), 8.6, B - 0.6)
        w.part(g, 0xffe9a8, k * (W - 0.4), 6.6, B - 0.6, 1.9, 2.4, 1.9, 'tube', rubber)
        w.part(g, 0x54c6ff, k * (W - 0.4), 6.8, B + 0.38, 0.6, 0.9, 0.2, 'orb', rubber)
      }
      for (let i = 0; i < 16; i++) {
        const m = w.mesh(g, new T.CapsuleGeometry(0.5, F - B - 1, 6, 16), i % 2 ? 0x54c6ff : 0x8b6bff, rubber)
        m.rotation.x = Math.PI / 2
        m.position.set(-8.55 + i * 1.14, H + 0.5, (F + B) / 2)
      }
      const face = w.group(g, 0, 3.7, B + 0.5)
      for (const k of [-1, 1]) {
        w.part(face, 0xffffff, k * 0.8, 0.6, 0, 0.9, 1.1, 0.3, 'orb', rubber)
        w.part(face, 0x22222a, k * 0.72, 0.5, 0.14, 0.4, 0.5, 0.12, 'orb', rubber)
      }
      const smile = w.mesh(face, new T.TorusGeometry(0.9, 0.14, 10, 30, Math.PI), 0xe8505b, rubber)
      smile.rotation.z = Math.PI
      const flags: Root[] = []
      for (const k of [-1, 1]) {
        const f = w.group(g, k * (W - 0.4), 9.9, B - 0.6)
        w.part(f, 0xffffff, 0, 0, 0, 0.06, 1, 0.06, 'tube')
        w.part(f, 0xffe14d, 0.34, 0.3, 0, 0.66, 0.36, 0.04)
        flags.push(f)
      }
      return (_, t) => {
        face.scale.setScalar(1 + Math.sin(t * 2) * 0.02)
        flags.forEach((f, i) => (f.rotation.y = Math.sin(t * 3 + i) * 0.5))
      }
    },
  },
  moon: {
    sky: 0x05060f,
    sun: [7, 8, 8],
    light: 0xfff6e0,
    power: 3.4,
    hemi: [0x9fb4ff, 0x4a4560, 0.9],
    exposure: 1.05,
    mood: 'space',
    floor: 'thud',
    build(w, g) {
      const stars = tile(1024, 512, (c) => {
        c.fillStyle = '#070918'
        c.fillRect(0, 0, 1024, 512)
        for (const [x, y, r, s] of [
          [260, 200, 260, '#3b2a7a66'],
          [760, 330, 300, '#0f4a7a55'],
        ] as const) {
          const f = c.createRadialGradient(x, y, 0, x, y, r)
          f.addColorStop(0, s)
          f.addColorStop(1, '#00000000')
          c.fillStyle = f
          c.fillRect(0, 0, 1024, 512)
        }
        for (let i = 0; i < 420; i++) {
          c.fillStyle = ['#ffffff', '#cfe2ff', '#ffe9c2'][i % 3]
          c.globalAlpha = 0.3 + ((i * 7) % 10) / 14
          const r = i % 23 === 0 ? 2.4 : 1
          c.beginPath()
          c.arc((i * 397) % 1024, (i * 263) % 512, r, 0, 7)
          c.fill()
        }
      })
      const sky = w.mesh(g, new T.PlaneGeometry(60, 30), new T.MeshBasicMaterial({ map: stars }))
      sky.position.set(0, 8, -14)
      sky.castShadow = false
      const earth = w.group(g, -4.6, 7.2, -11)
      w.part(earth, 0x2f7de0, 0, 0, 0, 4, 4, 4, 'orb', { rough: 0.5, glow: 0.12 })
      for (const [x, y, sx, sy] of [
        [-0.7, 0.7, 1.5, 1.1],
        [0.6, -0.3, 1.2, 1.5],
        [-0.5, -1, 1.1, 0.7],
      ])
        w.part(earth, 0x49b675, x, y, 1.35, sx, sy, 0.9, 'orb')
      for (const [x, y] of [
        [0.3, 1.1],
        [-0.9, -0.1],
        [0.5, -1.2],
      ])
        w.part(earth, 0xffffff, x, y, 1.6, 1.6, 0.3, 0.6, 'orb', { rough: 1 })
      // Regolith floor.
      const dust = tile(
        512,
        512,
        (c) => {
          c.fillStyle = '#9a97a8'
          c.fillRect(0, 0, 512, 512)
          for (let i = 0; i < 900; i++) {
            c.fillStyle = i % 2 ? '#8c889b' : '#a9a6b6'
            c.fillRect((i * 173) % 512, (i * 311) % 512, 2 + (i % 5), 2 + (i % 3))
          }
        },
        3,
        1.4,
      )
      const ground = w.mesh(g, new T.PlaneGeometry(50, F + 14), cloth(dust, { roughness: 1 }))
      ground.rotation.x = -Math.PI / 2
      ground.position.set(0, 0, (F - 14) / 2)
      for (const [x, z, r] of [
        [-5, -1.6, 1.2],
        [4.4, -2.4, 1.5],
        [0.5, -6, 2.4],
        [7, 1.6, 0.8],
        [-2, 2.8, 0.7],
        [-10, -7, 2.2],
        [10, -8, 2.6],
      ]) {
        const m = w.mesh(g, new T.TorusGeometry(r, r * 0.2, 10, 36), 0xa5a2b3, { rough: 1, detail: 0.8 })
        m.rotation.x = Math.PI / 2
        m.scale.z = 0.5
        m.position.set(x, -0.02, z)
        const d = w.mesh(g, new T.CircleGeometry(r, 30), 0x6d6a7c, { rough: 1 })
        d.rotation.x = -Math.PI / 2
        d.position.set(x, 0.012, z)
      }
      // Dome ribs and glass.
      for (const x of [-9, -4.5, 0, 4.5, 9])
        w.part(g, 0xe9edf6, x, H / 2, B + 0.1, 0.2, H, 0.24, 'box', { metal: 0.4, rough: 0.35 })
      for (const y of [3.6, 7.2])
        w.part(g, 0xe9edf6, 0, y, B + 0.1, W * 2, 0.16, 0.22, 'box', { metal: 0.4, rough: 0.35 })
      frame(w, g, 0xe9edf6, { metal: 0.3, rough: 0.35 })
      for (const k of [-1, 1]) {
        w.part(g, 0xc4cbd9, k * (W + 0.02), H / 2, (F + B) / 2, 0.1, H, F - B, 'box', {
          metal: 0.3,
          rough: 0.4,
        })
        for (const z of [-1.8, 0.4, 2.6]) {
          const m = w.mesh(g, new T.TorusGeometry(0.8, 0.12, 10, 32), 0xff8a3c, { rough: 0.4 })
          m.position.set(k * (W - 0.08), 5.6, z)
          m.rotation.y = Math.PI / 2
          w.part(g, 0x101633, k * (W - 0.05), 5.6, z, 0.06, 1.5, 1.5, 'orb', { rough: 0.05 })
        }
      }
      // Lander and flag.
      const l = w.group(g, 5.6, 0, -6.2)
      w.part(l, 0xffc93c, 0, 1.6, 0, 2.4, 1.3, 2.2, 'gem', { metal: 0.7, rough: 0.35 })
      w.part(l, 0xe9edf6, 0, 2.7, 0, 1.7, 1.5, 1.7, 'orb', { rough: 0.3 })
      w.part(l, 0x101633, 0, 2.8, 0.75, 0.7, 0.6, 0.3, 'orb', { rough: 0.05 })
      for (const k of [-1, 1]) {
        w.part(l, 0x9aa2b1, k * 1.4, 0.7, 0.4, 0.14, 1.7, 0.14, 'tube', { metal: 0.6 }).rotation.z = k * 0.5
        w.part(l, 0x9aa2b1, k * 1.85, 0.06, 0.4, 0.7, 0.1, 0.7, 'tube', { metal: 0.6 })
      }
      w.part(g, 0xe9edf6, -3.9, 1.5, -5.4, 0.08, 3, 0.08, 'tube')
      const flag = w.mesh(
        g,
        new T.PlaneGeometry(1.7, 1),
        words('SOFT LANDING', '#ffffff', '#1fae9f', 512, 300),
      )
      flag.position.set(-3.02, 2.5, -5.4)
      return (_, t) => {
        earth.rotation.y = Math.sin(t * 0.05) * 0.3
      }
    },
  },
}
// The safety record. It resets a lot.
export class Sign {
  private g: CanvasRenderingContext2D
  private map: T.CanvasTexture
  private shown = ''
  group: Root
  constructor(w: World) {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 300
    this.g = c.getContext('2d')!
    this.map = new T.CanvasTexture(c)
    this.map.colorSpace = T.SRGBColorSpace
    this.group = w.group(w.scene, 0.1, 6.95, B * fit + 0.3)
    this.group.scale.setScalar(fit)
    w.part(this.group, 0x2b2733, 0, 0, -0.05, 3.5, 2.1, 0.12)
    const m = w.mesh(
      this.group,
      new T.PlaneGeometry(3.3, 1.93),
      new T.MeshStandardMaterial({ map: this.map, roughness: 0.5 }),
    )
    m.position.z = 0.03
    m.castShadow = false
  }
  set(seconds: number, best: number) {
    const text = Math.floor(seconds) + '/' + Math.floor(best)
    if (text === this.shown) return
    this.shown = text
    const { g } = this
    g.fillStyle = '#fffaf0'
    g.fillRect(0, 0, 512, 300)
    g.fillStyle = '#1f8f63'
    g.fillRect(0, 0, 512, 62)
    g.textAlign = 'center'
    g.fillStyle = '#fff'
    g.font = "800 40px 'Barlow Condensed','Outfit Variable',sans-serif"
    g.fillText('SECONDS WITHOUT AN ACCIDENT', 256, 46)
    g.fillStyle = seconds < 1 ? '#d8342b' : '#22222a'
    g.font = "800 158px 'Barlow Condensed','Outfit Variable',sans-serif"
    g.fillText(String(Math.floor(seconds)), 256, 204)
    g.fillStyle = '#6d6a7c'
    g.font = "700 38px 'Barlow Condensed','Outfit Variable',sans-serif"
    g.fillText('RECORD ' + Math.floor(best), 256, 268)
    this.map.needsUpdate = true
  }
}
