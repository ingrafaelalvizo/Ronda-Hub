// One authored way through every level. The last hint shows it as a ghost, and the tests ship every order with it.
import { K, type Kind } from './parts'
import { type Packed, type Placed, edit, heading, packPlan, route } from './layout'
import { type Level, build, freeFloor, ruleOf } from './levels'

type Step =
  | ['run', path: string, end?: number] // belts through these corners. `end` turns the last tile
  | [kind: Kind, x: number, y: number, r?: number, v?: number, m?: number]
  | ['wire', from: string, to: string, port?: number]
export const solutions: Record<string, Step[]> = {
  first: [['run', '1,2 11,2 11,4', 0]],
  under: [
    ['run', '1,2 5,2'],
    ['tunnel', 6, 2],
    ['tunnel', 9, 2],
    ['run', '10,2 12,2 12,5 13,5'],
    ['run', '1,5 5,5'],
    ['tunnel', 6, 5],
    ['tunnel', 9, 5],
    ['run', '10,5 10,3', 0],
    ['tunnel', 11, 3],
    ['tunnel', 13, 3],
    ['run', '14,3', 3],
  ],
  share: [
    ['splitter', 1, 4],
    ['run', '1,3 1,1 12,1'],
    ['run', '2,4 12,4'],
    ['run', '1,5 1,7 12,7'],
  ],
  colour: [
    ['sorter', 1, 4, 0, 2, 1],
    ['run', '1,3 1,1 13,1'],
    ['sorter', 2, 4, 0, 4, 0],
    ['run', '2,5 2,7 13,7'],
    ['run', '3,4 13,4'],
  ],
  stamp: [
    ['scanner', 1, 3, 0, 3],
    ['stamper', 2, 3],
    ['wire', '1,3', '2,3'],
    ['run', '3,3 13,3'],
  ],
  four: [
    ['packer', 1, 3],
    ['compare', 1, 4, 0, 4],
    ['wire', '1,3', '1,4'],
    ['wire', '1,4', '1,3'],
    ['run', '2,3 13,3'],
  ],
  third: [
    ['scanner', 1, 3, 0, 0],
    ['counter', 1, 4, 0, 3],
    ['stamper', 2, 3],
    ['wire', '1,3', '1,4'],
    ['wire', '1,4', '2,3'],
    ['run', '3,3 13,3'],
  ],
  turns: [
    ['run', '1,2'],
    ['buffer', 2, 2],
    ['run', '3,2 13,2 13,3'],
    ['scanner', 1, 6, 0, 0],
    ['wire', '1,6', '2,2'],
    ['run', '2,6 12,6 12,4', 0],
    ['run', '13,4 14,4'],
  ],
  wrap: [
    ['scanner', 1, 3, 0, 3],
    ['wrapper', 2, 3],
    ['wire', '1,3', '2,3'],
    ['stamper', 3, 3],
    ['sorter', 4, 3, 0, 3, 1],
    ['run', '4,2 4,1 14,1'],
    ['run', '5,3 5,6 14,6'],
  ],
  jam: [
    ['sorter', 1, 4, 0, 6, 0],
    ['bin', 1, 5],
    ['wrapper', 2, 4],
    ['run', '3,4 14,4 14,2', 0],
  ],
  weigh: [
    ['scale', 1, 2],
    ['compare', 2, 1, 0, 5],
    ['pusher', 1, 1, 1],
    ['wire', '1,2', '2,1'],
    ['wire', '2,1', '1,1'],
    ['run', '2,2 14,2'],
    ['run', '1,3 1,6 14,6'],
  ],
  delay: [
    ['run', '8,4'],
    ['compare', 10, 5, 0, 5],
    ['timer', 11, 5, 0, 7],
    ['sorter', 9, 4],
    ['wire', '1,4', '10,5'],
    ['wire', '10,5', '11,5'],
    ['wire', '11,5', '9,4'],
    ['run', '9,5 9,7 16,7'],
    ['run', '10,4 10,1 16,1'],
  ],
  night: [
    ['sorter', 1, 4, 0, 2, 1],
    ['run', '1,3 1,1 13,1'],
    ['scanner', 14, 1],
    ['buzzer', 14, 2, 0, 4],
    ['wire', '14,1', '14,2'],
    ['run', '2,4 2,7 13,7'],
    ['scanner', 14, 7],
    ['buzzer', 14, 6, 0, 9],
    ['wire', '14,7', '14,6'],
  ],
  orders: [
    ['sorter', 1, 4, 0, 3, 0],
    ['run', '1,5 1,7', 0],
    ['wrapper', 2, 7],
    ['stamper', 3, 7],
    ['run', '4,7 18,7'],
    ['run', '2,4 2,2', 0],
    ['packer', 3, 2],
    ['compare', 3, 3, 0, 4],
    ['wire', '3,2', '3,3'],
    ['wire', '3,3', '3,2'],
    ['run', '4,2 18,2'],
  ],
  gifts: [
    ['run', '1,3'],
    ['buffer', 2, 3],
    ['run', '3,3', 1],
    ['scanner', 1, 6],
    ['wire', '1,6', '2,3'],
    ['run', '2,6 3,6 3,5'],
    ['merger', 3, 4],
    ['packer', 4, 4],
    ['compare', 4, 5, 0, 4],
    ['wire', '4,4', '4,5'],
    ['wire', '4,5', '4,4'],
    ['wrapper', 5, 4],
    ['run', '6,4 18,4'],
  ],
  grand: [
    ['sorter', 1, 5, 0, 6, 0],
    ['bin', 1, 6],
    ['sorter', 2, 5, 0, 1, 1],
    ['run', '2,4', 3],
    ['painter', 2, 3, 3, 4],
    ['stamper', 2, 2, 3],
    ['run', '2,1 20,1'],
    ['sorter', 3, 5, 0, 2, 0],
    ['run', '3,6', 1],
    ['wrapper', 3, 7, 1],
    ['run', '3,8 3,9 20,9'],
    ['packer', 4, 5],
    ['compare', 4, 4, 0, 3],
    ['wire', '4,5', '4,4'],
    ['wire', '4,4', '4,5'],
    ['run', '5,5 20,5'],
  ],
}
// Place authored steps on a fresh copy of the level.
export function solve(level: Level, steps = solutions[level.id] ?? []) {
  const made = build(level),
    { plan } = made,
    rule = ruleOf(level)
  const cell = (s: string) => {
    const [x, y] = s.split(',').map(Number)
    return y * plan.w + x
  }
  const wires: [number, number, number][] = []
  for (const s of steps) {
    if (s[0] === 'wire') wires.push([cell(s[1] as string), cell(s[2] as string), (s[3] as number) ?? 0])
    else if (s[0] === 'run') {
      const corners = (s[1] as string).split(' ').map(cell),
        path = [corners[0], ...corners.slice(1).flatMap((c, i) => route(plan.w, corners[i], c))]
      const p = path.map((c, i): Placed => {
        const last = i === path.length - 1,
          r = last
            ? ((s[2] as number) ?? (i ? heading(plan.w, path[i - 1], c) : 0))
            : heading(plan.w, c, path[i + 1])
        return [c, K.belt, r, 0, 0]
      })
      made.floor.changed(edit(plan, { t: 'put', p }, rule))
    } else {
      const [kind, x, y, r = 0, v, m = 0] = s as [Kind, number, number, number?, number?, number?]
      const p: Placed = [y * plan.w + x, K[kind], r, m, v as number]
      made.floor.changed(edit(plan, { t: 'put', p: [p] }, rule))
    }
  }
  for (const [from, to, port] of wires) made.floor.changed(edit(plan, { t: 'wire', from, to, port }, rule))
  return made
}
const ghosts = new Map<string, Packed[]>()
export function ghost(level: Level) {
  if (!ghosts.has(level.id)) ghosts.set(level.id, packPlan(solve(level).plan, false))
  return ghosts.get(level.id)!
}
const samples: Record<'music' | 'hall', Step[]> = {
  // A loop of parcels plays a short tune: every scanner rings its own buzzer.
  music: [
    ['chute', 6, 8, 0, 30],
    ['run', '7,8 28,8 28,11 7,11 7,14 27,14', 0],
    ['dock', 28, 14],
    ...[0, 2, 4, 7, 9, 7, 4, 2].flatMap((note, i): Step[] => [
      ['scanner', 9 + i * 2, 8, 0, 0],
      ['buzzer', 9 + i * 2, 6, 0, note],
      ['lamp', 9 + i * 2, 5, 0, 1 + (i % 4)],
      ['wire', `${9 + i * 2},8`, `${9 + i * 2},6`],
      ['wire', `${9 + i * 2},8`, `${9 + i * 2},5`],
    ]),
  ],
  // Sorting hall: a mixed chute, four colours, one recycler.
  hall: [
    ['chute', 4, 11, 0, 5],
    ['run', '5,11 7,11'],
    ['sorter', 8, 11, 0, 2, 1],
    ['run', '8,10 8,5 31,5'],
    ['dock', 32, 5],
    ['sorter', 9, 11, 0, 3, 0],
    ['run', '9,12 9,17 31,17'],
    ['dock', 32, 17],
    ['sorter', 10, 11, 0, 4, 1],
    ['run', '10,10 10,8 31,8'],
    ['dock', 32, 8],
    ['sorter', 11, 11, 0, 5, 0],
    ['run', '11,12 11,14 31,14'],
    ['dock', 32, 14],
    ['run', '12,11 15,11'],
    ['stamper', 16, 11],
    ['run', '17,11 20,11'],
    ['wrapper', 21, 11],
    ['run', '22,11 31,11'],
    ['dock', 32, 11],
  ],
}
export const sample = (id: keyof typeof samples) => packPlan(solve(freeFloor, samples[id]).plan)
