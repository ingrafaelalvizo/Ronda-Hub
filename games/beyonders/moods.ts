// The colour of a place. Every area has a mood: exposure, contrast, film tones, air, bloom and a hint for the sound bed.
// Moods blend over a second and a half and are merged into the last render pass, so they cost no pass of their own.
import * as T from 'three'
import type { Grade, Pipeline } from '../common/render'
import { planetIds, type PlanetId, type Side } from './data'
import { airs } from './planet-air'
import { areaAt, areas, type Area } from './planet-zones'
import { prefs } from './prefs'

type Rgb = [number, number, number]
export type Mood = {
  exposure: number
  contrast: number
  saturation: number
  keep: number // how much strong colours (bolts, sabers, banners, fire) resist the loss of saturation, 0..1
  silver: number // bleach bypass: hard, metallic midtones, 0..1
  lift: Rgb // light added to black
  gamma: Rgb // over 1 brightens that channel in the middle
  gain: Rgb // colour of white
  vignette: number
  grain: number
  bloom: number
  threshold: number
  shafts: number
  fog?: { color: number; near: number; far: number } // planets only
  sound: Bed
  wind: number // 0..1 each
  hum: number
  fire: number
  machines: number
  rain: number
  battle: number // distant guns
}
export type Bed = 'none' | 'wind' | 'rain' | 'fire' | 'hum' | 'machines' | 'crowd' | 'battle' | 'deep'
export const neutral: Mood = {
  exposure: 1,
  contrast: 1.06,
  saturation: 1,
  keep: 1,
  silver: 0,
  lift: [0, 0, 0],
  gamma: [1, 1, 1],
  gain: [1, 1, 1],
  vignette: 0.24,
  grain: 0.012,
  bloom: 0.5,
  threshold: 1,
  shafts: 0.3,
  sound: 'none',
  wind: 0,
  hum: 0,
  fire: 0,
  machines: 0,
  rain: 0,
  battle: 0,
}
const mood = (base: Mood, o: Partial<Mood>): Mood => ({ ...base, ...o })
const mul = (a: Rgb, b: Rgb): Rgb => [a[0] * b[0], a[1] * b[1], a[2] * b[2]]

