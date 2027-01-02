// Shared sound engine. Every effect is synthesized from layered recipes, so nothing has to be downloaded.
// One instance per game client. Call `unlock()` from the first gesture and `close()` on unmount.
type Layer = {
  w: OscillatorType | 'noise' | 'crackle'
  f: number // start frequency. For noise this is the filter frequency
  to?: number // end frequency
  t: number // seconds
  g: number // gain
  a?: number // attack seconds
  d?: number // delay seconds
  q?: number // filter resonance
  type?: BiquadFilterType
  curve?: number // decay exponent. Higher is snappier
  fm?: [number, number] // modulator ratio, depth in Hz
  drive?: number
}
type Recipe = { l: Layer[]; wet?: number; vary?: number; gap?: number }
const n = (f: number, t: number, g: number, o: Partial<Layer> = {}): Layer => ({ w: 'noise', f, t, g, ...o })
const o = (w: OscillatorType, f: number, t: number, g: number, x: Partial<Layer> = {}): Layer => ({
  w,
  f,
  t,
  g,
  ...x,
})
export const recipes = {
  // Interface
  hover: { l: [o('sine', 880, 0.05, 0.05, { to: 990 })] },
  click: { l: [o('triangle', 520, 0.07, 0.16, { to: 760 }), n(4200, 0.025, 0.09, { type: 'highpass' })] },
  back: { l: [o('triangle', 560, 0.09, 0.14, { to: 330 })] },
  toggle: { l: [o('square', 640, 0.04, 0.05), o('square', 960, 0.05, 0.05, { d: 0.05 })] },
  tab: { l: [n(2600, 0.05, 0.08, { q: 3 }), o('sine', 660, 0.06, 0.06)] },
  type: { l: [n(3100, 0.02, 0.1, { q: 2 }), o('square', 210, 0.02, 0.03)], vary: 0.12 },
  success: {
    l: [523, 659, 784, 1047].map((f, i) => o('triangle', f, 0.42, 0.13, { d: i * 0.075, curve: 2 })),
    wet: 0.35,
  },
  star: {
    l: [784, 1175, 1568].map((f, i) => o('sine', f, 0.5, 0.12, { d: i * 0.05, fm: [2.01, f * 0.4] })),
    wet: 0.4,
  },
  fail: { l: [392, 349, 262].map((f, i) => o('sawtooth', f, 0.32, 0.07, { d: i * 0.13, to: f * 0.96 })), wet: 0.2 },
  error: { l: [o('square', 170, 0.13, 0.08), o('square', 150, 0.16, 0.08, { d: 0.1 })] },
  notify: { l: [o('sine', 740, 0.18, 0.12), o('sine', 988, 0.3, 0.12, { d: 0.09 })], wet: 0.25 },
  tick: { l: [o('square', 1250, 0.025, 0.05)] },
  beep: { l: [o('square', 660, 0.13, 0.08), o('sine', 660, 0.18, 0.12)] },
  go: { l: [o('square', 1320, 0.42, 0.08), o('sawtooth', 660, 0.42, 0.06), o('sine', 1320, 0.5, 0.1)], wet: 0.2 },
  // Items and building
  pop: { l: [o('sine', 330, 0.09, 0.25, { to: 860 })], vary: 0.14 },
  pick: { l: [o('sine', 440, 0.08, 0.18, { to: 700 }), n(2400, 0.04, 0.08)], vary: 0.06 },
  place: { l: [n(620, 0.09, 0.35, { to: 190, type: 'lowpass' }), o('sine', 190, 0.11, 0.3, { to: 88 })], vary: 0.09 },
  snap: { l: [n(5200, 0.03, 0.25, { type: 'highpass' }), o('square', 1400, 0.03, 0.06, { to: 420 }), o('sine', 240, 0.07, 0.2, { to: 130 })], vary: 0.06 },
  remove: { l: [o('sine', 520, 0.13, 0.2, { to: 170 }), n(1500, 0.08, 0.12, { to: 500 })] },
  wrench: { l: [0, 0.06, 0.12].map((d) => n(3600, 0.03, 0.14, { d, q: 7 })), vary: 0.05 },
  hammer: { l: [n(2300, 0.04, 0.3, { q: 4 }), o('triangle', 1450, 0.13, 0.13, { to: 1330 }), o('sine', 160, 0.09, 0.28, { to: 80 })], vary: 0.08 },
  coin: { l: [o('square', 988, 0.07, 0.06), o('square', 1319, 0.3, 0.06, { d: 0.07 }), o('sine', 2637, 0.3, 0.04, { d: 0.07 })], wet: 0.15 },
  cash: { l: [n(6500, 0.06, 0.18, { q: 3 }), o('triangle', 1760, 0.3, 0.09, { d: 0.05, fm: [1.41, 600] }), o('triangle', 2217, 0.4, 0.07, { d: 0.1, fm: [1.41, 500] })], wet: 0.2 },
  powerup: { l: [330, 440, 554, 659, 880].map((f, i) => o('square', f, 0.11, 0.05, { d: i * 0.05 })), wet: 0.2 },
  card: { l: [n(3300, 0.09, 0.28, { to: 1100, a: 0.012, q: 0.8 })], vary: 0.16 },
  shuffle: { l: [0, 0.05, 0.1, 0.15, 0.2, 0.25].map((d) => n(3000 + d * 3000, 0.05, 0.2, { d, q: 0.9 })) },
  dice: { l: [0, 0.07, 0.12, 0.2, 0.31].map((d) => n(2300 - d * 1800, 0.035, 0.3, { d, q: 5 })), vary: 0.1 },
  paper: { l: [n(4300, 0.17, 0.16, { a: 0.03, to: 2100, q: 0.6 })], vary: 0.2 },
  pencil: { l: [n(5400, 0.07, 0.06, { a: 0.02, q: 1.6 })], vary: 0.3 },
  // Movement
  step: { l: [n(520, 0.06, 0.2, { type: 'lowpass', to: 210 }), n(3600, 0.025, 0.04)], vary: 0.2 },
  stepMetal: { l: [n(1900, 0.05, 0.12, { q: 5 }), o('triangle', 410, 0.08, 0.05), n(300, 0.05, 0.16, { type: 'lowpass' })], vary: 0.16 },
  stepGrass: { l: [n(2100, 0.08, 0.1, { a: 0.015, q: 0.6 }), n(320, 0.06, 0.12, { type: 'lowpass' })], vary: 0.25 },
  jump: { l: [o('sine', 230, 0.17, 0.2, { to: 540 }), n(1300, 0.1, 0.09, { a: 0.01 })], vary: 0.05 },
  land: { l: [n(420, 0.12, 0.4, { type: 'lowpass', to: 110 }), o('sine', 110, 0.12, 0.3, { to: 52 })], vary: 0.08 },
  whoosh: { l: [n(500, 0.34, 0.34, { a: 0.12, to: 1900, q: 0.9 })], vary: 0.12 },
  swipe: { l: [n(1600, 0.16, 0.24, { a: 0.03, to: 3800, q: 1.2 })], vary: 0.12 },
  dash: { l: [n(700, 0.26, 0.4, { a: 0.02, to: 2600, q: 0.8 }), o('sawtooth', 110, 0.2, 0.08, { to: 270 })] },
  // Impacts
  tap: { l: [o('sine', 260, 0.05, 0.2, { to: 160 }), n(1800, 0.02, 0.1)], vary: 0.12 },
  thud: { l: [o('sine', 96, 0.2, 0.55, { to: 41 }), n(260, 0.13, 0.35, { type: 'lowpass' })], vary: 0.08 },
  bump: { l: [o('sine', 150, 0.12, 0.4, { to: 70 }), n(900, 0.06, 0.2, { type: 'lowpass' })], vary: 0.1 },
  clank: { l: [o('triangle', 1210, 0.26, 0.12, { fm: [2.76, 900] }), o('square', 640, 0.07, 0.05), n(3500, 0.05, 0.25, { q: 2 })], vary: 0.14, wet: 0.2 },
  crash: { l: [n(1700, 0.55, 0.5, { to: 300, q: 0.5 }), n(5200, 0.3, 0.22, { type: 'highpass' }), o('sine', 82, 0.35, 0.55, { to: 34 }), o('triangle', 920, 0.4, 0.08, { fm: [1.73, 1100] })], vary: 0.1, wet: 0.25 },
  wood: { l: [o('triangle', 390, 0.08, 0.3, { to: 270 }), n(1300, 0.04, 0.25, { q: 3 })], vary: 0.12 },
  glass: { l: [2300, 3170, 4290, 5230].map((f, i) => o('sine', f, 0.34 - i * 0.04, 0.05, { d: i * 0.013 })).concat(n(6500, 0.12, 0.25, { type: 'highpass' })), vary: 0.1, wet: 0.3 },
  explosion: { l: [n(1600, 1.25, 0.95, { to: 70, type: 'lowpass', curve: 1.6, drive: 3 }), o('sine', 120, 0.75, 0.95, { to: 27 }), { w: 'crackle', f: 2600, t: 0.95, g: 0.35, d: 0.05 }], vary: 0.12, wet: 0.45 },
  blast: { l: [n(2100, 0.42, 0.65, { to: 160, type: 'lowpass', drive: 2 }), o('sine', 150, 0.3, 0.6, { to: 40 })], vary: 0.12, wet: 0.3 },
  // Water and air
  splash: { l: [n(900, 0.5, 0.45, { a: 0.02, to: 2600, q: 0.5 }), n(4200, 0.35, 0.16, { a: 0.05 }), o('sine', 220, 0.14, 0.2, { to: 90 })], vary: 0.12, wet: 0.2 },
  plop: { l: [o('sine', 240, 0.12, 0.32, { to: 720 }), n(1400, 0.08, 0.1)], vary: 0.2, wet: 0.15 },
  bubble: { l: [0, 0.08, 0.17].map((d) => o('sine', 380 + d * 900, 0.07, 0.12, { to: 860 + d * 900, d })), vary: 0.2 },
  steam: { l: [n(5200, 0.6, 0.2, { a: 0.05, to: 3300, type: 'highpass' })], vary: 0.1 },
  sonar: { l: [o('sine', 1150, 1.2, 0.2, { to: 1120, curve: 3 })], wet: 0.9 },
  // Garage. A short broadband contact excites several inharmonic resonances.
  // Single ratchet teeth and impact blows follow movement in the caller.
  shopRatchet: {
    l: [
      n(4300, 0.017, 0.31, { q: 1.7, a: 0.0006 }),
      o('sine', 1780, 0.032, 0.098, { fm: [1.73, 420] }),
      o('sine', 682, 0.048, 0.093, { to: 649 }),
      n(2240, 0.023, 0.19, { d: 0.009, q: 2.2 }),
    ],
    vary: 0.055,
  },
  shopThread: {
    l: [
      n(1040, 0.085, 0.25, { to: 1560, a: 0.007, q: 1.8, curve: 1.5 }),
      n(3350, 0.046, 0.09, { to: 2120, q: 2.3 }),
      o('sine', 325, 0.053, 0.07, { to: 301, fm: [3.1, 90] }),
    ],
    vary: 0.13,
  },
  shopSocket: {
    l: [
      n(2320, 0.029, 0.38, { q: 1.2 }),
      o('sine', 466, 0.064, 0.18, { to: 441 }),
      n(3520, 0.027, 0.19, { d: 0.034, q: 1.7 }),
      o('sine', 1280, 0.08, 0.084, { d: 0.034, fm: [1.5, 170] }),
    ],
    vary: 0.09, wet: 0.065,
  },
  shopImpact: {
    l: [
      n(2140, 0.033, 0.42, { to: 680, type: 'lowpass', drive: 1.8 }),
      n(3770, 0.021, 0.19, { q: 1.1 }),
      o('sine', 205, 0.056, 0.26, { to: 110, curve: 2 }),
      o('sine', 862, 0.047, 0.1, { fm: [2.13, 210] }),
    ],
    vary: 0.07,
  },
  shopHammer: {
    l: [
      n(2460, 0.058, 0.48, { to: 510, type: 'lowpass', drive: 2.2 }),
      n(4950, 0.04, 0.28, { q: 1.2 }),
      o('sine', 153, 0.155, 0.33, { to: 88 }),
      o('sine', 616, 0.25, 0.16, { fm: [2.66, 421] }),
      o('sine', 1632, 0.39, 0.086, { curve: 3.7 }),
    ],
    vary: 0.08, wet: 0.19,
  },
  shopShear: {
    l: [
      n(3610, 0.075, 0.48, { type: 'highpass', to: 1900 }),
      n(652, 0.12, 0.37, { q: 0.7, drive: 2 }),
      o('sine', 1170, 0.24, 0.19, { to: 760, fm: [2.84, 830] }),
      ...[0.13, 0.21, 0.26].map((d, i) => n(2720 + i * 600, 0.042, 0.25 - i * 0.06, { d, q: 2 })),
    ],
    vary: 0.08, wet: 0.16,
  },
  shopSteel: {
    l: [
      n(1580, 0.084, 0.33, { to: 420, q: 0.7 }),
      o('sine', 248, 0.145, 0.23, { to: 226 }),
      o('sine', 814, 0.255, 0.102, { fm: [2.47, 256] }),
      o('sine', 1963, 0.31, 0.046),
      n(2450, 0.075, 0.17, { d: 0.068, q: 2.1 }),
    ],
    vary: 0.11, wet: 0.13,
  },
  shopRubber: {
    l: [
      n(450, 0.19, 0.52, { to: 140, type: 'lowpass' }),
      o('sine', 116, 0.16, 0.32, { to: 58, curve: 2.4 }),
      n(1580, 0.12, 0.16, { to: 540, a: 0.009, q: 1.2 }),
    ],
    vary: 0.12,
  },
  shopPlastic: {
    l: [
      n(1430, 0.06, 0.3, { to: 620, q: 1.2 }),
      o('sine', 332, 0.078, 0.18, { to: 236 }),
      n(3440, 0.032, 0.18, { d: 0.04, q: 2.6 }),
    ],
    vary: 0.1,
  },
  shopPump: {
    l: [
      n(520, 0.16, 0.35, { type: 'lowpass', to: 260 }),
      n(1700, 0.18, 0.15, { to: 2450, a: 0.02, curve: 1.45 }),
      o('sine', 186, 0.135, 0.13, { to: 138 }),
      n(2270, 0.027, 0.21, { d: 0.122, q: 1.6 }),
    ],
    vary: 0.1,
  },
  shopPressure: {
    l: [
      n(5130, 0.28, 0.17, { to: 1730, q: 0.7, curve: 2.2 }),
      n(920, 0.12, 0.27, { to: 430, q: 0.65 }),
    ],
    vary: 0.1,
  },
  shopPour: {
    l: [
      n(2130, 0.26, 0.18, { a: 0.045, q: 0.69, to: 1410, curve: 1.5 }),
      n(434, 0.19, 0.35, { q: 2.2, to: 803, a: 0.018 }),
      o('sine', 117, 0.092, 0.123, { to: 236, d: 0.03 }),
    ],
    vary: 0.26,
  },
  shopStarter: {
    l: [
      n(1830, 0.04, 0.29, { q: 0.7 }),
      o('triangle', 154, 0.28, 0.12, { to: 271, a: 0.041, curve: 0.6, fm: [0.054, 63] }),
      n(623, 0.32, 0.23, { to: 1390, a: 0.034, curve: 1.3 }),
      ...[0, 0.123, 0.231].map((d) => o('sine', 105, 0.097, 0.21, { to: 61, d })),
    ],
    vary: 0.05,
  },
  shopIgnition: {
    l: [
      n(730, 0.41, 0.44, { type: 'lowpass', to: 1570 }),
      o('triangle', 38, 0.51, 0.28, { to: 91, a: 0.048, drive: 2 }),
      o('sine', 84, 0.41, 0.17, { to: 181, a: 0.061, fm: [0.32, 24] }),
    ],
    vary: 0.06,
  },
  shopStall: {
    l: [
      o('triangle', 88, 0.52, 0.24, { to: 24, fm: [0.26, 32] }),
      n(770, 0.44, 0.34, { type: 'lowpass', to: 92 }),
      ...[0.02, 0.16, 0.36].map((d, i) => n(1330 - 217 * i, 0.069, 0.21 - i * 0.04, { d, q: 1.2 })),
    ],
    vary: 0.08,
  },
  shopHorn: {
    l: [402, 493].flatMap((f) => [
      o('triangle', f, 0.22, 0.108, { a: 0.012, curve: 0.45, drive: 2.2 }),
      o('sine', f * 2.01, 0.21, 0.036, { a: 0.014, curve: 0.53 }),
    ]),
    vary: 0.02, wet: 0.16,
  },
  // Machines and weapons
  servo: { l: [o('sawtooth', 210, 0.17, 0.05, { to: 330 }), o('square', 420, 0.17, 0.02, { to: 660 })], vary: 0.06 },
  relay: { l: [n(3900, 0.018, 0.28, { q: 4 }), o('square', 900, 0.016, 0.06)], vary: 0.06 },
  power: { l: [o('sawtooth', 55, 0.8, 0.12, { a: 0.3, to: 165 }), o('sine', 220, 0.9, 0.12, { a: 0.4, to: 660 })], wet: 0.3 },
  powerdown: { l: [o('sawtooth', 180, 0.8, 0.12, { to: 38 }), o('sine', 520, 0.7, 0.1, { to: 70 })], wet: 0.2 },
  shot: { l: [n(3900, 0.13, 0.75, { to: 480, type: 'lowpass', drive: 3, curve: 5 }), o('square', 190, 0.08, 0.32, { to: 44 }), n(700, 0.32, 0.18, { type: 'lowpass', d: 0.02 })], vary: 0.05, wet: 0.24 },
  rifle: { l: [n(5200, 0.2, 0.9, { to: 330, type: 'lowpass', drive: 4, curve: 4 }), o('sine', 170, 0.18, 0.6, { to: 36 }), n(900, 0.7, 0.28, { type: 'lowpass', d: 0.03, curve: 2 })], vary: 0.04, wet: 0.5 },
  laser: { l: [o('sawtooth', 1700, 0.17, 0.12, { to: 210 }), o('sine', 2400, 0.12, 0.1, { to: 320 })], vary: 0.06, wet: 0.2 },
  hit: { l: [o('square', 1500, 0.04, 0.12, { to: 1900 }), n(5200, 0.03, 0.18, { type: 'highpass' })], vary: 0.04 },
  kill: { l: [o('square', 1480, 0.07, 0.1), o('square', 2217, 0.16, 0.1, { d: 0.06 })], wet: 0.2 },
  reload: { l: [n(2600, 0.04, 0.3, { q: 5 }), n(1500, 0.05, 0.35, { d: 0.14, q: 4 }), n(3400, 0.03, 0.3, { d: 0.3, q: 6 })] },
  empty: { l: [n(3400, 0.025, 0.2, { q: 6 })] },
  alarm: { l: [0, 0.22].flatMap((d) => [o('square', 740, 0.16, 0.05, { d }), o('square', 587, 0.16, 0.05, { d: d + 0.11 })]) },
  portal: { l: [o('sine', 210, 0.5, 0.2, { to: 830, fm: [0.5, 160] }), n(1300, 0.4, 0.16, { a: 0.09, to: 3400, q: 4 })], wet: 0.6 },
  rewind: { l: [o('sawtooth', 900, 0.7, 0.05, { to: 130, fm: [7, 130] }), n(3200, 0.7, 0.13, { to: 400, a: 0.2, q: 3 })], wet: 0.5 },
  cheer: { l: [n(1100, 1.5, 0.3, { a: 0.3, q: 0.7, curve: 1.5 }), n(2500, 1.3, 0.15, { a: 0.4, q: 1.2, curve: 1.5 })], wet: 0.4 },
  bell: { l: [o('sine', 880, 1.4, 0.18, { fm: [3.5, 700], curve: 3 }), o('sine', 1760, 0.9, 0.06, { curve: 3 })], wet: 0.5 },
  thunder: { l: [n(320, 2.4, 0.8, { a: 0.06, to: 60, type: 'lowpass', curve: 1.4 }), n(1900, 0.35, 0.3, { to: 300 })], vary: 0.2, wet: 0.7 },
  // Galaxy Keepers. Short, breathy calls leave room for footsteps and voice chat.
  listenerBreath: {
    l: [
      n(440, 0.38, 0.3, { a: 0.14, to: 950, q: 1.8 }),
      n(860, 1.28, 0.28, { d: 0.28, a: 0.2, to: 270, q: 1.2, curve: 1.4 }),
      o('sine', 168, 1.12, 0.036, { d: 0.32, a: 0.18, to: 91, fm: [0.06, 19], curve: 1.4 }),
    ],
    vary: 0.1, wet: 0.34, gap: 3,
  },
  hornbackGrowl: {
    l: [
      o('triangle', 116, 1.36, 0.06, { a: 0.12, to: 51, fm: [0.29, 54], curve: 1.4 }),
      n(460, 1.13, 0.34, { a: 0.15, to: 160, curve: 1.3 }),
      n(920, 0.67, 0.2, { d: 0.11, a: 0.1, to: 390, q: 1.6 }),
    ],
    vary: 0.11, wet: 0.24, gap: 1.6,
  },
  skitterRasp: {
    l: [0, 0.11, 0.28].map((d) => n(1950 - d * 2200, 0.23, 0.24, { d, a: 0.022, to: 480, q: 1.9 })),
    vary: 0.17, wet: 0.23, gap: 2.5,
  },
  mothWings: {
    l: [0, 0.21, 0.37, 0.49].map((d) =>
      n(570 + d * 1400, 0.36, 0.28, { d, a: 0.068, to: 260, q: 0.78, curve: 1.8 }),
    ),
    vary: 0.1, wet: 0.12, gap: 1.4,
  },
  // Deep caves
  caveDrip: { l: [o('sine', 1250, 0.07, 0.16, { to: 2100, curve: 2.4 }), o('sine', 640, 0.05, 0.07, { to: 980, d: 0.012 })], vary: 0.35, wet: 0.7 },
  caveStep: { l: [n(760, 0.055, 0.19, { to: 260, type: 'lowpass' }), n(2900, 0.03, 0.06, { q: 1.4 }), { w: 'crackle', f: 3400, t: 0.11, g: 0.12, d: 0.015 }], vary: 0.25 },
  caveScrape: { l: [n(1300, 0.2, 0.13, { a: 0.05, to: 700, q: 0.9 }), { w: 'crackle', f: 2400, t: 0.18, g: 0.14 }], vary: 0.3 },
  caveWade: { l: [n(700, 0.26, 0.2, { a: 0.03, to: 1500, q: 0.6 }), o('sine', 190, 0.1, 0.07, { to: 320 })], vary: 0.25, wet: 0.2 },
  cavePick: { l: [o('triangle', 2450, 0.22, 0.1, { fm: [1.83, 900] }), n(3600, 0.045, 0.4, { q: 1.2 }), n(620, 0.08, 0.35, { to: 220, type: 'lowpass' }), { w: 'crackle', f: 3000, t: 0.22, g: 0.3, d: 0.03 }], vary: 0.12, wet: 0.35 },
  caveGem: { l: [1865, 2349, 2794, 3729].map((f, i) => o('sine', f, 0.9 - i * 0.12, 0.07, { d: i * 0.06, curve: 2.6, fm: [2.01, f * 0.25] })), wet: 0.7 },
  caveRocks: { l: [0, 0.07, 0.16, 0.3, 0.42].map((d, i) => n(900 - i * 110, 0.14, 0.4 - i * 0.05, { d, to: 170, type: 'lowpass' })).concat({ w: 'crackle', f: 1900, t: 0.6, g: 0.5, d: 0.05 }), vary: 0.18, wet: 0.5 },
  caveQuake: { l: [n(120, 5.2, 0.95, { a: 0.9, to: 60, type: 'lowpass', curve: 1.1, drive: 3 }), o('sine', 34, 5, 0.6, { a: 0.7, to: 26, curve: 1.1 }), { w: 'crackle', f: 900, t: 4.5, g: 0.5, d: 0.3 }], wet: 0.6 },
  caveRumble: { l: [n(90, 3, 0.6, { a: 1.6, to: 130, type: 'lowpass', curve: 1, drive: 2 }), o('sine', 29, 3, 0.4, { a: 1.4, curve: 1 })], wet: 0.5 },
  caveGroan: { l: [o('sawtooth', 52, 3.2, 0.06, { a: 1.1, to: 41, curve: 1.3, fm: [0.5, 9] }), n(240, 3, 0.16, { a: 1.2, to: 130, q: 6, curve: 1.3 })], vary: 0.2, wet: 1 },
  caveKnock: { l: [0, 0.34, 0.68].map((d) => o('sine', 140, 0.16, 0.34, { to: 70, d })).concat([0, 0.34, 0.68].map((d) => n(900, 0.03, 0.14, { d }))), vary: 0.12, wet: 1 },
  caveWail: { l: [o('sine', 410, 2.8, 0.05, { a: 0.9, to: 290, curve: 1.3, fm: [0.02, 14] }), o('sine', 614, 2.5, 0.024, { a: 1.1, to: 440, curve: 1.2 }), n(700, 2.6, 0.05, { a: 1, to: 420, q: 7, curve: 1.2 })], vary: 0.22, wet: 1 },
  caveSkitter: { l: [0, 0.045, 0.1, 0.13, 0.19, 0.25, 0.28, 0.36].map((d) => n(2600 + d * 1600, 0.02, 0.17, { d, q: 5 })), vary: 0.25, wet: 0.4 },
  caveHiss: { l: [n(4800, 0.9, 0.2, { a: 0.16, to: 2500, q: 0.8, curve: 1.5 }), n(1500, 0.7, 0.1, { a: 0.1, to: 900, q: 3 })], vary: 0.15, wet: 0.4 },
  caveSqueal: { l: [o('sawtooth', 920, 0.5, 0.06, { to: 340, fm: [0.07, 230] }), n(3200, 0.45, 0.22, { to: 1300, q: 2 })], vary: 0.2, wet: 0.5 },
  caveBones: { l: [0, 0.05, 0.13, 0.19, 0.31, 0.37, 0.5].map((d, i) => o('triangle', 720 - i * 40, 0.06, 0.16, { d, to: 520 })).concat([0, 0.13, 0.31].map((d) => n(1900, 0.04, 0.2, { d, q: 3 }))), vary: 0.16, wet: 0.4 },
  caveCreak: { l: [o('sawtooth', 210, 0.5, 0.05, { a: 0.1, to: 330, curve: 1.3, fm: [0.11, 70] }), n(900, 0.45, 0.13, { a: 0.1, to: 1400, q: 9 })], vary: 0.25, wet: 0.4 },
  caveSnap: { l: [n(3400, 0.07, 0.6, { to: 900 }), o('triangle', 480, 0.12, 0.3, { to: 120 }), n(700, 0.4, 0.3, { d: 0.05, to: 2400, a: 0.08 })], vary: 0.1, wet: 0.5 },
  caveHeart: { l: [o('sine', 62, 0.16, 0.5, { to: 38, curve: 2 }), o('sine', 54, 0.15, 0.34, { to: 34, d: 0.21, curve: 2 })], gap: 0.3 },
  caveBreath: { l: [n(900, 0.62, 0.11, { a: 0.24, to: 1500, q: 0.8, curve: 1.4 }), n(620, 0.75, 0.1, { a: 0.2, d: 0.72, to: 380, q: 0.8, curve: 1.4 })], vary: 0.1, gap: 1.1 },
  caveGasp: { l: [n(1100, 0.5, 0.34, { a: 0.14, to: 2400, q: 0.9, curve: 1.2 }), o('sawtooth', 260, 0.3, 0.03, { a: 0.1, to: 420 })], vary: 0.08 },
  caveHurt: { l: [o('sawtooth', 230, 0.22, 0.11, { to: 130, fm: [0.5, 60] }), n(800, 0.16, 0.2, { to: 400, q: 1.4 })], vary: 0.14, wet: 0.3 },
  caveShout: { l: [o('sawtooth', 330, 0.55, 0.12, { a: 0.04, to: 270, curve: 1.1, fm: [0.018, 20] }), o('triangle', 660, 0.5, 0.1, { a: 0.05, to: 540, curve: 1.2 }), n(1100, 0.5, 0.11, { a: 0.04, q: 2.5, curve: 1.2 })], vary: 0.14, wet: 1 },
  caveBats: { l: Array.from({ length: 16 }, (_, i) => n(1500 + (i % 5) * 380, 0.06, 0.17, { d: i * 0.07, q: 1.6 })).concat([0.1, 0.5, 0.9].map((d) => o('sine', 5200, 0.05, 0.03, { d, to: 6600 }))), vary: 0.1, wet: 0.5 },
  caveChalk: { l: [0, 0.13, 0.24].map((d) => n(3900, 0.09, 0.12, { d, a: 0.02, to: 2900, q: 2 })), vary: 0.15 },
  caveFuse: { l: [n(5600, 1.1, 0.14, { a: 0.02, type: 'highpass', curve: 0.7 }), { w: 'crackle', f: 5200, t: 1.1, g: 0.5 }], gap: 0.9 },
  caveWind: { l: [n(330, 4.5, 0.3, { a: 1.9, to: 520, q: 5, curve: 1.1 })], vary: 0.25, wet: 0.8 },
} satisfies Record<string, Recipe>
export type Sfx = keyof typeof recipes

