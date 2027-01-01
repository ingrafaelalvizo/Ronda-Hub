// Landforms and the hand-placed layout of every planet.
import type { PlanetId } from './data'
import { Noise, mix, smooth } from './ground-noise'

export type SiteKind = 'pad' | 'outpost' | 'wreck' | 'ruin' | 'camp' | 'nest' | 'wonder'
export type Mark = {
  id: string
  name: string
  kind: SiteKind | 'town'
  x: number
  z: number
  r: number
  yaw?: number
  y?: number
  soft?: number
  raw?: boolean
}
export type Shape = {
  water: number | null
  lava: boolean
  marks: Mark[] // towns first
  roads: [string, string, number?][] // from, to, sideways bend in metres
  raw: (x: number, z: number) => number
  // What the ground is made of beside its slope, 0..1: bare rock, glow near lava, blue ice.
  mask: (x: number, z: number, y: number) => number
}
const near = (x: number, z: number, cx: number, cz: number) => Math.hypot(x - cx, z - cz)
// Distance to the edge of the playable square, with a wavy outline. 0 inside, 1 deep in the border.
const rim = (n: Noise, x: number, z: number, from = 1075, to = 1290) =>
  smooth(from, to, Math.max(Math.abs(x), Math.abs(z)) + n.at(x / 130, z / 130) * 38)

