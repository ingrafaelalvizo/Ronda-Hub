import { useEffect, useRef } from 'react'
import type { GameProps } from '../../packages/game-sdk'
export function useDesk(p: GameProps) {
  const audio = useRef<AudioContext | null>(null),
    last = useRef(0),
    master = useRef<GainNode | null>(null)
  useEffect(() => {
    const timer = setInterval(() => {
      const c = audio.current
      if (!c || p.paused || !p.volume || c.state !== 'running') return
      const notes = [0, 7, 12, 16, 14, 7, 5, 9, 12, 17, 16, 12]
      const freq = 164.81 * 2 ** (notes[Math.floor(p.now() / 620) % notes.length] / 12)
      tone(freq, 0.032, 0.72)
    }, 620)
    return () => clearInterval(timer)
  }, [p.paused, p.volume])
  useEffect(() => {
    if (master.current) master.current.gain.value = p.paused ? 0 : p.volume
  }, [p.volume, p.paused])
  useEffect(
    () => () => {
      void audio.current?.close()
      audio.current = null
    },
    [],
  )
  function ensure() {
    if (!window.AudioContext || !p.volume || p.paused) return
    if (!audio.current) {
      const c = (audio.current = new AudioContext())
      master.current = c.createGain()
      master.current.gain.value = p.volume
      master.current.connect(c.destination)
    }
    if (audio.current.state === 'suspended') void audio.current.resume()
    return audio.current
  }
  function tone(hz: number, gain = 0.07, length = 0.19) {
    const c = ensure()
    if (!c) return
    const o = c.createOscillator(),
      g = c.createGain(),
      t = c.currentTime
    o.frequency.value = hz
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    o.connect(g).connect(master.current!)
    o.start()
    o.stop(t + length + 0.01)
  }
  function scratch(speed: number) {
    const c = ensure()
    if (!c || c.currentTime - last.current < 0.047) return
    last.current = c.currentTime
    const buf = c.createBuffer(1, Math.round(c.sampleRate * 0.064), c.sampleRate),
      data = buf.getChannelData(0)
    for (let i = 0; i < data.length; i++)
      data[i] = (Math.random() - 0.5) * 0.12 * Math.sin((i * Math.PI) / data.length)
    const o = c.createBufferSource(),
      filter = c.createBiquadFilter()
    o.buffer = buf
    filter.type = 'bandpass'
    filter.frequency.value = Math.min(4700, 850 + 65 * speed)
    o.connect(filter).connect(master.current!)
    o.start()
  }
  return { scratch, tone }
}
