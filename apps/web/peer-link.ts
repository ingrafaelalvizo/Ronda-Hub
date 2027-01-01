export type PeerSignal = { key: string; kind: 'offer' | 'answer' | 'ice'; value: string }

type Options = {
  host: boolean
  signal: (signal: PeerSignal) => void
  message: (json: string) => void
  connected: (ready: boolean) => void
  iceServers: RTCIceServer[]
}

type Attempt = {
  key: string
  pc: RTCPeerConnection
  channel?: RTCDataChannel
  sent: boolean
  answered: boolean
  incoming: RTCIceCandidateInit[]
  outgoing: string[]
  received: number
}

const label = 'ronda'
const maxFrame = 64 * 1024
const encoder = new TextEncoder()
function fits(s: string, max = maxFrame) {
  return s.length <= max && (s.length * 3 <= max || encoder.encode(s).length <= max)
}

// One link per guest. Only the room creator makes offers, including after a failure.
// The caller keeps the website relay available throughout negotiation.
export class PeerLink {
  private attempt?: Attempt
  private ready = false
  private closed = false
  private delay = 1000
  private timer?: ReturnType<typeof setTimeout>
  private retired = new Set<string>()

  constructor(private options: Options) {
    if (options.host)
      queueMicrotask(() => {
        if (!this.attempt) this.retry()
      })
  }

  retry() {
    if (!this.options.host || this.closed || this.ready || typeof RTCPeerConnection === 'undefined') return
    const key = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('')
    this.start(key)
  }

  private start(key: string, offer?: string) {
    this.drop()
    if (this.closed || typeof RTCPeerConnection === 'undefined') return
    try {
      const pc = new RTCPeerConnection({ iceServers: this.options.iceServers })
      const a: Attempt = { key, pc, received: 0, incoming: [], outgoing: [], sent: false, answered: false }
      this.attempt = a
      this.timer = setTimeout(() => this.fail(a), 15000)
      pc.onconnectionstatechange = () => {
        if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) this.fail(a)
      }
      pc.onicecandidate = ({ candidate }) => {
        if (!candidate || this.attempt !== a) return
        const value = JSON.stringify(candidate)
        if (value.length > 2048) return
        // The remote side must get the offer before it knows this connection's key.
        if (a.sent) this.options.signal({ key, kind: 'ice', value })
        else a.outgoing.push(value)
      }
      if (this.options.host) this.attach(a, pc.createDataChannel(label, { ordered: true }))
      else pc.ondatachannel = ({ channel }) => this.attach(a, channel)
      void this.negotiate(a, offer)
    } catch {
      this.fail(this.attempt)
    }
  }

  private async negotiate(a: Attempt, remote?: string) {
    const { pc, key } = a
    try {
      if (remote) {
        await pc.setRemoteDescription({ type: this.options.host ? 'answer' : 'offer', sdp: remote })
        if (this.attempt !== a) return
        for (const candidate of a.incoming) this.add(a, candidate)
        a.incoming.length = 0
        if (this.options.host) return
      }
      const description = this.options.host ? await pc.createOffer() : await pc.createAnswer()
      if (this.attempt !== a) return
      await pc.setLocalDescription(description)
      if (this.attempt !== a) return
      this.options.signal({ key, kind: this.options.host ? 'offer' : 'answer', value: description.sdp! })
      a.sent = true
      for (const value of a.outgoing) this.options.signal({ key, kind: 'ice', value })
      a.outgoing.length = 0
    } catch {
      this.fail(a)
    }
  }

  private add(a: Attempt, candidate: RTCIceCandidateInit) {
    // One unusable network address must not discard the rest of the candidate pairs.
    void a.pc.addIceCandidate(candidate).catch(() => {})
  }

  receive(s: PeerSignal) {
    if (
      this.closed ||
      !s ||
      typeof s.key !== 'string' ||
      !/^[a-f0-9]{24}$/.test(s.key) ||
      typeof s.value !== 'string' ||
      !s.value ||
      s.value.length > 16384
    )
      return
    const a = this.attempt
    if (s.kind === 'offer') {
      if (!this.options.host && a?.key !== s.key && !this.retired.has(s.key)) this.start(s.key, s.value)
      return
    }
    if (!a || a.key !== s.key) return
    if (s.kind === 'answer' && this.options.host && a.sent && !a.answered) {
      a.answered = true
      void this.negotiate(a, s.value)
    } else if (s.kind === 'ice' && s.value.length <= 2048 && a.received++ < 64) {
      let candidate: RTCIceCandidateInit
      try {
        candidate = JSON.parse(s.value)
      } catch {
        return
      }
      if (
        typeof candidate?.candidate !== 'string' ||
        (candidate.sdpMid != null && typeof candidate.sdpMid !== 'string') ||
        (candidate.sdpMLineIndex != null && !Number.isInteger(candidate.sdpMLineIndex)) ||
        (candidate.usernameFragment != null && typeof candidate.usernameFragment !== 'string')
      )
        return
      if (a.pc.remoteDescription) this.add(a, candidate)
      else a.incoming.push(candidate)
    }
  }

  private attach(a: Attempt, channel: RTCDataChannel) {
    if (
      this.attempt !== a ||
      a.channel ||
      channel.label !== label ||
      !channel.ordered ||
      channel.maxPacketLifeTime != null ||
      channel.maxRetransmits != null
    ) {
      channel.close()
      return
    }
    a.channel = channel
    const open = () => {
      if (this.attempt !== a || this.ready) return
      clearTimeout(this.timer)
      this.delay = 1000
      this.ready = true
      this.options.connected(true)
    }
    channel.onopen = open
    channel.onclose = channel.onerror = () => this.fail(a)
    channel.onmessage = ({ data }) => {
      if (this.attempt === a && typeof data === 'string' && fits(data)) this.options.message(data)
    }
    if (channel.readyState === 'open') open()
  }

  send(json: string, replaceable = false) {
    const a = this.attempt,
      channel = a?.channel
    if (!a || !this.ready || channel?.readyState !== 'open') return false
    if (!fits(json, Math.min(a.pc.sctp?.maxMessageSize || maxFrame, maxFrame))) return false
    if (replaceable && channel.bufferedAmount >= maxFrame) return true
    if (channel.bufferedAmount >= 4 * maxFrame) return false
    try {
      channel.send(json)
      return true
    } catch {
      this.fail(a)
      return false
    }
  }

  private fail(a?: Attempt) {
    if (this.closed || a !== this.attempt) return
    this.drop()
    if (!this.options.host || this.closed) return
    this.timer = setTimeout(() => this.retry(), this.delay)
    this.delay = Math.min(60000, this.delay * 2)
  }

  private drop() {
    clearTimeout(this.timer)
    const a = this.attempt
    if (!a) return
    this.attempt = undefined
    if (!this.options.host) {
      this.retired.add(a.key)
      if (this.retired.size > 32) this.retired.delete(this.retired.values().next().value!)
    }
    a.pc.onconnectionstatechange = a.pc.onicecandidate = a.pc.ondatachannel = null
    if (a.channel) {
      a.channel.onmessage = a.channel.onopen = a.channel.onerror = a.channel.onclose = null
      a.channel.close()
    }
    a.pc.close()
    if (this.ready) {
      this.ready = false
      this.options.connected(false)
    }
  }

  close() {
    this.closed = true
    this.drop()
  }
}
