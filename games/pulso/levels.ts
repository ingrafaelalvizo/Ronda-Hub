// Campaign levels and the floors of the other modes. Static, so the client never has to download them.
import { K, type Kind, kinds, look } from './parts'
import { type Plan, type Rule, blank } from './layout'
import { Floor, type Order, type Want, order, wants } from './sim'

export type Chute = { x: number; y: number; feed: string; every: number; wait?: number; r?: number }
export type Dock = { x: number; y: number; want: Want[]; seq?: boolean; guard?: number; shut?: boolean }
export type Fixed = [kind: Kind, x: number, y: number, r?: number, v?: number]
export type Level = {
  id: string
  name: string
  idea: string // one line on the ticket board
  w: number
  h: number
  hour: number // time of day, 0-24
  rain?: number
  prop?: 'pipe' | 'wall' // look of the blocked tiles
  chutes: Chute[]
  docks: Dock[]
  blocks?: [x: number, y: number, w: number, h: number][]
  fixed?: Fixed[]
  parts: Kind[]
  goals: { time: number; cost: number; energy: number } // beats, cogs, watts
  hints: string[]
}
const belts: Kind[] = ['belt', 'tunnel'],
  flow: Kind[] = [...belts, 'splitter', 'merger', 'sorter', 'bin'],
  signals: Kind[] = ['scanner', 'lamp', 'button', 'lever', 'buzzer'],
  gates: Kind[] = ['and', 'or', 'not', 'xor', 'latch', 'counter', 'timer', 'compare']
