import { useEffect, useState } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { Sound } from '../common/audio'
import { Coins, Clock3 } from 'lucide-react'
import { Chip } from '../blackjack/cards'
import { denominations, money } from '../blackjack/rules'
import '../blackjack/table.css'
import './table.css'

export function useTable(p: GameProps) {
  const [sound] = useState(() => new Sound())
  useEffect(() => {
    sound.music('lofi', 0.38)
    return () => sound.close()
  }, [sound])
  useEffect(() => sound.volume(p.paused ? 0 : p.volume), [p.volume, p.paused, sound])
  return {
    sound,
    attrs: {
      inert: p.paused,
      'data-still': p.reducedMotion,
      onPointerDownCapture: () => sound.unlock(),
      onKeyDownCapture: () => sound.unlock(),
    },
  }
}
export function Timer({ until, now }: { until: number; now: () => number }) {
  const [, refresh] = useState(0)
  useEffect(() => {
    if (!until) return
    const h = window.setInterval(() => refresh((x) => x + 1), 250)
    return () => window.clearInterval(h)
  }, [until])
  if (!until) return null
  const seconds = Math.max(0, Math.ceil((until - now()) / 1000))
  return (
    <span className="cs-clock" data-urgent={seconds <= 5}>
      <Clock3 size={16} />
      {seconds}s
    </span>
  )
}
export function Bank({ bank }: { bank: number }) {
  return (
    <div className="cs-bank">
      <Coins />
      <div>
        <small>Play money</small>
        <strong>{money(bank)}</strong>
      </div>
    </div>
  )
}
export function Rack({
  value,
  set,
  bank,
  disabled = false,
  drag = false,
}: {
  value: number
  set: (n: number) => void
  bank: number
  disabled?: boolean
  drag?: boolean
}) {
  return (
    <div className="cs-rack">
      {denominations.map((n) => (
        <button
          key={n}
          aria-label={'Select ' + money(n)}
          aria-pressed={value === n}
          disabled={disabled || n > bank}
          onClick={() => set(n)}
          draggable={drag}
          onDragStart={(e) => {
            e.dataTransfer.setData('text/plain', String(n))
            e.dataTransfer.effectAllowed = 'copy'
            set(n)
          }}
        >
          <Chip amount={n} />
        </button>
      ))}
    </div>
  )
}
