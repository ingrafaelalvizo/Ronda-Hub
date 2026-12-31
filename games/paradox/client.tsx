import { useMemo, useRef, useSyncExternalStore } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { Stage, type World } from '../common/stage'
import { Hud } from '../common/ui'
import { Atlas } from './atlas'
import { Overlays } from './hud'
import { Link } from './link'
import { Scene } from './scene'
import { css } from './theme'
import type { View } from './wire'
import { Workbench } from './workbench'
import './style.css'

export default function ParadoxLab(p: GameProps) {
  const link = useMemo(() => new Link(), [p.matchId]),
    build = useMemo(() => (w: World) => new Scene(w, link).frame, [link]),
    overlay = useRef<HTMLDivElement>(null)
  useSyncExternalStore(link.watch, link.read)
  const v = p.state as View | undefined
  return (
    <div className={'arc px' + (p.reducedMotion ? ' is-calm' : '')}>
      <Stage p={p} build={build} />
      <div
        className="px-tags"
        ref={(el) => {
          overlay.current = el
          link.overlay = el
        }}
      />
      {v?.phase && (
        <Hud
          skin="glass"
          audio={link.audio}
          accent={css(v.phase === 'map' ? 0x46d9ff : (link.map?.hue ?? 0x46d9ff))}
        >
          {v.phase === 'map' && <Atlas p={p} v={v} />}
          {v.phase === 'edit' && <Workbench p={p} v={v} link={link} />}
          {v.phase !== 'map' && v.phase !== 'edit' && <Overlays p={p} v={v} link={link} />}
        </Hud>
      )}
    </div>
  )
}
