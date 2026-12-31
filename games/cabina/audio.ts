import { rate } from './model'
import { download } from '../arts/play'
export function encode(pcm: Int16Array) {
  let out = ''
  for (const byte of new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength))
    out += String.fromCharCode(byte)
  return btoa(out)
}
export function decode(input: string) {
  return new Int16Array(Uint8Array.from(atob(input), (c) => c.charCodeAt(0)).buffer)
}
export function save(pcm: Int16Array, index: number) {
  const length = pcm.byteLength,
    v = new DataView(new ArrayBuffer(44 + length))
  const str = (at: number, text: string) => [...text].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + length, true)
  str(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, length, true)
  pcm.forEach((n, i) => v.setInt16(44 + i * 2, n, true))
  download(new Blob([v.buffer], { type: 'audio/wav' }), 'dub-club-line-' + (index + 1) + '.wav')
}
export class SoundStage {
  ctx?: AudioContext
  master?: GainNode
  private stream?: MediaStream
  private recorder?: MediaRecorder
  private timer = 0
  private generation = 0
  private speaker?: AudioBufferSourceNode
  disposed = false
  constructor(public volume: number) {}
  open() {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.volume
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }
  stop() {
    try {
      this.speaker?.stop()
    } catch {}
    this.speaker = undefined
  }
  foley(film: number, index: number) {
    if (this.disposed || !this.ctx || this.ctx.state !== 'running') return
    const c = this.ctx
    const root = (film ? 330 : 196) * 2 ** ([0, 5, 7, 2, 9, 12][index] / 12)
    for (const [delay, note] of [
      [0, 1],
      [0.09, film ? 1.5 : 1.25],
      [0.22, 2],
    ]) {
      const source = c.createOscillator(),
        gain = c.createGain(),
        t = c.currentTime + delay
      source.type = film ? 'sine' : 'triangle'
      source.frequency.setValueAtTime(root * note, t)
      source.frequency.exponentialRampToValueAtTime(root * note * (film ? 1.5 : 1.02), t + 0.16)
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.06, t + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.31)
      source.connect(gain).connect(this.master!)
      source.start(t)
      source.stop(t + 0.32)
    }
  }
  play(pcm: Int16Array, offset = 0) {
    if (this.disposed) return
    this.stop()
    const c = this.open(),
      node = c.createBufferSource()
    const buffer = c.createBuffer(1, pcm.length, rate)
    buffer.copyToChannel(
      Float32Array.from(pcm, (x) => x / 32768),
      0,
    )
    node.buffer = buffer
    node.connect(this.master!)
    node.start(c.currentTime, Math.min(buffer.duration, offset))
    this.speaker = node
  }
  closeMic() {
    clearTimeout(this.timer)
    if (this.recorder?.state === 'recording') this.recorder.stop()
    this.stream?.getTracks().forEach((t) => t.stop())
  }
  close() {
    this.disposed = true
    this.stop()
    this.closeMic()
    void this.ctx?.close()
  }
  async capture(start: () => void, countdown: () => void) {
    const id = ++this.generation
    const c = this.open()
    this.stop()
    if (!navigator.mediaDevices || !window.MediaRecorder)
      throw new Error('Use localhost or HTTPS with a supported browser.')
    const stream = (this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    }))
    if (this.disposed || this.generation !== id) {
      this.closeMic()
      throw new Error()
    }
    const data: Blob[] = []
    try {
      countdown()
      await new Promise((resolve) => setTimeout(resolve, 1500))
      if (this.disposed || this.generation !== id) throw new Error()
      const recorder = (this.recorder = new MediaRecorder(stream))
      await new Promise<void>((resolve, reject) => {
        recorder.ondataavailable = (e) => data.push(e.data)
        recorder.onstop = () => resolve()
        recorder.onerror = () => reject()
        recorder.start()
        start()
        this.timer = window.setTimeout(() => this.closeMic(), 2950)
      })
    } finally {
      this.closeMic()
    }
    if (this.disposed || this.generation !== id) throw new Error()
    const source = await c.decodeAudioData(await new Blob(data).arrayBuffer())
    const out = new OfflineAudioContext(1, Math.min(3 * rate, Math.ceil(rate * source.duration)), rate)
    const node = out.createBufferSource()
    node.buffer = source
    node.connect(out.destination)
    node.start()
    const buffer = await out.startRendering()
    return Int16Array.from(buffer.getChannelData(0), (n) =>
      Math.max(-32767, Math.min(32767, Math.round(n * 32767))),
    )
  }
  cancel() {
    this.generation++
    this.closeMic()
  }
  melody(track: number, beat: number, pad = false) {
    const c = this.ctx
    if (!c || !this.master || !track || this.disposed || c.state !== 'running') return
    const t = c.currentTime,
      o = c.createOscillator(),
      g = c.createGain()
    const notes = [
      [0, 7, 10, 14, 12, 7, 5, 3],
      [0, 4, 7, 12, 11, 7, 9, 4],
      [0, 12, 7, 19, 5, 12, 3, 10],
    ]
    const freq = pad
      ? [660, 1046, 780, 156][track - 1]
      : [147, 196, 247][track - 1] * 2 ** (notes[track - 1][beat % 8] / 12)
    o.type = track === 3 ? 'square' : track === 2 ? 'triangle' : 'sine'
    o.frequency.setValueAtTime(freq, t)
    o.frequency.exponentialRampToValueAtTime(freq * (pad ? [0.28, 1.5, 0.06, 0.22][track - 1] : 1), t + 0.15)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime((pad ? 0.12 : 0.046) / (track === 3 ? 3 : 1), t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + (pad ? 0.4 : 0.53))
    o.connect(g).connect(this.master)
    o.start()
    o.stop(t + 0.54)
  }
}

export const filters = ['Natural', 'Robot', 'Giant', 'Chipmunk', 'Echo', 'Phone', 'Underwater']
export function mix(pcm: Int16Array, from: number, to: number, filter: number) {
  const start = Math.round(pcm.length * from),
    end = Math.round(pcm.length * to)
  const ratio = filter === 2 ? 0.72 : filter === 3 ? 1.5 : 1
  const size = Math.min(rate * 3, Math.ceil((end - start) / ratio) + (filter === 4 ? 8000 : 0))
  let low = 0,
    slow = 0
  const out = new Int16Array(size)
  for (let i = 0; i < size; i++) {
    const pos = start + i * ratio,
      j = Math.floor(pos)
    let n = j >= end ? 0 : pcm[j] + (pcm[Math.min(j + 1, end - 1)] - pcm[j]) * (pos - j)
    low += 0.26 * (n - low)
    slow += 0.085 * (n - slow)
    if (filter === 1) n *= Math.sin((i * 2 * Math.PI * 68) / rate)
    if (filter === 4 && i >= 3520) n += out[i - 3520] * 0.49
    if (filter === 5) n = Math.tanh((low - slow) / 5000) * 14400
    if (filter === 6) n = slow * (0.87 + 0.44 * Math.sin(i * 0.0023)) * 1.6
    out[i] = Math.max(-32767, Math.min(32767, n * Math.min(1, i / 90, (size - i) / 90)))
  }
  return out
}
export function level(pcm: Int16Array, ms: number) {
  const i = Math.floor((ms * rate) / 1000)
  let peak = 0
  for (let j = i; j < Math.min(i + 700, pcm.length); j += 5) peak = Math.max(peak, Math.abs(pcm[j]))
  return Math.min(1, peak / 9600)
}
