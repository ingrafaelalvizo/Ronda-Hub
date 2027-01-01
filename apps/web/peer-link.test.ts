import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { PeerLink, type PeerSignal } from './peer-link'

class Channel {
  label = 'ronda'
  ordered = true
  readyState = 'connecting'
  bufferedAmount = 0
  send = vi.fn()
  close = vi.fn()
  onopen?: () => void
  onclose?: () => void
  onmessage?: (event: { data: unknown }) => void
  open() {
    this.readyState = 'open'
    this.onopen?.()
  }
}
const peers: Peer[] = []
class Peer {
  channel = new Channel()
  remoteDescription?: RTCSessionDescriptionInit
  onicecandidate?: (event: { candidate: RTCIceCandidateInit }) => void
  ondatachannel?: (event: { channel: Channel }) => void
  constructor() {
    peers.push(this)
  }
  createDataChannel = vi.fn(() => this.channel)
  createOffer = async () => ({ type: 'offer', sdp: 'test offer' })
  createAnswer = async () => ({ type: 'answer', sdp: 'test answer' })
  // Deliberately deliver candidates before localDescription resolves.
  async setLocalDescription() {
    this.onicecandidate?.({ candidate: { candidate: 'candidate:1', sdpMid: '0' } })
  }
  async setRemoteDescription(s: RTCSessionDescriptionInit) {
    await Promise.resolve()
    this.remoteDescription = s
  }
  addIceCandidate = vi.fn(async () => {})
  close = vi.fn()
}
function side(host: boolean) {
  const options = {
    host,
    iceServers: [],
    message: vi.fn(),
    connected: vi.fn(),
    signal: vi.fn<(s: PeerSignal) => void>(),
  }
  const link = new PeerLink(options)
  return { link, ...options }
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('RTCPeerConnection', Peer)
  peers.length = 0
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('offers from creator only, trickles after SDP and opens a reliable ordered channel', async () => {
  const host = side(true),
    guest = side(false)
  expect(host.link.send('{}')).toBe(false)
  expect(host.signal).not.toHaveBeenCalled()
  host.signal.mockImplementation((s) => guest.link.receive(s))
  guest.signal.mockImplementation((s) => host.link.receive(s))
  await vi.advanceTimersByTimeAsync(0)
  expect(host.signal.mock.calls.map(([s]) => s.kind)).toEqual(['offer', 'ice'])
  expect(guest.signal.mock.calls.map(([s]) => s.kind)).toEqual(['answer', 'ice'])
  const [a, b] = peers
  expect(a.createDataChannel).toHaveBeenCalledWith('ronda', { ordered: true })
  expect(b.createDataChannel).not.toHaveBeenCalled()
  for (const peer of peers)
    expect(peer.addIceCandidate).toHaveBeenCalledExactlyOnceWith({ candidate: 'candidate:1', sdpMid: '0' })
  b.channel.open()
  b.ondatachannel!({ channel: b.channel })
  a.channel.open()
  expect(host.link.send('{"move":1}')).toBe(true)
  expect(guest.link.send('{"move":2}')).toBe(true)
  b.channel.onmessage!({ data: '{"move":1}' })
  b.channel.onmessage!({ data: 'á'.repeat(40000) })
  b.channel.onmessage!({ data: new ArrayBuffer(5) })
  expect(guest.message).toHaveBeenCalledExactlyOnceWith('{"move":1}')
  host.link.close()
  guest.link.close()
  for (const p of [host, guest]) expect(p.connected.mock.calls).toEqual([[true], [false]])
  for (const peer of peers) expect(peer.close).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

it('limits buffering, sends actions ahead of stale snapshots and falls back on error', async () => {
  const { link, connected } = side(true)
  await vi.advanceTimersByTimeAsync(0)
  const { channel } = peers[0]
  channel.open()
  channel.bufferedAmount = 65536
  expect(link.send('{"view":3}', true)).toBe(true)
  expect(channel.send).not.toHaveBeenCalled()
  expect(link.send('{"use":"E"}')).toBe(true)
  expect(channel.send).toHaveBeenCalledExactlyOnceWith('{"use":"E"}')
  expect(link.send('💡'.repeat(17000))).toBe(false)
  channel.send.mockImplementationOnce(() => {
    throw Error('lost')
  })
  expect(link.send('{}')).toBe(false)
  expect(connected.mock.calls).toEqual([[true], [false]])
  await vi.advanceTimersByTimeAsync(1000)
  expect(peers).toHaveLength(2)
  link.close()
  expect(vi.getTimerCount()).toBe(0)
})

it('times out, negotiates a new key and discards stale messages and malformed ICE', async () => {
  const host = side(true),
    guest = side(false)
  host.signal.mockImplementation((s) => guest.link.receive(s))
  await vi.advanceTimersByTimeAsync(16000)
  const [old, , next] = host.signal.mock.calls.map(([s]) => s)
  expect(old.key).not.toBe(next.key)
  expect(peers).toHaveLength(4)
  guest.link.receive(old)
  guest.link.receive({ key: next.key, kind: 'ice', value: '{' })
  guest.link.receive({ key: next.key, kind: 'ice', value: 'null' })
  guest.link.receive({ key: next.key, kind: 'ice', value: '{"candidate":"bad","sdpMid":{}}' })
  host.link.receive({ key: old.key, kind: 'answer', value: 'stale' })
  await vi.advanceTimersByTimeAsync(0)
  expect(peers).toHaveLength(4)
  expect(peers[2].remoteDescription).toBeUndefined()
  expect(peers[3].addIceCandidate).toHaveBeenCalledOnce()
  host.link.close()
  guest.link.close()
  expect(vi.getTimerCount()).toBe(0)
})

it('keeps the relay usable when WebRTC is unavailable or the room is closed before setup', async () => {
  const first = side(true)
  first.link.close()
  await vi.advanceTimersByTimeAsync(0)
  vi.stubGlobal('RTCPeerConnection', undefined)
  const second = side(true)
  await vi.advanceTimersByTimeAsync(0)
  expect(peers).toHaveLength(0)
  expect(second.link.send('{}')).toBe(false)
  expect(vi.getTimerCount()).toBe(0)
})
