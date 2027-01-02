import type { ServerMessage } from '../../packages/contracts'
import { replaceableFrame } from '../../packages/contracts/hosting'

// A view is a complete snapshot, so a newer one replaces it. Each player has at most one waiting here and a
// few on the way. Without that limit a short network stall fills every buffer down the line, and the player
// then watches seconds of old moves. Events and lobby updates are always delivered.
const ahead = 9 // 300 to 450 ms of views

export function liveWriter(write: (json: string, complete?: () => void, relay?: boolean) => void) {
  let sending = false
  let sent = 0
  let seen: number | undefined // browsers from before this existed never answer
  const waiting = new Map<string, { scope: string; json: string }>()
  const clear = () => !sending && (seen === undefined || sent - seen < ahead)
  function put(json: string) {
    sending = true
    sent++
    // The number goes last, after a body that is already serialized.
    write(json.slice(0, -1) + ',"n":' + sent + '}', () => {
      sending = false
      next()
    })
  }
  function next() {
    while (waiting.size && clear()) {
      const [key, { json }] = waiting.entries().next().value!
      waiting.delete(key)
      put(json)
    }
  }
  function send(message: ServerMessage) {
    const json = JSON.stringify(message)
    const scope =
      message.type === 'view'
        ? message.matchId
        : message.type === 'peer' && replaceableFrame(message.data)
          ? message.roomId
          : message.type === 'game' && (message.data as { type?: string } | null)?.type === 'frame'
            ? message.matchId
            : undefined
    if (!scope) {
      if (message.type === 'state') {
        const room = message.state.room
        const current = room && (room.peerHost ? room.id : room.matchId)
        for (const [key, item] of waiting) if (item.scope !== current) waiting.delete(key)
      }
      write(json, undefined, message.type === 'peer')
      return
    }
    // A frame and a view of one match do not replace each other.
    const key = message.type === 'peer' ? message.data.slice(0, 14) : message.type
    if (clear()) {
      waiting.delete(key)
      put(json)
    } else waiting.set(key, { scope, json })
  }
  return Object.assign(send, {
    seen(n: number) {
      if (!Number.isSafeInteger(n) || n > sent || n <= (seen ?? -1)) return
      seen = n
      next()
    },
  })
}
