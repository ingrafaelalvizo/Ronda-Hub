// Turns the distance field into triangles with surface nets. Runs in a worker.
import { type Cave, type Prop, type V } from './cave'
import { minerals } from './data'

export const chunk = 8 // metres
const N = 20,
  size = chunk / N,
  W = N + 2
export type Mesh = {
  position: Float32Array
  normal: Float32Array
  tint: Uint8Array // occlusion, ice, mine, damp
  glow: Uint8Array // baked light from lanterns, crystals and mushrooms
  index: Uint32Array
}
export type Lamp = { x: number; y: number; z: number; r: number; c: V }
const rgb = (c: number, k: number): V => [(((c >> 16) & 255) / 255) ** 2.2 * k, (((c >> 8) & 255) / 255) ** 2.2 * k, ((c & 255) / 255) ** 2.2 * k]
// Light given off by a prop, if any.
export function lampOf(p: Prop): Lamp | undefined {
  const at = (r: number, c: V, lift = 0.3): Lamp => ({ x: p.x + p.n[0] * lift, y: p.y + p.n[1] * lift, z: p.z + p.n[2] * lift, r, c })
  if (p.kind === 'ore') {
    const m = minerals[p.mineral!]
    return m.glow > 0.5 ? at(2.6 + m.glow * 1.3, rgb(m.color, 0.25 + m.glow * 0.3), 0.45) : undefined
  }
  if (p.kind === 'mushroom') return at(1.1 + p.size * 1.7, rgb(0x3fffc0, 0.42), 0.35)
  if (p.kind === 'shard') return at(2.2 + p.size * 1.3, rgb(p.seed > 0.5 ? 0x8a6bff : 0x59d8ff, 0.4), 0.5)
  if (p.kind === 'glowworm') return at(2.4, rgb(0x4aa8ff, 0.3), 0.5)
  if (p.kind === 'lantern' && p.seed > 0.3) return at(6.5, rgb(0xff9a3c, 0.95), 0.9)
  if (p.kind === 'fire') return at(8, rgb(0xff7a2a, 1.1), 0.7)
  if (p.kind === 'egg') return at(1.4, rgb(0xb9ff8a, 0.1), 0.4)
}
const grid = new Float32Array(W * W * W),
  cells = new Int32Array(W * W * W)
const at = (x: number, y: number, z: number) => (x * W + y) * W + z

