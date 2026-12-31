// Hands-on procedures. The surgeon's hand samples drive this step function on the server and, for instant
// feedback, on the client. Everything the function needs lives in `Op`, so both sides reach the same state.
//
// The work field is a plane: x runs right, y runs away from the player. Roughly -1.2..1.2 by -0.75..0.75.
import { rng } from '../common/net'

export type Kind =
  | 'exam'
  | 'rx'
  | 'shot'
  | 'drip'
  | 'xray'
  | 'cast'
  | 'splinter'
  | 'stitch'
  | 'toy'
  | 'appendix'
  | 'eye'
  | 'therapy'
  | 'heart'
  | 'cpr'
  | 'fix'
  | 'power'
export type Pt = [number, number]
export type StepKind =
  | 'exam'
  | 'bottle'
  | 'pour'
  | 'swab'
  | 'trace'
  | 'dots'
  | 'hold'
  | 'extract'
  | 'suture'
  | 'vein'
  | 'angle'
  | 'push'
  | 'plunge'
  | 'aim'
  | 'expose'
  | 'film'
  | 'align'
  | 'cpr'
  | 'breath'
  | 'shock'
  | 'timing'
export type Tool =
  | 'none'
  | 'swab'
  | 'scalpel'
  | 'clamp'
  | 'tweezers'
  | 'needle'
  | 'syringe'
  | 'glue'
  | 'pad'
  | 'bandage'
  | 'hand'
  | 'paddles'
  | 'bag'
  | 'bottle'
  | 'wrench'
  | 'scope'
  | 'thermo'
  | 'hammer'
  | 'light'
