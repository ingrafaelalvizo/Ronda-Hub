// Laser paths. Beams run along the axes, so mirrors and portals always keep them on the grid directions.
import { solidTile, tile, type Chamber } from './format'
import { across, cast, emerge, enter, opening, through, type Box, type Gate } from './move'

export type Blocker = { x: number; y: number; hx: number; hy: number; mirror?: number } // mirror 1 is /, 2 is \
export type Beam = { path: number[]; cell?: [number, number]; actor?: number }
export function beam(
  map: Chamber,
  x: number,
  y: number,
  dx: number,
  dy: number,
  gates: Gate[],
  boxes: Box[],
  crates: Blocker[],
  actors: { id: number; x: number; y: number; hx: number; hy: number }[],
): Beam {
  const path = [x, y]
  let skip: Blocker | undefined
  for (let n = 0; n < 12; n++) {
    const wall = cast(map, x, y, dx, dy, 80, (t) => !!solidTile[t] && t !== tile.glass)
    let far = wall?.t ?? 80,
      mirror: Blocker | undefined,
      actor: number | undefined,
      open = true
    const reach = (hx: number, hy: number, ox: number, oy: number) => {
      const t = enter(x, y, dx, dy, ox - hx, oy - hy, ox + hx, oy + hy)
      return t !== undefined && t < far ? t : undefined
    }
    for (const b of boxes) {
      if (b.kind !== 0) continue
      const t = reach(b.hw, b.hh, b.x, b.y)
      if (t !== undefined) {
        far = t
        open = false
      }
    }
    for (const c of crates) {
      if (c === skip) continue
      let t = reach(c.hx, c.hy, c.x, c.y)
      if (t === undefined) continue
      if (c.mirror) {
        // Distance to the diagonal instead of the outer face.
        const slope = c.mirror === 1 ? 1 : -1
        t = dx ? (c.x + (y - c.y) * slope - x) * dx : (c.y + (x - c.x) * slope - y) * dy
        if (t < 0.02 || t >= far) continue
      }
      far = t
      open = false
      mirror = c.mirror ? c : undefined
    }
    for (const a of actors) {
      const t = reach(a.hx, a.hy, a.x, a.y)
      if (t === undefined) continue
      far = t + 0.15
      open = false
      mirror = undefined
      actor = a.id
    }
    const px = x + dx * far,
      py = y + dy * far
    path.push(px, py)
    if (actor !== undefined) return { path, actor }
    if (mirror) {
      x = px
      y = py
      ;[dx, dy] = mirror.mirror === 1 ? [dy, dx] : [-dy, -dx]
      skip = mirror
      continue
    }
    if (!open || !wall) return { path }
    const gate = gates.find((g) => {
      if (!g.to || g.nx !== wall.nx || g.ny !== wall.ny) return false
      const { d, o } = across(g, px, py)
      return Math.abs(d) < 0.02 && Math.abs(o) < opening - 0.04
    })
    if (!gate) return { path, cell: [wall.cx, wall.cy] }
    const out = emerge(gate, gate.to!, px, py, 0.02, 0.01)
    ;[dx, dy] = through(gate, gate.to!, dx, dy)
    dx = Math.round(dx)
    dy = Math.round(dy)
    x = out.x
    y = out.y
    skip = undefined
    path.push(NaN, NaN, x, y) // gap between portals
  }
  return { path }
}
