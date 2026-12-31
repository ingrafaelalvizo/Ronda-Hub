import { PPQ, clamp, loopSize, type Project } from './shared'

export function wav(buffer: AudioBuffer) {
  const channels = buffer.numberOfChannels,
    bytes = channels * buffer.length * 2
  const file = new ArrayBuffer(bytes + 44),
    view = new DataView(file)
  function str(offset: number, s: string) {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i))
  }
  function set(offset: number, n: number) {
    view.setUint32(offset, n, true)
  }
  str(0, 'RIFF')
  set(4, 36 + bytes)
  str(8, 'WAVEfmt ')
  set(16, 16)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  set(24, buffer.sampleRate)
  set(28, channels * 2 * buffer.sampleRate)
  view.setUint16(32, channels * 2, true)
  view.setUint16(34, 16, true)
  str(36, 'data')
  set(40, bytes)
  for (let c = 0; c < channels; c++) {
    const a = buffer.getChannelData(c)
    for (let i = 0; i < buffer.length; i++)
      view.setInt16(44 + 2 * (i * channels + c), clamp(a[i], -1, 1) * 32767, true)
  }
  return file
}

export function midi(p: Project, only?: number) {
  const bytes: number[] = []
  const chunk = (s: string, n: number) =>
    bytes.push(...Array.from(s, (c) => c.charCodeAt(0)), n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255)
  chunk('MThd', 6)
  bytes.push(0, 0, 0, 1, PPQ >> 8, PPQ & 255)
  const events: { at: number; data: number[] }[] = []
  const tempo = Math.round(60000000 / p.bpm)
  const track = [
    0,
    255,
    81,
    3,
    tempo >>> 16,
    (tempo >> 8) & 255,
    tempo & 255,
    0,
    255,
    88,
    4,
    p.meter,
    2,
    24,
    8,
  ]
  p.tracks.slice(0, 6).forEach((t, i) => {
    if (only !== undefined && i !== only) return
    const ch = i === 3 ? 9 : i
    track.push(0, 192 + ch, [0, 33, 24, 0, 81, 119][i])
    for (const n of t.notes) {
      if (n.at >= loopSize(p)) continue
      const pitch = i === 3 ? [36, 38, 42, 46, 47, 41, 55, 56][n.pitch % 8] : n.pitch
      events.push(
        { at: n.at, data: [144 + ch, pitch, Math.round(n.velocity * 127)] },
        { at: n.at + n.duration, data: [128 + ch, pitch, 0] },
      )
    }
  })
  let cursor = 0
  for (const { at, data } of events.sort((a, b) => a.at - b.at)) {
    let dt = at - cursor
    const vlq = [dt & 127]
    while ((dt >>= 7)) vlq.unshift((dt & 127) | 128)
    track.push(...vlq, ...data)
    cursor = at
  }
  track.push(0, 255, 47, 0)
  chunk('MTrk', track.length)
  return new Uint8Array([...bytes, ...track])
}

export function download(file: BlobPart, name: string, mime = 'audio/wav') {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([file], { type: mime }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