// ---- Rooms ----
type Owner = 'republic' | 'separatist' | 'hunter'
const house: Record<Owner, Mood> = {
  // Cold blue-white light from tired lamps.
  republic: mood(neutral, {
    exposure: 1.02,
    contrast: 1.16,
    saturation: 0.8,
    keep: 0.85,
    silver: 0.22,
    lift: [0.004, 0.008, 0.016],
    gamma: [0.95, 0.99, 1.05],
    gain: [0.97, 1, 1.05],
    vignette: 0.4,
    grain: 0.022,
    bloom: 0.62,
    threshold: 0.95,
    shafts: 0,
    sound: 'hum',
    hum: 0.5,
  }),
  // Black metal, red light.
  separatist: mood(neutral, {
    exposure: 1.06,
    contrast: 1.24,
    saturation: 0.84,
    keep: 1,
    silver: 0.3,
    lift: [0.014, 0.002, 0.004],
    gamma: [1.03, 0.93, 0.93],
    gain: [1.05, 0.97, 0.94],
    vignette: 0.5,
    grain: 0.026,
    bloom: 0.8,
    threshold: 0.85,
    shafts: 0,
    sound: 'machines',
    hum: 0.6,
    machines: 0.5,
  }),
  // Sodium orange against teal shadows.
  hunter: mood(neutral, {
    exposure: 1.03,
    contrast: 1.18,
    saturation: 0.95,
    keep: 1,
    silver: 0.14,
    lift: [0, 0.01, 0.013],
    gamma: [1.02, 0.99, 0.95],
    gain: [1.07, 1, 0.88],
    vignette: 0.44,
    grain: 0.024,
    bloom: 0.72,
    threshold: 0.9,
    shafts: 0,
    sound: 'hum',
    hum: 0.45,
  }),
}
export const rooms = [
  'hangar',
  'command',
  'market',
  'cantina',
  'medical',
  'quarters',
  'engine',
  'brig',
  'corridor',
] as const
export type Room = (typeof rooms)[number]
// What a room changes in the style of its owner.
const inside: Record<Room, (m: Mood) => Partial<Mood>> = {
  hangar: (m) => ({
    exposure: m.exposure * 1.03,
    contrast: m.contrast + 0.04,
    silver: m.silver + 0.1,
    vignette: m.vignette - 0.04,
    sound: 'machines',
    machines: 0.7,
    wind: 0.25,
  }),
  command: (m) => ({
    exposure: m.exposure * 0.94,
    gain: mul(m.gain, [0.96, 1, 1.05]),
    bloom: m.bloom + 0.15,
    vignette: m.vignette + 0.08,
    hum: 0.7,
  }),
  market: (m) => ({
    saturation: m.saturation * 1.1,
    gain: mul(m.gain, [1.04, 1, 0.95]),
    bloom: m.bloom + 0.1,
    sound: 'crowd',
  }),
  cantina: (m) => ({
    exposure: m.exposure * 0.95,
    saturation: m.saturation * 1.16,
    gain: mul(m.gain, [1.07, 0.98, 0.9]),
    lift: [m.lift[0] + 0.008, m.lift[1], m.lift[2] + 0.01],
    bloom: m.bloom + 0.22,
    threshold: 0.8,
    vignette: m.vignette + 0.1,
    sound: 'crowd',
  }),
  medical: (m) => ({
    exposure: m.exposure * 1.05,
    saturation: m.saturation * 0.82,
    gain: mul(m.gain, [0.94, 1.03, 1]),
    bloom: m.bloom + 0.12,
    vignette: m.vignette - 0.08,
    hum: 0.6,
  }),
  quarters: (m) => ({
    exposure: m.exposure * 0.97,
    silver: m.silver * 0.5,
    gain: mul(m.gain, [1.05, 1, 0.92]),
    hum: 0.3,
  }),
  engine: (m) => ({
    contrast: m.contrast + 0.06,
    gain: mul(m.gain, [1.05, 1, 0.93]),
    bloom: m.bloom + 0.25,
    threshold: 0.8,
    grain: m.grain + 0.006,
    sound: 'machines',
    machines: 1,
    hum: 0.8,
    fire: 0.2,
  }),
  brig: (m) => ({
    exposure: m.exposure * 0.9,
    saturation: m.saturation * 0.7,
    silver: m.silver + 0.16,
    vignette: m.vignette + 0.12,
    hum: 0.7,
  }),
  corridor: (m) => ({ exposure: m.exposure * 0.97, vignette: m.vignette + 0.05 }),
}
// Zones of the decks speak their own words.
const words: Record<string, Room> = {
  hangar: 'hangar',
  hold: 'hangar',
  bay: 'hangar',
  rackroom: 'hangar',
  yard: 'hangar',
  bridge: 'command',
  cockpit: 'command',
  office: 'command',
  view: 'command',
  well: 'command',
  street: 'market',
  shop: 'market',
  garden: 'market',
  cantina: 'cantina',
  lounge: 'cantina',
  den: 'cantina',
  med: 'medical',
  cabin: 'quarters',
  secret: 'quarters',
  engine: 'engine',
  forge: 'engine',
  brig: 'brig',
}
const owners: Record<Side, Owner> = {
  republic: 'republic',
  separatist: 'separatist',
  hunter: 'hunter',
  free: 'hunter',
  pirate: 'hunter',
}
// Mood key of a room: pass the `kind` of its zone and whoever owns the ship or station.
export const roomOf = (zone: string | undefined, side: Side) => (words[zone ?? ''] ?? 'corridor') + ':' + side

// ---- Space ----
const sector = (o: Partial<Mood>) =>
  mood(neutral, {
    contrast: 1.2,
    saturation: 0.92,
    silver: 0.14,
    vignette: 0.42,
    grain: 0.02,
    bloom: 0.68,
    threshold: 0.95,
    shafts: 0.14,
    sound: 'deep',
    hum: 0.3,
    ...o,
  })
const sectors: Record<PlanetId, Mood> = {
  solace: sector({ lift: [0, 0.003, 0.009], gain: [1.03, 1, 0.97], battle: 0.5 }),
  kharat: sector({ saturation: 0.84, lift: [0.006, 0.003, 0], gain: [1.05, 1, 0.92], battle: 0.3 }),
  veyra: sector({
    saturation: 0.74,
    lift: [0, 0.006, 0.006],
    gamma: [0.97, 1.01, 1],
    exposure: 0.96,
    sound: 'deep',
  }),
  nerith: sector({ saturation: 0.8, lift: [0, 0.003, 0.01], gain: [0.96, 1, 1.05], battle: 0.3 }),
  morrow: sector({
    saturation: 0.76,
    lift: [0.01, 0.001, 0],
    gain: [1.06, 0.98, 0.93],
    bloom: 0.85,
    battle: 0.7,
  }),
  hyoth: sector({ exposure: 0.95, saturation: 0.82, lift: [0.002, 0.002, 0.012], vignette: 0.5 }),
}

