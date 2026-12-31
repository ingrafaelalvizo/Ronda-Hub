import { useRef, useState, useEffect } from 'react'
import { Flower2, Paintbrush, RotateCw, Lightbulb, Undo2, Trash2, Download, ArrowRight } from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { useScene, download } from '../arts/play'
import Sketch from '../arts/Sketch'
import { flood, paints, flowers, season, type Garden } from './model'
import { landscape, geometry } from './garden'
import './jardin.css'
export default function Jardin(p: GameProps) {
  const s = p.state as Garden
  return s ? <Field key={s.key} {...p} g={s} /> : null
}
function Field(p: GameProps & { g: Garden }) {
  const { g } = p
  const ref = useRef<HTMLCanvasElement>(null)
  const [tool, choose] = useState(g.free ? 'plant' : 'turn'),
    [color, pick] = useState(0),
    [width, pen] = useState(9),
    [hover, setHover] = useState(-1)
  const { sound, time } = useScene(p, 20)
  useEffect(() => {
    if (ref.current) landscape(ref.current, g, p.reducedMotion ? 0 : time, hover)
  }, [g, time, hover])
  const { cell, left, top } = geometry(g),
    wet = flood(g)
  const buds = g.tiles.filter((t) => t.target >= 0)
  const complete = g.tiles.filter(
    (t, i) => wet.has(i) && t.pigment >= 0 && (g.free || t.pigment === t.target),
  ).length
  const allWet = g.tiles.every((t, i) => t.target < 0 || wet.has(i))
  const emit = (type: string, data = {}) => {
    if (!p.paused) p.send({ type, key: g.key, ...data })
  }
  function act(i: number) {
    const t = g.tiles[i]
    if (p.paused) return
    if (tool === 'turn') {
      sound(wet.has(i) ? 590 : 310)
      emit('turn', { index: i, shape: t.shape })
    } else {
      if (!wet.has(i)) return p.notify('Lleva agua al brote antes de pintarlo.')
      if (t.target === -1 && !g.free) return p.notify('Busca una pieza con un brote numerado.')
      if (!g.free && t.target !== color) p.notify('Busca el pigmento ' + (t.target + 1) + ' para esta flor.')
      sound(440 + color * 70)
      emit('paint', { index: i, color })
    }
  }
  function save() {
    const image = document.createElement('canvas')
    image.width = 1600
    image.height = 1000
    const ctx = image.getContext('2d')!
    ref.current?.parentElement
      ?.querySelectorAll('canvas')
      .forEach((el) => ctx.drawImage(el, 0, 0, 1600, 1000))
    image.toBlob((blob) => {
      if (blob) download(blob, 'jardin-compartido.png')
    })
  }
  return (
    <section className="garden">
      <main>
        <aside>
          <small>Jardín compartido</small>
          <h1>{g.free ? 'Prado libre' : season[g.level]}</h1>
          <b>
            {g.free
              ? complete + ' flores'
              : g.level +
                1 +
                ' / ' +
                (g.final && g.level === 0 ? '1' : '3') +
                ' jardines · ' +
                complete +
                ' de ' +
                buds.length +
                ' flores'}
          </b>
          <p>
            {g.done
              ? '¡Todo floreció! Añade tus últimos trazos y guarda una postal.'
              : g.free
                ? 'Elige un pigmento y toca cualquier casilla para plantar una flor.'
                : allWet
                  ? '¡Ya hay agua! Selecciona un color y pinta los brotes con el mismo número.'
                  : 'Gira las piezas para llevar el agua de la fuente a cada brote. Luego pinta según su número.'}
          </p>
          <div className="garden-tools">
            {!g.free && (
              <button aria-pressed={tool === 'turn'} disabled={g.done} onClick={() => choose('turn')}>
                <RotateCw />
                Girar acequias
              </button>
            )}
            <button aria-pressed={tool === 'plant'} disabled={g.done} onClick={() => choose('plant')}>
              <Flower2 />
              {g.free ? 'Plantar flores' : 'Pintar brotes'}
            </button>
            <button aria-pressed={tool === 'brush'} onClick={() => choose('brush')}>
              <Paintbrush />
              Dibujo libre
            </button>
          </div>
          <div className="garden-palette">
            {paints.map((c, i) => (
              <button
                aria-label={flowers[i]}
                title={flowers[i]}
                key={c}
                style={{ background: c }}
                aria-pressed={color === i}
                onClick={() => {
                  pick(i)
                  if (g.done) choose('brush')
                  else if (tool !== 'brush') choose('plant')
                }}
              >
                {i + 1}
              </button>
            ))}
          </div>
          {tool === 'brush' && (
            <div className="garden-tools">
              {[4, 9, 20, 38].map((w) => (
                <button key={w} aria-pressed={w === width} onClick={() => pen(w)}>
                  {w}
                </button>
              ))}
              <button title="Deshacer mi trazo" onClick={() => emit('undo')}>
                <Undo2 />
              </button>
              <button
                title="Borrar mis trazos"
                onClick={() => {
                  if (confirm('¿Quitar tus trazos?')) emit('clear')
                }}
              >
                <Trash2 />
              </button>
            </div>
          )}
          {!g.done && !allWet && !g.free && (
            <button onClick={() => emit('hint')}>
              <Lightbulb />
              Resolver una pieza
            </button>
          )}
          <button onClick={save}>
            <Download />
            Guardar postal
          </button>
          {(g.done || g.free) && g.host === p.me.id && (
            <button
              className="garden-next"
              disabled={g.free && !g.steps && !g.strokes.length}
              onClick={() => emit('next')}
            >
              {g.final ? 'Terminar' : 'Siguiente jardín'}
              <ArrowRight />
            </button>
          )}
        </aside>
        <div className="garden-world">
          <canvas ref={ref} width="1600" height="1000" aria-label={season[g.level]} />
          <Sketch
            strokes={g.strokes.map((s) => s.line)}
            color={paints[color]}
            width={width}
            onAdd={tool === 'brush' ? (line) => emit('line', { line }) : undefined}
          />
          {tool !== 'brush' &&
            !g.done &&
            g.tiles.map(
              (t, i) =>
                i !== g.source && (
                  <button
                    key={i}
                    aria-label={'Pieza ' + (i + 1) + (t.target >= 0 ? ' · ' + flowers[t.target] : '')}
                    onClick={() => act(i)}
                    onPointerEnter={() => setHover(i)}
                    onPointerLeave={() => setHover(-1)}
                    style={{
                      left: (left + (i % g.w) * cell) / 9 + '%',
                      top: (top + Math.floor(i / g.w) * cell) / 5.625 + '%',
                      width: cell / 9 + '%',
                      height: cell / 5.625 + '%',
                    }}
                  />
                ),
            )}
        </div>
      </main>
    </section>
  )
}
