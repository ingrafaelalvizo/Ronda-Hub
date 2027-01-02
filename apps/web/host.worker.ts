import { hostEngine } from './host-engine'
import type { HostReply, HostRequest, HostStart } from './host-protocol'

let engine: Awaited<ReturnType<typeof hostEngine>> | undefined
let loading: HostStart | undefined
let timer: ReturnType<typeof setInterval> | undefined
let closed = false
function send(reply: HostReply) {
  if (closed) return
  self.postMessage(reply)
  if (reply.type === 'finish' || reply.type === 'error' || reply.type === 'closed') {
    closed = true
    clearInterval(timer)
    self.close()
  }
}

self.onmessage = async ({ data }: MessageEvent<HostRequest>) => {
  try {
    if (closed) return
    if (data.type === 'start') {
      if (engine || loading) return
      loading = data
      engine = await hostEngine(loading, send)
      loading = undefined
      if (closed) return
      let last = performance.now()
      timer = setInterval(() => {
        const now = performance.now()
        try {
          engine?.advance(now - last)
        } catch {
          send({ type: 'error' })
        }
        last = now
      }, 8)
    } else if (data.type === 'players') {
      // The simulation reads this roster after the dynamic import resolves.
      // Gameplay begins after the first view, with the current members only.
      if (loading) {
        loading.players = data.players
        loading.saves = { ...loading.saves, ...data.saves }
        loading.watching = data.watching
      } else engine?.players(data.players, data.saves, data.watching)
    } else if (data.type === 'action') engine?.action(data.id, data.data)
    else if (data.type === 'received') engine?.received(data.id)
    else if (data.type === 'refresh') engine?.refresh(data.id)
    else {
      engine?.leave()
      send({ type: 'closed' })
    }
  } catch {
    send({ type: 'error' })
  }
}