export type StepDef = {
  kind: StepKind
  tool: Tool
  text: string // instruction
  tip: string // how the mouse does it
  pts: Pt[]
  r: number // tolerance
  n: number // count or seconds
  open?: boolean // the opening shows the inside
  tag?: string // what the scene draws
}
export type Op = {
  kind: Kind
  seed: number
  level: number // 0 easy, 1 normal, 2 hard
  site: string // variation: which limb or machine
  at: number
  t: number
  st: number
  p: number // progress of the step, 0..1
  a: number[] // scratch of the step
  x: number
  y: number
  b: number // held buttons
  tool: string
  swap: number // seconds until the next tool is in hand
  ready: boolean // an assistant already holds the next tool
  slips: number
  cool: number
  why: string
  wet: number // fluid in the opening
  gas: number // anaesthesia
  stir: number // lack of anaesthesia, 0..1
  pull: number // retractor held by an assistant, 0..1
  calm: number // a helper keeps the patient still, 0..1
  air: number // breaths given by a helper
  power: number // charge prepared by a helper
  lamp: number // tolerance bonus
  fast: number // better machine
  dark: boolean
  blur: number
  pick: number
  dose: number
  hx: number // assistant's hand
  hy: number
  hb: number
  crew: number // helpers, counting nurses as a half
  done: number
}
export const bit = { down: 1, steady: 2, suck: 4, gas: 8, go: 16, back: 32 }
export type Sample = { x: number; y: number; b: number; k: number }
export const surgeries: Kind[] = ['splinter', 'stitch', 'toy', 'appendix', 'heart', 'eye']
export const major: Kind[] = ['toy', 'appendix', 'heart', 'eye']
export const titles: Record<Kind, string> = {
  exam: 'Care plan',
  rx: 'Pharmacy',
  shot: 'Injection',
  drip: 'IV drip',
  xray: 'X-ray',
  cast: 'Broken bone',
  splinter: 'Splinter',
  stitch: 'Stitches',
  toy: 'Swallowed toy',
  appendix: 'Appendix',
  therapy: 'Physical therapy',
  eye: 'Lens repair',
  heart: 'Heart repair',
  cpr: 'Resuscitation',
  fix: 'Repair',
  power: 'Generator',
}
export const par: Record<Kind, number> = {
  exam: 22,
  rx: 12,
  shot: 20,
  drip: 26,
  xray: 20,
  cast: 32,
  splinter: 26,
  stitch: 30,
  toy: 52,
  appendix: 62,
  therapy: 24,
  eye: 45,
  heart: 80,
  cpr: 44,
  fix: 10,
  power: 10,
}
// Where the examination tools work, in field units on the seated patient.
export const examSpots = {
  chest: [
    [-0.13, 0.2],
    [0.13, 0.2],
    [-0.1, 0.04],
    [0.1, 0.04],
  ] as Pt[],
  temp: [0, 0.615] as Pt,
  reflex: [
    [-0.17, -0.5],
    [0.17, -0.5],
  ] as Pt[],
  eyes: [
    [-0.06, 0.51],
    [0.06, 0.51],
  ] as Pt[],
  touch: {
    head: [0, 0.66],
    tummy: [0, -0.06],
    side: [0.16, -0.13],
    arm: [-0.33, 0.1],
    hand: [0.34, -0.17],
    leg: [0.2, -0.62],
    chest: [0, 0.2],
  } as Record<string, Pt>,
}
export const bottles: Pt[] = Array.from({ length: 10 }, (_, i) => [
  -0.92 + (i % 5) * 0.46,
  i < 5 ? 0.36 : -0.2,
])
const curve = (x0: number, x1: number, n: number, f: (u: number) => number): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, f(i / n)])
const def = (
  kind: StepKind,
  tool: Tool,
  text: string,
  tip: string,
  pts: Pt[],
  r: number,
  n = 0,
  o: Partial<StepDef> = {},
): StepDef => ({ kind, tool, text, tip, pts, r, n, ...o })
const plans = new Map<string, StepDef[]>()
export function plan(kind: Kind, seed: number, level: number, site = ''): StepDef[] {
  const key = [kind, seed, level, site].join()
  let list = plans.get(key)
  if (!list) {
    list = write(kind, seed, level, site)
    if (plans.size > 80) plans.delete(plans.keys().next().value!)
    plans.set(key, list)
  }
  return list
}
function write(kind: Kind, seed: number, level: number, site: string): StepDef[] {
  const r = rng(seed * 7919 + 13)
  for (let i = 0; i < 4; i++) r()
  const j = (a: number) => (r() * 2 - 1) * a
  const swab = (text: string, w = 0.42, h = 0.24, tag = 'skin') =>
    def(
      'swab',
      'swab',
      text,
      'Hold and rub until it shines',
      [
        [0, 0],
        [w, h],
      ],
      0.17,
      0,
      { tag },
    )
  const cover = () =>
    def('hold', 'pad', 'Cover it with a dressing', 'Hold it still', [[0, 0]], 0.2, 0.9, { tag: 'pad' })
  const wave = j(0.05),
    tilt = j(0.06)
  const line = (w: number) => curve(-w, w, 14, (u) => Math.sin(u * Math.PI) * wave + (u - 0.5) * tilt)
  const cut = (w: number) =>
    def(
      'trace',
      'scalpel',
      'Cut along the dotted line',
      'Hold and follow the line slowly',
      line(w),
      0.042,
      0.75,
      { tag: 'cut' },
    )
  const seams = (w: number, n: number, text = 'Stitch it closed', extra: Partial<StepDef> = {}) => {
    const pts: Pt[] = []
    for (let i = 0; i < n; i++) {
      const x = -w + (2 * w * (i + 0.5)) / n,
        y = Math.sin((x / w + 1) * 0.5 * Math.PI) * wave + (x / w) * 0.5 * tilt
      pts.push([x, y + 0.1], [x, y - 0.1])
    }
    return def('suture', 'needle', text, 'Press on a dot, drag across, let go on the other', pts, 0.055, n, {
      tag: 'seam',
      ...extra,
    })
  }
  const bleed = (n: number, w = 0.3, h = 0.15) => {
    const pts: Pt[] = []
    for (let i = 0; i < n; i++)
      pts.push([-w + (2 * w * (i + 0.5)) / n + j(0.05), (i % 2 ? h : -h) * (0.6 + r() * 0.4)])
    return def('dots', 'clamp', 'Clamp the leaks', 'Click each one', pts, 0.06, n, {
      open: true,
      tag: 'leaks',
    })
  }
  switch (kind) {
    case 'exam':
      return [
        def(
          'exam',
          'scope',
          'Choose a treatment',
          'Review the patient chart before ordering care.',
          [[Math.floor(r() * 4), 0]],
          0.1,
        ),
      ]
    case 'rx':
      return [
        def('bottle', 'hand', 'Take the right medicine', 'Click a bottle', bottles, 0.15, 0, {
          tag: 'shelf',
        }),
        def(
          'pour',
          'bottle',
          'Count the pills',
          'Click adds a pill, right click takes one back, E packs it',
          [[0, 0]],
          0.2,
          0,
          { tag: 'pills' },
        ),
      ]
    case 'shot': {
      const at: Pt = [j(0.16), j(0.08)]
      return [
        def('swab', 'swab', 'Clean the skin', 'Hold and rub until it shines', [at, [0.22, 0.15]], 0.15, 0, {
          tag: 'arm',
        }),
        def(
          'angle',
          'syringe',
          'Tilt the needle',
          'Move up or down, click when the needle is green',
          [at, [62, 80]],
          0.1,
          0,
          { tag: 'arm' },
        ),
        def(
          'push',
          'syringe',
          'Ease the needle in',
          'Hold and push up gently. Stop in the green',
          [at, [0.56, 0.74]],
          0.1,
          0.45,
          { tag: 'arm' },
        ),
        def(
          'plunge',
          'syringe',
          'Press the plunger',
          'Hold and release to keep the pressure green',
          [at, [0.36, 0.72]],
          0.1,
          0,
          { tag: 'arm' },
        ),
        def('hold', 'pad', 'Hold the cotton pad', 'Hold it still', [at], 0.14, 0.8, { tag: 'pad' }),
      ]
    }
    case 'drip': {
      const at: Pt = [j(0.4), j(0.09)]
      return [
        def(
          'swab',
          'swab',
          'Clean the skin',
          'Hold and rub until it shines',
          [
            [0, 0],
            [0.5, 0.18],
          ],
          0.16,
          0,
          { tag: 'arm' },
        ),
        def(
          'vein',
          'hand',
          'Find a good vein',
          'Feel along the arm. Click where the pulse glows strongest',
          [at, [at[0] + (at[0] > 0 ? -0.42 : 0.42), -at[1]]],
          0.085,
          0,
          { tag: 'arm' },
        ),
        def(
          'angle',
          'syringe',
          'Tilt the needle',
          'Move up or down, click when the needle is green',
          [at, [18, 34]],
          0.1,
          0,
          { tag: 'arm' },
        ),
        def(
          'push',
          'syringe',
          'Slide into the vein',
          'Hold and push up gently. Stop in the green',
          [at, [0.42, 0.57]],
          0.1,
          0.6,
          { tag: 'arm' },
        ),
        def(
          'plunge',
          'syringe',
          'Flush the line',
          'Hold and release to keep the pressure green',
          [at, [0.36, 0.72]],
          0.1,
          0,
          { tag: 'arm' },
        ),
        def('hold', 'pad', 'Tape the line', 'Hold it still', [at], 0.14, 0.8, { tag: 'pad' }),
      ]
    }
    case 'xray': {
      const target: Pt = [j(0.35), j(0.16)],
        crack: Pt = site === 'toy' ? [j(0.3), j(0.24)] : [(r() > 0.5 ? 1 : -1) * (0.12 + r() * 0.5), j(0.02)]
      return [
        def(
          'aim',
          'hand',
          'Aim the x-ray at the sore spot',
          'Drag the light onto the ring',
          [target],
          0.06,
          0,
          { tag: 'plate' },
        ),
        def(
          'expose',
          'hand',
          'Take the picture while nobody moves',
          'Hold through a calm moment',
          [target],
          0,
          0.9,
          { tag: 'plate' },
        ),
        def(
          'film',
          'hand',
          site === 'toy' ? 'Find what does not belong' : 'Mark the fracture',
          'Click it on the film',
          [crack],
          0.1,
          0,
          { tag: 'film' },
        ),
      ]
    }
    case 'cast':
      return [
        def(
          'align',
          'hand',
          'Set the bone',
          'Grab the right half, pull it out, line it up, ease it back',
          [
            [-0.1, 0.16 + r() * 0.07],
            [0.5, 0],
          ],
          0.03,
          0.55,
          { tag: 'bone' },
        ),
        def('trace', 'bandage', 'Wrap the padding', 'Hold and zigzag along the limb', zigzag(7), 0.13, 2.1, {
          tag: 'wrap',
        }),
        def('trace', 'bandage', 'Wrap the plaster', 'Hold and zigzag back', zigzag(7).reverse(), 0.13, 2.1, {
          tag: 'plaster',
        }),
        def(
          'swab',
          'hand',
          'Smooth the plaster',
          'Hold and rub it even',
          [
            [0, 0],
            [0.55, 0.16],
          ],
          0.2,
          0,
          { tag: 'smooth' },
        ),
      ]
    case 'splinter': {
      const list = [swab('Clean the finger', 0.4, 0.17, 'finger')]
      const n = level + 1
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 0.3 + j(0.04),
          lean = j(0.35)
        list.push(
          def(
            'extract',
            'tweezers',
            n > 1 ? `Pull splinter ${i + 1} of ${n}` : 'Pull the splinter out',
            'Grab the end, pull straight and slow',
            curve(0, 1, 8, (u) => u).map(([u]) => [x + lean * u * 0.5, 0.02 + u * 0.44]),
            0.05,
            i,
            { tag: 'splinter' },
          ),
        )
      }
      return [...list, cover()]
    }
    case 'stitch':
      return [swab('Clean the cut'), seams(0.42, 4 + level), cover()]
    case 'therapy':
      return [
        def('hold', 'hand', 'Support the joint', 'Hold the first marker still', [[-0.36, 0]], 0.105, 0.9),
        ...Array.from({ length: 2 + level }, (_, i) =>
          def(
            'trace',
            'hand',
            'Guide the stretch',
            'Hold and follow the arc without rushing',
            curve(-0.36, 0.36, 16, (u) => Math.sin(u * Math.PI) * (i % 2 ? -0.13 : 0.13)).map(
              ([x, y]): Pt => [i % 2 ? -x : x, y],
            ),
            0.073,
            0.62,
          ),
        ),
        def('hold', 'hand', 'Relax the joint', 'Hold in the middle', [[0, 0]], 0.11, 1.2),
      ]
    case 'eye':
      return [
        swab('Clean the lens shield', 0.31, 0.19),
        def(
          'dots',
          'light',
          'Calibrate the light',
          'Click each reflection',
          [
            [-0.24, 0],
            [0, 0.17],
            [0.24, 0],
            [0, -0.17],
          ],
          0.072,
          4,
        ),
        def(
          'trace',
          'light',
          'Clear the cloudy arc',
          'Hold the light on the dotted curve',
          curve(-0.26, 0.26, 16, (u) => Math.sin(u * Math.PI) * 0.11),
          0.049,
          0.55,
          { open: true, tag: 'lens' },
        ),
        def('hold', 'pad', 'Seat the clear lens', 'Hold it steady until it locks', [[0, 0]], 0.1, 1.3, {
          tag: 'pad',
        }),
      ]
    case 'toy': {
      const bend = j(0.14)
      return [
        swab('Disinfect the skin'),
        cut(0.42),
        bleed(2 + Math.min(1, level)),
        def(
          'extract',
          'tweezers',
          'Lift the toy out',
          'Grab it and follow the gap. Do not touch the sides',
          curve(0, 1, 14, (u) => u).map(([u]) => [
            -0.2 + u * 0.3 + Math.sin(u * Math.PI) * bend * 1.6,
            -0.12 + u * 0.74,
          ]),
          0.085,
          0,
          { open: true, tag: 'toy' },
        ),
        seams(0.42, 4, 'Stitch the opening closed'),
        cover(),
      ]
    }
    case 'appendix':
      return [
        swab('Disinfect the skin'),
        cut(0.42),
        bleed(3),
        def(
          'trace',
          'scalpel',
          'Free the appendix',
          'Hold and follow the arc around its base',
          curve(0, 1, 14, (u) => u).map(([u]) => [
            0.02 + Math.cos(Math.PI * (1.1 - u * 1.2)) * 0.13,
            -0.05 + Math.sin(Math.PI * (1.1 - u * 1.2)) * 0.11,
          ]),
          0.036,
          0.6,
          { open: true, tag: 'base' },
        ),
        def(
          'extract',
          'tweezers',
          'Lift the appendix out',
          'Grab it and follow the gap. Do not touch the sides',
          curve(0, 1, 14, (u) => u).map(([u]) => [
            0.02 + Math.sin(u * Math.PI * 1.5) * 0.13,
            -0.02 + u * 0.64,
          ]),
          0.075,
          0,
          { open: true, tag: 'appendix' },
        ),
        seams(0.42, 4 + Math.min(1, level), 'Stitch the opening closed'),
        cover(),
      ]
    case 'heart':
      return [
        swab('Disinfect the chest'),
        cut(0.46),
        bleed(3, 0.36, 0.2),
        def(
          'trace',
          'glue',
          'Glue the crack in the heart',
          'It moves with every beat. Hold and stay on the crack',
          [
            [-0.04, 0.2],
            [0.045, 0.13],
            [-0.03, 0.06],
            [0.05, -0.02],
            [-0.02, -0.09],
            [0.02, -0.17],
          ],
          0.045,
          0.5,
          { open: true, tag: 'crack' },
        ),
        def(
          'suture',
          'needle',
          'Stitch the heart between beats',
          'Press on a dot, drag across, let go on the other',
          [
            [-0.1, 0.13],
            [0.12, 0.11],
            [-0.1, 0.02],
            [0.12, 0],
            [-0.08, -0.09],
            [0.1, -0.11],
          ],
          0.05,
          3,
          { open: true, tag: 'mend' },
        ),
        def(
          'timing',
          'paddles',
          'Wake the heart up',
          'Click when the marker crosses the green',
          [[0.1 + r() * 0.2, 0]],
          0.13,
          2,
          { open: true, tag: 'heart' },
        ),
        seams(0.46, 4, 'Stitch the chest closed'),
        cover(),
      ]
    case 'cpr': {
      const n = 12 + level * 3
      const jab: Pt = [0.3, -0.16]
      return [
        def('cpr', 'hand', 'Push on the chest', 'Click to the beat, two per second', [[0, 0]], 0.3, n, {
          tag: 'chest',
        }),
        def(
          'breath',
          'bag',
          'Give two breaths',
          'Hold to squeeze the bag, let go in the green',
          [
            [0, 0],
            [0.62, 0.86],
          ],
          0,
          2,
          { tag: 'chest' },
        ),
        def(
          'shock',
          'paddles',
          'Shock the wild rhythm',
          'Hold to charge. Click only while the line is wild',
          [[0, 0]],
          0,
          0,
          { tag: 'chest' },
        ),
        ...(level
          ? [
              def('dots', 'syringe', 'Give adrenaline', 'Click the mark on the arm', [jab], 0.07, 1, {
                tag: 'jab',
              }),
            ]
          : []),
        def('cpr', 'hand', 'Keep the blood moving', 'Click to the beat, two per second', [[0, 0]], 0.3, 8, {
          tag: 'chest',
        }),
        def('hold', 'hand', 'Feel for a pulse', 'Hold still on the neck', [[0.62, 0.05]], 0.13, 1.2, {
          tag: 'neck',
        }),
      ]
    }
    case 'fix':
      return [
        def(
          'timing',
          'wrench',
          'Tighten the loose parts',
          'Click when the marker crosses the green',
          [[0.25 + r() * 0.5, 0]],
          0.12,
          3,
          { tag: 'machine' },
        ),
      ]
    case 'power':
      return [
        def(
          'timing',
          'hand',
          'Restart the generator',
          'Click when the marker crosses the green',
          [[0.25 + r() * 0.5, 0]],
          0.13,
          3,
          { tag: 'machine' },
        ),
      ]
  }
}
function zigzag(n: number): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => [-0.55 + (1.1 * i) / n, i % 2 ? 0.2 : -0.2])
}