// ---- Planets ----
const air = (id: PlanetId) => ({ color: airs[id].horizon, near: airs[id].near, far: airs[id].far })
const surface: Record<PlanetId, Mood> = Object.fromEntries(
  planetIds.map((id): [PlanetId, Mood] => [
    id,
    mood(neutral, {
      fog: air(id),
      vignette: 0.34,
      grain: 0.018,
      battle: airs[id].war * 0.5,
      ...{
        solace: {
          exposure: 1.04,
          contrast: 1.16,
          saturation: 0.84,
          silver: 0.2,
          lift: [0.002, 0.005, 0.012],
          gamma: [1, 0.99, 1.01],
          gain: [1.05, 1, 0.93],
          bloom: 0.55,
          shafts: 0.22,
          sound: 'wind',
          wind: 0.45,
        },
        kharat: {
          exposure: 1,
          contrast: 1.17,
          saturation: 0.72,
          silver: 0.18,
          lift: [0.001, 0.007, 0.012],
          gamma: [1, 0.99, 0.98],
          gain: [1.06, 1, 0.9],
          bloom: 0.55,
          shafts: 0.16,
          sound: 'wind',
          wind: 0.8,
        },
        veyra: {
          exposure: 1.4,
          contrast: 1.14,
          saturation: 0.72,
          silver: 0.12,
          lift: [0, 0.006, 0.009],
          gamma: [0.99, 1.02, 1],
          gain: [1.03, 1, 0.94],
          bloom: 0.75,
          shafts: 0.4,
          sound: 'wind',
          wind: 0.3,
        },
        nerith: {
          exposure: 1.34,
          contrast: 1.15,
          saturation: 0.78,
          silver: 0.24,
          lift: [0, 0.004, 0.01],
          gamma: [0.97, 1, 1.03],
          gain: [0.98, 1, 1.03],
          bloom: 0.68,
          shafts: 0,
          sound: 'rain',
          wind: 0.7,
          rain: 1,
        },
        morrow: {
          exposure: 1.95,
          contrast: 1.16,
          saturation: 0.74,
          silver: 0.2,
          lift: [0.006, 0.003, 0.008],
          gamma: [1, 1, 1.02],
          gain: [1.05, 1, 0.95],
          bloom: 0.85,
          shafts: 0.1,
          sound: 'fire',
          wind: 0.5,
          fire: 0.5,
        },
        hyoth: {
          exposure: 1.08,
          contrast: 1.15,
          saturation: 0.72,
          silver: 0.16,
          lift: [0, 0.003, 0.014],
          gamma: [0.98, 1, 1.03],
          gain: [1, 1, 1.02],
          bloom: 0.7,
          shafts: 0.2,
          sound: 'wind',
          wind: 1,
        },
      }[id],
    } as Partial<Mood>),
  ]),
) as Record<PlanetId, Mood>
const tint = new T.Color(),
  other = new T.Color()
