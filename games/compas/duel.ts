import { clamp } from '../common/net'
export const roster = [
  { name: 'Vera', speed: 6.7, reach: 1, armor: 1, tempo: 1, color: '#ff645b', hair: '#39223b' },
  { name: 'Lobo', speed: 5.3, reach: 1.24, armor: 1.1, tempo: 1.23, color: '#66e9ff', hair: '#121c37' },
  { name: 'Cora', speed: 7.9, reach: 0.91, armor: 0.89, tempo: 0.81, color: '#ffcb43', hair: '#84375e' },
  { name: 'Lux', speed: 5.9, reach: 1.1, armor: 1.05, tempo: 1.07, color: '#b9ec57', hair: '#9cafff' },
]
export const moves = [
  { name: 'Alto', wind: 7, on: 5, back: 11, power: 12, range: 135 },
  { name: 'Barrido', wind: 11, on: 7, back: 17, power: 17, range: 148 },
  { name: 'Agarre', wind: 8, on: 4, back: 27, power: 25, range: 83 },
  { name: 'Contra', wind: 2, on: 10, back: 24, power: 21, range: 127 },
]
export const buttons = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyJ', 'KeyK', 'KeyL', 'KeyI', 'KeyO']
export const fighter = (id: string, i: number, model: number) => ({
  id,
  x: i ? 850 : 350,
  y: 0,
  vy: 0,
  face: i ? -1 : 1,
  model,
  hp: 100,
  guard: false,
  low: false,
  stun: 0,
  move: -1,
  age: 0,
  connected: false,
  last: 0,
  combo: 0,
  comboTime: 0,
  walk: 0,
  flash: 0,
})
export type Person = ReturnType<typeof fighter>
export type Duel = { frame: number; a: Person[]; pause: number; lastHit: number; who: number; amount: number }
export function digest(d: Duel) {
  const str = JSON.stringify(d)
  let n = 0
  for (let i = 0; i < str.length; i++) n = (n * 31 + str.charCodeAt(i)) | 0
  return n
}
export function simulate(s: Duel, keys: number[]) {
  s.frame++
  if (s.pause) {
    s.pause--
    return
  }
  const attacks: number[] = []
  for (let i = 0; i < 2; i++) {
    const p = s.a[i],
      q = s.a[1 - i],
      c = roster[p.model],
      bits = keys[i],
      down = (n: number) => Number(!!(bits & (1 << n))),
      press = (n: number) => down(n) && !(p.last & (1 << n))
    p.guard = !!down(7) && !p.stun && p.move < 0
    p.low = !!down(3) && p.y === 0
    p.face = p.x === q.x ? p.face : p.x < q.x ? 1 : -1
    if (p.flash > 0) p.flash--
    if (p.comboTime > 0) p.comboTime--
    else p.combo = 0
    if (p.stun > 0) p.stun--
    else if (p.move < 0) {
      if (!p.guard) {
        if (press(2) && p.y === 0) p.vy = 17
        const dx = (down(1) - down(0)) * c.speed * (p.low ? 0.42 : 1)
        p.x = clamp(p.x + dx, 65, 1135)
        p.walk += dx * 0.085
        p.move = press(4) ? 0 : press(5) ? 1 : press(6) ? 2 : press(8) ? 3 : -1
        p.age = 0
        p.connected = false
      }
    }
    if (p.move >= 0) {
      const m = moves[p.move]
      p.age++
      const wind = Math.round(m.wind * c.tempo)
      if (
        !p.connected &&
        p.move !== 3 &&
        p.age >= wind &&
        p.age < wind + m.on &&
        Math.abs(q.x - p.x) <= m.range * c.reach &&
        Math.abs(q.y - p.y) < (p.move === 1 ? 32 : 75) &&
        !(p.move === 0 && q.low && p.y === 0)
      )
        attacks.push(i)
      if (p.age >= wind + m.on + Math.round(m.back * c.tempo)) p.move = -1
    }
    p.y = Math.max(0, p.y + p.vy)
    p.vy = p.y > 0 ? p.vy - 0.95 : 0
    p.last = bits
  }
  const [a, b] = s.a
  if (Math.abs(a.x - b.x) < 66 && Math.abs(a.y - b.y) < 60) {
    const push = (66 - Math.abs(a.x - b.x)) / 2
    a.x = clamp(a.x - a.face * push, 61, 1139)
    b.x = clamp(b.x - b.face * push, 61, 1139)
  }
  const hits = attacks.map((i) => {
    const p = s.a[i],
      q = s.a[1 - i],
      counter = q.move === 3 && q.age >= 2 && q.age <= 12 && p.move !== 2
    const blocked = q.guard && p.move !== 2 && (q.low || p.move === 0)
    p.connected = true
    return { idx: counter ? 1 - i : i, power: counter ? 21 : blocked ? 2 : moves[p.move].power, blocked }
  })
  for (const h of hits) {
    const p = s.a[h.idx],
      q = s.a[1 - h.idx],
      damage = Math.round(h.power / roster[q.model].armor)
    q.hp = Math.max(0, q.hp - damage)
    q.stun = h.blocked ? 4 : 14
    q.move = -1
    q.flash = 6
    q.x = clamp(q.x + p.face * (h.blocked ? 9 : 27), 61, 1139)
    if (!h.blocked) {
      p.combo++
      p.comboTime = 47
    }
    s.pause = h.blocked ? 2 : 5
    s.lastHit = s.frame
    s.who = h.idx
    s.amount = damage
  }
}
