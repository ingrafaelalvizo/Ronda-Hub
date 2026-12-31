import { soloEngine } from './solo-engine'
import type { SoloReply, SoloRequest } from './solo-protocol'

let engine: Awaited<ReturnType<typeof soloEngine>> | undefined
let timer: ReturnType<typeof setInterval> | undefined
let closed = false
function send(reply: SoloReply) {
  if (closed) return
  self.postMessage(reply)
  if (reply.type === 'finish' || reply.type === 'error' || reply.type === 'closed') {
    closed = true
    clearInterval(timer)
    self.close()
  }
}
self.onmessage = async ({ data }: MessageEvent<SoloRequest>) => {
  try {
    if (data.type === 'start') {
      engine = await soloEngine(data, send)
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
    } else if (data.type === 'action') engine?.action(data.data)
    else if (data.type === 'received') engine?.received()
    else {
      engine?.leave()
      send({ type: 'closed' })
    }
  } catch {
    send({ type: 'error' })
  }
}