export type LoopKind = keyof typeof loops
type Voice = {
  gain: GainNode
  set: (v: { gain?: number; freq?: number; tone?: number; pan?: number }) => void
  stop: () => void
}
// kind: [oscillators as [wave, ratio, gain], noise gain, noise ratio, filter type, base filter frequency, drive]
const loops = {
  shopMotor: [[['triangle', 0.5, 0.14], ['triangle', 1, 0.31], ['sine', 2.008, 0.23], ['sine', 3.023, 0.12], ['sawtooth', 1.504, 0.071]], 0.24, 6, 'lowpass', 420, 1.8],
  shopAir: [[['triangle', 1, 0.11], ['sine', 2.019, 0.075], ['sawtooth', 0.51, 0.059]], 0.28, 3, 'bandpass', 690, 1.1],
  engine: [[['sawtooth', 1, 0.5], ['square', 0.5, 0.36], ['sawtooth', 1.503, 0.18]], 0.06, 9, 'lowpass', 900, 2.4],
  electric: [[['triangle', 2, 0.3], ['sine', 5.02, 0.12], ['sawtooth', 1, 0.12]], 0.05, 12, 'lowpass', 2400, 1],
  jet: [[['sawtooth', 0.5, 0.08], ['sine', 6.01, 0.07], ['sine', 9.03, 0.035]], 0.7, 7, 'lowpass', 1500, 1],
  rocket: [[['sawtooth', 0.5, 0.16]], 1, 5, 'lowpass', 620, 3.5],
  propeller: [[['sawtooth', 1, 0.42], ['triangle', 2.01, 0.2]], 0.14, 8, 'lowpass', 700, 1.6],
  wind: [[], 0.8, 6, 'bandpass', 480, 1],
  sea: [[], 0.75, 4, 'lowpass', 520, 1],
  rain: [[], 0.55, 20, 'highpass', 1700, 1],
  fire: [[], 0.7, 5, 'bandpass', 700, 2],
  skid: [[['sawtooth', 1, 0.05]], 0.7, 1.9, 'bandpass', 1500, 2],
  roll: [[], 0.8, 3, 'lowpass', 300, 1],
  hum: [[['sine', 1, 0.5], ['triangle', 2.005, 0.16], ['sine', 3.01, 0.08]], 0.02, 8, 'lowpass', 900, 1],
  conveyor: [[['square', 0.5, 0.08], ['triangle', 1, 0.2]], 0.16, 6, 'bandpass', 620, 1],
  servo: [[['sawtooth', 1, 0.2], ['square', 2.02, 0.07]], 0.02, 6, 'lowpass', 1700, 1],
  crowd: [[], 0.6, 4, 'bandpass', 900, 1],
  beam: [[['sawtooth', 1, 0.14], ['sawtooth', 1.01, 0.14], ['sine', 2, 0.2]], 0.04, 8, 'lowpass', 1500, 1],
} as const satisfies Record<
  string,
  readonly [readonly (readonly [OscillatorType, number, number])[], number, number, BiquadFilterType, number, number]
