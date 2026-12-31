import type { ServerMessage } from '../../packages/contracts'

// A view is a complete, replaceable snapshot. Keep one write and at most the latest
// waiting view per player. Events and lobby updates must always be delivered.
export function liveWriter(write: (json: string, complete?: () => void) => void) {
  let sending = false
  let pending: { matchId: string; json: string } | undefined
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
    if (message.type !== 'view') {
      if (message.type === 'state' && pending?.matchId !== message.state.room?.matchId) pending = undefined
      write(json)
    } else if (sending) pending = { matchId: message.matchId, json }
    else writeView(json)
  }
}
