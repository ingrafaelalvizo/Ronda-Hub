import { wav } from './format'

export class Mic {
  stream?: MediaStream
  source?: MediaStreamAudioSourceNode
  level?: AnalyserNode
  recorder?: AudioWorkletNode
  monitor?: GainNode
  chunks: { at: number; a: Float32Array }[] = []
  private installed = false
  private version = 0
  constructor(
    readonly c: AudioContext,
    readonly removed: () => void,
  ) {}
  async open(deviceId: string) {
    this.close()
    if (!navigator.mediaDevices || !this.c.audioWorklet)
      throw new Error('Use localhost or HTTPS to record.')
    const version = this.version
    if (!this.installed) {
      await this.c.audioWorklet.addModule('/studio16/pcm.js')
      this.installed = true
    }
    if (version !== this.version) return
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        deviceId: deviceId ? { exact: deviceId } : undefined,
        echoCancellation: false,
        autoGainControl: false,
        noiseSuppression: false,
      },
    })
    if (version !== this.version) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    this.stream = stream
    stream.getAudioTracks()[0].onended = () => {
      this.close()
      this.removed()
    }
    this.source = this.c.createMediaStreamSource(stream)
    this.recorder = new AudioWorkletNode(this.c, 'studio-pcm')
    this.level = this.c.createAnalyser()
    this.level.fftSize = 1024
    this.monitor = this.c.createGain()
    this.monitor.gain.value = 0
    this.source.connect(this.level).connect(this.monitor).connect(this.c.destination)
    this.source.connect(this.recorder).connect(this.c.destination)
    this.recorder.port.onmessage = ({ data }) => {
      if (this.chunks.length < Math.ceil((44 * this.c.sampleRate) / 128)) this.chunks.push(data)
    }
  }
  start() {
    this.chunks = []
    this.recorder?.port.postMessage(true)
  }
  async stop(start: number, duration: number) {
    this.recorder?.port.postMessage(false)
    const rate = this.c.sampleRate
    if (!this.chunks.length) throw new Error('No input signal. Check your device.')
    const buf = this.c.createBuffer(1, Math.ceil(rate * duration), rate)
    const pcm = buf.getChannelData(0)
    for (const { at, a } of this.chunks) {
      const i = Math.round((at - start) * rate)
      if (i >= pcm.length || i + a.length <= 0) continue
      pcm.set(a.subarray(Math.max(0, -i), Math.min(a.length, pcm.length - i)), Math.max(i, 0))
    }
    this.chunks = []
    return encode(buf)
  }
  close() {
    this.version++
    this.stream?.getTracks().forEach((t) => t.stop())
    this.recorder?.port.close()
    this.recorder?.disconnect()
    this.source?.disconnect()
    this.level?.disconnect()
    this.monitor?.disconnect()
    this.stream = undefined
    this.recorder = undefined
    this.level = undefined
    this.monitor = undefined
  }
}

export async function encode(buf: AudioBuffer) {
  const c = new OfflineAudioContext(1, Math.ceil(Math.min(40, buf.duration) * 24000), 24000)
  const s = c.createBufferSource()
  s.buffer = buf
  s.connect(c.destination)
  s.start()
  return wav(await c.startRendering())
}

export type Pending = { name: string; data: ArrayBuffer; created: number }
export async function recovery(user: string, value?: Pending | null): Promise<Pending | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('studio16-pending', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('audio')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  try {
    return await new Promise<Pending | undefined>((resolve, reject) => {
      const tx = db.transaction('audio', 'readwrite')
      const table = tx.objectStore('audio')
      if (value) table.put(value, user)
      if (value === null) table.delete(user)
      let result: Pending | undefined
      const r = table.get(user)
      r.onsuccess = () => {
        if (r.result && Date.now() - r.result.created > 86400000) table.delete(user)
        else result = r.result
      }
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}