>

// Four-chord cycles as semitone offsets from the root, with scale tones for the melody.
const moods = {
  cozy: { bpm: 78, root: 53, chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 5]], scale: [0, 2, 4, 7, 9], pad: 'triangle', drums: 'soft', swing: 0.16 },
  lofi: { bpm: 74, root: 50, chords: [[0, 3, 7, 10], [5, 8, 12, 15], [-4, 0, 3, 7], [-2, 2, 5, 9]], scale: [0, 3, 5, 7, 10], pad: 'triangle', drums: 'lofi', swing: 0.2 },
  factory: { bpm: 102, root: 48, chords: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5]], scale: [0, 2, 3, 7, 10], pad: 'square', drums: 'tick', swing: 0.08 },
  race: { bpm: 132, root: 45, chords: [[0, 7, 12], [-4, 3, 8], [3, 10, 15], [-2, 5, 10]], scale: [0, 3, 5, 7, 10], pad: 'sawtooth', drums: 'four', swing: 0 },
  battle: { bpm: 124, root: 43, chords: [[0, 7, 12], [0, 7, 12], [1, 8, 13], [-2, 5, 10]], scale: [0, 1, 3, 7, 8], pad: 'sawtooth', drums: 'break', swing: 0 },
  space: { bpm: 66, root: 45, chords: [[0, 7, 14], [-4, 3, 10], [3, 10, 17], [-2, 5, 12]], scale: [0, 2, 5, 7, 9], pad: 'sine', drums: 'none', swing: 0 },
  ocean: { bpm: 84, root: 52, chords: [[0, 4, 9], [-5, -1, 4], [-7, -3, 2], [-5, 0, 5]], scale: [0, 2, 4, 7, 9], pad: 'triangle', drums: 'shaker', swing: 0.12 },
  puzzle: { bpm: 88, root: 50, chords: [[0, 5, 7], [3, 7, 10], [-4, 0, 5], [-2, 3, 5]], scale: [0, 2, 3, 7, 10], pad: 'sine', drums: 'tick', swing: 0 },
  market: { bpm: 112, root: 55, chords: [[0, 4, 7], [-3, 0, 4], [2, 5, 9], [-5, -1, 2]], scale: [0, 2, 4, 5, 7, 9], pad: 'triangle', drums: 'shaker', swing: 0.14 },
  medieval: { bpm: 92, root: 50, chords: [[0, 7, 12], [-2, 5, 10], [3, 7, 10], [-5, 2, 7]], scale: [0, 2, 3, 5, 7, 9, 10], pad: 'triangle', drums: 'soft', swing: 0 },
  party: { bpm: 118, root: 52, chords: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [-5, -1, 2]], scale: [0, 2, 4, 7, 9], pad: 'square', drums: 'four', swing: 0.1 },
} as const
export type Mood = keyof typeof moods | 'wastes' | 'cavern'
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)

