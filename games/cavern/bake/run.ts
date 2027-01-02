// Bakes every model into games/cavern/art/models.bin. Names as arguments bake only those, the rest comes from the last run.
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { bake, type Baked, type Model } from './kit'

const sets = ['gear', 'hands', 'caver', 'finds', 'beasts', 'props'] as const
const all: Record<string, () => Model> = {}
for (const s of sets)
  if (existsSync('games/cavern/bake/' + s + '.ts'))
    Object.assign(all, (await import('./' + s + '.ts')).models)
const store = '.tmp/bake/'
const stored = (n: string) => store + n.replace('/', '-')
mkdirSync(store, { recursive: true })
const names = Object.keys(all),
  [flag, ...rest] = process.argv.slice(2)
// Neighbours are alike, so only the differences are stored, one byte plane after the other. Gzip likes that.
const planes = (a: ArrayLike<number>, stride: number, wide: boolean) => {
  const n = a.length / stride,
    out: Uint8Array[] = []
  for (let c = 0; c < stride; c++) {
    const lo = new Uint8Array(n),
      hi = new Uint8Array(wide ? n : 0)
    for (let i = 0, p = 0; i < n; i++) {
      const v = a[i * stride + c],
        d = ((v - p) << 16) >> 16
      p = v
      lo[i] = wide ? (d << 1) ^ (d >> 15) : d
      if (wide) hi[i] = ((d << 1) ^ (d >> 15)) >> 8
    }
    out.push(lo, hi)
  }
  return Buffer.concat(out)
}
const pack = (b: Baked) => {
  const lo = [0, 1, 2].map((i) => b.pos.reduce((m, v, k) => (k % 3 === i && v < m ? v : m), Infinity)),
    hi = [0, 1, 2].map((i) => b.pos.reduce((m, v, k) => (k % 3 === i && v > m ? v : m), -Infinity)),
    n = b.pos.length / 3,
    pos = new Uint16Array(n * 3)
  for (let i = 0; i < n * 3; i++)
    pos[i] = Math.round(((b.pos[i] - lo[i % 3]) / (hi[i % 3] - lo[i % 3] || 1)) * 65535)
  if (n > 65535) throw Error('Too many vertices')
  return {
    lo,
    hi,
    n,
    t: b.index.length,
    far: b.far.map((f) => f.length),
    joints: b.joints,
    body: Buffer.concat([
      planes(pos, 3, true),
      ...[b.nor, b.paint, b.surf, ...(b.skin ? [b.skin, b.weight!] : [])].map((a) => planes(a, 4, false)),
      ...[b.index, ...b.far].map((i) => planes(i, 1, true)),
    ]),
  }
}
if (flag === '--one')
  for (const name of rest) {
    const t = performance.now(),
      { body, ...head } = pack(await bake(all[name]()))
    writeFileSync(stored(name) + '.json', JSON.stringify(head))
    writeFileSync(stored(name) + '.bin', body)
    console.log(
      name.padEnd(14),
      head.n,
      'points',
      head.t / 3,
      'triangles',
      Math.round(performance.now() - t) + ' ms',
    )
  }
else {
  const todo = [flag, ...rest].filter(Boolean)
  const work = names.filter(
    (n) =>
      (todo.length ? todo.some((t) => n === t || n.startsWith(t + '/')) : true) ||
      !existsSync(stored(n) + '.bin'),
  )
  // A few at a time, each in its own process
  const lanes = Array.from({ length: Math.min(4, work.length) }, async () => {
    for (let n = work.shift(); n; n = work.shift())
      await new Promise<void>((ok, no) =>
        spawn(process.execPath, ['--import', 'tsx', 'games/cavern/bake/run.ts', '--one', n!], {
          stdio: 'inherit',
        }).on('exit', (c) => (c ? no(Error('Could not bake ' + n)) : ok())),
      )
  })
  await Promise.all(lanes)
  const heads: Record<string, unknown> = {},
    bodies: Buffer[] = []
  let at = 0
  for (const n of names) {
    const b = readFileSync(stored(n) + '.bin')
    heads[n] = { ...JSON.parse(readFileSync(stored(n) + '.json', 'utf8')), at }
    bodies.push(b)
    at += b.length
  }
  const head = JSON.stringify(heads)
  const size = Buffer.alloc(4)
  size.writeUInt32LE(Buffer.byteLength(head))
  const file = gzipSync(Buffer.concat([size, Buffer.from(head), ...bodies]), { level: 9 })
  writeFileSync('games/cavern/art/models.bin', file)
  console.log(
    names.length,
    'models',
    Math.round(file.length / 1024) + ' kB',
    createHash('sha1').update(file).digest('hex').slice(0, 8),
  )
}