export function start(kind: Kind, seed: number, level: number, site = ''): Op {
  return {
    kind,
    seed,
    level,
    site,
    at: 0,
    t: 0,
    st: 0,
    p: 0,
    a: [],
    x: 0,
    y: -0.5,
    b: 0,
    tool: '',
    swap: 0.35,
    ready: false,
    slips: 0,
    cool: 0,
    why: '',
    wet: 0,
    gas: 1,
    stir: 0,
    pull: 0,
    calm: 0,
    air: 0,
    power: 0,
    lamp: 0,
    fast: 0,
    dark: false,
    blur: 0,
    pick: -1,
    dose: 0,
    hx: 0.6,
    hy: 0.4,
    hb: 0,
    crew: 0,
    done: 0,
  }
}
export const clone = (o: Op): Op => ({ ...o, a: [...o.a] })
export const stepOf = (o: Op) => plan(o.kind, o.seed, o.level, o.site)[o.at] as StepDef | undefined
// Heartbeat, breathing and fidgeting move the field under the hand.
export function drift(o: Op, at = o.t): Pt {
  const s = stepOf(o)
  if (!s) return [0, 0]
  const still = (1 - o.calm * 0.55) * (o.level === 0 ? 0.6 : o.level === 2 ? 1.25 : 1)
  let x = 0,
    y = 0
  if (o.kind === 'heart' && s.open) {
    // A quick squeeze and a longer rest at 66 beats per minute.
    const u = (at * 1.1) % 1,
      push = Math.exp(-(((u - 0.12) / 0.07) ** 2)) + 0.45 * Math.exp(-(((u - 0.32) / 0.08) ** 2))
    x = push * 0.028 * still
    y = push * 0.05 * still
  } else if (major.includes(o.kind)) {
    x = Math.sin(at * 1.5) * 0.004
    y = Math.sin(at * 1.7 + 1) * 0.012 * still
  } else if (['shot', 'drip', 'stitch', 'splinter', 'cast'].includes(o.kind)) {
    x = (Math.sin(at * 0.9) + 0.5 * Math.sin(at * 2.3 + 2)) * 0.012 * still
    y = (Math.sin(at * 1.3 + 1) + 0.4 * Math.sin(at * 2.9)) * 0.01 * still
  } else if (o.kind === 'exam') {
    y = Math.sin(at * 1.6) * 0.006
  }
  if (o.stir > 0) {
    x += Math.sin(at * 9) * 0.05 * o.stir
    y += Math.sin(at * 7.3 + 1) * 0.04 * o.stir
  }
  return [x, y]
}
export const beating = (at: number) => {
  const u = (at * 1.1) % 1
  return Math.exp(-(((u - 0.12) / 0.07) ** 2)) + 0.45 * Math.exp(-(((u - 0.32) / 0.08) ** 2))
}
export const reach = (o: Op, s: StepDef) =>
  s.r *
  (o.level === 0 ? 1.45 : o.level === 2 ? 0.86 : 1.12) *
  (1 + o.pull * 0.28 + o.lamp * 0.18) *
  (o.dark ? 0.75 : 1) *
  (s.open && o.wet > 0.55 ? 0.8 : 1)
