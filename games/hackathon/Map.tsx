// One network on screen: cables with live traffic, machines, fog and the cats that broke in.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
} from 'react'
import {
  Bomb,
  Check,
  CircleHelp,
  Download,
  Ghost,
  KeyRound,
  LockKeyhole,
  Minus,
  Plus,
  ShieldHalf,
} from 'lucide-react'
import { Face, type Mood } from './faces'
import { FileIcon, Gear } from './gear'
import { crews, isLeaf, kindOf, names, parents, type Guard, type SideView } from './shared'

type Spot = { x: number; y: number }
// Fractions of the board. Index 0 is the internet, then the nodes in order.
export const spots: Spot[] = [
  { x: 0.065, y: 0.52 },
  { x: 0.225, y: 0.52 },
  { x: 0.44, y: 0.28 },
  { x: 0.44, y: 0.76 },
  { x: 0.675, y: 0.125 },
  { x: 0.895, y: 0.28 },
  { x: 0.675, y: 0.42 },
  { x: 0.675, y: 0.62 },
  { x: 0.895, y: 0.76 },
  { x: 0.675, y: 0.905 },
]
export const guardIcon: Record<Guard, typeof Bomb> = { firewall: ShieldHalf, trap: Bomb, decoy: Ghost }
const chain = (n: number): number[] => (n < 0 ? [-1] : [...chain(parents[n]), n])
type Flight = { path: number[]; back: boolean; born: number; time: number; fake: boolean; color: string }
type Spark = {
  x: number
  y: number
  vx: number
  vy: number
  born: number
  life: number
  color: string
  size: number
}
export class MapFx {
  flights: Flight[] = []
  sparks: Spark[] = []
  rings: { node: number; born: number; color: string }[] = []
  w = 1
  h = 1
  // Send a file from a machine out to the internet, or from the internet into a machine.
  fly(node: number, out: boolean, color: string, fake = false) {
    this.flights.push({ path: chain(node), back: out, born: performance.now(), time: 900, fake, color })
  }
  burst(node: number, color: string, n = 26) {
    const p = spots[node + 1]
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28,
        v = 40 + Math.random() * 130
      this.sparks.push({
        x: p.x * this.w,
        y: p.y * this.h,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 40,
        born: performance.now(),
        life: 400 + Math.random() * 500,
        color,
        size: Math.random() > 0.5 ? 2 : 1,
      })
    }
    this.rings.push({ node, born: performance.now(), color })
  }
}
const bend = (a: Spot, b: Spot, f: number): Spot => {
  // The same curve for the cable and everything that travels on it.
  const g = 1 - f,
    m = (a.x + b.x) / 2
  return {
    x: g * g * g * a.x + 3 * g * g * f * m + 3 * g * f * f * m + f * f * f * b.x,
    y: g * g * g * a.y + 3 * g * g * f * a.y + 3 * g * f * f * b.y + f * f * f * b.y,
  }
}
const along = (path: number[], f: number): Spot => {
  const n = path.length - 1,
    i = Math.min(n - 1, Math.floor(f * n))
  return bend(spots[path[i] + 1], spots[path[i + 1] + 1], f * n - i)
}
type Props = {
  side: SideView
  index: number
  home: boolean
  selected: number
  hint: number
  drop: number
  setup: boolean
  pool: number
  locked: boolean
  calm: boolean
  avatars: number[]
  who: string[]
  me: number
  fx: MutableRefObject<MapFx>
  choose: (n: number) => void
  files: (n: number, by: number) => void
  post: (guard: number, n: number) => void
  mood: (i: number) => Mood
}
export function NetworkMap(p: Props) {
  const box = useRef<HTMLDivElement>(null),
    under = useRef<HTMLCanvasElement>(null),
    over = useRef<HTMLCanvasElement>(null),
    latest = useRef(p)
  latest.current = p
  const [aim, setAim] = useState(-1)
  useLayoutEffect(() => {
    const el = box.current!,
      size = () => {
        const w = Math.max(1, el.clientWidth >> 1),
          h = Math.max(1, el.clientHeight >> 1)
        for (const c of [under.current!, over.current!])
          if (c.width !== w || c.height !== h) ((c.width = w), (c.height = h))
        Object.assign(latest.current.fx.current, { w, h })
      }
    size()
    const o = new ResizeObserver(size)
    o.observe(el)
    return () => o.disconnect()
  }, [])
  useEffect(() => {
    let id = 0,
      last = performance.now()
    const loop = (now: number) => {
      id = requestAnimationFrame(loop)
      if (!under.current || !over.current) return
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const { side, fx: ref, calm, home, index, me } = latest.current,
        fx = ref.current,
        g = under.current!.getContext('2d')!,
        o = over.current!.getContext('2d')!,
        { w, h } = fx,
        t = now / 1000
      g.clearRect(0, 0, w, h)
      o.clearRect(0, 0, w, h)
      g.fillStyle = '#ffffff0c'
      for (let y = 8; y < h; y += 16) for (let x = 8; x < w; x += 16) g.fillRect(x, y, 1, 1)
      const own = crews[index]
      const stroke = (a: Spot, b: Spot, color: string, width: number, dash: number[] = []) => {
        g.strokeStyle = color
        g.lineWidth = width
        g.setLineDash(dash)
        g.beginPath()
        g.moveTo(a.x * w, a.y * h)
        const m = ((a.x + b.x) / 2) * w
        g.bezierCurveTo(m, a.y * h, m, b.y * h, b.x * w, b.y * h)
        g.stroke()
        g.setLineDash([])
      }
      parents.forEach((q, n) => {
        const a = spots[q + 1],
          b = spots[n + 1],
          node = side.nodes[n],
          bright = node.open
        stroke(a, b, '#0b0820', 6)
        stroke(
          a,
          b,
          !node.seen ? '#3a2f63' : home ? '#6a5fb4' : bright ? crews[me] : '#7b6cc0',
          3,
          node.seen ? [] : [3, 5],
        )
        if (!node.seen) return
        stroke(a, b, '#ffffff30', 1)
        // Ordinary traffic. Everybody's network is alive.
        for (let k = 0; k < (calm ? 1 : 3); k++) {
          const f = (t * 0.22 + k / 3 + n * 0.137) % 1,
            s = bend(a, b, k % 2 ? 1 - f : f)
          g.fillStyle = k ? '#d9d2ff' : own
          g.fillRect(Math.round(s.x * w) - 1, Math.round(s.y * h) - 1, 3, 3)
        }
      })
      // Fog over everything you cannot reach yet.
      if (!home)
        side.nodes.forEach((node, n) => {
          if (node.seen) return
          const s = spots[n + 1]
          for (let k = 0; k < 6; k++) {
            const a = k * 1.05 + n + (calm ? 0 : t * 0.25)
            g.globalAlpha = 0.34
            g.fillStyle = k % 2 ? '#3b2f6d' : '#2c2256'
            g.beginPath()
            g.arc(
              s.x * w + Math.cos(a) * 19,
              s.y * h + Math.sin(a * 1.3) * 11,
              14 + Math.sin(a * 2) * 3,
              0,
              7,
            )
            g.fill()
          }
          g.globalAlpha = 1
        })
      // Somebody works on a lock, or drags data out towards the internet.
      for (const v of side.visits) {
        const color = crews[v.who]
        if (v.to !== undefined) {
          const a = spots[v.node + 1],
            b = spots[v.to + 1]
          stroke(a, b, color, 2, [4, 4])
          for (let k = 0; k < 4; k++) {
            const s = bend(a, b, (t * 1.4 + k / 4) % 1)
            o.fillStyle = color
            o.fillRect(Math.round(s.x * w) - 1, Math.round(s.y * h) - 1, 3, 3)
          }
        }
        if (v.doing === 'steal') {
          const path = chain(v.node)
          for (let k = 0; k < 14; k++) {
            const f = 1 - ((t * 0.65 + k / 14) % 1),
              s = along(path, f),
              size = k % 3 ? 3 : 6,
              x = Math.round(s.x * w - size / 2),
              y = Math.round(s.y * h + Math.sin(t * 9 + k * 2) * 3 - size / 2)
            o.fillStyle = '#1a1233'
            o.fillRect(x - 1, y - 1, size + 2, size + 2)
            o.fillStyle = k % 2 ? '#fff3c4' : color
            o.fillRect(x, y, size, size)
          }
        }
      }
      fx.rings = fx.rings.filter((r) => now - r.born < 520)
      for (const r of fx.rings) {
        const f = (now - r.born) / 520,
          s = spots[r.node + 1]
        o.globalAlpha = 1 - f
        o.strokeStyle = r.color
        o.lineWidth = 3
        o.beginPath()
        o.arc(s.x * w, s.y * h, 12 + f * 42, 0, 7)
        o.stroke()
        o.globalAlpha = 1
      }
      fx.sparks = fx.sparks.filter((s) => now - s.born < s.life)
      for (const s of fx.sparks) {
        s.vy += 260 * dt
        s.x += s.vx * dt
        s.y += s.vy * dt
        o.fillStyle = s.color
        o.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size)
      }
      fx.flights = fx.flights.filter((f) => now - f.born < f.time)
      for (const f of fx.flights) {
        const k = (now - f.born) / f.time,
          e = k * k * (3 - 2 * k),
          s = along(f.path, f.back ? 1 - e : e),
          x = Math.round(s.x * w),
          y = Math.round(s.y * h - Math.sin(k * Math.PI) * 9)
        for (let q = 1; q < 6; q++) {
          const ek = Math.max(0, k - q * 0.022),
            ee = ek * ek * (3 - 2 * ek),
            b = along(f.path, f.back ? 1 - ee : ee)
          o.globalAlpha = 0.6 - q * 0.1
          o.fillStyle = f.color
          o.fillRect(Math.round(b.x * w) - 3, Math.round(b.y * h) - 3, 6, 6)
        }
        o.globalAlpha = 1
        o.fillStyle = '#1a1233'
        o.fillRect(x - 7, y - 8, 14, 16)
        o.fillStyle = f.fake ? '#ffb0c4' : '#fff3c4'
        o.fillRect(x - 6, y - 7, 12, 14)
        o.fillStyle = f.fake ? '#d9587c' : '#b98a2e'
        for (const l of [-3, 0, 3]) o.fillRect(x - 4, y + l, 8, 1)
      }
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [])
  const place = (n: number): CSSProperties => ({
    left: spots[n + 1].x * 100 + '%',
    top: spots[n + 1].y * 100 + '%',
  })
  const crowd = new Map<number, number>()
  return (
    <div className={'hk-map' + (p.setup ? ' setup' : '')} ref={box}>
      <canvas ref={under} />
      <div className="hk-cloud" style={place(-1)}>
        <svg viewBox="0 0 48 30" shapeRendering="crispEdges" aria-hidden>
          <path fill="#120c2c" d="M12 6H16V2H30V6H36V10H42V14H46V24H42V28H6V24H2V14H6V10H12Z" />
          <path fill="#8fd0ff" d="M14 8H18V4H28V8H34V12H40V16H44V22H40V26H8V22H4V16H8V12H14Z" />
          <path fill="#d7f0ff" d="M18 5H27V8H18ZM10 12H18V14H10ZM30 9H33V12H30Z" />
        </svg>
        <span>Internet</span>
      </div>
      {side(p)}
      {p.side.visits.map((v) => {
        const row = crowd.get(v.node) ?? 0
        crowd.set(v.node, row + 1)
        return (
          <div
            key={v.who}
            className={'hk-visit' + (v.who === p.me ? ' me' : '') + (v.doing === 'steal' ? ' steal' : '')}
            style={{ ...place(v.node), ['--c' as string]: crews[v.who], ['--row' as string]: row }}
          >
            <Face avatar={p.avatars[v.who]} mood={() => p.mood(v.who)} color={crews[v.who]} />
            <b>{v.who === p.me ? 'You' : p.who[v.who]}</b>
            {v.doing === 'steal' && (
              <i>
                <u style={{ width: (v.done ?? 0) * 100 + '%' }} />
              </i>
            )}
          </div>
        )
      })}
      <canvas ref={over} className="over" />
    </div>
  )

  function side(p: Props) {
    const { side: s, home, setup } = p
    return s.nodes.map((node, n) => {
      const leaf = isLeaf(n),
        thieves = home ? s.visits.filter((v) => v.node === n && leaf) : [],
        Shield = node.guard && guardIcon[node.guard],
        state = home
          ? thieves.length
            ? ' danger'
            : node.leaked && leaf
              ? ' leaked'
              : ''
          : !node.seen
            ? ' fog'
            : node.open
              ? ' open'
              : ' shut'
      const label =
        names[n] +
        (home ? '' : !node.seen ? ', hidden' : node.open ? ', open' : ', locked') +
        (leaf && node.files !== undefined ? `, ${node.files} files` : '')
      return (
        <div key={n} className={'hk-spot' + (leaf ? ' leaf' : '')} style={place(n)}>
          <button
            type="button"
            data-node={n}
            aria-label={label}
            aria-pressed={p.selected === n}
            disabled={setup && !leaf}
            className={'hk-node' + state + (p.hint === n ? ' hint' : '') + (aim === n ? ' aim' : '')}
            onClick={() => p.choose(n)}
            onDragOver={(e) => {
              if (!setup || !leaf || p.locked) return
              e.preventDefault()
              setAim(n)
            }}
            onDragLeave={() => setAim(-1)}
            onDrop={(e) => {
              setAim(-1)
              const g = Number(e.dataTransfer.getData('text/plain'))
              if (setup && leaf && Number.isInteger(g)) p.post(g, n)
            }}
          >
            {node.seen ? <Gear kind={kindOf(n)} /> : <CircleHelp className="what" />}
            {leaf && node.files !== undefined && (
              <span className={'count' + (node.files ? '' : ' zero')} key={'f' + node.files}>
                <FileIcon />
                {node.files}
              </span>
            )}
            {Shield && (
              <span className={'guard ' + node.guard}>
                <Shield />
              </span>
            )}
            {!home && node.seen && !node.open && (
              <span className="lock">
                <LockKeyhole />
              </span>
            )}
            {!home && node.open && (
              <span className="mine">
                <Check />
              </span>
            )}
            {home && leaf && !setup && p.drop === n && (
              <span className="drop" title="Stolen files land here">
                <Download />
              </span>
            )}
            {home && leaf && node.leaked && (
              <span className="key">
                <KeyRound />
              </span>
            )}
          </button>
          <em>{names[n]}</em>
          {setup && leaf && !p.locked && (
            <div className="hk-step">
              <button
                type="button"
                aria-label={'Take a file from ' + names[n]}
                disabled={!node.files}
                onClick={() => p.files(n, -1)}
              >
                <Minus />
              </button>
              <button
                type="button"
                aria-label={'Add a file to ' + names[n]}
                disabled={!p.pool}
                onClick={() => p.files(n, 1)}
              >
                <Plus />
              </button>
            </div>
          )}
        </div>
      )
    })
  }
}