const solace = (n: Noise): Shape => {
  const river = (z: number) => 170 * Math.sin(z / 330) + 90 * Math.sin(z / 141 + 1)
  return {
    water: 0,
    lava: false,
    marks: [
      { id: 'amaro', name: 'Amaro Terrace', kind: 'town', x: -350, z: -130, r: 92, soft: 60 },
      { id: 'highmere', name: 'Highmere', kind: 'town', x: 540, z: -560, r: 88, soft: 60 },
      { id: 'sellin', name: 'Port Sellin', kind: 'town', x: 250, z: 590, r: 88, y: 5, soft: 46 },
      { id: 'pad', name: 'Terrace landing', kind: 'pad', x: -150, z: 40, r: 22, yaw: 0.87, soft: 30 },
      {
        id: 'wardens',
        name: 'The Twin Wardens',
        kind: 'wonder',
        x: -124,
        z: -640,
        r: 86,
        yaw: -0.656,
        raw: true,
      },
      { id: 'hours', name: 'Court of Hours', kind: 'ruin', x: -760, z: 420, r: 62, soft: 40 },
      {
        id: 'mercy',
        name: 'Wreck of the Long Mercy',
        kind: 'wreck',
        x: 770,
        z: 210,
        r: 80,
        yaw: 0.5,
        soft: 60,
      },
      { id: 'signal', name: 'Signal Hill', kind: 'outpost', x: -800, z: -690, r: 44, y: 74, soft: 130 },
      { id: 'poachers', name: "Poachers' camp", kind: 'camp', x: 420, z: 30, r: 34, soft: 24 },
      { id: 'flats', name: 'The Grazing Flats', kind: 'nest', x: -330, z: 800, r: 110, soft: 100 },
      { id: 'orchard', name: 'Sky orchard', kind: 'outpost', x: 860, z: 800, r: 44, soft: 40 },
    ],
    roads: [
      ['pad', 'amaro', 12],
      ['pad', 'sellin', -50],
      ['amaro', 'hours', 70],
      ['amaro', 'signal', -60],
      ['pad', 'poachers', 30],
      ['poachers', 'highmere', 60],
      ['poachers', 'mercy', -40],
      ['sellin', 'orchard', 50],
      ['sellin', 'flats', 40],
      ['amaro', 'wardens', 50],
    ],
    raw(x, z) {
      const d = Math.abs(x - river(z)),
        valley = smooth(26, 330, d)
      let h = (n.fbm(x / 520, z / 520, 4) * 74 + 30) * (0.16 + 0.84 * valley) + n.at(x / 61, z / 61) * 1.3
      const step = 8.5,
        t = h / step,
        f = Math.floor(t),
        flat = smooth(-0.15, 0.3, n.at(x / 260 + 9, z / 260)) * 0.85
      h = mix(h, (f + smooth(0.6, 1, t - f)) * step, flat)
      h = Math.max(h, 1.6 + valley * 2)
      const lake = near(x, z, 690, -690)
      h = mix(-6, h, smooth(58, 104, lake + n.at(x / 40, z / 40) * 10))
      h = mix(-4.5, h, smooth(15, 38, d + n.at(x / 34, z / 34) * 5))
      const b = rim(n, x, z)
      return h + (b ? b * (70 + n.ridge(x / 190, z / 190, 3) * 130) * (0.25 + 0.75 * smooth(30, 160, d)) : 0)
    },
    mask: (x, z) => smooth(0.15, 0.6, n.at(x / 90 + 4, z / 90)),
  }
}
const kharat = (n: Noise): Shape => {
  const cut = (x: number) => 330 + 120 * Math.sin(x / 210) + 50 * Math.sin(x / 83)
  const mesa = (x: number, z: number) =>
    n.fbm(x / 430 + 3, z / 430 - 8, 3) +
    0.34 * smooth(330, 120, Math.abs(z - 330)) * smooth(-1100, -700, x) * smooth(150, -180, x)
  return {
    water: null,
    lava: false,
    marks: [
      { id: 'dusthollow', name: 'Dusthollow', kind: 'town', x: 150, z: -210, r: 92, soft: 60 },
      { id: 'mokbarra', name: 'Mok Barra', kind: 'town', x: -640, z: -560, r: 86, soft: 60 },
      { id: 'cistern', name: 'Old Cistern', kind: 'town', x: 610, z: 560, r: 86, soft: 60 },
      { id: 'pad', name: 'Salt pan landing', kind: 'pad', x: 20, z: 10, r: 22, yaw: -0.53, soft: 40 },
      { id: 'ribroad', name: 'The Rib Road', kind: 'wonder', x: 560, z: -40, r: 105, yaw: 0.35, soft: 60 },
      { id: 'crown', name: 'The Sunken Crown', kind: 'wreck', x: -160, z: -820, r: 90, yaw: -0.4, soft: 70 },
      { id: 'twosuns', name: 'Temple of Two Suns', kind: 'ruin', x: 780, z: -700, r: 66, soft: 50 },
      { id: 'echo', name: 'Echo Cut', kind: 'camp', x: -430, z: 268, r: 30, raw: true },
      { id: 'hermitage', name: "The hermit's rock", kind: 'outpost', x: -860, z: 40, r: 34, soft: 50 },
      { id: 'sink', name: 'The Sink', kind: 'nest', x: 130, z: 800, r: 120, raw: true },
      { id: 'vapor', name: 'Vapor farm', kind: 'outpost', x: 330, z: 250, r: 46, soft: 40 },
    ],
    roads: [
      ['pad', 'dusthollow', 10],
      ['dusthollow', 'ribroad', -40],
      ['ribroad', 'twosuns', 60],
      ['pad', 'vapor', 30],
      ['vapor', 'cistern', -40],
      ['dusthollow', 'crown', 50],
      ['crown', 'mokbarra', 40],
      ['mokbarra', 'hermitage', 60],
      ['hermitage', 'echo', 20],
    ],
    raw(x, z) {
      const low = n.fbm(x / 640, z / 640, 3) * 26 + 10
      // Dunes: a long windward slope and a short steep face.
      const warp = n.at(x / 210, z / 210) * 0.9 + n.at(x / 70 + 5, z / 70) * 0.16,
        u = (x * 0.84 + z * 0.54) / 96 + warp,
        f = u - Math.floor(u),
        crest = f < 0.74 ? smooth(0, 0.78, f) : 1 - smooth(0.72, 1, f),
        tall = 3 + 11 * smooth(-0.25, 0.5, n.at(x / 310 + 21, z / 310))
      const u2 = (x * 0.35 - z * 0.94) / 37 + warp * 0.6,
        f2 = u2 - Math.floor(u2)
      let h = low + crest * tall + Math.sin(f2 * 6.283) * 0.5
      const m = mesa(x, z) + n.at(x / 36, z / 36) * 0.018
      if (m > 0.2) {
        const level = 34 * smooth(0.25, 0.295, m) + 26 * smooth(0.35, 0.385, m) + 20 * smooth(0.45, 0.48, m)
        h = mix(h, low + level + n.at(x / 25, z / 25) * 1.2, smooth(0.22, 0.27, m))
        const c = Math.abs(z - cut(x)) + n.at(x / 22, z / 22) * 4
        h = mix(low - 2 + n.at(x / 18, z / 18) * 0.8, h, smooth(11, 21, c))
      }
      const sink = near(x, z, 130, 800)
      if (sink < 150)
        h = mix(
          h,
          low - 13 * smooth(70, 12, sink) + 3 * smooth(70, 95, sink) * smooth(130, 95, sink),
          smooth(145, 100, sink),
        )
      const b = rim(n, x, z)
      if (b)
        h += 42 * smooth(0.12, 0.3, b) + 36 * smooth(0.5, 0.62, b) + b * n.ridge(x / 130, z / 130, 2) * 34
      return h
    },
    mask: (x, z) => smooth(0.2, 0.27, mesa(x, z)),
  }
}
const veyra = (n: Noise): Shape => {
  const creek = (x: number) => 90 * Math.sin(x / 190) + 60 * Math.sin(x / 79 + 2) + 120
  return {
    water: 0,
    lava: false,
    marks: [
      { id: 'canopy', name: 'Canopy Rest', kind: 'town', x: -190, z: -230, r: 92, soft: 50 },
      { id: 'rootmarket', name: 'Rootmarket', kind: 'town', x: 590, z: -430, r: 84, soft: 50 },
      { id: 'lanternfall', name: 'Lanternfall', kind: 'town', x: -520, z: 610, r: 84, soft: 50 },
      { id: 'pad', name: 'Clearing landing', kind: 'pad', x: 10, z: -50, r: 24, yaw: 0.8, soft: 40 },
      { id: 'mother', name: 'The Mother Tree', kind: 'wonder', x: 330, z: 420, r: 92, soft: 70 },
      { id: 'stair', name: 'The Moss Stair', kind: 'ruin', x: -800, z: -520, r: 66, soft: 50 },
      {
        id: 'nightjar',
        name: 'Wreck of the Nightjar',
        kind: 'wreck',
        x: 820,
        z: 180,
        r: 72,
        yaw: 0.9,
        soft: 50,
      },
      { id: 'listening', name: 'Listening post', kind: 'outpost', x: 260, z: -850, r: 40, soft: 40 },
      { id: 'snare', name: 'Snare camp', kind: 'camp', x: -760, z: 90, r: 34, soft: 30 },
      { id: 'den', name: 'The den', kind: 'nest', x: 760, z: 800, r: 80, soft: 50 },
      { id: 'glowfen', name: 'The Glowfen', kind: 'outpost', x: -60, z: 870, r: 52, soft: 60 },
    ],
    roads: [
      ['pad', 'canopy', 20],
      ['pad', 'rootmarket', -60],
      ['pad', 'mother', 60],
      ['canopy', 'snare', 40],
      ['snare', 'lanternfall', -50],
      ['canopy', 'stair', -30],
      ['rootmarket', 'nightjar', 50],
      ['rootmarket', 'listening', 40],
      ['mother', 'den', -50],
      ['lanternfall', 'glowfen', 40],
      ['mother', 'glowfen', 60],
    ],
    raw(x, z) {
      let h = n.fbm(x / 330, z / 330, 4) * 48 + 19 + n.at(x / 27, z / 27) * 0.9
      h = Math.max(h, 2.4 + n.at(x / 50, z / 50))
      const d = Math.abs(z - creek(x))
      h = mix(-2.4, h, smooth(5, 46, d + n.at(x / 23, z / 23) * 4))
      const fen = near(x, z, -60, 870)
      if (fen < 130) h = mix(1 + n.at(x / 16, z / 16) * 1.9, h, smooth(60, 125, fen))
      const b = rim(n, x, z)
      return h + b * (44 + n.ridge(x / 170, z / 170, 3) * 90)
    },
    mask: (x, z) => smooth(0, 0.6, n.at(x / 60 + 40, z / 60)),
  }
}
const nerith = (n: Noise): Shape => {
  const isles: [number, number, number, number][] = [
    [-60, 210, 74, 15],
    [520, 260, 120, 34],
    [-640, 620, 105, 26],
    [760, -560, 84, 46],
    [-820, -260, 92, 22],
    [60, 860, 88, 18],
    [330, -820, 70, 30],
    [-420, -860, 64, 40],
    [900, 820, 76, 52],
  ]
  return {
    water: 0,
    lava: false,
    marks: [
      { id: 'tidewatch', name: 'Tidewatch', kind: 'town', x: -60, z: -90, r: 96, raw: true },
      { id: 'anchorage', name: 'Pale Anchorage', kind: 'town', x: 480, z: -300, r: 90, raw: true },
      { id: 'nursery', name: 'The Nursery', kind: 'town', x: -480, z: 210, r: 90, raw: true },
      { id: 'pad', name: 'Sandbar landing', kind: 'pad', x: -60, z: 200, r: 24, yaw: 0, y: 4, soft: 26 },
      { id: 'hand', name: 'The Drowned Hand', kind: 'wonder', x: 150, z: 560, r: 90, raw: true },
      { id: 'hymn', name: 'Temple of the First Tide', kind: 'ruin', x: 520, z: 250, r: 58, y: 9, soft: 40 },
      { id: 'saltgrave', name: 'The Saltgrave', kind: 'wreck', x: -200, z: -620, r: 84, yaw: 1.1, raw: true },
      { id: 'lastlight', name: 'Last Light', kind: 'outpost', x: 760, z: -560, r: 34, y: 26, soft: 46 },
      { id: 'wreckers', name: "Wreckers' cove", kind: 'camp', x: -820, z: -250, r: 36, y: 5, soft: 34 },
      { id: 'shallows', name: 'Crawler shallows', kind: 'nest', x: -640, z: 620, r: 74, y: 4, soft: 40 },
      { id: 'kite', name: 'Kite island', kind: 'outpost', x: 60, z: 860, r: 40, y: 7, soft: 36 },
    ],
    roads: [],
    raw(x, z) {
      let h = -24 + n.fbm(x / 210, z / 210, 3) * 13
      for (const [ix, iz, r, peak] of isles) {
        const d = near(x, z, ix, iz)
        if (d > r * 2.3) continue
        const k = d / r + n.at(x / 46 + ix, z / 46) * 0.24
        h = Math.max(
          h,
          mix(
            h,
            3.2 + (peak - 3.2) * smooth(0.72, 0.05, k) + n.at(x / 17, z / 17) * 1.1,
            smooth(1.75, 0.9, k),
          ),
        )
      }
      return h
    },
    mask: (x, z, y) => smooth(9, 17, y + n.at(x / 30, z / 30) * 5),
  }
}
const morrow = (n: Noise): Shape => {
  const flow = (x: number, z: number) => Math.abs(n.fbm(x / 430 + 11, z / 430 + 2, 3))
  const cone = { x: -640, z: -680 }
  return {
    water: 0,
    lava: true,
    marks: [
      { id: 'forgenine', name: 'Forge Nine', kind: 'town', x: 170, z: -260, r: 92, soft: 60 },
      { id: 'cinderhold', name: 'Cinderhold', kind: 'town', x: -530, z: 330, r: 86, soft: 60 },
      { id: 'anvil', name: 'The Anvil', kind: 'town', x: 660, z: 430, r: 86, soft: 60 },
      { id: 'pad', name: 'Slag landing', kind: 'pad', x: 10, z: -40, r: 24, yaw: -0.63, soft: 44 },
      { id: 'bastion', name: 'The Black Bastion', kind: 'wonder', x: 640, z: -640, r: 84, y: 30, soft: 46 },
      { id: 'crucible', name: 'Crucible crater', kind: 'nest', x: -640, z: -680, r: 84, raw: true },
      { id: 'glasshouse', name: 'The Glass Chapel', kind: 'ruin', x: -60, z: 700, r: 60, soft: 50 },
      {
        id: 'ironpyre',
        name: 'Wreck of the Iron Pyre',
        kind: 'wreck',
        x: -860,
        z: 720,
        r: 80,
        yaw: -0.7,
        soft: 60,
      },
      { id: 'tapper', name: 'Tapper station', kind: 'outpost', x: 300, z: 150, r: 42, soft: 40 },
      { id: 'deserters', name: "Deserters' ledge", kind: 'camp', x: -200, z: -780, r: 32, soft: 30 },
      { id: 'vents', name: 'The Breathing Field', kind: 'outpost', x: 860, z: -80, r: 50, soft: 50 },
    ],
    roads: [
      ['pad', 'forgenine', 10],
      ['pad', 'tapper', -20],
      ['tapper', 'anvil', 50],
      ['forgenine', 'bastion', -40],
      ['pad', 'cinderhold', 50],
      ['cinderhold', 'ironpyre', 40],
      ['cinderhold', 'glasshouse', -50],
      ['forgenine', 'deserters', 40],
      ['tapper', 'vents', 40],
      ['deserters', 'crucible', 30],
    ],
    raw(x, z) {
      const plates = n.at(x / 48, z / 48)
      let h = 9 + n.fbm(x / 300, z / 300, 3) * 20 + Math.round(plates * 3) * 0.9 + n.at(x / 15, z / 15) * 0.4
      h += 26 * smooth(0.25, 0.5, n.ridge(x / 240 + 7, z / 240, 2) - 0.25) * smooth(0.1, 0.24, flow(x, z))
      h = Math.max(h, 2.2)
      h = mix(-3.2, h, smooth(0.016, 0.06, flow(x, z)))
      const d = near(x, z, cone.x, cone.z) * (1 + n.at(x / 90, z / 90) * 0.12)
      if (d < 430) {
        const body =
          150 * Math.max(0, 1 - d / 420) ** 1.5 + n.ridge(x / 70, z / 70, 2) * 16 * smooth(430, 260, d)
        h = Math.max(h, 2.2 + body)
        // The broken side of the crater opens to the south east.
        const open = smooth(0.5, 0.92, ((x - cone.x) * 0.72 + (z - cone.z) * 0.7) / (d + 1))
        h = mix(h, 24 + d * 0.02 + n.at(x / 20, z / 20) * 1.5, smooth(118, 84, d * (1 - open * 0.0)) * 1)
        if (open && d > 70 && d < 330)
          h = mix(h, mix(24, 9, smooth(90, 320, d)), open * smooth(70, 100, d) * smooth(330, 280, d))
        h = mix(-3, h, smooth(20, 32, d))
      }
      const b = rim(n, x, z)
      return h + b * (40 + n.ridge(x / 150, z / 150, 3) * 150)
    },
    mask: (x, z) => 1 - smooth(0.03, 0.12, flow(x, z)),
  }
}
const hyoth = (n: Noise): Shape => {
  const glacier = (x: number, z: number) =>
    n.fbm(x / 520 + 31, z / 520 - 4, 2) + 0.22 * smooth(700, 250, near(x, z, 560, 330))
  return {
    water: null,
    lava: false,
    marks: [
      { id: 'frostgate', name: 'Frostgate', kind: 'town', x: -180, z: -240, r: 90, soft: 60 },
      { id: 'ember', name: 'Camp Ember', kind: 'town', x: 570, z: -500, r: 84, soft: 60 },
      { id: 'relay', name: 'Deep Relay', kind: 'town', x: -560, z: 560, r: 84, soft: 60 },
      { id: 'pad', name: 'Blue ice landing', kind: 'pad', x: -10, z: -40, r: 24, yaw: 0.7, soft: 40 },
      { id: 'sleeper', name: 'The Sleeper', kind: 'wonder', x: 560, z: 330, r: 100, yaw: -0.5, soft: 60 },
      { id: 'choir', name: 'The Ice Choir', kind: 'ruin', x: -820, z: -560, r: 60, soft: 50 },
      { id: 'vigil', name: 'Wreck of the Vigil', kind: 'wreck', x: 200, z: 760, r: 80, yaw: 0.3, soft: 60 },
      { id: 'mirror', name: 'Mirror lake', kind: 'outpost', x: 140, z: 250, r: 110, y: 5, soft: 70 },
      { id: 'poles', name: 'Trapper camp', kind: 'camp', x: -780, z: 60, r: 32, soft: 30 },
      { id: 'white', name: 'The white den', kind: 'nest', x: 860, z: 860, r: 84, soft: 50 },
      {
        id: 'weather',
        name: 'Weather station Six',
        kind: 'outpost',
        x: 130,
        z: -880,
        r: 38,
        y: 52,
        soft: 110,
      },
    ],
    roads: [
      ['pad', 'frostgate', 14],
      ['pad', 'mirror', 30],
      ['mirror', 'sleeper', -30],
      ['mirror', 'vigil', 40],
      ['pad', 'ember', 60],
      ['frostgate', 'choir', 50],
      ['frostgate', 'poles', -40],
      ['poles', 'relay', 50],
      ['ember', 'weather', -50],
      ['sleeper', 'white', 50],
    ],
    raw(x, z) {
      let h = n.fbm(x / 420, z / 420, 4) * 54 + 20
      const drift = (x * 0.5 + z * 0.86) / 30 + n.at(x / 80, z / 80) * 1.4
      h += Math.sin(drift) * 0.55
      const g = glacier(x, z) + n.at(x / 30, z / 30) * 0.012
      if (g > 0.06) {
        const top = mix(h, h + 17, smooth(0.1, 0.135, g))
        const c = Math.abs(n.at(x / 120 + 50, z / 120)) + n.at(x / 20, z / 20) * 0.012,
          deep = smooth(0.14, 0.24, g) * smooth(-0.1, 0.3, n.at(x / 200, z / 200 + 60))
        h = top - 15 * (1 - smooth(0.025, 0.07, c)) * deep
      }
      const b = rim(n, x, z)
      return h + b * (60 + n.ridge(x / 180, z / 180, 4) * 190)
    },
    mask: (x, z) => Math.max(smooth(0.08, 0.15, glacier(x, z)), smooth(112, 96, near(x, z, 140, 250))),
  }
}
export const shapes: Record<PlanetId, (n: Noise) => Shape> = { solace, kharat, veyra, nerith, morrow, hyoth }
