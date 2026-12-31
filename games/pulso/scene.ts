// Draws the living factory: room, belts, parcels between beats, machines, crew, cables and light.
import { type PixelFrame, type PixelView, type Sheet, ramp } from '../common/pixel'
import { INK, MX, MY, T, crewRamps, lemon, parcel, ramps, say } from './art'
import { K, STAMP, colour, def, isBox } from './parts'
import { type Cell, tunnels } from './layout'
import { type Pose, CH, CW, bellSheet, catSheet, emotes, frameOf, poses, truckSheet, worker } from './crew'
import { type Room, WALL, buildRoom, daylight } from './room'
import { Layers, crateAt, shade } from './layers'
import { dirs, overlays } from './overlay'
import { type Desk, type Snap, gives } from './desk'
import { glowing } from './cables'
import { Effects } from './effects'

type Thing = {
  y: number
  s: Sheet
  f: number
  x: number
  top: number
  flip: boolean
  sy: number
  alpha: number
  c: number
  kind: number
}
export type Motion = {
  id: number
  k0: number
  k1: number
  x0: number
  y0: number
  x1: number
  y1: number
  show0: boolean
  show1: boolean
  still: boolean
  ground: boolean
}
const enum What {
  sprite,
  machine,
  row,
}
const { gold, mint, red, paper, steel } = ramp
const smooth = (f: number) => f * f * (3 - 2 * f)
export const scene =
  (desk: Desk) =>
  (v: PixelView): PixelFrame => {
    const { px } = v
    desk.view = v
    v.grade.vignette = 0.26
    v.grade.bloom = 1
    const effects = new Effects(desk, v)
    void document.fonts?.load("8px 'Press Start 2P'")
    let room: Room | undefined,
      roomKey = ''
    let pointer = { x: 0, y: 0, over: false }
    let tall = 0,
      camX = 0,
      camY = 0
    let pairKey = '',
      motions: Motion[] = [],
      still = new Set<number>(),
      leaving = new Map<number, Motion>(),
      held = new Map<number, number[]>()
    let planSeen: unknown,
      pipes = tunnels(desk.plan),
      wiring: HTMLCanvasElement | undefined
    const pool: Thing[] = [],
      rows: number[][] = [],
      none: number[] = [],
      layers = new Layers(desk),
      { overlay, cursors, label } = overlays(desk, v, () => motions)
    let used = 0
    const arm = new Map<number, number>(),
      trucks: { x: number; speed: number; want: string }[] = []
    let hourClock = 0

    v.onKey = (k) => desk.key(k, v.keys.has('ShiftLeft') || v.keys.has('ShiftRight'))
    const world = () => {
      const r = v.canvas.getBoundingClientRect(),
        w = v.view
      return {
        x: ((pointer.x - r.left) / r.width) * v.w + w.x,
        y: ((pointer.y - r.top) / r.height) * v.h + w.y,
      }
    }
    const aimAt = (over: boolean) => {
      const p = world()
      desk.move(p.x, p.y, over)
    }
    v.onPointer = (phase, button, e) => {
      if (e) pointer = { x: e.clientX, y: e.clientY, over: e.target === v.canvas || !!desk.drag }
      if (phase === 'cancel') {
        desk.drag = desk.aim = undefined
        return
      }
      aimAt(pointer.over)
      if (phase === 'down') desk.down(button)
      else if (phase === 'up') desk.up()
    }
    v.onWheel = (d) => {
      const before = world()
      desk.zoom = Math.min(3, Math.max(1, desk.zoom * (d > 0 ? 1 / 1.18 : 1.18)))
      frameCamera(1)
      const after = world()
      desk.pan.x += before.x - after.x
      desk.pan.y += before.y - after.y
    }
    function frameCamera(k: number) {
      const W = desk.plan.w * T,
        H = desk.plan.h * T,
        both = desk.mode === 'vs',
        docks = desk.level.docks.length > 0
      // The whole room fits above the hotbar at zoom 1.
      const left = both ? 92 : 26,
        right = docks ? 100 : 26,
        height = v.canvas.clientHeight,
        width = v.canvas.clientWidth,
        bar = Math.min(100, height * 0.15)
      const scale = Math.min(width / (W + left + right), (height - bar) / (H + WALL + 20)) * desk.zoom
      const want = Math.min(760, Math.max(130, Math.round(height / scale / 2) * 2))
      if (want !== tall) {
        tall = want
        ;(v as { tall: number }).tall = want
        v.canvas.width = 1
        v.resize()
      }
      // Spare width goes to the left, where the tips hang.
      const base = scale / desk.zoom,
        spare = width / base - W - left - right,
        lead = both
          ? spare / 2
          : Math.min(spare, Math.max(spare / 2, (width > 1180 ? 322 : 258) / base - left))
      const cx = width / base / 2 - left - lead + desk.pan.x,
        cy = desk.zoom <= 1.001 ? -WALL - 8 + tall / 2 : -WALL - 8 + height / base / 2 + desk.pan.y
      if (desk.zoom <= 1.001) desk.pan.x = desk.pan.y = 0
      desk.pan.x = Math.min(W / 2, Math.max(-W / 2, desk.pan.x))
      desk.pan.y = Math.min(H / 2 + 30, Math.max(-H / 2 - 30, desk.pan.y))
      camX += (cx - camX) * k
      camY += (cy - camY) * k
      v.cam.x = camX
      v.cam.y = camY
    }
    const thing = (
      y: number,
      s: Sheet,
      f: number,
      x: number,
      top: number,
      kind = What.sprite,
      c = -1,
    ): Thing => {
      const t = (pool[used] ??= { y: 0, s, f: 0, x: 0, top: 0, flip: false, sy: 1, alpha: 1, c: 0, kind: 0 })
      used++
      t.y = y
      t.s = s
      t.f = f
      t.x = x
      t.top = top
      t.flip = false
      t.sy = 1
      t.alpha = 1
      t.c = c
      t.kind = kind
      return t
    }
    const centre = (c: number) => [(c % desk.plan.w) * T + 10, Math.floor(c / desk.plan.w) * T + 10] as const
    // Where a parcel rests on a tile. Bends hold it slightly towards the inside.
    function rest(c: number, at: number, id: number): [number, number] {
      const [x, y] = centre(c),
        p = desk.plan.cells[c]
      if (at === 2) return [x + ((id * 7) % 9) - 4, y + 3 + ((id * 5) % 7) - 3]
      if (p?.k !== K.belt) return [x, y - 3]
      const from = desk.bend(c)
      if (from === p.r) return [x, y - 3]
      return [x + (dirs[p.r][0] - dirs[from][0]) * 2.9, y - 3 + (dirs[p.r][1] - dirs[from][1]) * 2.9]
    }
    // Motion of every parcel between two beats. Worked out once per beat, not per frame.
    function pair(a: Snap, b: Snap) {
      motions = []
      still = new Set()
      leaving = new Map()
      held = new Map()
      const { cells, w } = desk.plan
      const pocket = (c: number) => cells[c]?.k === K.buffer || cells[c]?.k === K.packer
      const mouth = (c: number, d: number): [number, number] => {
        const [x, y] = centre(c)
        return [x + dirs[d][0] * 9, y - 3 + dirs[d][1] * 9]
      }
      for (const [id, q] of b.items) {
        if (q.at === 1 && pocket(q.c)) held.set(q.c, [...(held.get(q.c) ?? []), q.k])
        const p = a.items.get(id)
        let [x1, y1] = rest(q.c, q.at, id),
          [x0, y0] = p ? rest(p.c, p.at, id) : [x1, y1]
        let show0 = !!p && p.at !== 1,
          show1 = q.at !== 1
        const part = cells[q.c]
        if (!p && part?.k === K.chute) {
          // Only chutes in the outer wall have a duct behind them.
          const back = part.f && desk.mode !== 'vs' ? 16 : 3
          x0 = x1 - dirs[part.r][0] * back
          y0 = y1 - dirs[part.r][1] * back
          show0 = true
        } else if (!p) show0 = show1
        if (p && p.at === 1 && q.at === 0 && part?.k === K.tunnel) {
          ;[x0, y0] = mouth(q.c, (part.r + 2) % 4)
          show0 = true
        }
        if (p && p.at === 0 && q.at === 1 && cells[p.c]?.k === K.tunnel) {
          ;[x1, y1] = mouth(p.c, cells[p.c]!.r)
          show0 = true
        } else if (p && p.at === 0 && q.at === 1) show0 = true
        if (p && p.at === 1 && pocket(p.c) && q.at === 0) show0 = q.c !== p.c
        const same = !!p && p.c === q.c && q.at === 0
        if (same) still.add(q.c)
        if (!show0 && !show1) continue
        const m = {
          id,
          k0: p?.k ?? q.k,
          k1: q.k,
          x0,
          y0,
          x1,
          y1,
          show0,
          show1,
          still: same,
          ground: q.at === 2,
        }
        motions.push(m)
        if (p && !same && p.at === 0) leaving.set(p.c, m)
      }
      for (const [id, p] of a.items) {
        if (b.items.has(id) || p.at === 2) continue
        const part = cells[p.c]
        if (!part) continue
        for (let d = 0; d < 4; d++) {
          const t = p.c + [1, w, -1, -w][d],
            into = cells[t]
          if (!into || (into.k !== K.dock && into.k !== K.bin) || !gives(part, d)) continue
          if (!b.ev.some(([n, c]) => c === t && (n === 'ship' || n === 'bin'))) continue
          const [x0, y0] = rest(p.c, p.at, id),
            [x1, y1] = centre(t)
          const deep = into.k === K.dock && into.f ? 14 * (t % w === 0 ? -1 : 1) : 0
          motions.push({
            id,
            k0: p.k,
            k1: p.k,
            x0,
            y0,
            x1: x1 + deep,
            y1: y1 - 3,
            show0: true,
            show1: false,
            still: false,
            ground: false,
          })
          break
        }
      }
    }
    // --- pieces of the frame ---
    function outside(t: number, rain: number) {
      const { od } = desk.s
      desk.level.docks.forEach((d, i) => {
        const o = od[i]
        if (!o) return
        const right = d.x > 0,
          full = o.w.length > 0 && o.w.every((w: any, j: number) => o.g[j] >= w.n),
          away = o.shut || (full && desk.s.phase !== 'plan')
        const q = (trucks[i] ??= { x: away ? 200 : 0, speed: 0, want: '' })
        const goal = away ? 200 : 0
        if (away) q.speed = Math.min(170, q.speed + 2.4)
        else q.speed = Math.max(14, q.x * 2.6)
        const before = q.x
        q.x = goal > q.x ? Math.min(goal, q.x + q.speed / 60) : Math.max(goal, q.x - q.speed / 60)
        if (!away && q.x === 0) q.speed = 0
        if (q.x >= 199) return
        const moving = q.x !== before,
          s = truckSheet(),
          y = d.y * T + 10 - 27 + (moving && Math.floor(t * 14) % 2 ? -1 : 0),
          x = right ? desk.plan.w * T + 7 + q.x : -7 - s.w - q.x
        v.sprite(s, i, x, y, { flip: !right })
        if (moving && Math.random() < 0.25)
          v.burst(right ? x + 6 : x + s.w - 6, y + 44, {
            n: 1,
            colors: ['#8d8798', '#6b6678', '#514c60'],
            speed: 10,
            up: 14,
            life: 0.7,
            size: 4,
          })
        // The order is painted on the side.
        const left = right ? x + 8 : x + s.w - 57,
          list = o.w as { k: number; n: number; lo?: number; hi?: number }[],
          each = 48 / Math.max(1, list.length)
        px.box(left, y + 17, 49, 20, '#f7ebc9').box(left, y + 17, 49, 1, '#fffdf0')
        list.forEach((w, j) => {
          const cx = Math.round(left + each * (j + 0.5)),
            rest = w.n - o.g[j],
            active = !o.seq || o.at % list.length === j
          v.sprite(parcel(w.k | ((w.lo ?? 0) > 4 ? 9 << 5 : 3 << 5)), 0, cx - (each > 30 ? 19 : 10), y + 15, {
            alpha: rest ? (active ? 1 : 0.45) : 0.25,
          })
          const wide = each > 30
          say(
            v.g,
            rest ? String(rest) : '✓',
            wide ? cx + 4 : cx - 2,
            y + (wide ? 25 : 38),
            rest ? (wide ? INK : active ? paper[5] : '#e2b9a8') : wide ? '#2c6a4b' : '#c9f5b8',
          )
          if ((w.hi ?? 99) < 5) say(v.g, '<5', cx + 4, y + 18, '#2f5cc0')
          if ((w.lo ?? 0) > 4) say(v.g, '≥5', cx + 4, y + 18, '#a82a41')
        })
        // Rear light tells whether the dock takes the next parcel.
        const lx = right ? desk.plan.w * T + 4 : -8
        const ok = !away && q.x < 2 && (o.note < 0 || o.open > 0)
        v.glow.fillStyle = ok ? mint[4] : red[3]
        v.glow.fillRect(lx, d.y * T - 5, 3, 3)
        if (o.note >= 0) {
          // Night guard booth with the note on the door.
          px.box(lx - 4, d.y * T + 2, 12, 16, o.open ? '#120e1e' : steel[2])
          if (!o.open) for (let j = 0; j < 4; j++) px.box(lx - 4, d.y * T + 3 + j * 4, 12, 1, steel[4])
        }
      })
      if (rain) {
        const { x, r, y, b } = v.view
        v.g.fillStyle = '#c9d8f0'
        v.g.globalAlpha = 0.35
        const W = desk.plan.w * T,
          H = desk.plan.h * T
        for (let i = 0; i < 90 * rain; i++) {
          const rx = x + ((i * 97 + Math.floor(t * 8 + i) * 53) % (r - x)),
            ry = y + ((i * 61 + Math.floor(t * 8 + i) * 31) % (b - y))
          if (rx > -12 && rx < W + 12 && ry < H + 8 && ry > -WALL - 8) continue
          if (i % 3) v.g.fillRect(rx, ry, 1, 5)
          else v.g.fillRect(rx - 1, ry, 3, 1)
        }
        v.g.globalAlpha = 1
      }
    }
    function sunlight(hour: number, sun: number, rain: number, t: number) {
      const g = v.g,
        lean = ((hour - 12.5) / 6) * 42
      g.save()
      g.globalCompositeOperation = 'screen'
      if (sun >= 0.05) {
        g.globalAlpha = 0.24 * sun
        layers.sun(g, room!.panes, lean, hour > 16.5 || hour < 7.5 ? '#ffa45c' : '#ffe2a8')
      }
      // The skylight above throws a soft cross-barred patch. Rain runs down it.
      const W = desk.plan.w * T,
        H = desk.plan.h * T,
        w = Math.min(150, W * 0.42),
        h = Math.min(84, H * 0.5),
        sx = W / 2 - w / 2 + lean * 0.4,
        sy = H / 2 - h / 2 + 8
      g.globalAlpha = sun > 0.2 ? 0.12 * sun : 0.09
      g.fillStyle = sun > 0.2 ? '#fff0cc' : '#8fa8ff'
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 2; j++)
          g.fillRect(
            Math.round(sx + (i * w) / 3),
            Math.round(sy + (j * h) / 2),
            Math.round(w / 3 - 4),
            Math.round(h / 2 - 4),
          )
      if (rain) {
        g.globalAlpha = 0.16 * rain
        g.fillStyle = '#dbe8ff'
        for (let i = 0; i < 34; i++) {
          const x = sx + ((i * 37) % w),
            y = sy + ((i * 23 + t * (16 + (i % 5) * 7)) % h)
          g.fillRect(Math.round(x), Math.round(y), 1, 3 + (i % 4))
        }
      }
      g.restore()
    }
    function floorParts(a: Snap, f: number, spin: number) {
      const { cells, w } = desk.plan
      layers.bed(v.g, spin)
      for (let c = 0; c < cells.length; c++) {
        const p = cells[c]
        if (!p) continue
        const x = (c % w) * T,
          y = Math.floor(c / w) * T,
          stuck = still.has(c) || !!a.st.get(c)?.[0]
        if (p.k === K.dock) dock(c, p, x, y, f)
        else if (p.k === K.splitter)
          v.sprite(layers.looks[c]!.under!, stuck || !a.items.size ? 0 : spin * 0.8, x - MX, y - MY)
        else if (stuck && spin && layers.looks[c]?.belt) layers.belt(v.g, c, 0, x, y)
      }
    }
    function dock(c: number, p: NonNullable<Cell>, x: number, y: number, f: number) {
      const right = c % desk.plan.w > 0,
        free = !p.f
      px.box(x, y - 3, T, T + 1, INK)
        .box(x + 1, y - 2, 18, 18, steel[2])
        .box(x + 1, y - 2, 18, 1, steel[4])
        .box(x, y + 17, T, 2, '#1c1830')
      for (let i = 0; i < 5; i++)
        px.box(x + i * 4, y - 3, 2, 2, gold[4]).box(x + i * 4, y + 15, 2, 2, gold[4])
      const k = Math.floor((desk.head % 1) * 6)
      for (let i = 0; i < 3; i++) {
        const q = (i * 6 + k) % 18,
          ax = free ? x + 7 : right ? x + 1 + q : x + 17 - q
        px.box(ax, y + 3, free ? 6 : 1, 1, gold[3])
          .box(free ? ax + 1 : right ? ax + 1 : ax - 1, y + 4, free ? 4 : 1, 1, gold[3])
          .box(free ? ax + 2 : right ? ax + 2 : ax - 2, y + 5, free ? 2 : 1, 1, gold[3])
        if (!free) px.box(right ? ax + 1 : ax - 1, y + 6, 1, 1, gold[3]).box(ax, y + 7, 1, 1, gold[3])
      }
      if (free) px.box(x + 3, y + 8, 14, 5, INK).box(x + 4, y + 9, 12, 3, '#120e1e')
    }
    function frameFor(c: number, p: NonNullable<Cell>, s: Sheet, a: Snap, b: Snap, f: number, t: number) {
      const st = a.st.get(c),
        on = (a.sig.get(c) ?? 0) > 0
      switch (p.k) {
        case K.stamper:
          return st?.[1] ? (f < 0.3 ? 0 : f < 0.45 ? 1 : f < 0.7 ? 2 : f < 0.85 ? 3 : 4) : 0
        case K.painter:
          return st?.[1] ? 1 + (Math.floor(t * 12) % 3) : 0
        case K.wrapper:
          return st?.[1] ? 1 + (Math.floor(t * 14) % 5) : 0
        case K.packer:
          return f > 0.7 && b.ev.some(([n, at]) => n === 'box' && at === c) ? 1 : 0
        case K.pusher:
          return b.ev.some(([n, at]) => n === 'push' && at === c) ? (f < 0.2 ? 1 : f < 0.6 ? 2 : 3) : 0
        case K.bin:
          return b.ev.some(([n, at]) => n === 'bin' && at === c) ? 1 + (Math.floor(f * 6) % 3) : 0
        case K.sorter: {
          const was = arm.get(c) ?? 0,
            busy = leaving.get(c)
          const d = dirs[p.r],
            aside = busy ? Math.abs((busy.x1 - busy.x0) * d[0] + (busy.y1 - busy.y0) * d[1]) < 8 : false,
            next = busy ? was + ((aside ? 1 : 0) - was) * 0.4 : was
          arm.set(c, next)
          return Math.round(next * 3)
        }
        case K.merger:
          return Math.floor(desk.head * 2) % 2
        case K.lever:
          return st?.[2] ? 1 : 0
        case K.button:
          return effects.pressed(c) ? 1 : 0
        default:
          return on && s.n > 1 ? 1 : 0
      }
    }
    function machines(a: Snap, b: Snap, f: number, t: number) {
      const { cells, w, h } = desk.plan,
        pops = new Map(desk.placed.map((p) => [p.c, p.at]))
      for (let row = 0; row < h; row++) {
        const list = (rows[row] ??= []),
          cy = row * T
        list.length = 0
        for (let c = row * w; c < (row + 1) * w; c++) {
          const p = cells[c]
          if (!p) continue
          const cx = (c % w) * T
          if (p.k === K.block) {
            if (desk.level.prop === 'pipe') pipe(cx, cy, c)
            else if (desk.level.prop === 'wall') divider(cx, cy)
            else list.push(c, crateAt(c, w))
            continue
          }
          const at = pops.get(c),
            age = at === undefined ? 1 : Math.min(1, (t - at) / 0.26)
          if (p.k === K.belt && age < 1) {
            v.glow.fillStyle = '#ffffff'
            v.glow.globalAlpha = 0.5 * (1 - age)
            v.glow.fillRect(cx + 2, cy - 1, 16, 16)
            v.glow.globalAlpha = 1
          }
          const s = layers.looks[c]?.over
          if (!s) continue
          const jam = b.st.get(c)?.[0] ?? 0,
            frame = Math.floor(frameFor(c, p, s, a, b, f, t)) % s.n
          const broken = jam === 1 || jam === 2
          if (age >= 1 && !broken && p.k !== K.chute) {
            list.push(c, frame)
            continue
          }
          const shake = broken && !desk.props.reducedMotion ? Math.round(Math.sin(t * 60 + c)) : 0,
            big = p.k === K.pusher
          const q = thing(
            cy + (p.k === K.chute ? 14 : 13),
            s,
            frame,
            cx - (big ? 18 : MX) + shake,
            cy - (big ? 30 : MY),
            What.machine,
            c,
          )
          q.sy = 1 + Math.sin(age * Math.PI * 2.2) * 0.28 * (1 - age)
        }
        if (list.length)
          thing(cy + 13, layers.row(row, list), 0, layers.rowX, cy + layers.rowY, What.row, row)
      }
    }
    function pipe(x: number, y: number, c: number) {
      const s = desk.level.w,
        warm = (c % s) % 2 === 1,
        r = warm ? ramp.brick : steel
      px.box(x, y - 14, T, T, INK)
        .box(x + 1, y - 14, 18, T, r[2])
        .box(x + 2, y - 14, 5, T, r[4])
        .box(x + 3, y - 14, 2, T, r[5])
        .box(x + 13, y - 14, 5, T, r[1])
      if (Math.floor(c / s) % 3 === 0)
        px.box(x, y - 10, T, 6, INK)
          .box(x + 1, y - 9, 18, 4, r[3])
          .box(x + 2, y - 9, 6, 4, r[5])
      if (Math.floor(c / s) === desk.level.h - 1)
        px.box(x, y + 6, T, 14, INK)
          .box(x + 1, y + 6, 18, 12, r[1])
          .box(x + 2, y + 6, 5, 12, r[3])
    }
    function divider(x: number, y: number) {
      px.box(x, y - 16, T, T, '#3a2c46')
        .box(x, y - 16, 2, T, '#5b4766')
        .box(x + 18, y - 16, 2, T, '#241a30')
        .box(x + 5, y - 16, 10, T, steel[1])
        .box(x + 6, y - 16, 3, T, steel[3])
      if (Math.floor(y / T) % 2) px.box(x + 4, y - 12, 12, 5, steel[2]).box(x + 4, y - 12, 12, 1, steel[4])
      if (y >= (desk.level.h - 1) * T) px.box(x, y + 4, T, 16, '#2b2136')
    }
    // Displays, contents and trouble signs that sit on top of a machine sprite.
    function details(c: number, a: Snap, f: number, t: number) {
      const p = desk.plan.cells[c]!,
        x = (c % desk.plan.w) * T,
        y = Math.floor(c / desk.plan.w) * T,
        st = a.st.get(c),
        value = a.sig.get(c) ?? 0,
        inside = held.get(c) ?? none,
        dot = (dx: number, dy: number, w: number, h: number, color: string) => {
          v.glow.fillStyle = color
          v.glow.fillRect(x + dx, y + dy, w, h)
        }
      if (p.k === K.buffer)
        inside.forEach((k, i) => {
          const r = ramps[colour(k)],
            bx = x + 4 + (i % 2) * 7,
            by = y + 5 - Math.floor(i / 2) * 6
          px.box(bx, by, 5, 4, isBox(k) ? ramps[0][3] : r[3]).box(bx, by - 1, 5, 2, r[4])
          if (k & STAMP) px.box(bx + 2, by + 1, 2, 2, paper[5])
        })
      else if (p.k === K.packer) {
        inside.forEach((k, i) => {
          const r = ramps[colour(k)]
          px.box(x + 4 + (i % 3) * 4, y + 1 - Math.floor(i / 3) * 3, 4, 4, r[2]).box(
            x + 4 + (i % 3) * 4,
            y + 1 - Math.floor(i / 3) * 3,
            3,
            2,
            r[4],
          )
        })
        say(v.g, String(inside.length), x + 15, y - 12, INK)
      } else if (p.k === K.counter)
        say(v.glow, `${st?.[2] ?? 0}-${p.v}`, x + 4, y + 6, value ? mint[4] : lemon[4])
      else if (p.k === K.timer)
        say(v.glow, String(p.v), x + (p.v > 9 ? 9 : 11), y + 6, value ? mint[4] : lemon[4])
      else if (p.k === K.scale && value) say(v.glow, String(value), x + (value > 9 ? 7 : 9), y + 13, mint[4])
      if (value) {
        if (p.k === K.lamp) {
          const r = p.v ? ramps[p.v] : paper
          v.glow.globalAlpha = 0.9
          dot(6, -8, 9, 8, r[4])
          dot(7, -7, 4, 3, '#ffffff')
          v.glow.globalAlpha = 1
          v.light(x + 10, y, 78, r[4], 1)
        } else if (p.k === K.scanner) {
          dot(2, -12, 1, 1, '#d8ffd0')
          const s = Math.sin(t * 9) * 4
          v.glow.globalAlpha = 0.75
          dot(3, 3 + s, 14, 1, '#7dffb0')
          v.glow.globalAlpha = 1
        } else if (def(p.k).cat === 'logic') dot(16, 1, 2, 2, '#c8ffc0')
        else if (p.k === K.buzzer) dot(8, -4, 4, 2, gold[5])
      }
      if (p.k === K.stamper && st?.[1] && f > 0.55 && f < 0.72)
        ((v.glow.globalAlpha = 0.5), dot(3, 4, 14, 1, '#fff3a8'), (v.glow.globalAlpha = 1))
      if (p.k === K.tunnel && !desk.linked(c, pipes)) bubble(x + 10, y - 28, 4)
    }
    // Cats, junk and broken machines, on belts as well as on machines.
    function trouble(b: Snap, t: number) {
      for (const [c, [jam, , , fixed]] of b.st) {
        if (!jam || !desk.plan.cells[c]) continue
        const x = (c % desk.plan.w) * T,
          y = Math.floor(c / desk.plan.w) * T,
          bob = Math.round(Math.sin(t * 5) * 1.5),
          flat = desk.plan.cells[c]!.k === K.belt ? 14 : 0
        if (jam === 3) {
          v.sprite(catSheet(), Math.floor(t * 1.5) % 2, x - 1, y - 30 + flat)
          bubble(x + 10, y - 38 + flat + bob, 1)
          continue
        }
        bubble(x + 10, y - 30 + flat + bob, 3)
        if (jam === 2)
          for (let i = 0; i < 3; i++)
            px.box(x + 3 + i * 5, y + 16, 4, 3, INK).box(
              x + 4 + i * 5,
              y + 17,
              2,
              1,
              i < fixed ? mint[4] : red[3],
            )
        v.light(x + 10, y, 34, '#ff5a3c', 0.5 + Math.sin(t * 8) * 0.3)
      }
    }
    const bubble = (x: number, y: number, n: number) => v.sprite(emotes(), n, x - 8, y - 9, { to: v.top })
    function shadow(x: number, y: number, w: number, a = 0.3) {
      v.g.globalAlpha = a
      v.g.drawImage(shade(w), Math.round(x - w), Math.round(y - 1))
      v.g.globalAlpha = 1
    }
    function parcels(f: number) {
      const inAir = new Set(desk.flights.map((q) => q.id))
      desk.hovered = -1
      let best = 10
      for (const m of motions) {
        if (inAir.has(m.id) || !(f < 0.5 ? m.show0 : m.show1 || m.show0)) continue
        if (f > 0.93 && !m.show1) continue
        const x = m.x0 + (m.x1 - m.x0) * f,
          y = m.y0 + (m.y1 - m.y0) * f,
          k = f > 0.6 ? m.k1 : m.k0,
          settle = m.still && !m.ground ? Math.abs(Math.sin(performance.now() / 300 + m.id)) * 0.4 : 0
        shadow(x, y + 5, 7, 0.28)
        thing(y + 2 + (m.ground ? 3 : 0), parcel(k), 0, x - 10, y - 14 - settle)
        const d = Math.hypot(desk.point.x - x, desk.point.y - (y - 2))
        if (d < best && desk.point.over && desk.tool.t === 'hand') {
          best = d
          desk.hovered = m.id
        }
      }
    }
    function flying() {
      const now = performance.now() / 1000
      for (const q of desk.flights) {
        const f = Math.min(1, (now - q.at) / q.s),
          x = (q.a[0] + (q.b[0] - q.a[0]) * f) * T,
          y = (q.a[1] + (q.b[1] - q.a[1]) * f) * T,
          z = Math.sin(f * Math.PI) * (10 + q.s * 40) + (1 - f) * 20
        shadow(x, y + 2, 6, 0.25)
        const s = parcel(q.k)
        v.sprite(s, 0, x - 10, y - 16 - z, {
          rot: f < 1 ? f * 6.283 * (q.b[0] < q.a[0] ? -1 : 1) : 0,
          to: v.g,
        })
        if (f < 1 && Math.random() < 0.3)
          v.burst(x, y - z, { n: 1, colors: ['#fff3a8', '#eda33c'], speed: 6, life: 0.3 })
      }
    }
    function crew(dt: number, t: number) {
      const mine = desk.props.me.id
      for (const m of desk.mates.values()) {
        const dx = m.tx - m.sx,
          dy = m.ty - m.sy,
          d = Math.hypot(dx, dy),
          stride = Math.min(d, 9 * dt)
        if (d > 0.01) {
          m.sx += (dx / d) * stride
          m.sy += (dy / d) * stride
        }
        const ex = m.sx - m.x,
          ey = m.sy - m.y,
          k = Math.min(1, dt * 16)
        m.x += ex * k
        m.y += ey * k
        const speed = (Math.hypot(ex, ey) * k) / dt
        m.moving = speed > 0.7
        if (m.moving) {
          m.still = 0
          if (Math.abs(ex) > Math.abs(ey) * 0.8) {
            m.face = 1
            m.flip = ex < 0
          } else m.face = ey < 0 ? 2 : 0
        } else m.still += dt
        const c = desk.cellAt(m.x * T, m.y * T - 2),
          p = desk.plan.cells[c],
          lift = !p ? 0 : p.k === K.belt ? 4 : p.k === K.block ? 14 : 10
        m.hop += (lift - m.hop) * Math.min(1, dt * 14)
        let pose: Pose =
          m.hold >= 0 ? (m.moving ? 'haul' : 'hold') : m.moving ? 'walk' : m.still > 25 ? 'nap' : 'idle'
        if (m.until > t && m.hold < 0 && !m.moving && m.pose in poses) {
          pose = m.pose as Pose
          if (pose === 'build' || pose === 'kick') {
            m.face = 1
            m.flip = m.cx < m.x
          }
        } else if (!m.moving && pose !== 'nap' && m.still > 0.5) m.face = 0
        const rate =
          pose === 'walk' || pose === 'haul'
            ? 13
            : pose === 'build'
              ? 11
              : pose === 'kick'
                ? 9
                : pose === 'idle'
                  ? 2.4
                  : 6
        const x = m.x * T,
          y = m.y * T
        shadow(x, y - 1, 6)
        const q = thing(
          y,
          worker(m.slot),
          frameOf(m.face, pose, pose === 'idle' && t % 4 > 0.2 ? (t * rate) % 3 : t * rate),
          x - CW / 2,
          y - CH + 2 - m.hop,
        )
        q.flip = m.flip && m.face === 1
        if (m.hold >= 0)
          thing(
            y + 0.1,
            parcel(m.hold),
            0,
            x - 10,
            y - CH - 13 - m.hop + (m.moving ? Math.round(Math.sin(t * 16)) : 0),
          )
        if (m.still > 27 && Math.floor(t * 1.2) % 3 === 0) say(v.top, '-', x + 6, y - 30, paper[5])
        if (m.emote >= 0 && t - m.emoteAt < 2.4)
          bubble(
            x,
            y - 34 - m.hop - Math.round(Math.sin(Math.min(1, (t - m.emoteAt) * 6) * 1.57) * 5),
            m.emote,
          )
        if (m.id !== mine || desk.mates.size > 1)
          label(m.name.slice(0, 12), x, y + 6, crewRamps[m.slot % 4][4], m.id === mine ? 0.85 : 1)
      }
      const cat = desk.pet
      if (![...(desk.snaps.at(-1)?.st.values() ?? [])].some((q) => q[0] === 3)) {
        const on = desk.plan.cells[desk.cellAt(cat.x * T, cat.y * T)],
          lift =
            !cat.walk && on
              ? def(on.k).cat === 'make' || on.k === K.scanner || on.k === K.buffer
                ? 26
                : 13
              : 0
        cat.lift = lift
        shadow(cat.x * T, cat.y * T + 2, 6, 0.2)
        const q = thing(
          cat.y * T + (cat.walk ? 0 : 12),
          catSheet(),
          cat.walk
            ? 2 + (Math.floor(t * 9) % 4)
            : cat.y < 0
              ? 6 + (Math.floor(t * 0.8) % 2)
              : Math.floor(t * 1.1) % 2,
          cat.x * T - 11,
          cat.y * T - 12 - lift,
        )
        q.flip = cat.flip
      }
    }
    function cables(a: Snap, t: number) {
      if (!wiring) return
      const lift = desk.drag?.t === 'wire' || desk.lit
      v.g.globalAlpha = lift ? 1 : 0.85
      v.g.drawImage(wiring, -40, -60)
      v.g.globalAlpha = 1
      for (const w of desk.cables) {
        if ((a.sig.get(w.from) ?? 0) <= 0) continue
        v.glow.drawImage(...glowing(w))
        // Beads of light run towards the input.
        v.glow.fillStyle = '#ffffff'
        for (let i = Math.floor((t * 70) % 16) * 2; i < w.pts.length; i += 32)
          v.glow.fillRect(w.pts[i], w.pts[i + 1], 2, 2)
      }
    }
    return (dt, t) => {
      const s = desk.s
      desk.tick(dt)
      const key = desk.level.id + desk.plan.w
      if (key !== roomKey) {
        roomKey = key
        room = buildRoom(desk.level, desk.mode)
        layers.room()
        trucks.length = 0
        hourClock = 0
        arm.clear()
        effects.clear()
        desk.pan.x = desk.pan.y = 0
        desk.zoom = desk.mode === 'sandbox' ? 1.5 : 1
        frameCamera(1)
        planSeen = undefined
      }
      if (!s.paused) hourClock += dt
      if (v.steer || v.climb) {
        if (desk.zoom < 1.3) desk.zoom = 1.3
        desk.pan.x += v.steer * dt * 220
        desk.pan.y += v.climb * dt * 220
      }
      frameCamera(Math.min(1, dt * 14))
      v.begin(0.00001, t)
      aimAt(pointer.over)
      if (planSeen !== desk.plan) {
        planSeen = desk.plan
        pipes = tunnels(desk.plan)
        layers.plan(pipes)
        wiring = desk.wire()
        pairKey = ''
      }
      const i = Math.floor(desk.head),
        a = desk.snapAt(i) ?? empty,
        b = desk.snapAt(i + 1) ?? a,
        f = Math.min(1, Math.max(0, desk.head - i))
      const pk = a.beat + '.' + b.beat + '.' + desk.version
      if (pk !== pairKey) {
        pairKey = pk
        pair(a, b)
      }
      const free = desk.mode === 'sandbox' || desk.mode === 'rush',
        hour = desk.level.hour + hourClock / (free ? 24 : 70),
        rain =
          desk.level.rain ?? (free ? Math.max(0, Math.min(1, Math.sin(hourClock / 41 + 4) * 2.4 - 1.2)) : 0),
        tone = daylight(hour, rain),
        night = Math.max(0, Math.min(1, (0.75 - tone.a[0]) * 2.6))
      const dark = s.sides ? s.sides.map((q: any) => q.dark > 0) : []
      v.ambient = tone.a
      used = 0

      layers.sky(v.g, room!.panes, tone, t, rain)
      v.g.drawImage(room!.image, room!.x, room!.y)
      outside(t, rain)
      sunlight(hour % 24, tone.sun, rain, t)
      floorParts(a, f, Math.floor(f * 20) % 10)
      if (night > 0.02 || rain)
        for (const l of room!.lamps)
          if (!dark[desk.half(desk.cellAt(l.x, l.y))])
            v.light(l.x, l.y, 92, '#ffc98a', 0.62 * Math.max(night, rain * 0.35))
      for (const [n, off] of dark.entries())
        if (off) {
          const W = desk.plan.w * T
          v.g.globalAlpha = 0.86
          px.box(n ? W / 2 + 10 : 0, -WALL, W / 2 - 10, WALL + desk.plan.h * T, '#07060f')
          v.g.globalAlpha = 1
        }
      machines(a, b, f, t)
      parcels(smooth(f) * 0.25 + f * 0.75)
      crew(dt, t)
      const list = pool.slice(0, used).sort((p, q) => p.y - q.y)
      for (const q of list) {
        if (q.sy !== 1) v.sprite(q.s, q.f, q.x, q.top + (q.s.h * (1 - q.sy)) / 2, { sx: 2 - q.sy, sy: q.sy })
        else v.sprite(q.s, q.f, q.x, q.top, q.flip ? { flip: true } : undefined)
        if (q.kind === What.machine) details(q.c, a, f, t)
        else if (q.kind === What.row)
          for (let i = 0; i < rows[q.c].length; i += 2) details(rows[q.c][i], a, f, t)
      }
      trouble(b, t)
      flying()
      for (const x of room!.bells) {
        const ring = effects.ringing(t)
        v.sprite(bellSheet(), ring ? 1 + (Math.floor(t * 12) % 2) : 0, x - 8, -43)
      }
      cables(a, t)
      effects.frame(dt, t, a, b, night, rain)
      v.drawBits()
      for (const m of desk.mates.values())
        if (night > 0.1) v.light(m.x * T, m.y * T - 12, 44, '#ffe2b0', night * 0.8)
      if (night > 0.1)
        for (let x = 6; x < desk.plan.w * T; x += 13) {
          const c = [gold[4], red[4], mint[4], '#86c0f7'][Math.floor(x / 13) % 4]
          v.glow.fillStyle = c
          v.glow.fillRect(x, -WALL + 9 + Math.round(Math.sin(((x % 40) / 40) * Math.PI) * 5), 2, 2)
        }
      if (night > 0.1)
        desk.level.docks.forEach((d) =>
          v.light(d.x > 0 ? desk.plan.w * T + 40 : -40, d.y * T + 6, 58, '#ffd9a0', night * 0.7),
        )
      overlay(t)
      cursors(t)
      effects.floats(t, label)
    }
  }
const empty: Snap = { beat: 0, items: new Map(), sig: new Map(), st: new Map(), ev: [] }
