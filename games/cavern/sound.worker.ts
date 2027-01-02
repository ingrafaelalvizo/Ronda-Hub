import { bank, names, render, space, type Sample } from './synth'

// Renders every sound of the cave once. The page asks for the two echoes when it knows its own sample rate.
export type Made =
  | { name: Sample; i: number; sr: number; data: Float32Array<ArrayBuffer>[] }
  | { space: 'tight' | 'hall'; sr: number; data: Float32Array<ArrayBuffer>[] }
const post = (m: Made) =>
  (self as unknown as Worker).postMessage(
    m,
    m.data.map((d) => d.buffer),
  )
const jobs: (() => void)[] = []
// What is heard in the first seconds, then one take of everything, then the variations.
const first: Sample[] = [
  'rock',
  'zip',
  'click',
  'tap',
  'drip',
  'plip',
  'air',
  'rustle',
  'gravel',
  'crawl',
  'wade',
  'pick',
  'clip',
]
const order = [...first, ...names.filter((n) => !first.includes(n))]
for (let i = 0; i < 8; i++)
  for (const name of order) if (i < bank[name].n) jobs.push(() => post({ name, i, ...render(name, i) }))
self.onmessage = (e: MessageEvent<number>) => {
  const sr = e.data
  jobs.unshift(
    () => post({ space: 'tight', sr, data: space(sr, false) }),
    () => post({ space: 'hall', sr, data: space(sr, true) }),
  )
  next()
}
// One job per turn, so a request never waits behind the whole list.
let busy = false
function next() {
  if (busy) return
  const job = jobs.shift()
  if (!job) return
  busy = true
  job()
  setTimeout(() => {
    busy = false
    next()
  })
}
next()
