// What the pointer shows: ghosts of parts, wire targets, brackets, other players' cursors and labels.
import { type PixelView, ramp } from '../common/pixel'
import { INK, MX, MY, T, belt, crewRamps, machine, parcel, variant } from './art'
import { plug, wireUp } from './cables'
import type { Desk } from './desk'
import { K, def, weight } from './parts'
import { ghost } from './solutions'
import type { Motion } from './scene'

const { gold, mint, red, paper, steel } = ramp
export const dirs = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]
export function overlays(desk: Desk, v: PixelView, motions: () => Motion[]) {
  const centre = (c: number) => [(c % desk.plan.w) * T + 10, Math.floor(c / desk.plan.w) * T + 10] as const
  function label(text: string, x: number, y: number, color: string, alpha = 1) {
    const g = v.top
    // Never smaller than 12 screen pixels.
    const size = Math.max(8, Math.ceil((12 * v.tall) / v.canvas.clientHeight))
    g.font = size + "px 'Press Start 2P'"
    g.textAlign = 'center'
    g.textBaseline = 'top'
    const w = Math.round(g.measureText(text).width / 2)
    g.globalAlpha = alpha * 0.75
    g.fillStyle = INK
    g.fillRect(Math.round(x) - w - 2, Math.round(y) - 1, w * 2 + 4, size + 2)
    g.globalAlpha = alpha
    g.fillStyle = color
    g.fillText(text, Math.round(x), Math.round(y))
    g.globalAlpha = 1
  }
  function brackets(c: number, color: string, grow = 0) {
    const [x, y] = centre(c),
      s = 10 + grow,
      g = v.top
    g.fillStyle = color
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      g.fillRect(x + sx * s - (sx > 0 ? 5 : 0), y - 1 + sy * s - (sy > 0 ? 1 : 0), 5, 1)
      g.fillRect(x + sx * s - (sx > 0 ? 1 : 0), y - 1 + sy * s - (sy > 0 ? 5 : 0), 1, 5)
    }
  }
  function phantom(c: number, k: number, r: number, m: number, value: number, alpha: number, ok = true) {
    if (c < 0) return
    const x = (c % desk.plan.w) * T,
      y = Math.floor(c / desk.plan.w) * T,
      g = v.top,
      s = machine(k, r, variant(k, value, m))
    g.globalAlpha = alpha
    if (s.belt || k === K.belt)
      g.drawImage(
        belt(r, r).image,
        (Math.floor(performance.now() / 60) % 10) * T,
        0,
        T,
        T + 4,
        x,
        y - 3,
        T,
        T + 4,
      )
    for (const q of [s.under, s.over])
      if (q) v.sprite(q, 0, x - (k === K.pusher ? 18 : MX), y - (k === K.pusher ? 30 : MY), { to: g, alpha })
    if (k === K.dock) {
      g.fillStyle = steel[3]
      g.fillRect(x + 1, y - 2, 18, 18)
    }
    if (!ok) {
      g.globalAlpha = 0.45
      g.fillStyle = red[3]
      g.fillRect(x, y - 3, T, T)
    }
    g.globalAlpha = 1
  }
  // Shows which way a held part will send parcels.
  function compass(c: number, k: number, r: number, m: number, t: number) {
    const d = def(k)
    if (!d.turns || c < 0) return
    const [x, y] = centre(c),
      g = v.top,
      out =
        k === K.sorter ? [r, (r + (m ? 3 : 1)) % 4] : k === K.splitter ? [r, (r + 1) % 4, (r + 3) % 4] : [r]
    out.forEach((q, i) => {
      const far = 15 + ((t * 8) % 4),
        ax = x + dirs[q][0] * far,
        ay = y - 2 + dirs[q][1] * far
      g.fillStyle = i && k === K.sorter ? gold[4] : '#ffffff'
      for (let j = 0; j < 4; j++) {
        const h = 7 - j * 2,
          px0 = ax + dirs[q][0] * j,
          py0 = ay + dirs[q][1] * j
        if (dirs[q][0]) g.fillRect(Math.round(px0), Math.round(py0 - (h >> 1)), 1, h)
        else g.fillRect(Math.round(px0 - (h >> 1)), Math.round(py0), h, 1)
      }
    })
  }
  function overlay(t: number) {
    const { tool, drag, hover, plan } = desk,
      rule = desk.rule,
      fits = (c: number, k: number) => rule.allow.has(k) && rule.can(c) && !plan.cells[c]?.f
    const g = v.top
    if (desk.hint > 2 && desk.mode === 'team')
      for (const [c, k, r, m, value] of ghost(desk.level)) {
        const p = plan.cells[c]
        if (p && p.k === k && p.r === r) continue
        phantom(c, k, r, m, value, 0.34 + Math.sin(t * 3) * 0.08)
      }
    if (desk.picked >= 0) brackets(desk.picked, gold[4], Math.floor(t * 4) % 2)
    if (drag?.t === 'wire') {
      for (let c = 0; c < plan.cells.length; c++) {
        const p = plan.cells[c]
        if (!p || c === drag.from || !def(p.k).ins.length || !rule.can(c)) continue
        for (let i = 0; i < def(p.k).ins.length; i++) {
          const [x, y] = plug(plan, c, i),
            hot = desk.aim?.c === c && desk.aim.port === i
          g.fillStyle = hot ? '#ffffff' : mint[4]
          const s = hot ? 3 : 2 + (Math.floor(t * 4) % 2)
          g.fillRect(x - s, y - s, s * 2 + 1, s * 2 + 1)
          g.fillStyle = INK
          g.fillRect(x - s + 1, y - s + 1, s * 2 - 1, s * 2 - 1)
          g.fillStyle = hot ? gold[4] : mint[3]
          g.fillRect(x - s + 2, y - s + 2, Math.max(1, s * 2 - 3), Math.max(1, s * 2 - 3))
        }
      }
      const [x0, y0] = plug(plan, drag.from, 2),
        to = desk.aim ? plug(plan, desk.aim.c, desk.aim.port) : ([desk.point.x, desk.point.y] as const)
      const pts = wireUp(x0, y0, to[0], to[1])
      for (let i = 0; i < pts.length; i += 2) {
        g.fillStyle = (i / 2 + t * 40) % 8 < 5 ? '#fff3a8' : gold[3]
        g.fillRect(pts[i], pts[i + 1], 1, 1)
      }
      if (desk.aim) {
        const p = plan.cells[desk.aim.c]!,
          [x, y] = plug(plan, desk.aim.c, desk.aim.port)
        label(def(p.k).ins[desk.aim.port], x, y - 16, mint[4])
      }
      return
    }
    if (drag?.t === 'area' && hover >= 0) {
      const [x0, y0] = centre(drag.from),
        [x1, y1] = centre(hover),
        x = Math.min(x0, x1) - 10,
        y = Math.min(y0, y1) - 12,
        w = Math.abs(x1 - x0) + T,
        h = Math.abs(y1 - y0) + T
      g.fillStyle = '#7fd8ff30'
      g.fillRect(x, y, w, h)
      g.fillStyle = '#bff0ff'
      for (let i = 0; i < w; i += 4)
        if ((i + Math.floor(t * 16)) % 8 < 4) (g.fillRect(x + i, y, 4, 1), g.fillRect(x + i, y + h - 1, 4, 1))
      for (let i = 0; i < h; i += 4)
        if ((i + Math.floor(t * 16)) % 8 < 4) (g.fillRect(x, y + i, 1, 4), g.fillRect(x + w - 1, y + i, 1, 4))
      return
    }
    if (drag?.t === 'move' && hover >= 0) {
      const p = plan.cells[drag.from]
      if (p) phantom(hover, p.k, p.r, p.m, p.v, 0.75, !plan.cells[hover] && rule.can(hover))
      brackets(drag.from, steel[4])
      return
    }
    if (hover < 0 || !desk.point.over) return
    if (tool.t === 'part') {
      const old = plan.cells[hover]
      if (drag?.t === 'belt') return brackets(hover, '#ffffff')
      if (tool.k === K.tunnel && drag?.t === 'tunnel') {
        phantom(drag.from, tool.k, desk.lean(drag.from, hover, tool.r), 0, 0, 0.8)
        if (hover !== drag.from)
          phantom(desk.reach(drag.from, hover), tool.k, desk.lean(drag.from, hover, tool.r), 0, 1, 0.8)
        return
      }
      if (!old || old.k !== tool.k || old.r !== tool.r)
        phantom(hover, tool.k, tool.r, tool.m, tool.v, 0.7, fits(hover, tool.k))
      brackets(hover, fits(hover, tool.k) ? '#ffffff' : red[4])
      compass(hover, tool.k, tool.r, tool.m, t)
    } else if (tool.t === 'paste') {
      for (const p of desk.clipCells(tool.clip, hover))
        phantom(p.c, p.k, p.r, p.m, p.v, 0.65, p.c >= 0 && fits(p.c, p.k))
    } else if (tool.t === 'copy') brackets(hover, '#bff0ff')
    else {
      const p = plan.cells[hover],
        holding = (desk.me?.hold ?? -1) >= 0
      if (holding) {
        const m = desk.me!,
          [x, y] = [desk.point.x, desk.point.y],
          x0 = m.x * T,
          y0 = m.y * T - 26
        for (let i = 1; i < 12; i++) {
          const f = i / 12
          g.fillStyle = i % 2 ? '#ffffff' : gold[4]
          g.fillRect(
            Math.round(x0 + (x - x0) * f),
            Math.round(y0 + (y - y0) * f - Math.sin(f * Math.PI) * 22),
            2,
            2,
          )
        }
        brackets(hover, gold[4])
      } else if (desk.hovered < 0) brackets(hover, p ? '#ffffff' : '#ffffff70')
      if (p && def(p.k).out && !holding) {
        const [x, y] = plug(plan, hover, 2),
          s = 2 + (Math.floor(t * 3) % 2)
        g.fillStyle = INK
        g.fillRect(x - s - 1, y - s - 1, s * 2 + 3, s * 2 + 3)
        g.fillStyle = gold[4]
        g.fillRect(x - s, y - s, s * 2 + 1, s * 2 + 1)
      }
    }
  }
  function cursors(t: number) {
    const g = v.top
    for (const m of desk.mates.values()) {
      if (m.id === desk.props.me.id || m.cy < -4) continue
      const x = Math.round(m.cx * T),
        y = Math.round(m.cy * T),
        r = crewRamps[m.slot % 4]
      g.fillStyle = INK
      for (let i = 0; i < 9; i++) g.fillRect(x - 1, y - 1 + i, Math.min(i, 7) + 3, 1)
      g.fillStyle = r[4]
      for (let i = 0; i < 7; i++) g.fillRect(x, y + i, Math.min(i, 5) + 1, 1)
      if (m.tool >= 0) {
        const s = machine(m.tool, 0, variant(m.tool, def(m.tool).start ?? 0, 0)).over
        if (s && m.tool !== K.pusher) v.sprite(s, 0, x + 6, y - 6, { to: g, alpha: 0.85 })
      }
    }
    // The parcel under the pointer lifts slightly.
    if (desk.hovered >= 0 && !desk.drag) {
      const m = motions().find((q) => q.id === desk.hovered)
      if (m) {
        const f = Math.min(1, desk.head - Math.floor(desk.head)),
          x = m.x0 + (m.x1 - m.x0) * f,
          y = m.y0 + (m.y1 - m.y0) * f
        v.sprite(parcel(f > 0.6 ? m.k1 : m.k0), 0, x - 10, y - 16 - Math.abs(Math.sin(t * 6)) * 2, { to: g })
        g.fillStyle = '#ffffff'
        for (const [dx, dy, w, h] of [
          [-10, -16, 4, 1],
          [-10, -16, 1, 4],
          [7, -16, 4, 1],
          [10, -16, 1, 4],
          [-10, 5, 4, 1],
          [-10, 2, 1, 4],
          [7, 5, 4, 1],
          [10, 2, 1, 4],
        ])
          g.fillRect(Math.round(x + dx), Math.round(y + dy), w, h)
        if (weight(m.k1) && desk.allow.includes('scale')) label(weight(m.k1) + 'kg', x, y + 10, paper[5], 0.9)
      }
    }
  }
  return { overlay, cursors, label }
}
