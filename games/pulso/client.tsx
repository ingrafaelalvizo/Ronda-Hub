import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { PixelStage } from '../common/pixel'
import { Desk } from './desk'
import { Overlay } from './hud'
import { scene } from './scene'
import './style.css'
import { Workbench } from './bench/Workbench'

export default function CircuitWorks(p: GameProps) {
  return p.state.workshop ? <Workbench {...p} /> : <Factory {...p} />
}

function Factory(p: GameProps) {
  const desk = useMemo(() => new Desk(p.state, p.options), [p.matchId]),
    build = useMemo(() => scene(desk), [desk])
  desk.props = p
  useSyncExternalStore(desk.listen, () => desk.version)
  useEffect(() => p.subscribe((e) => desk.event(e)), [desk, p.subscribe])
  useEffect(() => desk.take(p.state), [desk, p.state])
  useEffect(() => {
    // The stage leaves key combinations to the browser, so copy, paste and undo are read here.
    const key = (e: KeyboardEvent) => {
      if (
        !(e.ctrlKey || e.metaKey) ||
        desk.props.paused ||
        (e.target as Element)?.matches?.('input,textarea,select')
      )
        return
      if (desk.combo(e.code, e.shiftKey)) e.preventDefault()
    }
    // Stops the browser's scroll cursor on a middle click.
    const middle = (e: MouseEvent) => {
      if (e.button === 1 && (e.target as Element)?.matches?.('.cw canvas')) e.preventDefault()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('mousedown', middle)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('mousedown', middle)
    }
  }, [desk])
  return (
    <div className={'cw' + (p.reducedMotion ? ' is-calm' : '')}>
      <PixelStage p={p} build={build} />
      <Overlay desk={desk} p={p} />
    </div>
  )
}
