import { useEffect, useRef, useState } from 'react'
import type { GameProps } from '../../packages/game-sdk'
export function useScene(props: GameProps, hz = 12) {
  const context = useRef<AudioContext | null>(null)
  const [n, refresh] = useState(0)
  useEffect(() => {
    const id = setInterval(() => refresh((n) => n + 1), 1000 / hz)
    return () => {
      clearInterval(id)
      void context.current?.close()
      context.current = null
    }
  }, [hz])
  function sound(tone = 540) {
    if (!props.volume || props.paused || !window.AudioContext) return
    const c = (context.current ??= new AudioContext())
    if (c.state === 'suspended') void c.resume()
    const o = c.createOscillator(),
      g = c.createGain(),
      t = c.currentTime
    o.type = 'sine'
    o.frequency.value = tone
    o.frequency.exponentialRampToValueAtTime(tone * 1.45, t + 0.13)
    g.gain.value = 0.12 * props.volume
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26)
    o.connect(g).connect(c.destination)
    o.start(t)
    o.stop(t + 0.28)
  }
  return { time: props.now(), frame: n, sound }
}
export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export function clock(ms: number) {
  const n = Math.max(0, Math.ceil(ms / 1000))
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
}