export function build(c: Cave, cx: number, cy: number, cz: number, lamps: Lamp[]): Mesh | undefined {
  const ox = cx * chunk - size,
    oy = cy * chunk - size,
    oz = cz * chunk - size
  // Samples far from any wall share one value, which skips most of the work.
  let has = 0
  const B = 4
  for (let bx = 0; bx < W; bx += B)
    for (let by = 0; by < W; by += B)
      for (let bz = 0; bz < W; bz += B) {
        const h = (B - 1) / 2,
          mid = c.field(ox + (bx + h) * size, oy + (by + h) * size, oz + (bz + h) * size)
        const all = Math.abs(mid) > 2.2
        for (let x = bx; x < Math.min(W, bx + B); x++)
          for (let y = by; y < Math.min(W, by + B); y++)
            for (let z = bz; z < Math.min(W, bz + B); z++) {
              const v = all ? mid : c.field(ox + x * size, oy + y * size, oz + z * size)
              grid[at(x, y, z)] = v
              has |= v > 0 ? 1 : 2
            }
      }
  if (has !== 3) return
  const pos: number[] = [],
    nor: number[] = [],
    idx: number[] = []
  const v = new Float32Array(8)
  for (let x = 0; x < W - 1; x++)
    for (let y = 0; y < W - 1; y++)
      for (let z = 0; z < W - 1; z++) {
        const k = at(x, y, z)
        cells[k] = -1
        let mask = 0
        for (let i = 0; i < 8; i++) {
          v[i] = grid[at(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2))]
          if (v[i] > 0) mask |= 1 << i
        }
        if (mask === 0 || mask === 255) continue
        let n = 0,
          sx = 0,
          sy = 0,
          sz = 0
        for (let i = 0; i < 8; i++)
          for (const b of [1, 2, 4]) {
            if (i & b) continue
            const j = i | b
            if (v[i] > 0 === v[j] > 0) continue
            const t = v[i] / (v[i] - v[j])
            sx += (i & 1) + (b === 1 ? t : 0)
            sy += ((i >> 1) & 1) + (b === 2 ? t : 0)
            sz += (i >> 2) + (b === 4 ? t : 0)
            n++
          }
        sx /= n
        sy /= n
        sz /= n
        let gx = 0,
          gy = 0,
          gz = 0
        for (let i = 0; i < 8; i++) {
          const wx = i & 1 ? sx : 1 - sx,
            wy = i & 2 ? sy : 1 - sy,
            wz = i & 4 ? sz : 1 - sz
          gx += (i & 1 ? 1 : -1) * wy * wz * v[i]
          gy += (i & 2 ? 1 : -1) * wx * wz * v[i]
          gz += (i & 4 ? 1 : -1) * wx * wy * v[i]
        }
        const l = Math.hypot(gx, gy, gz) || 1
        cells[k] = pos.length / 3
        pos.push(ox + (x + sx) * size, oy + (y + sy) * size, oz + (z + sz) * size)
        nor.push(gx / l, gy / l, gz / l)
      }
  const quad = (a: number, b: number, d: number, e: number, flip: boolean) => {
    if (a < 0 || b < 0 || d < 0 || e < 0) return
    if (flip) idx.push(a, d, b, b, d, e)
    else idx.push(a, b, d, b, e, d)
  }
  for (let x = 1; x < W - 1; x++)
    for (let y = 1; y < W - 1; y++)
      for (let z = 1; z < W - 1; z++) {
        const o = grid[at(x, y, z)] > 0
        if (o !== grid[at(x + 1, y, z)] > 0) quad(cells[at(x, y - 1, z - 1)], cells[at(x, y, z - 1)], cells[at(x, y - 1, z)], cells[at(x, y, z)], o)
        if (o !== grid[at(x, y + 1, z)] > 0) quad(cells[at(x - 1, y, z - 1)], cells[at(x - 1, y, z)], cells[at(x, y, z - 1)], cells[at(x, y, z)], o)
        if (o !== grid[at(x, y, z + 1)] > 0) quad(cells[at(x - 1, y - 1, z)], cells[at(x, y - 1, z)], cells[at(x - 1, y, z)], cells[at(x, y, z)], o)
      }
  if (!idx.length) return
  const count = pos.length / 3,
    tint = new Uint8Array(count * 4),
    glow = new Uint8Array(count * 4)
  const close = lamps.filter(
    (l) => Math.abs(l.x - ox - chunk / 2) < l.r + chunk * 0.6 && Math.abs(l.y - oy - chunk / 2) < l.r + chunk * 0.6 && Math.abs(l.z - oz - chunk / 2) < l.r + chunk * 0.6,
  )
  for (let i = 0; i < count; i++) {
    const x = pos[i * 3],
      y = pos[i * 3 + 1],
      z = pos[i * 3 + 2],
      nx = nor[i * 3],
      ny = nor[i * 3 + 1],
      nz = nor[i * 3 + 2]
    const near = c.field(x + nx * 0.45, y + ny * 0.45, z + nz * 0.45) / 0.45,
      wide = c.field(x + nx * 1.5, y + ny * 1.5, z + nz * 1.5) / 1.5
    const ao = Math.max(0.12, Math.min(1, near * 0.45 + Math.max(0, wide) * 0.62))
    const w = c.where(x + nx * 0.3, y + ny * 0.3, z + nz * 0.3),
      biome = w.room?.biome ?? w.link?.biome
    const pool = w.room?.pool,
      wet = pool ? Math.max(0, 1 - Math.abs(y - pool.level) / 1.2) : w.link?.stream ? 0.9 : w.link?.level !== undefined ? 1 : 0
    tint[i * 4] = ao * 255
    tint[i * 4 + 1] = biome === 'ice' ? 255 : 0
    tint[i * 4 + 2] = biome === 'mine' ? 255 : 0
    tint[i * 4 + 3] = wet * 255
    let r = 0,
      g = 0,
      b = 0
    for (const l of close) {
      const dx = l.x - x,
        dy = l.y - y,
        dz = l.z - z,
        d = Math.hypot(dx, dy, dz)
      if (d > l.r) continue
      const face = (dx * nx + dy * ny + dz * nz) / (d || 1)
      let k = (1 - d / l.r) ** 2 * Math.max(0, face * 0.75 + 0.25)
      if (k < 0.01) continue
      // One sample halfway tells if a wall stands between.
      if (d > 1.2 && c.field(x + dx * 0.5 + nx * 0.1, y + dy * 0.5 + ny * 0.1, z + dz * 0.5 + nz * 0.1) < 0) k *= 0.1
      r += l.c[0] * k
      g += l.c[1] * k
      b += l.c[2] * k
    }
    glow[i * 4] = Math.min(255, Math.sqrt(r) * 200)
    glow[i * 4 + 1] = Math.min(255, Math.sqrt(g) * 200)
    glow[i * 4 + 2] = Math.min(255, Math.sqrt(b) * 200)
  }
  return { position: new Float32Array(pos), normal: new Float32Array(nor), tint, glow, index: new Uint32Array(idx) }
}
