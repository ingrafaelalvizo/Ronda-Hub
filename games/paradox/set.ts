// Static scenery of a chamber: structure, wall, lights and the machine hall behind the windows.
import * as T from 'three'
import type { Root, World } from '../common/stage'
import { rng } from '../common/net'
import { at, solidTile, tile, type Chamber } from './format'
import { fuse, hoop, put, rod, slab } from './shapes'

export const front = 0.8,
  back = -2.4
export const signals: Record<string, number> = {
  a: 0x4fd8ff,
  b: 0xffb13d,
  c: 0x7cf07a,
  d: 0xff6fae,
  e: 0xb58bff,
  f: 0xffe45c,
  g: 0x5effd1,
  h: 0xff7d4f,
  i: 0x8fa8ff,
  j: 0xf2f5ff,
}
let soft: T.Texture | undefined
// Round falloff used by every fake light pool.
export function softTexture() {
  if (soft) return soft
  const c = document.createElement('canvas'),
    g = c.getContext('2d')!
  c.width = c.height = 128
  const f = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [k, a] of [
    [0, 1],
    [0.2, 0.62],
    [0.45, 0.24],
    [0.75, 0.05],
    [1, 0],
  ])
    f.addColorStop(k, `rgba(255,255,255,${a})`)
  g.fillStyle = f
  g.fillRect(0, 0, 128, 128)
  soft = new T.CanvasTexture(c)
  soft.addEventListener('dispose', () => (soft = undefined))
  return soft
}
export function pool(
  parent: Root,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  alpha = 0.3,
) {
  const m = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      map: softTexture(),
      color,
      transparent: true,
      opacity: alpha,
      blending: T.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  )
  m.position.set(x, y, z)
  m.renderOrder = 6
  parent.add(m)
  return m
}
const shaft = {
  vertexShader:
    'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 vUv; uniform vec3 color; uniform float power, clock, seed;
    void main(){ float x = abs(vUv.x - .5) * 2., wide = mix(1., .3, vUv.y); float e = smoothstep(wide, wide * .1, x);
      float dust = .8 + .2 * sin(vUv.x * 21. + clock * .23 + seed) * sin(vUv.x * 9. - clock * .17 + seed * 2.);
      gl_FragColor = vec4(color * e * dust * pow(vUv.y, 1.6) * power, 1.); }`,
}
export type Set = { group: Root; update: (t: number, dt: number) => void; dispose: () => void }
const decal = (text: string, sub: string, color: string) => {
  const c = document.createElement('canvas'),
    g = c.getContext('2d')!
  c.width = 1024
  c.height = 512
  const face = (weight: number, size: number) =>
    (g.font = `${weight} ${size}px 'Barlow Condensed','Outfit Variable',sans-serif`)
  g.fillStyle = color
  g.textBaseline = 'alphabetic'
  sub = sub.toUpperCase()
  if (text) {
    face(800, 400)
    g.fillText(text, 10, 350)
    g.fillRect(14, 392, Math.max(320, g.measureText(text).width - 10), 9)
    face(700, 58)
    g.fillText(sub, 14, 462)
  } else {
    // A chamber without a number shows its name instead, shrunk to fit.
    face(800, 170)
    face(800, Math.min(170, (170 * 990) / g.measureText(sub).width))
    g.fillText(sub, 14, 350)
    g.fillRect(14, 392, 320, 9)
  }
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
const setup = (w: World, c: Chamber) => {
  const own: { dispose: () => void }[] = [],
    group = w.group(w.scene)
  const solid = (x: number, y: number) => x < 0 || y < 0 || x >= c.w || y >= c.h || !!solidTile[at(c, x, y)]
  const mass = (x: number, y: number) =>
    x < 0 || y < 0 || x >= c.w || y >= c.h || (solid(x, y) && at(c, x, y) !== tile.glass)
  return {
    r: rng(c.name.length * 7919 + c.w * 131 + c.h),
    trim: new T.Color(c.hue).lerp(new T.Color(0xffffff), 0.12).getHex(),
    own,
    group,
    solid,
    mass,
    clean() {
      for (const o of own) o.dispose()
      group.removeFromParent()
      group.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose()
          for (const m of [o.material].flat()) m.dispose()
        }
      })
    },
  }
}
// Batch everything that `make` adds to the terrain. The result removes exactly those batches.
export function batch(w: World, make: () => void) {
  const before = new Set(w.terrain.children)
  make()
  w.bake()
  const mine = w.terrain.children.filter((o) => !before.has(o))
  return () => {
    for (const o of mine) {
      o.removeFromParent()
      if (o instanceof T.InstancedMesh) {
        ;(o.material as T.Material).dispose()
        o.dispose()
      }
    }
  }
}
// Walls, floors, gels, ladders, glass and acid.
export function structure(w: World, c: Chamber, clock: { value: number }): Set {
  const { r, trim, own, group, solid, mass, clean } = setup(w, c),
    t = w.terrain

  // ── Structure ──
  const used = new Uint8Array(c.w * c.h),
    deep = front - back
  const shades = [0x232b3c, 0x262f42, 0x1f2636, 0x2a3347]
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++) {
      if (used[y * c.w + x] || !mass(x, y)) continue
      let wide = 1,
        tall = 1
      const span = 3 + Math.floor(r() * 4),
        rise = 2 + Math.floor(r() * 3)
      while (wide < span && x + wide < c.w && mass(x + wide, y) && !used[y * c.w + x + wide]) wide++
      const row = (k: number) => {
        for (let i = 0; i < wide; i++) if (k >= c.h || !mass(x + i, k) || used[k * c.w + x + i]) return false
        return true
      }
      while (tall < rise && row(y + tall)) tall++
      for (let k = 0; k < tall; k++) used.fill(1, (y + k) * c.w + x, (y + k) * c.w + x + wide)
      w.part(
        t,
        shades[Math.floor(r() * shades.length)],
        x + wide / 2,
        y + tall / 2,
        back + deep / 2,
        wide,
        tall,
        deep,
        'box',
        { rough: 0.62, metal: 0.35, detail: 0.4 },
      )
      // Machinery on the cut face.
      if (wide > 2 && tall > 1 && r() < 0.75) {
        const kind = r(),
          mx = x + wide / 2,
          my = y + tall / 2
        if (kind < 0.4) {
          w.part(t, 0x262f43, mx, my, front, wide - 0.7, tall - 0.7, 0.08, 'box', { rough: 0.5, metal: 0.4 })
          for (let i = 0; i < 3; i++)
            w.part(
              t,
              0x10141d,
              mx - wide * 0.2 + i * 0.34,
              my,
              front + 0.05,
              0.16,
              tall - 1.15,
              0.03,
              'box',
              { rough: 0.9 },
            )
        } else if (kind < 0.75) {
          for (let i = 0; i < 2 + (tall > 2 ? 1 : 0); i++)
            w.part(
              t,
              [0x323c52, 0x46516a, 0x2a3347][i],
              mx,
              y + 0.45 + i * 0.36,
              front + 0.07,
              wide - 0.1,
              0.17,
              0.17,
              'box',
              { rough: 0.35, metal: 0.7 },
            )
        } else {
          w.part(t, 0x111622, mx, my, front + 0.01, 0.9, 0.9, 0.05, 'box', { rough: 0.4 })
          w.part(t, r() < 0.5 ? trim : 0xffa64d, mx, my, front + 0.05, 0.34, 0.09, 0.03, 'box', { glow: 1.6 })
        }
      }
    }
  // Skins on every open side. White panels take portals.
  type Side = [dx: number, dy: number]
  const skin = (x: number, y: number, n: number, [dx, dy]: Side, code: number) => {
    const flat = dy !== 0,
      white = code === tile.panel,
      thick = white ? 0.2 : 0.14,
      grow = 0.015
    const color = white ? 0xf4f6fa : dy > 0 ? 0x8f9bb1 : 0x66728a,
      look = white ? { rough: 0.3, metal: 0, detail: 0.12 } : { rough: 0.24, metal: 0.45, detail: 0.3 }
    const px = flat ? x + n / 2 : x + (dx > 0 ? 1 - thick / 2 + grow : thick / 2 - grow),
      py = flat ? y + (dy > 0 ? 1 - thick / 2 + grow : thick / 2 - grow) : y + n / 2
    w.part(
      t,
      color,
      px,
      py,
      (back + front) / 2 + 0.04,
      flat ? n - 0.03 : thick,
      flat ? thick : n - 0.03,
      deep + 0.08,
      'box',
      look,
    )
    if (white) return
    // A thin light along the lip outlines the walkable space.
    if (dy > 0) w.part(t, trim, px, y + 1 - 0.1, front + 0.085, n - 0.24, 0.035, 0.02, 'box', { glow: 1.1 })
    else if (dx)
      w.part(t, trim, x + (dx > 0 ? 1 - 0.07 : 0.07), py, front + 0.085, 0.025, n - 0.4, 0.02, 'box', {
        glow: 0.5,
      })
  }
  const special = [tile.bounce, tile.slick, tile.belt, tile.socket] as number[]
  for (const side of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ] as Side[]) {
    const flat = side[1] !== 0
    for (let a = 0; a < (flat ? c.h : c.w); a++)
      for (let b = 0; b < (flat ? c.w : c.h); b++) {
        const get = (k: number) => {
          const x = flat ? k : a,
            y = flat ? a : k,
            code = at(c, x, y)
          if (k >= (flat ? c.w : c.h) || !mass(x, y) || special.includes(code)) return -1
          const nx = x + side[0],
            ny = y + side[1]
          return nx < 0 || ny < 0 || nx >= c.w || ny >= c.h || mass(nx, ny) ? -1 : code
        }
        const code = get(b)
        if (code < 0) continue
        let n = 1
        const span = code === tile.panel ? 1 : 3
        while (n < span && get(b + n) === code) n++
        skin(flat ? b : a, flat ? a : b, n, side, code)
        b += n - 1
      }
  }

  // ── Small tiles ──
  const glass: T.BufferGeometry[] = [],
    grate: T.BufferGeometry[] = [],
    cones: T.BufferGeometry[] = [],
    rungs: T.BufferGeometry[] = []
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++) {
      const code = at(c, x, y)
      if (code === tile.glass) {
        glass.push(
          put(slab(0.98, 0.98, deep, 0.04, 1), 0xbfe9ff, { at: [x + 0.5, y + 0.5, (front + back) / 2] }),
        )
        w.part(t, 0xa9c2d6, x + 0.5, y + 0.5, front, 0.05, 0.98, 0.06, 'box', { metal: 0.6, rough: 0.3 })
      }
      if (code === tile.thin) {
        grate.push(
          put(slab(1, 0.1, 0.1, 0.02, 1), 0x8f9cb3, { at: [x + 0.5, y + 0.95, 0.72] }),
          put(slab(1, 0.1, 0.1, 0.02, 1), 0x6b7890, { at: [x + 0.5, y + 0.95, -1.4] }),
          ...[0.125, 0.375, 0.625, 0.875].map((k) =>
            put(slab(0.07, 0.07, 2.1, 0.01, 1), 0x59657c, { at: [x + k, y + 0.95, -0.34] }),
          ),
        )
        w.part(t, trim, x + 0.5, y + 0.95, 0.785, 1, 0.03, 0.02, 'box', { glow: 1.3 })
        if (at(c, x - 1, y) !== tile.thin || at(c, x + 1, y) !== tile.thin)
          w.part(t, 0x3a455c, x + 0.5, y + 0.8, -1.9, 0.18, 0.18, 1.1, 'box', { metal: 0.6, rough: 0.4 })
      }
      if (code === tile.spikes)
        for (const [a, b] of [
          [0.2, -0.4],
          [0.5, 0.25],
          [0.8, -0.4],
          [0.35, -1.1],
          [0.7, -1.2],
        ])
          cones.push(put(rod(0.13, 0.62, 10, 0.004), 0xc9d2e2, { at: [x + a, y + 0.31, b] }))
      if (code === tile.ladder) {
        for (const s of [-0.34, 0.34])
          rungs.push(put(rod(0.045, 1, 10), 0xd6dbe6, { at: [x + 0.5 + s, y + 0.5, -0.62] }))
        for (const k of [0.17, 0.5, 0.83])
          rungs.push(
            put(rod(0.035, 0.68, 10), 0xffc04a, { at: [x + 0.5, y + k, -0.62], turn: [0, 0, Math.PI / 2] }),
          )
      }
      if (code === tile.bounce || code === tile.slick) {
        const color = code === tile.bounce ? 0x1f9dff : 0xff7a1e
        w.part(t, 0x323b50, x + 0.5, y + 0.45, (front + back) / 2, 1, 0.9, deep, 'box', { metal: 0.4 })
        for (const [dx, dy] of [
          [0, 1],
          [0, -1],
          [1, 0],
          [-1, 0],
        ])
          if (!solid(x + dx, y + dy))
            w.part(
              t,
              color,
              x + 0.5 + dx * 0.42,
              y + 0.5 + dy * 0.42,
              (front + back) / 2 + 0.06,
              dx ? 0.18 : 1.02,
              dy ? 0.18 : 1.02,
              deep + 0.14,
              'box',
              { rough: 0.06, detail: 0, glow: 0.42 },
            )
        for (let i = 0; i < 3; i++) {
          const s = 0.12 + r() * 0.2
          if (!solid(x, y + 1))
            w.part(t, color, x + r(), y + 0.97, back + 0.5 + r() * 2.4, s * 2, s * 0.8, s * 2, 'orb', {
              rough: 0.05,
              detail: 0,
              glow: 0.42,
            })
        }
      }
    }
  const metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.65 })
  own.push(metal)
  for (const list of [grate, cones, rungs])
    if (list.length) {
      const m = new T.Mesh(fuse(list), metal)
      m.castShadow = m.receiveShadow = true
      own.push(m.geometry)
      group.add(m)
    }
  if (glass.length) {
    const g = fuse(glass),
      m = new T.MeshPhysicalMaterial({
        color: 0xa9ddf5,
        transparent: true,
        opacity: 0.17,
        roughness: 0.05,
        metalness: 0,
        envMapIntensity: 2,
        depthWrite: false,
      })
    own.push(g, m)
    const mesh = new T.Mesh(g, m)
    mesh.renderOrder = 30
    group.add(mesh)
  }

  // ── Acid ──
  const liquid = new T.ShaderMaterial({
    uniforms: { clock, tint: { value: new T.Color(0x9cff3d) } },
    vertexShader: `uniform float clock; varying vec3 p; void main(){ vec4 q = modelMatrix * vec4(position, 1.); if (position.y > 0.) q.y += sin(q.x * 2.3 + clock * 1.7) * .045 + sin(q.x * 5.1 - clock * 2.3 + q.z) * .02; p = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`,
    fragmentShader: `varying vec3 p; uniform float clock; uniform vec3 tint;
      float h(vec2 v){ return fract(sin(dot(v, vec2(12.98, 78.23))) * 43758.5); }
      float n(vec2 v){ vec2 i = floor(v), f = fract(v); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      void main(){ vec2 q = p.xy * vec2(1., 1.) + p.z * .4; float a = n(q * 2.2 + vec2(clock * .3, -clock * .5)), b = n(q * 5. - vec2(clock * .4, clock * .8));
        float top = smoothstep(.45, .85, fract(p.y + .04)); float vein = smoothstep(.5, .62, a * .65 + b * .35);
        vec3 c = tint * (.16 + vein * .34) + tint * top * 1.15 + vec3(.6, .9, .2) * smoothstep(.8, .9, fract(p.y + .04)) * .8; gl_FragColor = vec4(c, 1.); }`,
  })
  own.push(liquid)
  const vats: { x: number; y: number; n: number }[] = []
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++) {
      if (at(c, x, y) !== tile.acid) continue
      let n = 1
      while (at(c, x + n, y) === tile.acid) n++
      const open = at(c, x, y + 1) !== tile.acid,
        g = new T.BoxGeometry(n, open ? 0.78 : 1, deep - 0.06, n * 4, 1, 6)
      own.push(g)
      const m = new T.Mesh(g, liquid)
      m.position.set(x + n / 2, y + (open ? 0.39 : 0.5), (front + back) / 2)
      group.add(m)
      if (open) {
        vats.push({ x, y, n })
        pool(group, 0x8dff3a, x + n / 2, y + 1.3, back + 0.12, n * 1.5 + 2, 4.5, 0.34)
      }
      x += n - 1
    }

  let bubble = 0
  return {
    group,
    update(_now, dt) {
      bubble -= dt
      if (bubble > 0 || !vats.length) return
      bubble = 0.16 / Math.min(4, vats.length)
      const v = vats[Math.floor(Math.random() * vats.length)]
      w.fx.emit(v.x + Math.random() * v.n, v.y + 0.75, -1 + Math.random() * 1.5, {
        sprite: 'glow',
        n: 1,
        color: 0xb6ff4d,
        size: 0.12,
        grow: 0.3,
        life: 1.1,
        speed: 0.9,
        spread: 0.2,
        gravity: -0.3,
        add: 1,
        hdr: 1.6,
      })
    },
    dispose: clean,
  }
}
// Wall, windows, lamps, lettering and the hall. `bare` keeps every panel, because the editor may open any cell.
export function room(
  w: World,
  c: Chamber,
  number: string | undefined,
  clock: { value: number },
  bare = false,
): Set {
  const { r, trim, own, group, solid, mass, clean } = setup(w, c),
    t = w.terrain,
    hue = new T.Color(c.hue)

  // ── Back wall ──
  const cw = 3,
    ch = 3,
    nx = Math.ceil((c.w + 8) / cw),
    ny = Math.ceil((c.h + 8) / ch)
  const wallAt = back - 0.14
  const openness = [0.2, 0.34, 0.5][c.w % 3]
  // Windows come in wide groups, so the hall reads as one place.
  const windows = new Set<string>()
  for (let i = 1; i < nx - 2;) {
    const wide = 2 + Math.floor(r() * 3)
    if (r() < openness + 0.25) {
      const base = 1 + Math.floor(r() * 2),
        tall = Math.max(1, ny - base - 2 - Math.floor(r() * 2))
      for (let k = 0; k < wide; k++) for (let j = 0; j < tall; j++) windows.add(i + k + ',' + (base + j))
    }
    i += wide + 1
  }
  const hidden = (x0: number, y0: number, x1: number, y1: number) => {
    if (bare) return false
    for (let y = Math.floor(y0); y < y1; y++)
      for (let x = Math.floor(x0); x < x1; x++) if (!mass(x, y)) return false
    return true
  }
  const plates = [0x66748f, 0x5e6b87, 0x6e7c97, 0x586581]
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const x = i * cw - 4,
        y = j * ch - 4
      if (hidden(x, y, x + cw, y + ch)) continue
      const mx = x + cw / 2,
        my = y + ch / 2
      if (windows.has(i + ',' + j)) {
        const edge = (di: number, dj: number) => !windows.has(i + di + ',' + (j + dj))
        if (edge(-1, 0))
          w.part(t, 0x566381, x, my, wallAt + 0.1, 0.22, ch, 0.5, 'box', { metal: 0.6, rough: 0.35 })
        if (edge(1, 0))
          w.part(t, 0x566381, x + cw, my, wallAt + 0.1, 0.22, ch, 0.5, 'box', { metal: 0.6, rough: 0.35 })
        if (edge(0, -1)) {
          w.part(t, 0x566381, mx, y, wallAt + 0.12, cw + 0.22, 0.24, 0.6, 'box', { metal: 0.6, rough: 0.35 })
          w.part(t, trim, mx, y + 0.13, wallAt + 0.36, cw, 0.03, 0.03, 'box', { glow: 0.9 })
        }
        if (edge(0, 1))
          w.part(t, 0x566381, mx, y + ch, wallAt + 0.12, cw + 0.22, 0.24, 0.6, 'box', {
            metal: 0.6,
            rough: 0.35,
          })
        w.part(t, 0x46536e, mx, my, wallAt - 0.05, 0.07, ch, 0.07, 'box', { metal: 0.6, rough: 0.4 })
        continue
      }
      w.part(t, plates[Math.floor(r() * 4)], mx, my, wallAt, cw - 0.05, ch - 0.05, 0.2, 'box', {
        rough: 0.55,
        metal: 0.25,
        detail: 0.35,
      })
      const kind = r()
      if (kind < 0.2)
        for (let k = 0; k < 4; k++)
          w.part(t, 0x1b2232, mx, my - 0.6 + k * 0.4, wallAt + 0.11, cw - 1, 0.16, 0.04, 'box', {
            rough: 0.8,
          })
      else if (kind < 0.34)
        w.part(t, 0x475470, mx, my, wallAt + 0.12, cw - 0.7, ch - 0.7, 0.1, 'box', {
          rough: 0.45,
          metal: 0.4,
        })
      else if (kind < 0.44) {
        w.part(t, 0x20293b, mx, my, wallAt + 0.12, 1.5, 1, 0.1, 'box', { rough: 0.3 })
        for (let k = 0; k < 3; k++)
          w.part(
            t,
            [trim, 0x9fb4d8, 0x9fb4d8][k],
            mx - 0.2 + (k % 2) * 0.12,
            my + 0.24 - k * 0.22,
            wallAt + 0.18,
            0.95 - k * 0.24,
            0.07,
            0.02,
            'box',
            { glow: 0.9 },
          )
      }
    }
  // ── Lettering ──
  const start = c.parts.find((p) => p.k === 'start')
  let sx = Math.max(1.6, (start?.x ?? 3) - 1.4),
    sy = (start?.y ?? 2) + 3.4
  while (
    sy < c.h - 5 &&
    (mass(Math.floor(sx + 2), Math.floor(sy - 1)) || mass(Math.floor(sx + 2), Math.floor(sy + 1)))
  )
    sy++
  if (mass(Math.floor(sx + 5), Math.floor(sy))) sx = Math.max(1.4, sx - 1)
  if (number !== undefined) {
    const text = decal(number, c.name, '#e9f1ff')
    const paint = new T.Mesh(
      new T.PlaneGeometry(7.6, 3.8),
      new T.MeshBasicMaterial({ map: text, transparent: true, opacity: 0.5, depthWrite: false }),
    )
    paint.position.set(sx + 3.8, sy, back + 0.05)
    paint.renderOrder = 4
    group.add(paint)
    own.push(text, paint.geometry, paint.material)
  }

  // Service pipes along the wall and vertical lamps.
  for (let k = 0; k < 3; k++)
    w.part(
      t,
      [0x5a6884, 0x465372, 0x6d5a48][k],
      c.w / 2,
      c.h - 2.2 - k * 0.42,
      back + 0.24,
      c.w + 6,
      0.24 - k * 0.04,
      0.24 - k * 0.04,
      'box',
      { metal: 0.7, rough: 0.3 },
    )
  for (let x = 4 + Math.floor(r() * 3); x < c.w - 3; x += 7 + Math.floor(r() * 4)) {
    let lo = -1
    for (let y = 1; y < c.h - 3; y++)
      if (!mass(x, y) && !mass(x, y + 1) && !mass(x, y + 2)) {
        lo = y
        break
      }
    if (lo < 0 || (x > sx - 0.6 && x < sx + 6.4)) continue
    w.part(t, 0x232b3d, x, lo + 2.6, back + 0.02, 0.5, 3.4, 0.2, 'box', { metal: 0.5 })
    w.part(t, 0xdcefff, x, lo + 2.6, back + 0.15, 0.12, 2.9, 0.06, 'box', { glow: 2.4 })
    pool(group, 0x9cc4ff, x, lo + 2.6, back + 0.13, 7.5, 9, 0.2)
  }

  // ── Ceiling light cones ──
  const beams: T.ShaderMaterial[] = []
  for (let x = 6 + r() * 3; x < c.w - 4; x += 8 + r() * 6) {
    let y = c.h - 1
    while (y > 2 && mass(Math.floor(x), y)) y--
    let low = y
    while (low > 0 && !solid(Math.floor(x), low)) low--
    const h = y - low
    if (h < 5) continue
    const m = new T.ShaderMaterial({
      ...shaft,
      uniforms: {
        color: { value: new T.Color(0xcfe4ff).lerp(hue, 0.3) },
        power: { value: 0.085 },
        clock,
        seed: { value: x },
      },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    })
    const mesh = new T.Mesh(new T.PlaneGeometry(6.5, h + 0.4), m)
    mesh.position.set(x, low + 1 + h / 2, -1.7)
    mesh.renderOrder = 7
    group.add(mesh)
    beams.push(m)
    own.push(m, mesh.geometry)
    w.part(t, 0x11161f, x, y + 0.9, -1.2, 1.7, 0.16, 0.7, 'box', { metal: 0.6 })
    w.part(t, 0xeaf4ff, x, y + 0.81, -1.2, 1.35, 0.05, 0.42, 'box', { glow: 2.6 })
  }

  const hall = machineHall(w, c, r, trim, clock)
  group.add(hall.group)
  return {
    group,
    update: (now) => hall.update(now),
    dispose() {
      hall.dispose()
      clean()
    },
  }
}
// Deep space behind the windows. Turbines, cranes and glowing tubes move all the time.
function machineHall(w: World, c: Chamber, r: () => number, trim: number, clock: { value: number }) {
  const group = new T.Group(),
    t = w.terrain,
    metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.5 }),
    glow = new T.MeshBasicMaterial({ vertexColors: true })
  glow.color.setScalar(2.2)
  const wheels: { o: T.Object3D; speed: number }[] = [],
    cranes: { o: T.Object3D; x: number; span: number; speed: number; drop: T.Object3D }[] = []
  const add = (list: T.BufferGeometry[], m: T.Material, parent: T.Object3D) => {
    const mesh = new T.Mesh(fuse(list), m)
    parent.add(mesh)
    return mesh
  }
  const columns = Math.ceil(c.w / 11) + 2
  for (let i = 0; i < columns; i++) {
    const x = -8 + i * 11 + r() * 3,
      z = -13 - r() * 9
    w.part(t, 0x2b364d, x, c.h / 2, z, 1.9, c.h + 40, 1.9, 'box', { metal: 0.4 })
    w.part(t, trim, x, c.h / 2, z + 1, 0.1, c.h + 34, 0.05, 'box', { glow: 0.85 })
    for (let k = 0; k < 4; k++)
      w.part(t, 0x3d4a66, x, k * 7 - 4 + (i % 2) * 2, z, 2.7, 0.7, 2.7, 'box', { metal: 0.5 })
  }
  for (let k = 0; k < 3; k++)
    w.part(t, 0x26314a, c.w / 2, k * 8 - 1, -26 - k * 4, c.w + 60, 0.7, 3, 'box', { metal: 0.4 })
  for (let k = 0; k < 26; k++)
    w.part(
      t,
      [0xffb35c, 0x9fd0ff, trim][k % 3],
      r() * (c.w + 40) - 20,
      r() * (c.h + 14) - 5,
      -34 - r() * 26,
      0.3 + r() * 1.4,
      0.14,
      0.1,
      'box',
      { glow: 1.4 },
    )
  const turbines = Math.max(2, Math.round(c.w / 19))
  for (let i = 0; i < turbines; i++) {
    const o = new T.Group(),
      size = 5.5 + r() * 4
    o.position.set((i + 0.5) * (c.w / turbines) + r() * 6 - 3, c.h * (0.35 + r() * 0.4), -21 - r() * 8)
    const list = [
      put(hoop(size, 0.5, 48), 0x4a5a7c),
      put(hoop(size * 0.72, 0.22, 48), 0x66789c),
      put(rod(size * 0.2, 1.4, 24), 0x5a6a8c, { turn: [Math.PI / 2, 0, 0] }),
    ]
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2
      list.push(
        put(slab(size * 0.8, 0.5, 0.18, 0.04, 1), k % 3 ? 0x3d4c6c : 0x596b92, {
          at: [Math.cos(a) * size * 0.55, Math.sin(a) * size * 0.55, 0],
          turn: [0.5, 0, a],
        }),
      )
    }
    add(list, metal, o)
    const lights = Array.from({ length: 12 }, (_, k) => {
      const a = (k / 12) * Math.PI * 2
      return put(slab(0.5, 0.16, 0.1, 0.02, 1), k % 4 ? trim : 0xffffff, {
        at: [Math.cos(a) * size, Math.sin(a) * size, 0.52],
        turn: [0, 0, a],
      })
    })
    add(lights, glow, o)
    group.add(o)
    wheels.push({ o, speed: (0.12 + r() * 0.16) * (i % 2 ? 1 : -1) })
  }
  for (let i = 0; i < 2; i++) {
    const o = new T.Group(),
      drop = new T.Group(),
      y = c.h * 0.75 + i * 2.5,
      z = -9 - i * 4
    w.part(t, 0x46546f, c.w / 2, y + 0.5, z, c.w + 40, 0.28, 0.5, 'box', { metal: 0.6 })
    add(
      [put(slab(1.8, 0.7, 1, 0.1, 1), 0xd99a35), put(rod(0.06, 5, 8), 0x8895ad, { at: [0, -2.6, 0] })],
      metal,
      o,
    )
    add(
      [
        put(slab(1.3, 0.3, 0.8, 0.08, 1), 0xd99a35),
        put(slab(0.14, 1, 0.5, 0.04, 1), 0x9aa7bf, { at: [-0.55, -0.5, 0], turn: [0, 0, 0.18] }),
        put(slab(0.14, 1, 0.5, 0.04, 1), 0x9aa7bf, { at: [0.55, -0.5, 0], turn: [0, 0, -0.18] }),
        ...(i ? [] : [put(slab(0.95, 0.95, 0.95, 0.12, 1), 0xb4c0d6, { at: [0, -0.75, 0] })]),
      ],
      metal,
      drop,
    )
    o.add(drop)
    o.position.set(0, y, z)
    group.add(o)
    cranes.push({ o, x: r() * c.w, span: c.w * 0.45, speed: 0.12 + r() * 0.1, drop })
  }
  // Tubes that pump light.
  const flow = new T.ShaderMaterial({
    uniforms: { clock, tint: { value: new T.Color(trim) } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader:
      'varying vec2 vUv; varying vec3 n, v; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.); v = -p.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * p; }',
    fragmentShader:
      'varying vec2 vUv; varying vec3 n, v; uniform float clock; uniform vec3 tint; void main(){ float e = abs(dot(normalize(n), normalize(v))); float k = fract(vUv.y * 5. - clock * .35); float s = smoothstep(.0, .12, k) * smoothstep(.55, .12, k); gl_FragColor = vec4(tint * (s * .85 * e + .09), 1.); }',
  })
  for (let i = 0; i < Math.ceil(c.w / 14); i++) {
    const m = new T.Mesh(new T.CylinderGeometry(0.75, 0.75, c.h + 26, 18, 1, true), flow)
    m.position.set(6 + i * 14 + r() * 5, c.h / 2, -8.5 - r() * 3)
    group.add(m)
  }
  pool(group, trim, c.w * 0.3, c.h * 0.5, -31, c.w * 1.2, c.h * 2.6, 0.16)
  pool(group, 0x4b7dff, c.w * 0.8, c.h * 0.4, -33, c.w * 1.1, c.h * 2.4, 0.16)
  return {
    group,
    update(now: number) {
      for (const k of wheels) k.o.rotation.z = now * k.speed
      for (const k of cranes) {
        const f = Math.sin(now * k.speed + k.x)
        k.o.position.x = c.w / 2 + f * k.span
        k.drop.position.y = -5 - Math.max(0, Math.sin(now * k.speed * 3.1 + k.x)) * 2.4
        k.drop.rotation.z = Math.cos(now * k.speed + k.x) * -0.08
      }
    },
    dispose() {
      metal.dispose()
      glow.dispose()
      flow.dispose()
    },
  }
}
