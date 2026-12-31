import { uid, type Signal, type Studio, type VoiceStatus } from './shared'
import type { GameProps } from '../../packages/game-sdk'

type Link = {
  id: string
  session: string
  pc: RTCPeerConnection
  sender?: RTCRtpSender
  input?: MediaStreamAudioSourceNode
  output?: GainNode
  level?: AnalyserNode
  failed?: boolean
  paused?: boolean
  player?: HTMLAudioElement
  timer?: number
}
type Control = {
  c: AudioContext
  me: string
  s: Studio
  props: GameProps
  stopped: boolean
  send: (data: unknown) => void
  resume: () => void
  notice: (msg: string) => void
}

// The live room never connects to a track bus, recorder, or offline mix.
// Only the status and the offer/answer cross the game socket.
export class VoiceRoom {
  readonly peers = new Map<string, Link>()
  private queue = new Map<string, Signal>()
  private generation = 0
  private local?: MediaStream
  private localSource?: MediaStreamAudioSourceNode
  private confirmed = false
  private acknowledgment?: number
  private enabled = false
  session = ''
  waiting = false
  level?: AnalyserNode
  echo = true
  constructor(private readonly x: Control) {}
  get live() {
    return !!this.local
  }
  get muted() {
    return !this.enabled && this.live
  }
  get available() {
    return typeof RTCPeerConnection !== 'undefined' && !!this.x.s.voiceAllowed
  }
  private publish() {
    const status: VoiceStatus | null = this.session
      ? { session: this.session, live: this.live, muted: this.muted }
      : null
    this.x.send({ type: 'voice', status })
  }
  join() {
    if (this.session || !this.available) return
    this.x.resume()
    this.session = uid()
    this.publish()
    this.acknowledgment = window.setTimeout(() => {
      if (this.session && !this.confirmed) {
        this.leave()
        this.x.notice('Channel timed out. Try again.')
      }
    }, 5000)
  }
  async broadcast(deviceId: string) {
    if (!this.session || !this.confirmed || this.waiting || this.live) return
    if (!navigator.mediaDevices) return this.x.notice('Use localhost or HTTPS for broadcasting.')
    const token = ++this.generation
    this.waiting = true
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          deviceId: deviceId ? { exact: deviceId } : undefined,
          echoCancellation: this.echo,
          noiseSuppression: this.echo,
          autoGainControl: false,
        },
      })
      if (this.x.stopped || !this.session || token !== this.generation) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      this.local = stream
      this.level = this.x.c.createAnalyser()
      this.level.fftSize = 1024
      this.localSource = this.x.c.createMediaStreamSource(stream)
      this.localSource.connect(this.level)
      stream.getAudioTracks()[0].onended = () => {
        this.stopMic()
        this.x.notice('Input disconnected. Broadcast ended.')
      }
      this.enabled = true
      this.publish()
      this.peers.forEach((p) => this.replace(p))
    } catch {
      if (token === this.generation) {
        this.stopMic()
        this.x.notice('Check microphone permissions and input. You can still listen.')
      }
    } finally {
      if (token === this.generation) this.waiting = false
    }
  }
  toggle() {
    if (!this.local) return
    this.enabled = !this.enabled
    for (const track of this.local.getAudioTracks()) track.enabled = this.enabled
    this.publish()
  }
  stopMic(notify = true) {
    this.generation++
    this.waiting = false
    this.enabled = false
    this.local?.getTracks().forEach((t) => {
      t.onended = null
      t.stop()
    })
    this.local = undefined
    this.localSource?.disconnect()
    this.localSource = undefined
    this.level?.disconnect()
    this.level = undefined
    this.peers.forEach((p) => this.replace(p))
    if (this.session && notify) this.publish()
  }
  leave(notify = true) {
    if (!this.session) return
    clearTimeout(this.acknowledgment)
    this.session = ''
    this.confirmed = false
    this.peers.forEach((p) => this.drop(p))
    this.queue.clear()
    this.stopMic(false)
    if (notify) this.publish()
  }
  mutePeer(p: Link) {
    p.paused = !p.paused
    this.updateVolume(p)
  }
  private updateVolume(p: Link) {
    if (p.output) p.output.gain.value = p.paused ? 0 : this.x.props.volume
  }
  private drop(p: Link) {
    clearTimeout(p.timer)
    p.pc.ontrack = null
    p.pc.onicegatheringstatechange = null
    p.pc.onconnectionstatechange = null
    p.pc.close()
    p.input?.disconnect()
    p.level?.disconnect()
    p.output?.disconnect()
    if (p.player) {
      p.player.pause()
      p.player.srcObject = null
    }
    this.peers.delete(p.id)
  }
  private replace(p: Link) {
    if (!p.sender) return
    void p.sender.replaceTrack(this.local?.getAudioTracks()[0] ?? null).catch(() => {
      p.failed = true
    })
  }
  private connect(id: string, session: string) {
    const pc = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle' })
    const p: Link = { id, session, pc }
    this.peers.set(id, p)
    pc.ontrack = ({ track }) => {
      if (track.kind !== 'audio') return
      const incoming = new MediaStream([track])
      // Keep the WebRTC sink active in Chromium. Only the separate gain node reaches the speakers.
      p.player = new Audio()
      p.player.muted = true
      p.player.srcObject = incoming
      void p.player.play().catch(() => {})
      p.input = this.x.c.createMediaStreamSource(incoming)
      p.output = this.x.c.createGain()
      p.level = this.x.c.createAnalyser()
      p.level.fftSize = 1024
      this.updateVolume(p)
      p.input.connect(p.level).connect(p.output).connect(this.x.c.destination)
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') p.failed = true
    }
    if (this.x.me < id) void this.negotiate(p)
  }
  private async negotiate(p: Link, signal?: Signal) {
    const { pc } = p
    try {
      if (signal) {
        await pc.setRemoteDescription({ type: signal.kind, sdp: signal.sdp })
        if (signal.kind === 'answer') return
        const audio = pc.getTransceivers()[0]
        audio.direction = 'sendrecv'
        p.sender = audio.sender
      } else {
        p.sender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender
      }
      this.replace(p)
      await pc.setLocalDescription(await (signal ? pc.createAnswer() : pc.createOffer()))
      // Gather host candidates in one SDP, avoiding a relay of individual address messages.
      const respond = () => {
        clearTimeout(p.timer)
        pc.onicegatheringstatechange = null
        const desc = pc.localDescription
        if (!desc || !this.session || this.peers.get(p.id) !== p) return
        this.x.send({
          type: 'rtc',
          target: p.id,
          recipient: p.session,
          session: this.session,
          kind: desc.type,
          sdp: desc.sdp,
        })
      }
      if (pc.iceGatheringState === 'complete') respond()
      else {
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') respond()
        }
        p.timer = window.setTimeout(respond, 2000)
      }
    } catch {
      p.failed = true
    }
  }
  receive(event: Signal) {
    if (!this.session || event.recipient !== this.session || event.target !== this.x.me) return
    this.queue.set(event.from, event)
    this.sync()
  }
  sync() {
    if (!this.session) return
    const state = this.x.s.voice
    if (!this.available) {
      this.leave()
      return
    }
    if (state[this.x.me]?.session !== this.session) {
      if (this.confirmed) this.leave()
      return
    }
    this.confirmed = true
    clearTimeout(this.acknowledgment)
    const permitted = (id: string) => !this.x.props.mutedIds?.includes(id)
    for (const p of this.peers.values()) {
      if (!permitted(p.id) || state[p.id]?.session !== p.session) this.drop(p)
      else this.updateVolume(p)
    }
    for (const [id, peer] of Object.entries(state)) {
      if (id === this.x.me || !permitted(id)) continue
      if (!this.peers.has(id)) {
        try {
          this.connect(id, peer.session)
        } catch {
          this.leave()
          this.x.notice('WebRTC unavailable. Track recording is available.')
          return
        }
      }
      const signal = this.queue.get(id)
      if (signal?.session === peer.session) {
        this.queue.delete(id)
        void this.negotiate(this.peers.get(id)!, signal)
      }
    }
  }
}
