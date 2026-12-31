// Manual build-time importer. The bundled v1 bank requires no network at runtime.
import { mkdir, writeFile } from 'node:fs/promises'
const dir = new URL('../../apps/web/public/studio16/v1/', import.meta.url)
await mkdir(dir, { recursive: true })
async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!r.ok) throw new Error(r.status + ' ' + url)
  return r
}
for (const [key, name, base] of [
  ['piano', 'acoustic_grand_piano', 3],
  ['bass', 'electric_bass_finger', 1],
  ['guitar', 'acoustic_guitar_nylon', 2],
]) {
  const source = await (
    await get('https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/' + name + '-mp3.js')
  ).text()
  // Parse only the literal data URLs, never execute remote JS.
  for (const [, n, b] of source.matchAll(/"([CEG]\d)":\s*"data:audio\/mp3;base64,([\w+/=]+)"/g)) {
    const o = +n[1]
    if (o < base || o > base + 3) continue
    const pitch = (o + 1) * 12 + { C: 0, E: 4, G: 7 }[n[0]]
    await writeFile(new URL(key + pitch + '.mp3', dir), Buffer.from(b, 'base64'))
    console.log(key, pitch)
  }
}
for (const drum of [
  'bass_hard',
  'bass_soft',
  'snare_hard',
  'snare_soft',
  'cymbal_closed',
  'cymbal_open',
  'tom_mid_hard',
  'tom_mid_soft',
  'tom_lo_hard',
  'tom_lo_soft',
  'splash_hard',
  'splash_soft',
  'cowbell',
]) {
  const url =
    'https://raw.githubusercontent.com/samaaron/supersonic/main/packages/supersonic-scsynth-samples/samples/drum_' +
    drum +
    '.flac'
  const data = Buffer.from(await (await get(url)).arrayBuffer())
  if (data.toString('ascii', 0, 4) !== 'fLaC') throw new Error('Invalid FLAC ' + url)
  await writeFile(new URL(drum + '.flac', dir), data)
  console.log(drum, data.length)
}