const haze = (m: Mood, near: number, far: number, color?: number, k = 0.5) => {
  const f = m.fog!
  return {
    near: f.near * near,
    far: f.far * far,
    color: color === undefined ? f.color : tint.setHex(f.color).lerp(other.setHex(color), k).getHex(),
  }
}
const local: Record<Exclude<Area, 'wild'>, (m: Mood) => Partial<Mood>> = {
  town: (m) => ({
    exposure: m.exposure * 1.03,
    contrast: m.contrast + 0.02,
    saturation: m.saturation * 0.97,
    bloom: m.bloom + 0.08,
    hum: 0.3,
    wind: m.wind * 0.6,
    fire: Math.max(m.fire, 0.25),
  }),
  // Smoke and embers. Almost no colour but fire and blaster bolts.
  front: (m) => ({
    fog: haze(m, 0.3, 0.42, 0x4c423c, 0.5),
    exposure: m.exposure * 1.3,
    contrast: m.contrast + 0.02,
    saturation: m.saturation * 0.7,
    keep: 1,
    silver: m.silver + 0.1,
    gain: mul(m.gain, [1.04, 1, 0.94]),
    lift: [m.lift[0] + 0.006, m.lift[1] + 0.007, m.lift[2] + 0.01],
    vignette: m.vignette + 0.14,
    grain: m.grain + 0.016,
    bloom: m.bloom + 0.12,
    threshold: 0.9,
    sound: 'battle',
    fire: 0.7,
    battle: 1,
  }),
  ruin: (m) => ({
    exposure: m.exposure * 0.96,
    saturation: m.saturation * 0.84,
    fog: haze(m, 0.7, 0.75),
    vignette: m.vignette + 0.06,
    gamma: mul(m.gamma, [0.97, 1.01, 1.01]),
    battle: m.battle * 0.4,
  }),
  forest: (m) => ({
    exposure: m.exposure * 1.06,
    gamma: mul(m.gamma, [0.97, 1.02, 0.97]),
    shafts: m.shafts + 0.05,
    fog: haze(m, 0.7, 0.85),
    wind: m.wind * 0.6,
    battle: m.battle * 0.4,
  }),
  cave: (m) => ({
    exposure: m.exposure * 1.1,
    contrast: m.contrast + 0.05,
    saturation: m.saturation * 0.86,
    gamma: mul(m.gamma, [0.97, 0.99, 1.02]),
    fog: haze(m, 0.5, 0.6),
    vignette: m.vignette + 0.12,
    wind: m.wind * 0.5,
    battle: 0,
    hum: 0.2,
  }),
  lava: (m) => ({
    gain: mul(m.gain, [1.07, 0.98, 0.9]),
    lift: [m.lift[0] + 0.012, m.lift[1] + 0.002, m.lift[2]],
    bloom: m.bloom + 0.2,
    fog: haze(m, 0.6, 0.7, 0x8a3314, 0.35),
    sound: 'fire',
    fire: 1,
  }),
  water: (m) => ({
    saturation: m.saturation * 0.95,
    gamma: mul(m.gamma, [0.97, 1, 1.03]),
    wind: Math.min(1, m.wind + 0.15),
  }),
  night: (m) => ({
    exposure: m.exposure * 0.86,
    saturation: m.saturation * 0.82,
    gamma: mul(m.gamma, [0.94, 1, 1.06]),
    fog: haze(m, 0.5, 0.7, 0x0c1420, 0.45),
    vignette: m.vignette + 0.14,
    bloom: m.bloom + 0.2,
    sound: 'deep',
    battle: 0,
  }),
}
// 'hangar:republic', 'space:solace', 'planet:kharat', 'planet:kharat:front', or a bare 'front' on the planet before it.
export function moodOf(key: string, planet: PlanetId = 'solace'): Mood {
  const [a, b, c] = key.split(':')
  if (a === 'space') return sectors[b as PlanetId] ?? sectors.solace
  // An unknown name is some room nobody told us about, never the open air.
  const room = inside[a as Room] ?? (a === 'planet' || a in local ? undefined : inside.corridor)
  if (room) {
    const m = house[owners[b as Side] ?? 'republic']
    return { ...m, ...room(m) }
  }
  const id = a === 'planet' && surface[b as PlanetId] ? (b as PlanetId) : planet,
    zone = local[(a === 'planet' ? c : a) as Exclude<Area, 'wild'>],
    m = surface[id]
  return zone ? { ...m, ...zone(m) } : m
}
const keys = Object.fromEntries(
  planetIds.map((id) => [id, areas.map((a) => 'planet:' + id + (a === 'wild' ? '' : ':' + a))]),
)
// Mood key of a position on a planet. One array read after the first call.
export const areaOf = (planet: string, x: number, z: number): string =>
  keys[planet][areas.indexOf(areaAt(planet as PlanetId, x, z))]
export const moodKeys = [
  ...rooms.flatMap((r) => ['republic', 'separatist', 'hunter'].map((o) => r + ':' + o)),
  ...planetIds.map((id) => 'space:' + id),
  ...Object.values(keys).flat(),
]

// ---- Blending ----
const numbers = [
  'exposure',
  'contrast',
  'saturation',
  'keep',
  'silver',
  'vignette',
  'grain',
  'bloom',
  'threshold',
  'shafts',
  'wind',
  'hum',
  'fire',
  'machines',
  'rain',
  'battle',
] as const
const tones = ['lift', 'gamma', 'gain'] as const
const size = numbers.length + 9 + 5
function pack(m: Mood, out: Float32Array) {
  let i = 0
  for (const k of numbers) out[i++] = m[k]
  for (const k of tones) for (let c = 0; c < 3; c++) out[i++] = m[k][c]
  if (m.fog) {
    tint.setHex(m.fog.color)
    out[i++] = tint.r
    out[i++] = tint.g
    out[i++] = tint.b
    out[i++] = m.fog.near
    out[i] = m.fog.far
  }
  return out
}
const head = /* glsl */ `uniform vec3 moodLift, moodGamma, moodGain, moodFilm;`
// Runs in display space after tone mapping: hard silver tones, muted colour that spares vivid light, then lift, gamma, gain.
const code = /* glsl */ `
  float my = luma(c), chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = mix(c, mix(2. * c * my, 1. - 2. * (1. - c) * (1. - my), smoothstep(.35, .65, my)), moodFilm.x);
  c = mix(vec3(luma(c)), c, mix(moodFilm.y, 1., moodFilm.z * smoothstep(.35, .8, chroma)));
  c = pow(max(vec3(0.), c * moodGain + moodLift * (1. - c)), moodGamma);`
