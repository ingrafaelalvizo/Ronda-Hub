import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Box, ChevronDown, Crosshair, Minus, Plus, RotateCw, Tags, Unplug } from 'lucide-react'
import { catalog, portType } from './engine'
import { pose } from './fittings'
import { createAssembly } from './rig'
import { cableColor } from './models'
import type { BenchProps } from './Canvas'

export function Assembly(props: BenchProps & { fallback: () => void }) {
  const { selected, tool, pick, send, readonly, s, tip, trial } = props
  const [labels, mark] = useState(true),
    [wires, show] = useState(true)
  const [start, begin] = useState<{ id: number; out: number; name: string }>()
  const canvas = useRef<HTMLCanvasElement>(null),
    names = useRef<HTMLDivElement>(null),
    api = useRef<ReturnType<typeof createAssembly>>(undefined)
  const view = useRef({ ...props, labels, wires, connecting: false })
  view.current = { ...props, labels, wires, connecting: !!start }
  useEffect(() => {
    try {
      api.current = createAssembly(canvas.current!, names.current!, () => view.current)
    } catch {
      props.fallback()
    }
    return () => api.current?.dispose()
  }, [])
  useEffect(() => {
    begin(undefined)
  }, [s.epoch, s.viewing, readonly, tool])
  useEffect(() => {
    function clear(e: KeyboardEvent) {
      if (e.key === 'Escape') begin(undefined)
    }
    window.addEventListener('keydown', clear)
    return () => window.removeEventListener('keydown', clear)
  }, [])
  const part = s.board.parts.find((p) => p.id === selected)
  const spec = part && catalog[part.kind]
  const from = s.board.parts.find((q) => q.id === start?.id)
  const first = from && start
  const busy = !!tool || !!first
  const on = (id: number) => {
    pick(id)
    const part = s.board.parts.find((p) => p.id === id)
    if (!first && (!readonly || trial) && part && part.kind !== 'battery' && catalog[part.kind].toggle)
      send({ type: 'flip', id })
  }
  const tint = (name: string) =>
    ({ '--port': '#' + cableColor(name).toString(16).padStart(6, '0') }) as CSSProperties
  return (
    <div className="wb-assembly">
      <canvas ref={canvas} aria-label="3D assembly bench" onContextMenu={(e) => e.preventDefault()} />
      <div className="wb-names" ref={names}>
        {s.board.parts.map((n) => {
          const item = catalog[n.kind],
            r = s.readings[n.id]
          const guide = tip && (tip.from === n.id || tip.to === n.id)
          if (!labels && selected !== n.id && !guide && !first) return null
          const target =
            first && n.id !== first.id && item.inputs.some((i) => portType(i) === portType(first.name))
          return (
            <div key={n.id} data-part={n.id} data-kind={n.kind}>
              <button
                className={'wb-device' + (guide || target ? ' guided' : '') + (r?.active ? ' hot' : '')}
                aria-pressed={selected === n.id}
                aria-label={item.label + ' ' + (item.toggle ?? 'inspect')}
                title={item.info}
                onClick={() => on(n.id)}
                disabled={!!tool}
              >
                {item.label}
                {item.toggle && <i>{n.on ? 'ON' : 'OFF'}</i>}
              </button>
            </div>
          )
        })}
      </div>
      <div className="wb-views">
        <button aria-label="Toggle labels" title="Labels" aria-pressed={labels} onClick={() => mark(!labels)}>
          <Tags />
        </button>
        <button aria-label="Show cables" title="Cables" aria-pressed={wires} onClick={() => show(!wires)}>
          <Unplug />
        </button>
        <button aria-label="Top view" title="Top view" onClick={() => api.current?.top()}>
          <ChevronDown />
        </button>
        <button aria-label="Perspective view" title="Reset view" onClick={() => api.current?.reset()}>
          <Box />
        </button>
        <button aria-label="Zoom out" onClick={() => api.current?.zoom(1.2)}>
          <Minus />
        </button>
        <button aria-label="Zoom in" onClick={() => api.current?.zoom(0.82)}>
          <Plus />
        </button>
        <button aria-label="Fit design" title="Fit design · F" onClick={() => api.current?.fit()}>
          <Crosshair />
        </button>
      </div>
      {!s.board.parts.length && !tool && (
        <div className="wb-blank">
          <Plus />
          Pick a part and click the bench
        </div>
      )}
      <div className="wb-mount">
        {busy && (
          <button
            className="wb-gold"
            onClick={() => {
              props.cancel()
              begin(undefined)
            }}
          >
            {first
              ? catalog[from!.kind].label + ' · ' + first.name + ' → pick a part, then its input'
              : tool
                ? 'Place ' + catalog[tool].label + ' · R to rotate'
                : ''}{' '}
            · Esc
          </button>
        )}
        {part && spec && !tool && !readonly && (
          <div className="wb-terminals">
            <button onClick={() => api.current?.rotate()} title="Rotate · R" aria-label="Rotate part">
              <RotateCw />
              {pose(part).turn * 90}°
            </button>
            {spec.inputs.map((name, i) => {
              const w = s.board.wires.find((q) => q.to === part.id && q.input === i)
              const match = first && first.id !== part.id && portType(first.name) === portType(name)
              return (
                <button
                  key={i}
                  style={tint(name)}
                  disabled={!match && !w}
                  className={'wb-pin' + (match ? ' match' : '')}
                  aria-label={spec.label + ' in ' + name + ' ' + (i + 1)}
                  title={match ? 'Connect ' + name : w ? 'Disconnect ' + name : 'Choose an output first'}
                  onClick={() => {
                    if (match && first) {
                      send({ type: 'wire', wire: { from: first.id, out: first.out, to: part.id, input: i } })
                      begin(undefined)
                    } else if (w) send({ type: 'cut', to: part.id, input: i })
                  }}
                >
                  <i />
                  {name}
                  {w && !match ? <Unplug /> : ' ←'}
                </button>
              )
            })}
            {spec.outputs.map((name, i) => (
              <button
                key={name + i}
                style={tint(name)}
                className="wb-pin"
                aria-pressed={part.id === first?.id && first?.out === i}
                aria-label={spec.label + ' out ' + name + ' ' + (i + 1)}
                title={'Start cable from ' + name}
                onClick={() => begin({ id: part.id, out: i, name })}
              >
                {name} → <i />
              </button>
            ))}
          </div>
        )}
        {!busy && !part && s.board.parts.length > 0 && (
          <small>Drag a part to move · Drag the mat to orbit · Right drag to pan</small>
        )}
      </div>
    </div>
  )
}
