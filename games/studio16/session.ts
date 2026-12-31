import type { GameProps } from '../../packages/game-sdk'
import { Mic, encode, recovery, type Pending } from './capture'
import { VoiceRoom } from './voice'
import { uploadWav } from './upload'
import { monitorState } from './shared'
import { MixGraph, Scheduler, loadBank, render, peak, type Voice } from './audio'
import { download, midi, wav } from './format'
import {
  TRACKS,
  canExport,
  clamp,
  current,
  loopSize,
  position,
  tickRate,
  PPQ,
  uid,
  wrap,
  type Studio,
  type Take,
  type Note,
  type Track,
} from './shared'

export const keyboard = [
  'KeyA',
  'KeyW',
  'KeyS',
  'KeyE',
  'KeyD',
  'KeyF',
  'KeyT',
  'KeyG',
  'KeyY',
  'KeyH',
  'KeyU',
  'KeyJ',
  'KeyK',
  'KeyO',
  'KeyL',
  'KeyP',
  'Semicolon',
]
type Draft = {
  at: number
  armed: number
  start: number
  track: number
  rev: number
  notes: Note[]
  held: Map<number, Note>
}

export class Session {
  readonly c = new AudioContext({ latencyHint: 'interactive' })
  readonly bank = new Map<string, AudioBuffer>()
  readonly graph = new MixGraph(this.c, this.bank)
  readonly voice = new VoiceRoom(this)
  readonly clock = new Scheduler(this.graph)
  readonly controller = new AbortController()
  readonly mic = new Mic(this.c, () => {
    this.notice('Input disconnected. Trying to keep your take.')
    if (this.draft) void this.finish()
  })
  readonly voices = new Map<string, Voice>()
  readonly keys = new Map<string, number>()
  private seq = Date.now()
  private unsub: () => void
  private interval: number
  private loading = new Set<string>()
  private expected?: { id: string; index: number; data: ArrayBuffer }
  private midi?: MIDIAccess
  private startedArm = 0
  private waitingAt = 0
  private early = new Map<number, number>()
  private remoteStart = new Map<string, number>()
  private lastState?: Studio
  private lastMuted?: string[]
  private lastVolume = -1
  private deferred = new Set<Voice>()
  private jitterSamples: number[] = []
  private ping = -1
  pending?: Pending
  devices: MediaDeviceInfo[] = []
  input = ''
  mapping = [...keyboard]
  rebind = -1
  velocity = 0.8
  octave = 0
  metronome = false
  count = false
  sustain = false
  overdub = true
  latency = 35
  mode = 'direct'
  subdivision = 'beat'
  get upcoming() {
    return [...this.graph.voices]
      .filter((v) => v.start > this.c.currentTime + 0.045 && !v.scheduled)
      .sort((a, b) => a.start - b.start)[0]
  }
  compensation = 0
  ready = 0
  fallback = false
  uploading = false
  rendering = false
  draft?: Draft
  track = 0
  get s() {
    return this.props.state as Studio
  }
  get p() {
    return this.s.project
  }
  get me() {
    return this.props.me.id
  }
  get artist() {
    return this.s.artists[this.me]
  }
  get t() {
    return this.p.tracks[this.track]
  }
  get readOnly() {
    return this.p.listeners.includes(this.me)
  }
  get base() {
    return this.track === 3 ? 40 : [60, 36, 48, 60, 60, 60, 60, 60][this.track] + this.octave * 12
  }
  get midiReady() {
    return !!this.midi
  }
  get tick() {
    return current(this.s, this.props.now())
  }
  get jitter() {
    return Math.round(this.jitterSamples.reduce((s, a) => s + a, 0) / (this.jitterSamples.length || 1))
  }
  get stock() {
    return this.ready === 1 || this.fallback
  }
  get locked() {
    return this.uploading || !!this.waitingAt || !!this.artist?.recording || !!this.draft
  }
  get stopped() {
    return this.controller.signal.aborted
  }
  notice = (msg: string) => {
    if (!this.stopped) this.props.notify(msg)
  }
  send = (data: unknown) => {
    if (!this.stopped) this.props.send(data)
  }
  constructor(
    public props: GameProps,
    readonly repaint: () => void,
  ) {
    this.track = this.artist?.track ?? 0
    try {
      const stored = JSON.parse(localStorage.getItem('studio-keys') ?? 'null')
      if (stored?.length === keyboard.length) this.mapping = stored
    } catch {}
    this.unsub = props.subscribe(this.event)
    void recovery(this.me)
      .then((v) => {
        this.pending = v
      })
      .catch(() => {})
    void loadBank(this.c, this.bank, (n) => (this.ready = n), this.controller.signal).then((ok) => {
      if (this.stopped) return
      this.fallback = !ok
      this.syncAudioReady()
    })
    const { signal } = this.controller
    window.addEventListener('keydown', this.down, { signal })
    window.addEventListener('keyup', this.up, { signal })
    window.addEventListener('pointerdown', this.resume, { signal })
    window.addEventListener('blur', this.release, { signal })
    this.interval = window.setInterval(this.update, 28)
    this.update()
  }
  dispose() {
    this.voice.leave(false)
    this.release()
    this.controller.abort()
    this.unsub()
    clearInterval(this.interval)
    this.mic.close()
    if (this.midi) {
      this.midi.onstatechange = null
      this.midi.inputs.forEach((i) => (i.onmidimessage = null))
    }
    this.graph.silence(true)
    this.bank.clear()
    void this.c.close()
  }
  resume = () => {
    if (this.c.state === 'suspended') void this.c.resume()
  }
  private update = () => {
    const s = this.s
    if (this.lastState && this.lastState.transport.generation !== s.transport.generation) {
      for (const v of this.graph.voices) if (v.start > this.c.currentTime && !v.scheduled) v.off()
    }
    if (
      s !== this.lastState ||
      this.lastVolume !== this.props.volume ||
      this.lastMuted !== this.props.mutedIds
    ) {
      this.lastMuted = this.props.mutedIds
      this.voice.sync()
    }
    if (this.props.ping !== this.ping) {
      if (this.ping >= 0)
        this.jitterSamples = [...this.jitterSamples.slice(-15), Math.abs(this.ping - this.props.ping)]
      this.ping = this.props.ping
    }
    if (s !== this.lastState || this.lastVolume !== this.props.volume) {
      this.lastState = s
      this.lastVolume = this.props.volume
      this.graph.configure(monitorState(s).project, this.props.volume)
      if (this.mic.monitor?.gain.value) this.mic.monitor.gain.value = this.props.volume
      this.loadClips()
      if (this.expected) {
        const { index, id, data } = this.expected,
          t = this.p.tracks[index]
        if (this.pending?.data === data && [t, ...t.takes].some((t) => t.clips.some((c) => c.blob === id))) {
          this.pending = undefined
          this.expected = undefined
          void recovery(this.me, null).catch(() => {})
        }
      }
    }
    if (this.props.paused && this.keys.size) this.release()
    this.clock.update(monitorState(s), this.props.now(), this.metronome)
    const a = this.artist
    if (this.waitingAt && Date.now() - this.waitingAt > 5000) {
      this.abortArm()
      this.send({ type: 'cancel' })
      this.notice('Track reservation failed. Try again.')
    }
    if (a?.recording && a.armed !== this.startedArm) {
      this.startedArm = a.armed
      this.waitingAt = 0
      const at = wrap(Math.round(current(s, a.armed)), loopSize(this.p))
      const start = this.c.currentTime + (a.armed - this.props.now()) / 1000
      this.draft = {
        start,
        at,
        armed: a.armed,
        track: a.track,
        rev: this.p.tracks[a.track].rev,
        notes: [],
        held: new Map(),
      }
      for (const [pitch, velocity] of this.early) this.captureNote(pitch, velocity)
      this.early.clear()
    }
    if (!a?.recording) this.draft = undefined
    const d = this.draft
    if (
      d &&
      this.c.currentTime >=
        d.start +
          (loopSize(this.p) - (s.transport.loop ? 0 : d.at)) / tickRate(this.p) +
          (d.track >= 6 ? 0.06 : 0)
    )
      void this.finish()
    this.repaint()
  }
  private path = (id: string) => '/api/audio/' + this.props.matchId + '/' + id
  private reportedReady = false
  private failedClips = new Set<string>()
  private syncAudioReady() {
    const ready = this.stock && this.loading.size === 0
    if (ready === this.reportedReady) return
    this.reportedReady = ready
    this.send({ type: 'select', index: this.track, ready })
  }
  private loadClips() {
    const keep = new Set(this.p.tracks.flatMap((t) => t.clips.map((c) => c.blob)))
    if (this.s.challenge?.first) keep.add(this.s.challenge.first.blob)
    for (const key of this.bank.keys())
      if (/^[0-9a-f]{24}$/.test(key) && !keep.has(key)) this.bank.delete(key)
    keep.forEach((id) => {
      if (this.bank.has(id) || this.loading.has(id) || this.failedClips.has(id)) return
      this.loading.add(id)
      void fetch(this.path(id), { signal: this.controller.signal })
        .then((r) => r.arrayBuffer())
        .then((bytes) => this.c.decodeAudioData(bytes))
        .then((buf) => {
          if (!this.stopped) this.bank.set(id, buf)
        })
        .catch(() => {
          this.failedClips.add(id)
          this.notice('A take could not load. Rejoin to retry.')
        })
        .finally(() => {
          this.loading.delete(id)
          this.syncAudioReady()
        })
    })
    this.syncAudioReady()
  }
  private down = (e: KeyboardEvent) => {
    if (
      this.props.paused ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      (e.target as HTMLElement)?.closest?.('input,select,textarea,[contenteditable=true]')
    )
      return
    this.resume()
    if (this.rebind >= 0) {
      e.preventDefault()
      if (e.code !== 'Escape' && /^(Key[A-Z]|Digit\d|Semicolon|Comma|Period|Quote)$/.test(e.code)) {
        const at = this.mapping.indexOf(e.code)
        if (at >= 0) this.mapping[at] = this.mapping[this.rebind]
        this.mapping[this.rebind] = e.code
        try {
          localStorage.setItem('studio-keys', JSON.stringify(this.mapping))
        } catch {}
      }
      this.rebind = -1
      return
    }
    if (e.repeat) return
    if (e.code === 'Space' && !(e.target as HTMLElement)?.closest?.('button')) {
      e.preventDefault()
      this.transport(this.s.transport.playing || this.s.transport.waitingUntil ? 'pause' : 'play')
      return
    }
    const i = this.mapping.indexOf(e.code)
    if (i === -1 || this.track >= 6) return
    e.preventDefault()
    const pitch = this.base + (this.track === 3 ? i % 8 : i)
    this.keys.set(e.code, pitch)
    this.play(pitch)
  }
  private up = (e: KeyboardEvent) => {
    const pitch = this.keys.get(e.code)
    if (pitch !== undefined) {
      this.off(pitch)
      this.keys.delete(e.code)
    }
  }
  release = () => {
    for (const key of this.voices.keys()) if (key.startsWith('me:')) this.off(+key.slice(3))
    for (const v of this.deferred) v.off()
    this.deferred.clear()
    this.keys.clear()
  }
  panic = () => {
    this.release()
    this.graph.silence(true)
    this.voices.clear()
  }
  choose = (index: number) => {
    if (this.locked) return this.notice('Finish the take before switching tracks.')
    this.release()
    this.resume()
    if (index !== this.track && this.track >= 6) this.mic.close()
    this.track = index
    this.octave = 0
    this.send({ type: 'select', index, ready: this.reportedReady })
  }
  transport = (run: string, at?: number) => {
    this.resume()
    this.send({ type: 'transport', run, at })
  }
  edit = (take: Take, track = this.track, rev = this.p.tracks[track].rev, recording = false) =>
    this.send({ type: 'track', index: track, rev, notes: take.notes, clips: take.clips, recording })
  private key = (pitch: number, velocity: number) =>
    this.send({ type: 'key', index: this.track, pitch, velocity, when: this.props.now(), seq: ++this.seq })
  play = (pitch: number, velocity = this.velocity) => {
    if (this.readOnly || this.props.paused || this.track >= 6) return
    this.resume()
    if (this.track === 5 && !this.t.clips[0])
      return this.notice('Load a sample to play it on the keyboard.')
    if (this.voices.has('me:' + pitch)) this.off(pitch)
    const v = this.graph.play(this.p, this.track, pitch, velocity)
    if (v) this.voices.set('me:' + pitch, v)
    this.key(pitch, velocity)
    if (!this.count && this.waitingAt) this.early.set(pitch, velocity)
    this.captureNote(pitch, velocity)
  }
  private captureNote(pitch: number, velocity: number) {
    const d = this.draft
    const now = this.props.now()
    if (!d || d.notes.length >= 256 || (this.count && now < d.armed)) return
    // Keyboard input uses the shared clock. AudioContext.currentTime advances in render quanta.
    const at = wrap(
      Math.round(d.at + (Math.max(0, now - d.armed) / 1000) * tickRate(this.p)),
      loopSize(this.p),
    )
    const note = { id: uid(), author: this.me, at, original: at, velocity, duration: PPQ / 4, pitch }
    d.notes.push(note)
    if (this.voices.has('me:' + pitch)) d.held.set(pitch, note)
  }
  off = (pitch: number) => {
    const v = this.voices.get('me:' + pitch)
    if (v) {
      if (this.sustain) this.deferred.add(v)
      else if (v.index !== 3) v.off()
      this.voices.delete('me:' + pitch)
      this.key(pitch, 0)
    }
    const d = this.draft,
      n = d?.held.get(pitch)
    if (d && n) {
      const at = d.at + (Math.max(0, this.props.now() - d.armed) / 1000) * tickRate(this.p)
      const length = loopSize(this.p)
      const elapsed = at - n.at - (n.at < d.at ? length : 0)
      n.duration = this.track === 3 ? PPQ / 4 : clamp(Math.round(elapsed), 36, length)
      d.held.delete(pitch)
    }
  }
  private event = (e: any) => {
    if (e.type === 'rtc') {
      this.voice.receive(e)
      return
    }
    if (e.type === 'warn') {
      if (this.waitingAt) this.abortArm()
      this.notice(e.msg)
      return
    }
    if (e.type === 'saved') {
      this.notice(
        this.s.owner === this.me
          ? 'Project saved. Return with this profile to continue.'
          : 'Saved to the owner’s profile.',
      )
      return
    }
    if (e.type === 'panic') {
      for (const [k, v] of this.voices)
        if (k.startsWith(e.user + ':')) {
          v.off()
          this.voices.delete(k)
          this.remoteStart.delete(k)
        }
      return
    }
    if (e.type !== 'key' || e.user === this.me || this.props.mutedIds?.includes(e.user)) return
    const key = e.user + ':' + e.pitch,
      prev = this.voices.get(key)
    let when = this.c.currentTime + Math.max(0, e.when + this.latency - this.props.now()) / 1000
    if (!e.velocity) {
      const sent = this.remoteStart.get(key)
      if (prev && prev.index !== 3)
        prev.off(
          sent === undefined
            ? Math.max(prev.start + 0.08, when)
            : prev.start + clamp((e.when - sent) / 1000, 0.08, 12),
        )
      this.voices.delete(key)
      this.remoteStart.delete(key)
      return
    }
    prev?.off()
    if (this.mode === 'jam' && this.s.transport.playing) {
      const tick = position(this.s, this.props.now())
      const grid =
        this.subdivision === 'loop' ? loopSize(this.p) : this.subdivision === 'bar' ? this.p.meter * PPQ : PPQ
      when = this.c.currentTime + (Math.ceil((tick + 12) / grid) * grid - tick) / tickRate(this.p)
    }
    const v = this.graph.play(this.p, e.index, e.pitch, e.velocity, when)
    if (v) {
      this.voices.set(key, v)
      this.remoteStart.set(key, e.when)
    }
  }
  async midiOn() {
    try {
      const access = await navigator.requestMIDIAccess()
      if (this.stopped) return
      this.midi = access
      const connect = () =>
        access.inputs.forEach(
          (input) =>
            (input.onmidimessage = (event) => {
              if (this.props.paused || !event.data) return
              const [status, n, v] = event.data
              if (n < 12 || n > 108) return
              if ((status & 240) === 144 && v) this.play(n, v / 127)
              else if ([128, 144].includes(status & 240)) this.off(n)
            }),
        )
      access.onstatechange = () => {
        this.release()
        connect()
      }
      connect()
      this.notice('MIDI on · ' + access.inputs.size + (access.inputs.size === 1 ? ' input' : ' inputs'))
    } catch {
      this.notice('Could not enable MIDI in this browser.')
    }
  }
  async openMic() {
    this.resume()
    try {
      await this.mic.open(this.input)
      this.devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput')
      return !!this.mic.stream
    } catch (e) {
      this.notice(
        e instanceof Error && e.message.includes('HTTPS')
          ? e.message
          : 'Input unavailable. Check permissions and connection.',
      )
      return false
    }
  }
  private abortArm() {
    this.waitingAt = 0
    this.early.clear()
    this.mic.recorder?.port.postMessage(false)
    this.mic.chunks = []
  }
  record = async () => {
    this.resume()
    if (this.draft) return this.finish()
    if (this.locked || this.readOnly) return
    if (this.track === 5 && !this.t.clips.length) return this.notice('Load an audio sample first.')
    this.waitingAt = Infinity
    if (this.track >= 6) {
      if (!this.mic.stream && !(await this.openMic())) {
        this.abortArm()
        return
      }
      if (this.stopped || !this.waitingAt) return
      this.mic.start()
    }
    this.waitingAt = Date.now()
    this.send({ type: 'arm', index: this.track, count: this.count })
  }
  async finish() {
    const d = this.draft
    if (!d) return
    this.release()
    this.draft = undefined
    const e = this.t
    if (d.track < 6) {
      if (!d.notes.length) {
        this.send({ type: 'cancel' })
        this.notice('No new notes. Try A, S, D or the piano.')
        return
      }
      const notes = [...(this.overdub ? e.notes : []), ...d.notes]
      if (notes.length > 256) {
        this.send({ type: 'cancel' })
        this.notice('256-note limit. Start a new take.')
        return
      }
      this.edit({ notes, clips: e.clips }, d.track, d.rev, true)
      return
    }
    this.uploading = true
    try {
      const sec = clamp(this.c.currentTime - d.start, 0.1, loopSize(this.p) / tickRate(this.p))
      const data = await this.mic.stop(d.start + this.compensation / 1000, sec)
      await this.upload(data, e, d.track, d.at, true)
    } catch (e) {
      this.notice((e as Error).message)
      this.send({ type: 'cancel' })
    } finally {
      this.uploading = false
    }
  }
  async importSound(file: File) {
    if (file.size > 12 * 1024 * 1024) return this.notice('Choose a file up to 12 MB.')
    if (this.locked) return
    this.uploading = true
    try {
      const data = await encode(await this.c.decodeAudioData(await file.arrayBuffer()))
      await this.upload(data, this.t, this.track, 0, false)
    } catch {
      this.notice('Import failed. Try WAV or MP3.')
    } finally {
      this.uploading = false
    }
  }
  private async upload(data: ArrayBuffer, t: Track, index: number, at: number, recording: boolean) {
    const id = uid()
    this.pending = { name: TRACKS[index], data, created: Date.now() }
    try {
      await recovery(this.me, this.pending)
    } catch {
      this.notice('Local recovery storage full.')
    }
    const res = await uploadWav(this.path(id), data, this.controller.signal)
    if (!res.ok) throw new Error((await res.json()).error ?? 'Save failed. Keep your local copy.')
    const length = (data.byteLength - 44) / 48000
    const clip = { id: uid(), blob: id, author: this.me, at, length, offset: 0, fade: 0.005 }
    const clips = index === 5 ? [] : this.overdub ? [...t.clips] : []
    const first = Math.min(length, (loopSize(this.p) - at) / tickRate(this.p))
    if (index === 5 || length <= first || !recording) clips.push(clip)
    else {
      if (first > 0.001) clips.push({ ...clip, length: first })
      if (length - first > 0.001)
        clips.push({ ...clip, id: uid(), at: 0, length: length - first, offset: first })
    }
    if (clips.length > 16) throw new Error('16-clip limit. Download a copy and clear a track.')
    // Only discard the recoverable copy after the authoritative view includes the source.
    this.expected = { id, index, data }
    this.edit({ notes: t.notes, clips }, index, t.rev, recording)
  }
  async export(type: 'wav' | 'track' | 'midi') {
    const only = type === 'track' ? this.track : undefined
    if (
      !canExport(this.p, this.me, only) ||
      (type === 'midi' &&
        this.p.tracks.some((t) => t.notes.some((n) => n.author !== this.me && !this.p.exportOK[n.author])))
    )
      return this.notice('Each player must allow export of their tracks.')
    if (this.rendering) return
    if (type === 'midi') {
      download(midi(this.p), this.p.title + '.mid', 'audio/midi')
      return
    }
    if (!this.stock || this.p.tracks.some((t) => t.clips.some((c) => !this.bank.has(c.blob))))
      return this.notice('Still loading audio. Wait or rejoin.')
    this.rendering = true
    try {
      const buf = await render(this.p, this.bank, only)
      if (!this.stopped)
        download(wav(buf), this.p.title + (only === undefined ? '' : ' - ' + TRACKS[only]) + '.wav')
    } catch {
      this.notice('Could not export audio. Check available memory.')
    } finally {
      this.rendering = false
    }
  }
  get levels() {
    return this.graph.channels.map((c) => peak(c.level))
  }
}
