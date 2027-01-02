// Headlamps: how they spread, how they glare and how they fail.
import * as T from 'three'

// three.js writes the code for every lamp out in full, and each shader of the cave has twelve of them. Graphics
// drivers needed half a minute for that on a first visit. Lamps without a shadow share one loop instead.
const unrolled =
  /#pragma unroll_loop_start\s*for \( int i = 0; i < NUM_POINT_LIGHTS; i \+\+ \) \{[\s\S]*?#pragma unroll_loop_end/
export const looped = (chunk: string) =>
  chunk.replace(
    unrolled,
    `for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}`,
  )
// Only while this game is open. The others keep the original.
export function shareLamps(signal: AbortSignal) {
  const old = T.ShaderChunk.lights_fragment_begin
  T.ShaderChunk.lights_fragment_begin = looped(old)
  signal.addEventListener('abort', () => (T.ShaderChunk.lights_fragment_begin = old), { once: true })
}

const roll = (n: number, seed: number) => {
  const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453
  return s - Math.floor(s)
}
// Power of a headlamp from 0 to 1. The same for everyone who knows the time and the caver.
// Most of the time it just burns. Now and then the contact stutters, and deep down it can nearly go out.
export function flicker(t: number, seed: number, depth: number) {
  const window = 7,
    at = t + seed * 2.9,
    n = Math.floor(at / window),
    chance = roll(n, seed + 1),
    deep = Math.max(0, Math.min(1, depth / 500)),
    bad = 0.1 + deep * 0.2
  if (n < 2 || chance > bad) return 1
  const long = roll(n, seed + 2) < 0.14 + deep * 0.14,
    start = 1 + roll(n, seed + 3) * 3.5,
    span = long ? 1.3 + roll(n, seed + 4) * 1.1 : 0.25 + roll(n, seed + 4) * 0.6,
    u = (at - n * window - start) / span
  if (u < 0 || u > 1) return 1
  const beat = Math.floor(at * 23),
    jump = roll(beat, seed + 5)
  if (!long) return jump > 0.45 ? 1 : 0.25 + jump * 0.9
  // Stutter, sink, glow faintly, catch again
  if (u < 0.2) return jump > 0.5 ? 0.95 : 0.3
  if (u > 0.86) return jump > 0.35 ? 1 : 0.35
  return 0.035 + 0.03 * Math.sin(at * 9) + (jump > 0.94 ? 0.35 : 0)
}

// What the reflector throws: a hot middle, uneven rings and a wide, weak spill.
export function cookie() {
  const S = 256,
    data = new Uint8Array(S * S * 4)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = ((x + 0.5) / S) * 2 - 1,
        v = ((y + 0.5) / S) * 2 - 1,
        a = Math.atan2(v, u),
        r = Math.hypot(u, v) * (1 + Math.sin(a * 3 + 1) * 0.02 + Math.sin(a * 7) * 0.008)
      const hot = Math.exp(-((r / 0.25) ** 2.4)),
        soft = Math.exp(-((r / 0.52) ** 2)),
        ring = Math.exp(-(((r - 0.4) / 0.035) ** 2)) * 0.05 + Math.exp(-(((r - 0.63) / 0.05) ** 2)) * 0.035,
        edge = Math.max(0, Math.min(1, (1 - r) / 0.25)),
        k = (hot * 0.62 + soft * 0.27 + ring + 0.085) * edge
      const i = (y * S + x) * 4
      // The rim of the beam is a touch warmer
      data.set(
        [
          Math.min(255, k * 255),
          Math.min(255, k * 255 * (0.97 - (1 - hot) * 0.03)),
          Math.min(255, k * 255 * (0.94 - (1 - hot) * 0.1)),
          255,
        ],
        i,
      )
    }
  const t = new T.DataTexture(data, S, S)
  t.minFilter = t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}

// The glare of a lamp that looks straight at you.
export class Glare {
  private list: T.Sprite[]
  private map: T.CanvasTexture
  constructor(scene: T.Object3D, many = 8) {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const g = c.getContext('2d')!
    g.globalCompositeOperation = 'lighter'
    const ball = (r: number, a: number, tone: string) => {
      const o = g.createRadialGradient(128, 128, 0, 128, 128, r)
      for (let i = 0; i <= 8; i++) o.addColorStop(i / 8, `rgba(${tone},${a * (1 - i / 8) ** 2.6})`)
      g.fillStyle = o
      g.fillRect(0, 0, 256, 256)
    }
    ball(128, 0.34, '255,232,200')
    ball(52, 0.5, '255,244,226')
    ball(15, 1, '255,255,255')
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + Math.sin(i * 4) * 0.2,
        l = 60 + ((i * 53) % 50),
        o = g.createLinearGradient(128, 128, 128 + Math.cos(a) * l, 128 + Math.sin(a) * l)
      o.addColorStop(0, 'rgba(255,246,230,.28)')
      o.addColorStop(1, 'rgba(255,240,220,0)')
      g.strokeStyle = o
      g.lineWidth = 1.6
      g.beginPath()
      g.moveTo(128, 128)
      g.lineTo(128 + Math.cos(a) * l, 128 + Math.sin(a) * l)
      g.stroke()
    }
    this.map = new T.CanvasTexture(c)
    this.list = Array.from({ length: many }, () => {
      const s = new T.Sprite(
        new T.SpriteMaterial({
          map: this.map,
          blending: T.AdditiveBlending,
          transparent: true,
          depthWrite: false,
          fog: false,
          opacity: 0,
        }),
      )
      s.visible = false
      s.renderOrder = 9
      scene.add(s)
      return s
    })
  }
  private way = new T.Vector3()
  // Returns how much light reaches the eye, to lift the haze.
  update(lamps: { p: T.Vector3; q: T.Quaternion; d: number; power: number }[], eye: T.Vector3) {
    let sum = 0
    this.list.forEach((s, i) => {
      const o = lamps[i]
      s.visible = !!o && o.d > 0.7
      if (!s.visible) return
      const to = this.way.copy(eye).sub(o.p).normalize(),
        q = o.q,
        // Forward axis of the lamp
        x = 2 * (q.x * q.z + q.w * q.y),
        y = 2 * (q.y * q.z - q.w * q.x),
        z = 1 - 2 * (q.x * q.x + q.y * q.y),
        face = Math.max(0, x * to.x + y * to.y + z * to.z),
        k = (0.05 + 0.95 * face ** 5) * o.power
      s.position.copy(o.p).addScaledVector(to, 0.16)
      s.scale.setScalar((0.28 + Math.min(3.2, o.d * 0.2)) * (0.35 + k * 0.9))
      const m = s.material as T.SpriteMaterial
      m.opacity = Math.min(1, k * 1.2)
      m.color.setScalar(1 + k * 2.4)
      sum += (k * 1) / (1 + o.d * 0.12)
    })
    return sum
  }
  dispose() {
    this.map.dispose()
    for (const s of this.list) (s.material as T.Material).dispose()
  }
}
