import { useEffect, useRef } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { buttons, digest, moves, roster, simulate, type Duel, type Person } from './duel'
import { rng } from '../common/net'
import './style.css'
function background(c: CanvasRenderingContext2D) {
  const r = rng(19),
    rect = (x: number, y: number, w: number, h: number, color: string) => {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
  const g = c.createLinearGradient(0, 0, 0, 520)
  g.addColorStop(0, '#241748')
  g.addColorStop(0.46, '#925090')
  g.addColorStop(0.77, '#ff844e')
  g.addColorStop(1, '#ffa745')
  c.fillStyle = g
  c.fillRect(0, 0, 1200, 660)
  c.fillStyle = '#ffdf8a'
  c.beginPath()
  c.arc(602, 293, 126, 0, 6.3)
  c.fill()
  for (let i = 0; i < 7; i++) rect(450, 310 + i * 15, 300, 2 + i, '#e97268')
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 42; i++) {
      const x = i * 33 - 60,
        y = 244 + Math.sin(x * 0.008) * 38 + j * 63 + r() * 143,
        h = 550 - y
      rect(x, y, 57, h, ['#985076', '#5b3866', '#362959'][j])
      rect(x + 9, y - 14, 8, 19, '#51375e')
      for (let k = 1; k < 6; k++)
        for (let l = 0; l < 4; l++)
          if (r() > 0.64) rect(x + 7 + l * 12, y + k * 16, 5, 7, r() > 0.41 ? '#fcaa63' : '#ce7997')
    }
  rect(0, 490, 1200, 170, '#301b42')
  for (let i = 0; i < 13; i++) rect(0, 490 + i * i * 1.12, 1200, 2 + i * 0.29, '#64395a')
  for (let i = -13; i < 13; i++) {
    c.strokeStyle = '#1c1836'
    c.beginPath()
    c.moveTo(600 + 45 * i, 490)
    c.lineTo(600 + 86 * i, 660)
    c.stroke()
  }
  rect(0, 489, 1200, 7, '#ffb567')
  rect(0, 433, 1200, 6, '#231937')
  for (let i = 0; i < 37; i++) {
    rect(i * 36, 435, 5, 55, '#291d3c')
    const y = 83 + Math.sin((i / 36) * Math.PI) * 84
    rect(i * 34, y, 36, 4, '#2a1836')
    if (i % 2 === 1) {
      rect(i * 34, y, 2, 15, '#372447')
      c.fillStyle = i % 4 === 1 ? '#ffe08b' : '#ff7647'
      c.beginPath()
      c.arc(i * 34, y + 15, 7, 0, 6.3)
      c.fill()
    }
  }
  for (const x of [6, 1097]) {
    rect(x, 276, 97, 223, '#12142c')
    rect(x + 5, 288, 87, 205, '#301e3e')
    for (const y of [343, 444])
      for (let i = 0; i < 4; i++) {
        c.fillStyle = ['#9c4c56', '#16172f', '#372546', '#130e28'][i]
        c.beginPath()
        c.arc(x + 48, y, [41, 38, 32, 15][i], 0, 6.3)
        c.fill()
      }
  }
}
function draw(c: CanvasRenderingContext2D, p: Person, t: number, hitbox: boolean) {
  const m = roster[p.model],
    move = moves[p.move],
    age = p.age - (move ? Math.round(move.wind * m.tempo) : 0)
  const strike = move ? Math.max(0, Math.min(1, (age + 6) / 6, (move.on + 8 - age) / 8)) : 0
  const lean = p.stun ? -18 : p.guard ? -7 : move ? strike * 11 : Math.sin(t * 5) * 2
  const h = (p.low ? 48 : 80) + Math.sin(t * 7) * 3
  const paint = p.flash ? '#fff7b3' : m.color
  const limb = (x: number, y: number, u: number, v: number, col: string, size: number) => {
    c.lineCap = 'round'
    c.strokeStyle = col
    c.lineWidth = size
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(u, v)
    c.stroke()
  }
  const disk = (x: number, y: number, n: number, col: string) => {
    c.fillStyle = col
    c.beginPath()
    c.arc(x, y, n, 0, 6.3)
    c.fill()
  }
  const ink = '#17162c',
    skin = p.model % 2 ? '#c7714f' : '#f9aa75'
  c.save()
  c.translate(p.x, 550)
  c.scale(p.face, 1)
  c.fillStyle = '#140f2a8c'
  c.beginPath()
  c.ellipse(0, 4, 69, 12, 0, 0, 6.29)
  c.fill()
  c.translate(0, -p.y)
  if (!p.hp) c.rotate(-1.21)
  for (const d of [-1, 1]) {
    const swing = 11 * Math.sin(p.walk) * d,
      leg = p.move === 1 && d === 1 ? strike : 0
    const x = 36 * d + leg * 85 * m.reach + swing,
      y = -12 - leg * 20 - (p.y ? 15 : 0)
    limb(0, -h, 23 * d + leg * 47, -h * 0.59, ink, 29)
    limb(23 * d + leg * 47, -h * 0.59, x, y, ink, 23)
    limb(x - 5, y, x + 13, y, paint, 17)
    limb(x - 9, y + 7, x + 19, y + 7, '#ffe9bd', 5)
  }
  limb(0, -h, lean, -h - 46, ink, 52)
  limb(-4, -h - 6, lean - 5, -h - 42, paint, 39)
  limb(-18, -h + 2, 16, -h + 2, ink, 10)
  limb(lean - 21, -h - 42, lean - 72, -h - 35 + Math.sin(t * 14) * 9, paint, 10)
  limb(lean - 65, -h - 36 + Math.sin(t * 14) * 9, lean - 89, -h - 29, paint, 5)
  const y = -h - 72
  disk(lean - 5, y - 3, 28, m.hair)
  disk(lean + 5, y + 4, 22, skin)
  if (p.model % 2 === 0) disk(lean - 22, y - 18, 17, m.hair)
  limb(lean - 15, y - 13, lean + 22, y - 9, paint, 10)
  limb(lean + 9, y + 1, lean + 23, y - 1, ink, 6)
  for (const d of [-1, 1]) {
    const punch = (p.move === 0 || p.move === 2 || p.move === 3) && d > 0 ? strike : 0
    const x = lean + 32 + d * 14 + punch * 82 * m.reach
    const f = p.guard ? y + 2 + d * 12 : -h - 42 + d * 8 - punch * 10
    limb(lean - 8 * d, -h - 39, lean - 13 * d + punch * 65, -h - 14 - punch * 32, ink, 22)
    limb(lean - 13 * d + punch * 65, -h - 14 - punch * 32, x, f, skin, 17)
    disk(x, f, p.model === 1 ? 19 : 15, ink)
    disk(x + 2, f - 2, 12, paint)
    limb(x - 2, f - 6, x + 7, f - 5, '#fff4cf', 3)
  }
  if (hitbox) {
    c.strokeStyle = '#8ff'
    c.lineWidth = 2
    c.strokeRect(-29, y - 20, 64, -y + 20)
    if (move && age >= 0 && age < move.on) {
      c.strokeStyle = '#ff776c'
      c.strokeRect(0, p.move === 1 ? -54 : -h - 70, move.range * m.reach, 55)
    }
  }
  c.restore()
}
export default function Beat(p: GameProps) {
  const latest = useRef(p),
    ref = useRef<HTMLCanvasElement>(null),
    log = useRef<HTMLDivElement>(null)
  latest.current = p
  const s = p.state,
    d = s.d as Duel
  useEffect(() => {
    const c = ref.current!.getContext('2d')!,
      back = document.createElement('canvas')
    back.width = 1200
    back.height = 660
    background(back.getContext('2d')!)
    let keys = 0,
      visual: Duel,
      stamp = 0,
      prev: unknown,
      hit = '',
      aid = 0,
      boxes = false,
      audio: AudioContext | undefined
    function send() {
      const q = latest.current
      q.send({ type: 'mask', n: keys, x: visual?.frame ?? 0, id: String(q.state.round) })
    }
    const events = (e: KeyboardEvent) => {
      if (latest.current.paused || e.repeat) return
      if (e.code === 'KeyH' && e.type === 'keydown') boxes = !boxes
      const i = buttons.indexOf(e.code)
      if (i < 0) return
      if (!audio && typeof AudioContext !== 'undefined') audio = new AudioContext()
      e.preventDefault()
      if (e.type === 'keydown') {
        keys |= 1 << i
        if (log.current)
          log.current.textContent = ((log.current.textContent ?? '') + ' ' + e.code.slice(3)).slice(-23)
      } else keys &= ~(1 << i)
      send()
    }
    const clear = () => {
      keys = 0
      send()
    }
    window.addEventListener('keydown', events)
    window.addEventListener('keyup', events)
    window.addEventListener('blur', clear)
    const timer = setInterval(send, 170)
    const paint = (time: number) => {
      const q = latest.current,
        s = q.state
      if (q.paused && keys) clear()
      if (prev !== s && s.d) {
        prev = s
        visual = structuredClone(s.d)
        stamp = time
        if (digest(visual) !== s.hash) q.notify('Recuperando el ritmo…')
        const sig = s.round + ':' + visual.lastHit
        if (visual.lastHit > 0 && hit !== sig && audio) {
          hit = sig
          const a = audio.createOscillator(),
            g = audio.createGain(),
            n = audio.currentTime
          a.type = 'triangle'
          a.frequency.value = 265
          a.frequency.exponentialRampToValueAtTime(32, n + 0.12)
          g.gain.value = q.volume * 0.29
          g.gain.exponentialRampToValueAtTime(0.0001, n + 0.19)
          a.connect(g).connect(audio.destination)
          a.start()
          a.stop(n + 0.2)
        }
      }
      if (visual) {
        const bits = [...s.keys],
          i = visual.a.findIndex((p) => p.id === q.me.id)
        if (i >= 0) bits[i] = keys
        while (time - stamp >= 1000 / 60 && visual.frame < s.d.frame + 6 && s.ready <= 0 && !s.dead) {
          simulate(visual, bits)
          stamp += 1000 / 60
        }
        c.drawImage(back, 0, 0)
        for (const p of visual.a) draw(c, p, time / 1000, boxes && q.options.mode === 'practice')
        const elapsed = visual.frame - visual.lastHit
        if (elapsed < 18) {
          const p = visual.a[1 - visual.who]
          for (let j = 0; j < 15; j++) {
            c.strokeStyle = j % 2 ? '#ff6d39' : '#fff58a'
            c.lineWidth = 7 * (1 - elapsed / 20)
            const a = j * 2.4,
              l = elapsed * 4 + 18
            c.beginPath()
            c.moveTo(p.x + l * Math.cos(a), 449 - p.y + l * Math.sin(a))
            c.lineTo(p.x + (l + 22) * Math.cos(a), 449 - p.y + (l + 22) * Math.sin(a))
            c.stroke()
          }
        }
      }
      aid = requestAnimationFrame(paint)
    }
    aid = requestAnimationFrame(paint)
    return () => {
      clearInterval(timer)
      cancelAnimationFrame(aid)
      window.removeEventListener('keydown', events)
      window.removeEventListener('keyup', events)
      window.removeEventListener('blur', clear)
      if (audio) void audio.close()
    }
  }, [p.matchId])
  const i = d?.a.findIndex((v) => v.id === p.me.id) ?? -1
  const name = (q: Person) => p.players.find((v) => v.id === q.id)?.name ?? 'Entrenador'
  return (
    <div className="beat">
      <canvas width={1200} height={660} ref={ref} />
      {d && (
        <>
          <header>
            {d.a.map((v) => (
              <div key={v.id}>
                {roster[v.model].name} · {name(v)} <strong>{v.combo > 1 ? v.combo + ' ×' : ''}</strong>
                <div>
                  <i style={{ background: roster[v.model].color, width: v.hp + '%' }} />
                </div>
              </div>
            ))}
          </header>
          <b className="tempo">{Math.max(0, 60 - Math.floor(d.frame / 60))}</b>
          {(s.ready > 0 || s.dead || i < 0) && (
            <div className="count">
              {s.dead
                ? 'FIN DEL DUELO'
                : i < 0
                  ? 'EN COLA · ' + (s.queue.indexOf(p.me.id) + 1)
                  : 'COMPÁS ' + Math.ceil(s.ready)}
            </div>
          )}
        </>
      )}
      {(s.ready > 0 || p.options.mode === 'practice' || i < 0) && (
        <div className="select">
          {roster.map((m, n) => (
            <button
              key={n}
              onClick={() => p.send({ type: 'choose', n })}
              style={{ color: m.color, borderBottomColor: d?.a[i]?.model === n ? m.color : 'transparent' }}
            >
              {m.name}
            </button>
          ))}
        </div>
      )}
      <div className="beat-foot">
        A D Mover · W Saltar · S Agachar · J Alto · K Bajo · L Agarre · I Guardia · O Contra{' '}
        {p.options.mode === 'practice' && '· H Cajas'}
        <div ref={log} />
      </div>
    </div>
  )
}
