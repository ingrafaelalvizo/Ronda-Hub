import type { ServerMessage } from '../../packages/contracts'
import { replaceableFrame } from '../../packages/contracts/hosting'

// A view is a complete, replaceable snapshot. Keep one write and at most the latest
// waiting view per player. Events and lobby updates must always be delivered.
export function liveWriter(write: (json: string, complete?: () => void, relay?: boolean) => void) {
  let sending = false
  let pending: { scope: string; json: string } | undefined
  function writeView(json: string) {
    sending = true
    write(json, () => {
      sending = false
      const next = pending
      pending = undefined
      if (next) writeView(next.json)
    })
  }
  return (message: ServerMessage) => {
    const json = JSON.stringify(message)
    const scope =
      message.type === 'view'
        ? message.matchId
        : message.type === 'peer' && replaceableFrame(message.data)
          ? message.roomId
          : undefined
    if (!scope) {
      if (message.type === 'state') {
        const room = message.state.room
        if (!room?.matchId || pending?.scope !== (room.peerHost ? room.id : room.matchId)) pending = undefined
      }
      write(json, undefined, message.type === 'peer')
    } else if (sending) pending = { scope, json }
    else writeView(json)
  }
}
