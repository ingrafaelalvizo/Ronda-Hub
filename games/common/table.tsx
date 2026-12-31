import { useEffect, useRef, useState } from 'react'
import type { GameProps } from '../../packages/game-sdk'
export function useTurn(p: GameProps, turn: string, deadline: number) {
  const [, tick] = useState(0)
  const audio = useRef<AudioContext | null>(null)
  useEffect(() => {
    const id = setInterval(() => tick((t) => t + 1), 300)
    return () => {
      clearInterval(id)
      void audio.current?.close()
    }
  }, [])
  function send(data: unknown) {
    if (p.paused) return
    p.send(data)
    if (p.volume && typeof AudioContext !== 'undefined') {
      const c = (audio.current ??= new AudioContext())
      void c.resume()
      for (const [i, hz] of [448, 672].entries()) {
        const o = c.createOscillator(),
          g = c.createGain(),
          t = c.currentTime + i * 0.055
        o.frequency.value = hz
        g.gain.setValueAtTime(p.volume * 0.06, t)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
        o.connect(g).connect(c.destination)
        o.start(t)
        o.stop(t + 0.18)
      }
    }
  }
  return { send, mine: p.me.id === turn, left: Math.max(0, Math.ceil((deadline - p.now()) / 1000)) }
}