type Target = {
  pipe: Pick<Pipeline, 'look' | 'grade'>
  scene: { fog: T.Scene['fog'] }
  props?: { reducedMotion?: boolean }
}
export class Moods {
  key = ''
  planet: PlanetId = 'solace'
  // Blended values for the sound bed.
  sound: Bed = 'none'
  wind = 0
  hum = 0
  fire = 0
  machines = 0
  rain = 0
  battle = 0
  private from = new Float32Array(size)
  private to = new Float32Array(size)
  private now = new Float32Array(size)
  private plain = pack(neutral, new Float32Array(size))
  private t = 1
  private air = false // this mood owns the fog
  private taste = prefs().mood ? 1 : 0
  private u = {
    moodLift: new T.Vector3(),
    moodGamma: new T.Vector3(1, 1, 1),
    moodGain: new T.Vector3(1, 1, 1),
    moodFilm: new T.Vector3(0, 1, 1),
  }
  constructor(readonly w: Target) {
    w.pipe.grade = { head, code, uniforms: this.u } satisfies Grade
    pack(sectors.solace, this.now)
    this.to.set(this.now)
    this.from.set(this.now)
  }
  // Cheap to call every frame. `cut` skips the blend, which also happens between space, rooms and planets.
  set(key: string, cut = false) {
    if (key === this.key) return
    const [a, b] = key.split(':'),
      old = this.key.split(':'),
      place = a === 'space' || a === 'planet' ? a + b : a in local ? 'planet' + this.planet : 'room',
      before =
        old[0] === 'space' || old[0] === 'planet'
          ? old[0] + old[1]
          : old[0] in local
            ? 'planet' + this.planet
            : 'room'
    if (a === 'planet') this.planet = b as PlanetId
    const m = moodOf(key, this.planet)
    this.from.set(this.now)
    pack(m, this.to)
    this.air = !!m.fog
    this.sound = m.sound
    this.t = cut || !this.key || place !== before ? 1 : 0
    this.key = key
  }
  update(dt: number) {
    const { now, from, to, u } = this,
      p = prefs(),
      { look } = this.w.pipe
    this.t = Math.min(1, this.t + dt / 1.5)
    const k = this.t * this.t * (3 - 2 * this.t)
    for (let i = 0; i < size; i++) now[i] = from[i] + (to[i] - from[i]) * k
    // The settings fade the grading in and out as well.
    this.taste += ((p.mood ? 1 : 0) - this.taste) * Math.min(1, dt * 4)
    if (Math.abs((p.mood ? 1 : 0) - this.taste) < 0.002) this.taste = p.mood ? 1 : 0
    const q = this.taste,
      at = (i: number) => this.plain[i] + (now[i] - this.plain[i]) * q
    // Without grading the picture still has to be exposed for the light of the place.
    look.exposure = now[0]
    look.contrast = at(1)
    u.moodFilm.set(at(4), at(2), at(3))
    look.vignette = at(5)
    look.grain = at(6)
    look.bloom = p.bloom ? now[7] : 0
    look.threshold = now[8]
    look.shafts = now[9]
    this.wind = now[10]
    this.hum = now[11]
    this.fire = now[12]
    this.machines = now[13]
    this.rain = now[14]
    this.battle = now[15]
    const g = numbers.length
    u.moodLift.set(at(g), at(g + 1), at(g + 2))
    u.moodGamma.set(1 / at(g + 3), 1 / at(g + 4), 1 / at(g + 5))
    u.moodGain.set(at(g + 6), at(g + 7), at(g + 8))
    const fog = this.w.scene.fog as T.Fog | null
    if (this.air && fog) {
      fog.color.setRGB(now[g + 9], now[g + 10], now[g + 11])
      fog.near = now[g + 12]
      fog.far = now[g + 13]
    }
  }
}