export const levels: Level[] = [
  {
    id: 'first',
    name: 'First parcel',
    idea: 'Join the chute to the truck.',
    w: 13,
    h: 7,
    hour: 8,
    chutes: [{ x: 0, y: 2, feed: 'p p r p b p y p', every: 3 }],
    docks: [{ x: 12, y: 4, want: wants(['p', 5], ['r', 1], ['b', 1], ['y', 1]) }],
    blocks: [
      [6, 0, 1, 2],
      [6, 5, 1, 2],
    ],
    parts: ['belt'],
    goals: { time: 45, cost: 15, energy: 160 },
    hints: [
      'Pick the belt and drag from the chute on the left.',
      'Drag all the way to the truck. Belts turn by themselves.',
      'Press Start shift when the line is ready.',
    ],
  },
  {
    id: 'under',
    name: 'Under the pipes',
    idea: 'Belts cannot cross the pipes. Tunnels can.',
    w: 15,
    h: 8,
    hour: 10,
    prop: 'pipe',
    chutes: [
      { x: 0, y: 2, feed: 'r', every: 3 },
      { x: 0, y: 5, feed: 'b', every: 3 },
    ],
    docks: [
      { x: 14, y: 2, want: wants(['b', 6]) },
      { x: 14, y: 5, want: wants(['r', 6]) },
    ],
    blocks: [[7, 0, 2, 8]],
    parts: belts,
    goals: { time: 42, cost: 43, energy: 270 },
    hints: [
      'Place a tunnel before the pipes and one after, pointing the same way.',
      'The red and blue lines have to swap places somewhere.',
      'Let one line dive under the other with a second tunnel.',
    ],
  },
  {
    id: 'share',
    name: 'Fair shares',
    idea: 'Fill three trucks at the same pace.',
    w: 14,
    h: 9,
    hour: 12,
    chutes: [{ x: 0, y: 4, feed: 'p', every: 2 }],
    docks: [1, 4, 7].map((y) => ({ x: 13, y, want: wants(['p', 8]) })),
    parts: [...belts, 'splitter', 'merger'],
    goals: { time: 81, cost: 47, energy: 460 },
    hints: [
      'A splitter deals parcels out in turn.',
      'It feeds every open side: left, ahead and right.',
      'Place one splitter in line with the chute and run three belts from it.',
    ],
  },
  {
    id: 'colour',
    name: 'Red here, blue there',
    idea: 'Every colour has its own truck.',
    w: 15,
    h: 9,
    hour: 15,
    chutes: [{ x: 0, y: 4, feed: 'r b b r y r b y b r y r b b r y', every: 2 }],
    docks: [
      { x: 14, y: 1, want: wants(['r', 12]) },
      { x: 14, y: 4, want: wants(['b', 12]) },
      { x: 14, y: 7, want: wants(['y', 8]) },
    ],
    parts: flow,
    goals: { time: 102, cost: 53, energy: 630 },
    hints: [
      'A sorter turns one colour aside. The rest rolls on.',
      'Press T over a sorter to choose its colour, F to swap the side.',
      'Two sorters in a row split three colours.',
    ],
  },
  {
    id: 'stamp',
    name: 'Only the blue ones',
    idea: 'Blue needs a stamp. Red must stay clean.',
    w: 15,
    h: 7,
    hour: 9,
    rain: 0.6,
    chutes: [{ x: 0, y: 3, feed: 'b r r b r b b r b r', every: 3 }],
    docks: [{ x: 14, y: 3, want: wants(['b*', 10], ['r', 10]) }],
    parts: [...flow, 'stamper', ...signals],
    goals: { time: 90, cost: 21, energy: 380 },
    hints: [
      'Without a wire the stamper hits everything.',
      'A scanner turns on while its colour rolls under it.',
      'Put a blue scanner right before the stamper. Drag a wire from it to the stamper.',
    ],
  },
  {
    id: 'four',
    name: 'Boxes of four',
    idea: 'The packer needs to know when to close.',
    w: 15,
    h: 7,
    hour: 11,
    chutes: [{ x: 0, y: 3, feed: 'p', every: 2 }],
    docks: [{ x: 14, y: 3, want: wants(['[pppp]', 6]) }],
    parts: [...flow, 'packer', ...signals, 'compare', 'counter', 'timer'],
    goals: { time: 78, cost: 25, energy: 160 },
    hints: [
      'The packer has a wire out: how many parcels are inside.',
      'Compare turns on when a number is large enough.',
      'Wire packer to compare, set it to 4, and wire it back to the packer.',
    ],
  },
  {
    id: 'third',
    name: 'Lucky third',
    idea: 'Every third parcel wins a star.',
    w: 15,
    h: 7,
    hour: 13,
    chutes: [{ x: 0, y: 3, feed: 'y', every: 2 }],
    docks: [{ x: 14, y: 3, seq: true, want: wants(['y', 6], ['y', 6], ['y*', 6]) }],
    parts: [...flow, 'stamper', ...signals, 'counter', 'timer', 'compare'],
    goals: { time: 63, cost: 25, energy: 350 },
    hints: [
      'A counter pulses each time it fills up.',
      'Let a scanner feed the counter and the counter run the stamper.',
      'Set the counter to 3 and keep the scanner right before the stamper.',
    ],
  },
  {
    id: 'turns',
    name: 'Take turns',
    idea: 'The truck wants red, blue, red, blue.',
    w: 16,
    h: 9,
    hour: 16,
    chutes: [
      { x: 0, y: 2, feed: 'r', every: 2 },
      { x: 0, y: 6, feed: 'b', every: 5, wait: 6 },
    ],
    docks: [{ x: 15, y: 4, seq: true, want: wants(['r', 8], ['b', 8]) }],
    blocks: [
      [14, 2, 2, 2],
      [14, 5, 2, 2],
    ],
    parts: [...flow, 'buffer', 'pusher', ...signals, ...gates],
    goals: { time: 75, cost: 39, energy: 370 },
    hints: [
      'Red comes faster than blue, so a merger alone gets out of step.',
      'A buffer with a wire lets one parcel go per pulse.',
      'Hold red in a buffer. Let a blue parcel on a scanner release the next red.',
    ],
  },
  {
    id: 'wrap',
    name: 'Paper, then star',
    idea: 'A wrapper covers any stamp.',
    w: 16,
    h: 8,
    hour: 18,
    chutes: [{ x: 0, y: 3, feed: 'b r r b b r', every: 4 }],
    docks: [
      { x: 15, y: 1, want: wants(['b#*', 8]) },
      { x: 15, y: 6, want: wants(['r*', 8]) },
    ],
    parts: [...flow, 'stamper', 'wrapper', ...signals],
    goals: { time: 102, cost: 48, energy: 470 },
    hints: [
      'Both trucks want stars. Only blue wants paper.',
      'Paper hides a star, so wrap first and stamp second.',
      'One stamper can serve both colours if the wrapper has a wire.',
    ],
  },
  {
    id: 'jam',
    name: 'Sticky business',
    idea: 'Junk jams machines. Catch it first.',
    w: 16,
    h: 8,
    hour: 20,
    rain: 1,
    chutes: [{ x: 0, y: 4, feed: 'y y j y j y y y j y', every: 3 }],
    docks: [{ x: 15, y: 2, want: wants(['y#', 12]) }],
    parts: [...flow, 'pusher', 'wrapper', ...signals, 'not', 'timer'],
    goals: { time: 87, cost: 29, energy: 360 },
    hints: [
      'Click a jammed machine to kick the junk out.',
      'A sorter set to junk can feed the recycler.',
      'Sort before the wrapper and it never jams.',
    ],
  },
  {
    id: 'weigh',
    name: 'Weigh station',
    idea: 'Heavy freight takes the lower dock.',
    w: 16,
    h: 8,
    hour: 7,
    chutes: [{ x: 0, y: 2, feed: 'p2 p7 p3 p4 p9 p1 p6 p2 p3 p8', every: 3 }],
    docks: [
      { x: 15, y: 2, want: wants(['p', 12, 0, 4]) },
      { x: 15, y: 6, want: wants(['p', 8, 5]) },
    ],
    parts: [
      ...belts,
      'splitter',
      'merger',
      'pusher',
      'bin',
      'buffer',
      'scale',
      'lamp',
      'button',
      'lever',
      'buzzer',
      'compare',
      'not',
      'timer',
    ],
    goals: { time: 99, cost: 43, energy: 440 },
    hints: [
      'A scale sends the weight of the parcel on it.',
      'Compare turns on at 5 or more. Something has to push then.',
      'Put a pusher beside the scale and a belt on the other side.',
    ],
  },
  {
    id: 'delay',
    name: 'Right on time',
    idea: 'The only scale stands far from the fork.',
    w: 18,
    h: 9,
    hour: 14,
    chutes: [{ x: 0, y: 4, feed: 'p8 p2 p2 p7 p9 p3 p6 p1 p2 p8', every: 3 }],
    docks: [
      { x: 17, y: 1, want: wants(['p', 10, 0, 4]) },
      { x: 17, y: 7, want: wants(['p', 10, 5]) },
    ],
    blocks: [
      [2, 0, 7, 4],
      [2, 5, 7, 4],
    ],
    fixed: [
      ['scale', 1, 4],
      ['belt', 2, 4],
      ['belt', 3, 4],
      ['belt', 4, 4],
      ['belt', 5, 4],
      ['belt', 6, 4],
      ['belt', 7, 4],
    ],
    parts: [
      ...belts,
      'splitter',
      'merger',
      'sorter',
      'pusher',
      'bin',
      'lamp',
      'button',
      'lever',
      'buzzer',
      'compare',
      'timer',
      'not',
    ],
    goals: { time: 99, cost: 35, energy: 510 },
    hints: [
      'A signal is instant. The parcel needs time to roll.',
      'A delay repeats its wire some beats later.',
      'Count the tiles between the scale and your sorter. That is the delay.',
    ],
  },
  {
    id: 'night',
    name: 'Night shift',
    idea: 'The guards open when they hear their note.',
    w: 16,
    h: 9,
    hour: 1,
    rain: 0.4,
    chutes: [{ x: 0, y: 4, feed: 'r g g r r g', every: 4 }],
    docks: [
      { x: 15, y: 1, want: wants(['r', 6]), guard: 4 },
      { x: 15, y: 7, want: wants(['g', 6]), guard: 9 },
    ],
    parts: [...flow, ...signals, 'timer', 'not', 'and', 'or'],
    goals: { time: 81, cost: 49, energy: 280 },
    hints: [
      'Each guard listens for the note on the door.',
      'Ring only when a parcel waits outside. False alarms make a guard grumpy.',
      'End each line with a scanner. Wire it to a buzzer with the right note.',
    ],
  },
  {
    id: 'orders',
    name: 'Two orders at once',
    idea: 'Boxes for one truck, gifts for the other.',
    w: 20,
    h: 10,
    hour: 10,
    chutes: [{ x: 0, y: 4, feed: 'r r b r r b', every: 2 }],
    docks: [
      { x: 19, y: 2, want: wants(['[rrrr]', 4]) },
      { x: 19, y: 7, want: wants(['b#*', 8]) },
    ],
    parts: [...flow, 'buffer', 'pusher', 'stamper', 'wrapper', 'packer', ...signals, ...gates],
    goals: { time: 90, cost: 68, energy: 550 },
    hints: [
      'Split the colours first and treat them as two small factories.',
      'Red goes to a packer that closes at four.',
      'Blue gets paper, then a star.',
    ],
  },
  {
    id: 'gifts',
    name: 'Gift sets',
    idea: 'Two red and two blue in every box.',
    w: 20,
    h: 10,
    hour: 17,
    chutes: [
      { x: 0, y: 3, feed: 'r', every: 2 },
      { x: 0, y: 6, feed: 'b', every: 4 },
    ],
    docks: [{ x: 19, y: 4, want: wants(['[rrbb]#', 6]) }],
    parts: [...flow, 'buffer', 'pusher', 'wrapper', 'packer', ...signals, ...gates],
    goals: { time: 90, cost: 49, energy: 410 },
    hints: [
      'Red comes twice as fast as blue. Even turns need a buffer.',
      'Let each blue parcel release one red, then merge.',
      'Pack at four, then wrap the box.',
    ],
  },
  {
    id: 'grand',
    name: 'Grand opening',
    idea: 'Three trucks, one messy chute, all the tricks.',
    w: 22,
    h: 11,
    hour: 12,
    chutes: [{ x: 0, y: 5, feed: 'p3 r8 b2 j p7 b3 p2 r1 b9 p4', every: 2 }],
    docks: [
      { x: 21, y: 1, want: wants(['g*', 16]) },
      { x: 21, y: 5, want: wants(['[bbb]', 4]) },
      { x: 21, y: 9, want: wants(['r#', 8]) },
    ],
    parts: kinds.filter((k) => !['chute', 'dock', 'block'].includes(k)),
    goals: { time: 132, cost: 107, energy: 1150 },
    hints: [
      'Get rid of the junk before it reaches a machine.',
      'Plain parcels need green paint, then a star.',
      'Blue packs in threes. Red only wants paper.',
    ],
  },
]
const tools = kinds.filter((k) => !['chute', 'dock', 'block'].includes(k))
const space = (id: string, name: string, w: number, h: number, more: Partial<Level> = {}): Level => ({
  id,
  name,
  idea: '',
  w,
  h,
  hour: 9,
  chutes: [],
  docks: [],
  parts: tools,
  goals: { time: 0, cost: 0, energy: 0 },
  hints: [],
  ...more,
})
export const freeFloor = space('free', 'Free build', 40, 24, { parts: [...tools, 'chute', 'dock'] })
export const rushFloor = space('rush', 'Rush hour', 24, 13, {
  chutes: [
    { x: 0, y: 3, feed: 'p', every: 3 },
    { x: 0, y: 9, feed: 'p', every: 3 },
  ],
  docks: [2, 6, 10].map((y) => ({ x: 23, y, want: [], shut: true })),
})
// Two mirrored halves share the hopper in the middle. Trucks wait outside on both sides.
export const duelFloor = space('duel', 'Versus', 39, 15, {
  chutes: [
    { x: 18, y: 7, feed: 'r', every: 2, r: 2 },
    { x: 20, y: 7, feed: 'r', every: 2 },
  ],
  docks: [
    [0, 3],
    [0, 11],
    [38, 3],
    [38, 11],
  ].map(([x, y]) => ({ x, y, want: [], shut: true })),
  blocks: [[19, 0, 1, 15]],
  prop: 'wall',
})
export const floorOf = (mode: string, index: number) =>
  mode === 'rush'
    ? rushFloor
    : mode === 'vs'
      ? duelFloor
      : mode === 'sandbox'
        ? freeFloor
        : (levels[index] ?? levels[0])