// 0 calm, 1 full wobble
export const fidget = (o: Op, at = o.t) =>
  Math.min(1, Math.abs(Math.sin(at * 1.15 + o.seed) * 0.75 + Math.sin(at * 2.7 + 1) * 0.4)) *
  (1 - o.calm * 0.6)
// 0 flat, 1 wild, 2 weak
export const rhythm = (o: Op, at = o.t) => [0, 1, 2, 1][Math.floor(at / 2.1 + (o.seed % 4)) % 4]
export const pendulum = (o: Op, at = o.st) => {
  const u = (at * (0.42 + (o.a[0] ?? 0) * 0.09 + o.level * 0.06)) % 2
  return u < 1 ? u : 2 - u
}
export const zoneOf = (o: Op, s: StepDef) => {
  const c = (s.pts[0][0] + (o.a[0] ?? 0) * 0.37) % 0.8
  return 0.1 + c
}
export const lengthOf = (pts: Pt[]) => {
  let l = 0
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return l
}
export function along(pts: Pt[], d: number): Pt {
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    if (d <= l || i === pts.length - 1) {
      const f = Math.max(0, Math.min(1, l ? d / l : 0))
      return [
        pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f,
        pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f,
      ]
    }
    d -= l
  }
  return pts[0]
}
// Closest place on the path within a short window ahead of `from`.
function follow(pts: Pt[], from: number, x: number, y: number, ahead: number): [number, number] {
  let best = from,
    far = Infinity
  const l = lengthOf(pts)
  for (let d = Math.max(0, from - 0.05); d <= Math.min(l, from + ahead); d += 0.01) {
    const p = along(pts, d),
      q = Math.hypot(p[0] - x, p[1] - y)
    if (q < far) {
      far = q
      best = d
    }
  }
  return [best, far]
}
function slip(o: Op, why: string) {
  if (o.cool > 0) return
  o.slips++
  o.cool = 0.75
  o.why = why
}
function next(o: Op) {
  const list = plan(o.kind, o.seed, o.level, o.site)
  o.at++
  o.st = 0
  o.p = 0
  o.a = []
  if (o.at >= list.length) {
    o.done = 1
    return
  }
  const tool = list[o.at].tool
  if (tool !== o.tool) o.swap = o.ready ? 0.12 : o.crew >= 0.5 ? 0.45 : 0.95
  o.ready = false
}
const cols = 9,
  rows = 5
