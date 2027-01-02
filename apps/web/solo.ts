import { useCallback, useEffect, useRef, useState } from 'react'
import type { HubState, ClientMessage, Room } from '../../packages/contracts'
import type { GameOptions, Player } from '../../packages/game-sdk'
import { isCareerSave } from '../../packages/contracts/progress'
import type { SoloGame, SoloRequest, SoloReply } from './solo-protocol'
import { openSlot, readWorld, worldKey, type Slot } from './saves'

type Session = { base: HubState; room: Room; snapshot?: unknown }
const now = () => Date.now()

export function useSolo(
  online: HubState | undefined,
  notify: (text: string) => void,
  events: Set<(data: unknown) => void>,
) {
  const [session, setSession] = useState<Session>()
  const active = useRef<Worker | null>(null)
  const post = useCallback((request: SoloRequest) => active.current?.postMessage(request), [])
  const action = useCallback((data: unknown) => post({ type: 'action', data }), [post])
  const send = useCallback(
    (message: ClientMessage) => {
      if (message.type !== 'leave') return
      if (active.current) post({ type: 'leave' })
      else setSession(undefined)
    },
    [post],
  )
  useEffect(() => () => active.current?.terminate(), [])

  function startSolo(game: SoloGame, options: GameOptions) {
    const base = session?.base ?? online
    if (!base || base.room || base.party || active.current) return
    const { id, name, avatar, handle } = base.me
    const player: Player = { id, name, avatar, handle }
    const matchId = 'solo-' + Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
    const key = worldKey(id, game, false)
    const room: Room = {
      id: matchId,
      matchId,
      game,
      options,
      leader: id,
      phase: 'playing',
      privacy: 'private',
      members: [{ ...player, online: true, ready: true, waiting: false }],
      code: '',
      max: 1,
      requests: [],
      watching: {},
      expires: 0,
      startedAt: Date.now(),
    }
    let worker: Worker
    try {
      worker = new Worker(new URL('./solo.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      notify('Local play is unavailable here. Select Online room to play.')
      return
    }
    active.current = worker
    setSession({ base, room })
    let slot: Slot | undefined
    function close(failed: boolean) {
      worker.terminate()
      slot?.close()
      if (active.current !== worker) return
      active.current = null
      setSession(undefined)
      if (failed) notify('Local game stopped. Try Online room in game setup.')
    }
    worker.onerror = () => close(true)
    worker.onmessage = ({ data: m }: MessageEvent<SoloReply>) => {
      if (active.current !== worker) return
      switch (m.type) {
        case 'view':
          setSession({ base, room, snapshot: JSON.parse(m.json) })
          post({ type: 'received' })
          break
        case 'event':
          events.forEach((f) => f(m.data))
          break
        case 'progress':
          slot?.save(m.data)
          break
        case 'save':
          // A career follows the player. A world with everybody in it stays in this browser.
          if (isCareerSave(game)) {
            slot?.save(m.data)
            break
          }
          try {
            localStorage.setItem(key, JSON.stringify(m.data))
          } catch {
            notify('Could not save progress on this device.')
          }
          break
        case 'finish':
          worker.terminate()
          slot?.close()
          active.current = null
          setSession({ base, room: { ...room, phase: 'finished', results: m.scores } })
          break
        default:
          close(m.type === 'error')
      }
    }
    void openSlot(id, game, !!base.me.cloud, notify).then((opened) => {
      if (active.current !== worker) return opened.close()
      slot = opened
      const career = isCareerSave(game)
      post({
        type: 'start',
        game,
        options,
        player,
        matchId,
        save: career ? slot.data : readWorld(key),
        progress: career ? undefined : slot.data,
      })
    })
  }
  // Keep the hub connection for the return home. A disconnect must never pause local controls.
  return {
    startSolo,
    session: session && {
      state: { ...session.base, room: session.room },
      snapshot: session.snapshot,
      now,
      action,
      send,
      replay: () => startSolo(session.room.game as SoloGame, session.room.options),
      ping: 0,
      status: '',
    },
  }
}