export const parse = (feed: string) => feed.split(' ').map(look)
export function build(level: Level): { plan: Plan; floor: Floor } {
  const plan = blank(level.w, level.h),
    at = (x: number, y: number) => y * level.w + x
  const put = (kind: Kind, x: number, y: number, r = 0, v = 0) =>
    (plan.cells[at(x, y)] = { k: K[kind], r, m: 0, v, a: -1, b: -1, f: 1 })
  for (const [x, y, w, h] of level.blocks ?? [])
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) put('block', x + i, y + j)
  for (const [kind, x, y, r, v] of level.fixed ?? []) put(kind, x, y, r, v)
  level.chutes.forEach((c) => put('chute', c.x, c.y, c.r))
  level.docks.forEach((d) => put('dock', d.x, d.y))
  const floor = new Floor(plan)
  floor.feeds = level.chutes.map((c) => ({
    cell: at(c.x, c.y),
    list: parse(c.feed),
    every: c.every,
    at: 0,
    wait: c.wait ?? 0,
  }))
  floor.orders = level.docks.map((d): Order =>
    order(
      at(d.x, d.y),
      d.want.map((w) => ({ ...w })),
      {
        ...(d.seq ? { seq: true } : {}),
        ...(d.guard !== undefined ? { guard: d.guard } : {}),
        ...(d.shut ? { shut: true } : {}),
      },
    ),
  )
  return { plan, floor }
}
export const ruleOf = (level: Level, can: (cell: number) => boolean = () => true): Rule => ({
  allow: new Set(level.parts.map((k) => K[k])),
  can,
})
export const unlocked = (done: readonly string[], index: number) =>
  index === 0 ||
  done.includes(levels[index - 1]?.id) ||
  done.includes(levels[index - 2]?.id) ||
  done.includes(levels[index]?.id)