export const cells = cols * rows
export const cellAt = (s: StepDef, i: number): Pt => [
  s.pts[0][0] + (((i % cols) + 0.5) / cols - 0.5) * 2 * s.pts[1][0],
  s.pts[0][1] + ((Math.floor(i / cols) + 0.5) / rows - 0.5) * 2 * s.pts[1][1],
]
// One sixtieth of a second with the hand at `i`.
export function advance(o: Op, i: Sample, dt: number) {
  if (o.done) return
  const s = stepOf(o)!
  o.t += dt
  o.st += dt
  o.cool = Math.max(0, o.cool - dt)
  const was = o.b,
    ox = o.x,
    oy = o.y
  o.x = i.x
  o.y = i.y
  o.b = i.b
  if (major.includes(o.kind)) {
    // Sleep wears off and fluid gathers while the patient is open.
    const opened = o.at >= 2 && !['pad'].includes(s.tag ?? '')
    const leaks = s.tag === 'leaks' ? 1 - o.a.filter(Boolean).length / s.pts.length : o.at > 2 ? 0.45 : 0
    if (opened) o.wet = Math.min(1, o.wet + dt * 0.032 * (0.5 + leaks) * (1 + o.level * 0.3))
    if (i.b & bit.suck) o.wet = Math.max(0, o.wet - dt * 0.7)
    o.gas = Math.max(0, o.gas - dt * (0.016 + o.level * 0.004))
    if (i.b & bit.gas && !(was & bit.gas)) o.gas = Math.min(1, o.gas + 0.3)
    o.stir = Math.max(0, Math.min(1, (0.22 - o.gas) * 5))
  }
  if (o.swap > 0) {
    o.swap = Math.max(0, o.swap - dt)
    if (!o.swap) o.tool = s.tool
    return
  }
  if (i.b & bit.suck && s.open) return // one hand holds the suction tube
  const [mx, my] = drift(o),
    x = i.x - mx,
    y = i.y - my,
    down = !!(i.b & bit.down),
    press = down && !(was & bit.down),
    up = !down && !!(was & bit.down),
    go = !!(i.b & bit.go) && !(was & bit.go),
    r = reach(o, s),
    near = (p: Pt, k = r) => Math.hypot(p[0] - x, p[1] - y) < k,
    speed = Math.hypot(i.x - ox, i.y - oy) / dt,
    a = o.a
  switch (s.kind) {
    case 'swab': {
      if (!a.length) for (let k = 0; k < cells; k++) a.push(0)
      if (down && speed > 0.05) for (let k = 0; k < cells; k++) if (!a[k] && near(cellAt(s, k), s.r)) a[k] = 1
      o.p = Math.min(1, a.reduce((n, v) => n + v, 0) / cells / 0.94)
      break
    }
    case 'trace': {
      if (!a.length) a.push(0, 0)
      const l = lengthOf(s.pts),
        [d, far] = follow(s.pts, a[0], x, y, 0.1)
      if (!down) a[1] = 0
      else if (far < r) {
        a[1] = 1
        if (d > a[0]) a[0] = Math.min(d, a[0] + s.n * 1.7 * dt)
        if (speed > s.n * 2.6) slip(o, 'Too fast')
      } else if (a[1] && far > r * 1.15) {
        slip(o, 'Off the line')
        a[1] = 0
      }
      o.p = a[0] / (l - 0.015)
      break
    }
    case 'dots': {
      if (!a.length) for (const _ of s.pts) a.push(0)
      if (press) {
        const k = s.pts.findIndex((p, n) => !a[n] && near(p))
        if (k >= 0) a[k] = 1
        else if (Math.hypot(x, y) < 0.7) slip(o, 'Missed')
      }
      o.p = a.reduce((n, v) => n + v, 0) / s.pts.length
      break
    }
    case 'hold': {
      if (!a.length) a.push(0)
      a[0] = down && near(s.pts[0]) && speed < 1 ? a[0] + dt : Math.max(0, a[0] - dt * 0.6)
      o.p = a[0] / s.n
      break
    }
    case 'extract': {
      // a: grabbed, distance along the path, object x, object y
      if (!a.length) a.push(0, 0, s.pts[0][0], s.pts[0][1])
      const l = lengthOf(s.pts)
      if (press && !a[0]) {
        if (Math.hypot(a[2] - x, a[3] - y) < Math.max(0.075, r)) a[0] = 1
        else if (Math.hypot(a[2] - x, a[3] - y) < 0.3) slip(o, 'Missed the grip')
      }
      if (!down && a[0]) a[0] = 0
      if (a[0]) {
        const [d, far] = follow(s.pts, a[1], x, y, 0.07)
        a[1] = Math.max(a[1], Math.min(d, a[1] + 0.75 * dt))
        a[2] = x
        a[3] = y
        if (far > r) slip(o, 'Touched the side')
        if (far > r * 1.9) a[0] = 0
        if (speed > 1.9) slip(o, 'Too fast')
      }
      if (!a[0]) {
        // It settles back on the path where it was let go.
        const p = along(s.pts, a[1])
        a[2] += (p[0] - a[2]) * Math.min(1, dt * 8)
        a[3] += (p[1] - a[3]) * Math.min(1, dt * 8)
      }
      o.p = a[1] / (l - 0.03)
      break
    }
    case 'suture': {
      // a: finished stitches, thread in hand
      if (!a.length) a.push(0, 0)
      const inn = s.pts[a[0] * 2],
        out = s.pts[a[0] * 2 + 1]
      if (!a[1]) {
        if (press) {
          if (near(inn)) a[1] = 1
          else if (near(inn, 0.3)) slip(o, 'Pricked the wrong spot')
        }
      } else if (up) {
        a[1] = 0
        if (near(out)) a[0]++
        else slip(o, 'Crooked stitch')
      } else if (down) {
        const dx = out[0] - inn[0],
          dy = out[1] - inn[1],
          l = Math.hypot(dx, dy),
          off = Math.abs((x - inn[0]) * dy - (y - inn[1]) * dx) / l
        if (off > r * 1.7) {
          slip(o, 'Pulled sideways')
          a[1] = 0
        }
      }
      o.p = (a[0] + a[1] * 0.4) / s.n
      break
    }
    case 'vein': {
      if (!a.length) a.push(0)
      const d = Math.hypot(s.pts[0][0] - x, s.pts[0][1] - y)
      a[0] = Math.max(0, Math.min(1, a[0] + (d < 0.16 ? dt * 1.4 : -dt * 0.5)))
      if (press) {
        if (near(s.pts[0])) o.p = 1
        else slip(o, 'No vein there')
      }
      break
    }
    case 'angle': {
      if (!a.length) a.push(45)
      a[0] = Math.max(2, Math.min(88, 45 + (i.y - s.pts[0][1]) * 95))
      const room = o.level === 0 ? 6 : o.level === 2 ? -2 : 1
      if (press) {
        if (a[0] > s.pts[1][0] - room && a[0] < s.pts[1][1] + room) o.p = 1
        else slip(o, a[0] < s.pts[1][0] ? 'Too flat' : 'Too steep')
      }
      break
    }
    case 'push': {
      // a: depth, seconds in the zone
      if (!a.length) a.push(0, 0)
      const [lo, hi] = s.pts[1],
        dy = i.y - oy,
        room = o.level === 0 ? 0.05 : 0
      if (down) a[0] = Math.max(0, Math.min(1, a[0] + dy * (dy > 0 ? 1.25 : 0.9)))
      if (down && dy / dt > 1.5) slip(o, 'Too fast')
      const inside = a[0] > lo - room && a[0] < hi + room
      a[1] = inside ? a[1] + dt : 0
      if (a[0] > hi + room + 0.09) {
        slip(o, 'Too deep')
        a[0] = lo - 0.1
      }
      o.p = a[1] / s.n
      break
    }
    case 'plunge': {
      // a: volume given, pressure
      if (!a.length) a.push(0, 0)
      a[1] = Math.max(0, Math.min(1, a[1] + (down ? 1.15 : -1.5) * dt))
      if (a[1] > s.pts[1][1] + (o.level === 0 ? 0.16 : 0.1)) {
        slip(o, 'Too much pressure')
        a[1] = 0.2
      }
      if (a[1] > s.pts[1][0]) a[0] += a[1] * dt * 0.62
      o.p = a[0]
      break
    }
    case 'aim': {
      if (!a.length) a.push(-0.7, 0.42, 0)
      if (press) a[2] = 1
      if (down && a[2]) {
        a[0] += (i.x - a[0]) * Math.min(1, dt * 9)
        a[1] += (i.y - a[1]) * Math.min(1, dt * 9)
      }
      const d = Math.hypot(a[0] - s.pts[0][0], a[1] - s.pts[0][1])
      if (up && d < r) o.p = 1
      break
    }
    case 'expose': {
      // a: seconds held, motion gathered
      if (!a.length) a.push(0, 0)
      const need = s.n * (o.fast ? 0.55 : 1)
      if (down) {
        a[0] += dt
        a[1] += fidget(o) * dt
      } else a[0] = a[1] = 0
      o.p = a[0] / need
      if (o.p >= 1) {
        const blur = a[1] / a[0]
        if (blur > (o.level === 0 ? 0.62 : o.level === 2 ? 0.42 : 0.5)) {
          slip(o, 'Blurry, take it again')
          a[0] = a[1] = o.p = 0
          o.b = 0
        } else o.blur = blur * (o.fast ? 0.5 : 1)
      }
      break
    }
    case 'film':
      if (press && o.st > 0.5) {
        if (Math.hypot(i.x - s.pts[0][0], i.y - s.pts[0][1]) < s.r + 0.02) o.p = 1
        else if (Math.abs(i.x) < 1 && Math.abs(i.y) < 0.6) slip(o, 'That part is healthy')
      }
      break
    case 'align': {
      // a: gap along the bone, sideways offset, seconds in place, grabbed, grab x, grab y
      if (!a.length) a.push(s.pts[0][0], s.pts[0][1], 0, 0, 0, 0)
      if (press && Math.abs(x - 0.45) < 0.45 && Math.abs(y - a[1]) < 0.28) {
        a[3] = 1
        a[4] = i.x - a[0] / 0.8
        a[5] = i.y - a[1] / 0.8
      }
      if (!down) a[3] = 0
      if (a[3]) {
        const tx = Math.max(-0.12, Math.min(0.34, (i.x - a[4]) * 0.8)),
          ty = Math.max(-0.3, Math.min(0.3, (i.y - a[5]) * 0.8)),
          k = Math.min(1, dt * 7)
        const dy = (ty - a[1]) * k
        // Overlapping ends grind until the limb is pulled long enough.
        if (a[0] < 0.05 && Math.abs(a[1]) > r * 1.5) {
          a[1] += dy * 0.15
          a[0] += (Math.max(tx, -0.1) - a[0]) * k
          if (Math.abs(dy) > 0.012) slip(o, 'Bones are grinding, pull first')
        } else {
          a[1] += dy
          a[0] += (Math.max(Math.abs(a[1]) > r * 1.5 ? 0.051 : 0, tx) - a[0]) * k
        }
      }
      const fits = Math.abs(a[0]) < r * 1.2 && Math.abs(a[1]) < r
      a[2] = fits ? a[2] + dt : 0
      o.p = a[2] / s.n
      break
    }
    case 'cpr': {
      // a: good pushes, time of the last one, streak, beats per minute
      if (!a.length) a.push(0, -9, 0, 0)
      if (press) {
        const gap = o.st - a[1],
          wide = o.level === 0 ? 0.07 : 0.02
        if (gap > 1.5) {
          a[0] += 0.5
          a[2] = 0
        } else {
          a[3] = 60 / gap
          if (gap > 0.48 - wide && gap < 0.62 + wide) {
            a[0]++
            a[2]++
          } else {
            a[2] = 0
            a[0] += 0.3
            if (gap < 0.36 || gap > 0.85) slip(o, gap < 0.5 ? 'Too fast' : 'Too slow')
          }
        }
        a[1] = o.st
      }
      o.p = a[0] / s.n
      break
    }
    case 'breath': {
      // a: squeeze, breaths, letting go
      if (!a.length) a.push(0, 0, 0)
      if (o.air >= 1) {
        o.air--
        a[1]++
      }
      if (down && !a[2]) a[0] = Math.min(1, a[0] + dt * 0.85)
      if (up && !a[2]) {
        if (a[0] > s.pts[1][1]) slip(o, 'Too much air')
        else if (a[0] > s.pts[1][0]) a[1]++
        a[2] = 1
      }
      if (a[2] || !down) a[0] = Math.max(0, a[0] - dt * 1.9)
      if (!a[0]) a[2] = 0
      o.p = a[1] / s.n
      break
    }
    case 'shock': {
      // a: charge
      if (!a.length) a.push(Math.min(1, o.power))
      const full = a[0] >= 1
      if (down && !full) a[0] = Math.min(1, a[0] + dt * (o.fast ? 0.9 : 0.42))
      if (full && press) {
        if (rhythm(o) === 1) o.p = 1
        else {
          slip(o, 'Wrong rhythm')
          a[0] = 0.35
        }
      }
      break
    }
    case 'timing': {
      if (!a.length) a.push(0)
      if (press && o.st > 0.25) {
        if (Math.abs(pendulum(o) - zoneOf(o, s)) < s.r * (o.level === 0 ? 0.75 : 0.5)) {
          a[0]++
          o.st = 0
        } else slip(o, 'Missed the mark')
      }
      o.p = a[0] / s.n
      break
    }
    case 'bottle':
      if (press) {
        const k = s.pts.findIndex((p) => Math.abs(p[0] - i.x) < 0.17 && Math.abs(p[1] - i.y) < 0.2)
        if (k >= 0) {
          o.pick = k
          o.p = 1
        }
      }
      break
    case 'pour': {
      if (!a.length) a.push(0, 0)
      a[1] = Math.max(0, a[1] - dt)
      if (press && !a[1] && a[0] < 8) {
        a[0]++
        a[1] = 0.14
      }
      if (i.b & bit.steady && !(was & bit.steady) && a[0]) a[0]--
      o.dose = a[0]
      if (i.b & bit.back && !(was & bit.back)) {
        o.at = 0
        o.st = o.p = 0
        o.a = []
        o.swap = 0.25
        o.pick = -1
        return
      }
      if (go && a[0]) o.p = 1
      break
    }
    case 'exam': {
      // a[0..4]: how sure each tool is. a[5]: tool in hand. a[6..11]: per-spot progress. a[12]: last touched spot.
      // a[13]: quality of the current contact.
      if (!a.length) a.push(...Array(14).fill(0), -1)
      const k = i.k
      if (k !== a[5]) {
        a[5] = k
        a[13] = 0
        for (let n = 6; n < 13; n++) a[n] = 0
      }
      const touch = (p: Pt, w: number) => Math.hypot(p[0] - x, p[1] - y) < w * (o.level === 0 ? 1.3 : 1)
      a[13] = 0
      if (a[k] >= 1) break
      if (k === 0) {
        const best = examSpots.chest[s.pts[0][0]],
          d = Math.hypot(best[0] - x, best[1] - y)
        a[13] = Math.max(0, 1 - d / 0.24)
        if (down && a[13] > 0.45) a[0] = Math.min(1, a[0] + (dt * a[13]) / 1.25)
      } else if (k === 1) {
        a[13] = touch(examSpots.temp, 0.1) ? 1 : 0
        a[1] = down && a[13] ? Math.min(1, a[1] + dt / 1.5) : Math.max(0, a[1] - dt)
      } else if (k === 2) {
        if (press) {
          if (examSpots.reflex.some((p) => touch(p, 0.09))) {
            a[13] = 1
            a[2] = 1
          } else if (y < 0 && Math.abs(x) < 0.4) slip(o, 'Missed the knee')
        }
      } else if (k === 3) {
        examSpots.eyes.forEach((p, n) => {
          if (down && touch(p, 0.06)) {
            a[13] = 1
            a[6 + n] = Math.min(1, a[6 + n] + dt / 0.6)
          }
        })
        a[3] = Math.min(0.99, (a[6] + a[7]) / 2)
        if (a[6] >= 1 && a[7] >= 1) a[3] = 1
      } else if (press) {
        const zones = Object.values(examSpots.touch),
          n = zones.findIndex((p) => touch(p, 0.09))
        if (n >= 0 && n < 6) {
          a[6 + n] = 1
          a[12] = n + 1
        } else if (n === 6) a[12] = 7
        // The server ends this early on the sore spot.
        a[4] = Math.min(1, [6, 7, 8, 9, 10, 11].reduce((q, m) => q + a[m], 0) / 6)
      }
      break
    }
  }
  if (o.p >= 1 && s.kind !== 'exam') next(o)
}
// Helper in the same operation. Each one moves their own hand.
export function assist(o: Op, i: Sample, dt: number) {
  const was = o.hb
  o.hx = i.x
  o.hy = i.y
  o.hb = i.b
  const s = stepOf(o)
  if (!s || o.done) return { pass: false }
  const down = !!(i.b & bit.down)
  let pass = false
  if (major.includes(o.kind)) {
    if (down && Math.hypot(i.x, i.y) < 0.62) o.wet = Math.max(0, o.wet - dt * 0.5)
    if (i.b & bit.gas && !(was & bit.gas)) o.gas = Math.min(1, o.gas + 0.3)
  } else if (o.kind === 'cpr') {
    if (down) o.air = Math.min(2.2, o.air + dt * 0.4)
    if (i.b & bit.gas) o.power = Math.min(1, o.power + dt * (o.fast ? 0.7 : 0.35))
  } else o.calm = Math.max(0, Math.min(1, o.calm + (down ? dt * 2.5 : -dt * 1.2)))
  if (i.b & bit.back && !(was & bit.back) && !o.ready) {
    o.ready = pass = true
    if (o.swap > 0.12) o.swap = 0.12
  }
  return { pass }
}
// 0..1 from slips and time.
export function quality(o: Op) {
  const weight = o.kind === 'heart' ? 0.055 : major.includes(o.kind) ? 0.065 : 0.09
  const late = Math.max(0, o.t / par[o.kind] - 1.35) * 0.18
  return Math.max(0.15, Math.min(1, 1 - o.slips * weight - Math.min(0.3, late)))
}
export const pack = (seq: number, i: Sample) => [seq, i.x.toFixed(4), i.y.toFixed(4), i.b, i.k].join()
export function unpack(text: string): { seq: number; sample: Sample } | undefined {
  const v = text.split(',').map(Number)
  if (v.length !== 5 || !v.every(Number.isFinite) || !Number.isInteger(v[0]) || v[0] < 1) return
  return {
    seq: v[0],
    sample: {
      x: Math.max(-1.6, Math.min(1.6, v[1])),
      y: Math.max(-1.1, Math.min(1.1, v[2])),
      b: v[3] & 63,
      k: Math.max(0, Math.min(4, Math.trunc(v[4]))),
    },
  }
}
export const tidy = (i: Sample): Sample => unpack(pack(1, i))!.sample