export class Sound {
  ctx?: AudioContext
  private out!: GainNode
  private buses!: Record<'sfx' | 'music' | 'loop', GainNode>
  private levels = [1, 1]
  private reverb!: ConvolverNode
  private noise!: AudioBuffer
  private crackle!: AudioBuffer
  private voices = new Map<string, Voice>()
  private last = new Map<string, number>()
  private level = 0.8
  private song?: { mood: Mood; timer: number; step: number; next: number; seed: number; gain: GainNode }
  private wanted?: [Mood, number]
  hall = 0 // 0..1, extra echo on every effect while the player stands in a large empty building
  private cavern?: GainNode
  intensity = 0.5 // 0..1, brings drums, bass and melody in and out
  private live = 0
  unlock() {
    if (typeof AudioContext === 'undefined') return
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
    this.out = c.createGain()
    const squash = c.createDynamicsCompressor()
    squash.threshold.value = -15
    squash.ratio.value = 5
    squash.attack.value = 0.004
    squash.release.value = 0.16
    this.out.connect(squash).connect(c.destination)
    this.out.gain.value = this.level
    const bus = (v: number) => {
      const g = c.createGain()
      g.gain.value = v
      g.connect(this.out)
      return g
    }
    this.buses = { sfx: bus(1), music: bus(0.42), loop: bus(0.75) }
    const make = (seconds: number, fill: (i: number, n: number) => number, channels = 1) => {
      const length = Math.floor(seconds * c.sampleRate),
        b = c.createBuffer(channels, length, c.sampleRate)
      for (let k = 0; k < channels; k++) {
        const d = b.getChannelData(k)
        for (let i = 0; i < length; i++) d[i] = fill(i, length)
      }
      return b
    }
    this.noise = make(2, () => Math.random() * 2 - 1)
    this.crackle = make(1.5, () => (Math.random() > 0.996 ? Math.random() * 2 - 1 : 0))
    this.reverb = c.createConvolver()
    this.reverb.buffer = make(1.9, (i, n) => (Math.random() * 2 - 1) * (1 - i / n) ** 3.2, 2)
    const wet = c.createGain()
    wet.gain.value = 0.55
    this.reverb.connect(wet).connect(this.out)
    if (this.levels[0] !== 1 || this.levels[1] !== 1) this.balance()
    if (this.wanted) this.music(...this.wanted)
  }
  // A game's own balance between effects and music, on top of the hub volume.
  mix(effects: number, music: number) {
    if (this.levels[0] === effects && this.levels[1] === music) return
    this.levels = [effects, music]
    this.balance()
  }
  private balance() {
    if (!this.ctx) return
    const [effects, music] = this.levels,
      t = this.ctx.currentTime
    this.buses.sfx.gain.setTargetAtTime(effects, t, 0.03)
    this.buses.loop.gain.setTargetAtTime(effects * 0.75, t, 0.03)
    this.buses.music.gain.setTargetAtTime(music * 0.42, t, 0.03)
  }
  // 0..1 from GameProps.volume. Pass 0 while muted.
  volume(v: number) {
    if (Math.abs(v - this.level) < 0.002) return
    this.level = v
    if (this.ctx) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03)
  }
  play(name: Sfx, p: { gain?: number; rate?: number; pan?: number; gap?: number } = {}) {
    const c = this.ctx
    if (!c || !this.level || c.state !== 'running') return
    // Identical cues inside the gap merge into one. This keeps crowded scenes clean.
    const recipe: Recipe = recipes[name]
    const last = this.last.get(name) ?? -Infinity
    if (c.currentTime - last < (p.gap ?? recipe.gap ?? 0.025) || this.live > 48) return
    this.last.set(name, c.currentTime)
    const rate = (p.rate ?? 1) * (1 + (Math.random() * 2 - 1) * (recipe.vary ?? 0.02))
    const out = c.createGain()
    out.gain.value = p.gain ?? 1
    let tail: AudioNode = out
    if (p.pan) {
      const pan = c.createStereoPanner()
      pan.pan.value = Math.max(-1, Math.min(1, p.pan))
      tail = out.connect(pan)
    }
    tail.connect(this.buses.sfx)
    if (recipe.wet) {
      const send = c.createGain()
      send.gain.value = recipe.wet
      tail.connect(send).connect(this.reverb)
    }
    if (this.hall > 0) {
      const send = c.createGain()
      send.gain.value = this.hall
      tail.connect(send).connect((this.cavern ??= this.echo()))
    }
    let end = 0
    for (const l of recipe.l) end = Math.max(end, this.layer(l, rate, out))
    this.live++
    window.setTimeout(
      () => {
        this.live--
        out.disconnect()
        tail.disconnect()
      },
      (end - c.currentTime + 0.1) * 1000,
    )
  }
  // Long bare corridors: two slaps off distant walls feeding a dark four second tail. Built on first use.
  private echo() {
    const c = this.ctx!,
      input = c.createGain(),
      room = c.createConvolver(),
      length = Math.floor(3.8 * c.sampleRate),
      b = c.createBuffer(2, length, c.sampleRate)
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k)
      let low = 0
      for (let i = 0; i < length; i++) {
        const u = i / length
        // The tail loses its high end as it travels.
        low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * Math.sqrt(u))
        d[i] = i < 0.018 * c.sampleRate ? 0 : low * (1 - u) ** 3.4 * 1.6
      }
    }
    room.buffer = b
    const wet = c.createGain()
    wet.gain.value = 0.62
    input.connect(room).connect(wet).connect(this.out)
    for (const [time, gain, pan] of [
      [0.19, 0.3, -0.55],
      [0.37, 0.2, 0.6],
    ]) {
      const delay = c.createDelay(1),
        again = c.createGain(),
        dull = c.createBiquadFilter(),
        side = c.createStereoPanner(),
        level = c.createGain()
      delay.delayTime.value = time
      again.gain.value = 0.34
      dull.type = 'lowpass'
      dull.frequency.value = 1500
      side.pan.value = pan
      level.gain.value = gain
      input.connect(delay).connect(dull)
      dull.connect(again).connect(delay)
      dull.connect(level).connect(side).connect(this.out)
      level.connect(room)
    }
    return input
  }
  private layer(l: Layer, rate: number, out: AudioNode, when = this.ctx!.currentTime) {
    const c = this.ctx!,
      t = when + (l.d ?? 0),
      end = t + l.t / Math.sqrt(rate)
    const g = c.createGain(),
      attack = l.a ?? 0.002
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(l.g, t + attack)
    // A power curve sounds punchier than a plain exponential ramp.
    const curve = new Float32Array(24)
    for (let i = 0; i < 24; i++) curve[i] = l.g * (1 - i / 23) ** (l.curve ?? 3)
    g.gain.setValueCurveAtTime(curve, t + attack + 0.001, Math.max(0.01, end - t - attack))
    let node: AudioNode
    if (l.w === 'noise' || l.w === 'crackle') {
      const s = c.createBufferSource(),
        f = c.createBiquadFilter()
      s.buffer = l.w === 'noise' ? this.noise : this.crackle
      s.loop = true
      f.type = l.type ?? 'bandpass'
      f.Q.value = l.q ?? 1
      f.frequency.setValueAtTime(Math.min(18000, l.f * rate), t)
      if (l.to) f.frequency.exponentialRampToValueAtTime(Math.min(18000, l.to * rate), end)
      s.connect(f)
      s.start(t, Math.random())
      s.stop(end + 0.03)
      node = f
    } else {
      const s = c.createOscillator()
      s.type = l.w
      s.frequency.setValueAtTime(l.f * rate, t)
      if (l.to) s.frequency.exponentialRampToValueAtTime(l.to * rate, end)
      if (l.fm) {
        const m = c.createOscillator(),
          depth = c.createGain()
        m.frequency.value = l.f * rate * l.fm[0]
        depth.gain.setValueAtTime(l.fm[1], t)
        depth.gain.exponentialRampToValueAtTime(1, end)
        m.connect(depth).connect(s.frequency)
        m.start(t)
        m.stop(end + 0.03)
      }
      s.start(t)
      s.stop(end + 0.03)
      node = s
    }
    if (l.drive) {
      const d = c.createWaveShaper()
      d.curve = drive(l.drive)
      node = node.connect(d)
    }
    node.connect(g).connect(out)
    return end
  }
  // Continuous voice. Call `loop(id, kind, {gain, freq})` every frame. Gain 0 fades it out.
  loop(id: string, kind: LoopKind, p: { gain?: number; freq?: number; tone?: number; pan?: number }) {
    const c = this.ctx
    if (!c) return
    let v = this.voices.get(id)
    if (!v) {
      if (!p.gain) return
      const [tones, hiss, ratio, type, base, push] = loops[kind]
      const gain = c.createGain(),
        filter = c.createBiquadFilter(),
        shaper = c.createWaveShaper(),
        pan = c.createStereoPanner()
      gain.gain.value = 0
      filter.type = type
      filter.frequency.value = base
      filter.Q.value = type === 'bandpass' ? 0.8 : 0.6
      shaper.curve = drive(push)
      const oscs = tones.map(([w, r, g]) => {
        const s = c.createOscillator(),
          k = c.createGain()
        s.type = w
        s.frequency.value = (p.freq ?? 80) * r
        k.gain.value = g
        s.connect(k).connect(shaper)
        s.start()
        return [s, r] as const
      })
      const s = c.createBufferSource(),
        k = c.createGain()
      s.buffer = this.noise
      s.loop = true
      k.gain.value = hiss
      s.connect(k).connect(shaper)
      s.start(0, Math.random())
      shaper.connect(filter).connect(gain).connect(pan).connect(this.buses.loop)
      v = {
        gain,
        set: (q) => {
          const t = c.currentTime
          if (q.gain !== undefined) gain.gain.setTargetAtTime(q.gain, t, 0.05)
          if (q.freq) {
            for (const [node, r] of oscs) node.frequency.setTargetAtTime(q.freq * r, t, 0.04)
            if (tones.length)
              filter.frequency.setTargetAtTime(Math.min(16000, base * (q.tone ?? 1) + q.freq * ratio * 0.5), t, 0.06)
          }
          if (q.tone && !tones.length) filter.frequency.setTargetAtTime(Math.min(16000, base * q.tone), t, 0.08)
          if (q.pan !== undefined) pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, q.pan)), t, 0.05)
        },
        stop: () => {
          oscs.forEach(([node]) => node.stop())
          s.stop()
          pan.disconnect()
        },
      }
      this.voices.set(id, v)
    }
    v.set(p)
  }
  hush() {
    for (const v of this.voices.values()) v.set({ gain: 0 })
  }
  // Generative score. Call once per scene. Change `intensity` during play.
  music(mood: Mood | null, level = 1) {
    this.wanted = mood ? [mood, level] : undefined
    const c = this.ctx
    if (!c) return
    if (this.song) {
      const old = this.song
      window.clearInterval(old.timer)
      old.gain.gain.cancelScheduledValues(c.currentTime)
      old.gain.gain.setTargetAtTime(0, c.currentTime, 0.4)
      window.setTimeout(() => old.gain.disconnect(), 2500)
      this.song = undefined
    }
    if (!mood) return
    const gain = c.createGain()
    gain.gain.value = 0
    gain.gain.setTargetAtTime(level, c.currentTime + 0.1, 1.2)
    gain.connect(this.buses.music)
    if (mood === 'cavern') gain.connect((this.cavern ??= this.echo()))
    const song = { mood, step: 0, next: c.currentTime + 0.15, seed: 7, gain, timer: 0 }
    song.timer = window.setInterval(() => {
      if (c.state !== 'running') {
        song.next = Math.max(song.next, c.currentTime + 0.1)
        return
      }
      if (song.next < c.currentTime - 0.5) song.next = c.currentTime + 0.05
      while (song.next < c.currentTime + 0.24) this.compose(song)
    }, 70)
    this.song = song
  }
  // Bowed stone and long rests. Intensity brings the cluster closer and adds a slow pulse.
  private underground(song: NonNullable<Sound['song']>) {
    const i = song.step++,
      t = Math.max(song.next, this.ctx!.currentTime),
      heat = this.intensity
    const rand = () => (song.seed = (Math.imul(song.seed, 1664525) + 1013904223) >>> 0) / 4294967296
    song.next = t + 3.4 + rand() * (4.5 - heat * 2.6)
    if (!this.level) return
    const root = hz([26, 26, 27, 24, 26, 25][Math.floor(i / 3) % 6]),
      play = (l: Layer, d = 0) => this.layer(l, 1, song.gain, t + d)
    play(o('triangle', root, 9, 0.16, { a: 2.8, curve: 1.1 }))
    play(o('sine', root * 2.013, 8, 0.1, { a: 3.4, curve: 1 }))
    play(n(170, 8, 0.05, { a: 3, to: 90, q: 5, curve: 1 }))
    const scale = [62, 63, 69, 70, 74, 75, 81, 68]
    if (rand() < 0.62) {
      const f = hz(scale[Math.floor(rand() * scale.length)] - (rand() < 0.4 ? 12 : 0))
      play(o('sine', f, 5.5, 0.05, { a: 1.9, to: f * (rand() < 0.5 ? 0.971 : 1.012), curve: 1.2, fm: [1.003, 3] }), rand() * 1.6)
      if (rand() < 0.3 + heat * 0.5) play(o('sine', f * 1.0595, 4.6, 0.028 + heat * 0.02, { a: 2.2, curve: 1.2 }), 0.9)
    }
    // A glass bell far away
    if (rand() < 0.28) {
      const f = hz(scale[Math.floor(rand() * 8)] + 12)
      play(o('sine', f, 3.4, 0.035, { curve: 3.4, fm: [2.76, f * 0.5] }), 1 + rand() * 2)
    }
    if (heat > 0.45)
      for (let k = 0; k < 3; k++) {
        play(o('sine', 58, 0.5, 0.2 * heat, { to: 32, curve: 2 }), k * 1.15)
        play(o('sine', 52, 0.4, 0.13 * heat, { to: 30, curve: 2 }), k * 1.15 + 0.24)
      }
    if (heat > 0.75) play(o('sawtooth', hz(49), 4, 0.022, { a: 1.7, to: hz(50), curve: 1 }), 0.4)
  }
  private compose(song: NonNullable<Sound['song']>) {
    if (song.mood === 'wastes') {
      // A low pedal under a drifting minor second. Schedule one slow swell at a
      // time so passing through an airlock never leaves a melody playing inside.
      const i = song.step++ % 8,
        t = Math.max(song.next, this.ctx!.currentTime),
        root = hz(i === 4 || i === 5 ? 37 : 38),
        upper = hz([57, 58, 57, 53, 52, 53, 50, 49][i])
      song.next = t + [5.6, 6.4, 5.8, 8.2][i % 4]
      if (!this.level) return
      this.layer(o('triangle', root, 8.4, 0.065, { a: 2.3, curve: 1.1 }), 1, song.gain, t)
      this.layer(o('sine', root * 2.006, 7, 0.043, { a: 3.1, curve: 1 }), 1, song.gain, t)
      if (i % 4 !== 3) {
        this.layer(o('sine', upper, 5.8, 0.029, { a: 2.6, to: upper * 0.987, curve: 1 }), 1, song.gain, t)
        this.layer(o('sine', upper + 0.8, 5, 0.018, { a: 2, curve: 1.2 }), 1, song.gain, t + 1.3)
      }
      return
    }
    if (song.mood === 'cavern') return this.underground(song)
    const m = moods[song.mood],
      step = song.step++,
      sixteenth = 60 / m.bpm / 4,
      beat = step % 16,
      bar = Math.floor(step / 16),
      heat = this.intensity
    const t = song.next + (step % 2 ? m.swing * sixteenth : 0)
    song.next += sixteenth
    const chord = m.chords[bar % m.chords.length],
      phrase = Math.floor(bar / 4)
    const rand = () => (song.seed = (Math.imul(song.seed, 1664525) + 1013904223) >>> 0) / 4294967296
    if (step % 64 === 0) song.seed = 7 + (phrase % 3) * 991 // melodic phrases return
    const tone = (w: OscillatorType, note: number, length: number, g: number, o: Partial<Layer> = {}) =>
      this.layer({ w, f: hz(note), t: length, g, ...o }, 1, song.gain, t)
    if (beat === 0)
      chord.forEach((k) => {
        tone(m.pad, m.root + k, sixteenth * 17, m.pad === 'sawtooth' ? 0.026 : 0.05, { a: 0.18, curve: 0.8 })
        tone('sine', m.root + k + 12, sixteenth * 16, 0.02, { a: 0.4, curve: 1 })
      })
    const pulse = m.drums === 'four' || m.drums === 'break'
    if (heat > 0.15 && (pulse ? beat % 2 === 0 : beat === 0 || beat === 7 || beat === 10))
      tone(pulse ? 'sawtooth' : 'triangle', m.root - 12 + chord[0] + (beat % 8 === 6 ? 12 : 0), sixteenth * (pulse ? 1.6 : 4), pulse ? 0.075 : 0.17, { curve: 1.6 })
    // Sparse melody that follows the current chord on strong beats.
    if (rand() < (beat % 4 === 0 ? 0.62 : beat % 2 === 0 ? 0.3 : 0.08) * (0.55 + heat * 0.6)) {
      const strong = beat % 8 === 0,
        k = strong ? chord[Math.floor(rand() * chord.length)] : m.scale[Math.floor(rand() * m.scale.length)]
      tone(pulse ? 'square' : 'sine', m.root + 12 + k, sixteenth * (strong ? 5 : 2.6), pulse ? 0.026 : 0.06, {
        curve: 2,
        fm: pulse ? undefined : [2, 70],
      })
    }
    if (m.drums === 'none' || heat < 0.3) return
    const hit = (l: Layer) => this.layer(l, 1, song.gain, t)
    const kick = () => hit(o('sine', 128, 0.2, pulse ? 0.42 : 0.26, { to: 41, curve: 2 }))
    const snare = (g = 0.16) => {
      hit(n(2100, 0.13, g, { q: 0.6 }))
      hit(o('triangle', 210, 0.08, g * 0.6, { to: 150 }))
    }
    const hat = (g: number) => hit(n(8200, 0.035, g, { type: 'highpass' }))
    if (m.drums === 'four') {
      if (beat % 4 === 0) kick()
      if (beat % 8 === 4) snare()
      if (beat % 4 === 2) hat(0.09)
      else if (heat > 0.6) hat(0.035)
    } else if (m.drums === 'break') {
      if ([0, 3, 10].includes(beat)) kick()
      if (beat === 4 || beat === 12) snare(0.2)
      if (beat % 2 === 0) hat(0.06)
      if (heat > 0.75 && beat > 13) snare(0.07)
    } else if (m.drums === 'lofi' || m.drums === 'soft') {
      if (beat === 0 || beat === 10) kick()
      if (beat === 4 || beat === 12) snare(m.drums === 'lofi' ? 0.075 : 0.045)
      if (beat % 2 === 0) hat(0.028)
    } else if (m.drums === 'shaker') {
      if (beat % 8 === 0) kick()
      hat(beat % 4 === 2 ? 0.04 : 0.016)
    } else {
      if (beat % 8 === 0) kick()
      if (beat % 4 === 2) hit(n(3300, 0.02, 0.09, { q: 8 }))
      if (heat > 0.6 && beat % 8 === 4) snare(0.05)
    }
  }
  close() {
    if (this.song) window.clearInterval(this.song.timer)
    this.song = undefined
    this.voices.forEach((v) => v.stop())
    this.voices.clear()
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close()
    this.cavern = undefined
    this.ctx = undefined
  }
}
const curves = new Map<number, Float32Array<ArrayBuffer>>()
function drive(k: number) {
  let c = curves.get(k)
  if (!c) {
    c = new Float32Array(513)
    for (let i = 0; i < 513; i++) c[i] = Math.tanh((i / 256 - 1) * k) / Math.tanh(k)
    curves.set(k, c)
  }
  return c
}
