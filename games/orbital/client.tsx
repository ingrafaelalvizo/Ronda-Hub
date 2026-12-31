import { useState } from 'react'
import {
  ArrowLeftRight,
  ArrowRight,
  Layers,
  Rocket,
  Sun,
  Snowflake,
  Sprout,
  Orbit,
  Check,
} from 'lucide-react'
import { useScene, clock } from '../arts/play'
import type { GameProps } from '../../packages/game-sdk'
import { worlds, paths, pathName, cargo, costs, paint, payable, plan, type Table } from './model'
import './orbital.css'

function Mark({ n }: { n: number }) {
  const Icon = [Sun, Snowflake, Sprout, Orbit][n]
  return <Icon color={paint[n]} />
}
function Map({
  s,
  chosen,
  pay,
  select,
}: {
  s: Table
  chosen: number
  pay: number[]
  select: (i: number) => void
}) {
  const mine = s.fleets.find((f) => f.id === s.me)?.paths ?? []
  return (
    <svg className="ob-map" viewBox="0 0 815 524" role="group" aria-label="Mapa de rutas">
      <defs>
        <radialGradient id="orb-shade" cx=".25" cy=".18" r=".84">
          <stop stopColor="#ffffff" stopOpacity=".66" />
          <stop offset=".57" stopColor="#331044" stopOpacity="0" />
          <stop offset="1" stopColor="#170f49" stopOpacity=".68" />
        </radialGradient>
        <linearGradient id="orb-tail">
          <stop stopColor="#699bce" stopOpacity="0" />
          <stop offset="1" stopColor="#b4e5ff" />
        </linearGradient>
        {worlds.map((_, i) => (
          <clipPath id={'orb-p' + i} key={i}>
            <circle r={i === 8 ? 46 : 33} />
          </clipPath>
        ))}
      </defs>
      <ellipse
        cx="399"
        cy="251"
        rx="365"
        ry="213"
        fill="none"
        stroke="#8192b944"
        strokeDasharray="8 11"
        strokeWidth="2"
      />
      <ellipse
        cx="412"
        cy="255"
        rx="409"
        ry="159"
        fill="none"
        stroke="#8192b922"
        transform="rotate(24 412 255)"
      />
      {Array.from({ length: 224 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 227) % 815}
          cy={(i * i * 137) % 524}
          r={i % 7 === 0 ? 1.7 : 0.85}
          fill={i % 3 ? '#95a9d1' : '#fff6da'}
          opacity={0.25 + (i % 6) / 9}
        />
      ))}
      <path d="M4 64L196 23L190 28Z M611 460L792 422L784 427Z" fill="url(#orb-tail)" />
      {paths.map(([a, b], i) => {
        const from = worlds[a],
          to = worlds[b],
          x = (from.x + to.x) / 2,
          y = (from.y + to.y) / 2
        const bought = mine.includes(i),
          sel = i === chosen,
          goal = s.goal.includes(i),
          able = payable(pay, i)
        const color = bought ? '#86efc0' : sel || able ? '#ffe489' : goal ? '#edaa64' : '#818aad'
        return (
          <g
            key={i}
            role="button"
            aria-label={pathName(i)}
            tabIndex={0}
            onClick={() => select(i)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') select(i)
            }}
            className="ob-line"
          >
            <path
              d={'M' + from.x + ' ' + from.y + ' L' + to.x + ' ' + to.y}
              stroke="transparent"
              strokeWidth="30"
            />
            <path
              d={'M' + from.x + ' ' + from.y + ' L' + to.x + ' ' + to.y}
              stroke={color}
              strokeWidth={bought || sel || able ? 6 : 3}
              strokeDasharray={bought ? 'none' : goal ? '15 6' : '4 8'}
              strokeLinecap="round"
            />
            <g transform={'translate(' + x + ' ' + y + ')'}>
              <rect
                x="-23"
                y="-13"
                width="46"
                height="26"
                rx="12"
                fill="#151634"
                stroke={color}
                strokeWidth={sel ? 4 : 2}
              />
              {bought ? (
                <path d="M-8 0L-3 6L9 -6" stroke={color} strokeWidth="4" fill="none" />
              ) : (
                costs[i].map((k, j) => (
                  <g key={j} transform={'translate(' + (j ? 8 : -8) + ' 0) scale(.59) translate(-12 -12)'}>
                    <Mark n={k} />
                  </g>
                ))
              )}
            </g>
          </g>
        )
      })}
      {worlds.map((w, i) => {
        const r = i === 8 ? 46 : 33
        return (
          <g key={i} transform={'translate(' + w.x + ' ' + w.y + ')'} pointerEvents="none">
            <circle r={r + 8} fill={w.tone} opacity=".13" />
            <circle r={r} fill={w.tone} />
            <g clipPath={'url(#orb-p' + i + ')'} transform={'rotate(' + (i % 2 ? -17 : 13) + ')'}>
              {i % 3 === 0 ? (
                <>
                  <circle cx="-13" cy="-9" r="10" fill="#21104044" />
                  <circle cx="11" cy="9" r="7" fill="#10083430" />
                  <circle cx="18" cy="-8" r="4" fill="#10083430" />
                </>
              ) : (
                <>
                  <path
                    d="M-50 -12Q-15 1 41 -22 M-46 8Q-30 16 45 2 M-31 23L35 16"
                    stroke="#fff6ca6a"
                    strokeWidth="7"
                    fill="none"
                  />
                  <path d="M-44 17L41 9" stroke="#200b503e" strokeWidth="4" fill="none" />
                </>
              )}
            </g>
            <circle r={r} fill="url(#orb-shade)" />
            {i % 3 === 2 && (
              <path
                d={
                  'M-' +
                  r +
                  ' -9 C-' +
                  r * 2 +
                  ' -1 -' +
                  r * 2 +
                  ' 21 0 10 S' +
                  r * 1.8 +
                  ' -17 ' +
                  r +
                  ' -10'
                }
                fill="none"
                stroke="#ffe1bb"
                strokeWidth="6"
              />
            )}
            <text
              y={r + 19}
              fill="#fbeccc"
              fontSize="17"
              fontWeight="700"
              textAnchor="middle"
              stroke="#181632"
              strokeWidth="6"
              paintOrder="stroke"
            >
              {w.name}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
export default function Orbital(p: GameProps) {
  const s = p.state as Table
  return s ? <Board key={s.serial} p={p} s={s} /> : null
}
function Board({ p, s }: { p: GameProps; s: Table }) {
  const { sound, time } = useScene(p, 5)
  const { hand, goal, fleets, offer } = s
  const name = (id: string) => fleets.find((f) => f.id === id)?.name ?? 'Piloto'
  const mine = fleets.find((f) => f.id === s.me)?.paths ?? []
  const [selected, pick] = useState<number[]>([]),
    [chosen, mark] = useState(-1)
  const [trade, neg] = useState(false),
    [to, target] = useState(fleets.find((f) => f.id !== s.me)?.id ?? '')
  const [want, request] = useState(0)
  const yourTurn = s.me === s.turn
  const act = (type: string, extra = {}) => {
    if (!p.paused) {
      sound()
      p.send({ type, serial: s.serial, ...extra })
    }
  }
  const give = hand[selected[0]]
  const pay = selected.map((k) => hand[k])
  const planReady = chosen >= 0 && payable(pay, chosen) && !mine.includes(chosen)
  function route(i: number) {
    if (s.final) return
    sound(390)
    mark(i)
    if (trade) return
    const indices: number[] = []
    for (const t of costs[i]) {
      const j = hand.findIndex((n, k) => n === t && !indices.includes(k))
      if (j >= 0) indices.push(j)
    }
    pick(indices)
  }
  function card(i: number) {
    sound(270 + i * 41)
    if (trade) {
      pick([i])
      return
    }
    const next = selected.includes(i) ? selected.filter((n) => n !== i) : [...selected.slice(-1), i]
    pick(next)
    if (next.length === 2)
      mark(
        paths.findIndex(
          (_, i) =>
            !mine.includes(i) &&
            payable(
              next.map((k) => hand[k]),
              i,
            ),
        ),
      )
    else mark(-1)
  }
  return (
    <section className="ob">
      <header>
        <b>
          <Rocket />
          Sobremesa orbital
        </b>
        <span>
          Ronda {s.round} / {s.total}
        </span>
        <strong>
          {s.final
            ? 'Fin de la travesía'
            : (yourTurn ? 'Tu turno' : name(s.turn)) + ' · ' + clock(s.until - time)}
        </strong>
      </header>
      <main>
        <div className="ob-galaxy">
          <Map s={s} chosen={chosen} pay={pay} select={route} />
        </div>
        <aside>
          <div className="ob-fleets">
            {fleets.map((f) => (
              <div key={f.id} className={f.id === s.turn ? 'ob-active' : ''}>
                <span>{f.id === s.me ? 'Tú' : f.name}</span>
                <span>
                  <Layers />
                  {f.count}
                </span>
                <strong>{f.score} pts</strong>
              </div>
            ))}
          </div>
          {s.final ? (
            <>
              <h2>
                {[...fleets]
                  .sort((a, b) => b.score - a.score)
                  .filter((f) => f.score === Math.max(...fleets.map((x) => x.score)))
                  .map((f) => f.name)
                  .join(' + ')}{' '}
                en el primer lugar
              </h2>
              <button className="ob-go" onClick={() => act('done')}>
                Ver resultados
              </button>
            </>
          ) : offer ? (
            <>
              <small>Oferta privada</small>
              <h2>
                {name(offer.from)} ofrece {cargo[offer.give]} por {cargo[offer.want]}
              </h2>
              {offer.to === s.me && (
                <button
                  className="ob-go"
                  disabled={!hand.includes(offer.want)}
                  onClick={() => act('reply', { offer: offer.id, accept: true })}
                >
                  {hand.includes(offer.want) ? 'Aceptar' : 'Sin esa carga'}
                </button>
              )}
              <button onClick={() => act('reply', { offer: offer.id, accept: false })}>
                {offer.to === s.me ? 'Rechazar' : 'Cancelar oferta'}
              </button>
            </>
          ) : trade && yourTurn && !s.traded ? (
            <>
              <small>Canje · Una oferta por turno</small>
              <p>Elige una carta de tu mano y pide otra a un piloto.</p>
              <select aria-label="Piloto" value={to} onChange={(e) => target(e.target.value)}>
                {fleets
                  .filter((f) => f.id !== s.me)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </select>
              <select aria-label="Pedir" value={want} onChange={(e) => request(+e.target.value)}>
                {cargo.map((v, i) => (
                  <option key={v} value={i}>
                    Pedir {v}
                  </option>
                ))}
              </select>
              <button
                className="ob-go"
                disabled={give === undefined || want === give || !to}
                onClick={() => {
                  act('trade', { give, want, to })
                  neg(false)
                  pick([])
                }}
              >
                {give === undefined ? 'Elige una carta' : 'Ofrecer ' + cargo[give]}
              </button>
              <button onClick={() => neg(false)}>Volver</button>
            </>
          ) : (
            <>
              <div className="ob-goal">
                <small>Misión privada · +6</small>
                {goal.map((i) => (
                  <span key={i}>
                    {mine.includes(i) ? <Check /> : <Orbit />}
                    {pathName(i)}
                  </span>
                ))}
              </div>
              <h2>{chosen < 0 ? 'Traza una ruta' : pathName(chosen)}</h2>
              <p>
                {chosen < 0
                  ? 'Elige una conexión del mapa para seleccionar las dos cartas de pago. Ganas 3 puntos por ruta y 1 extra si se conecta con otra tuya.'
                  : mine.includes(chosen)
                    ? 'Ya completaste esta ruta.'
                    : planReady
                      ? 'Lista para viajar. Ganarás ' + plan(mine, chosen, goal).points + ' puntos.'
                      : 'Te faltan cartas. Necesitas ' + costs[chosen].map((i) => cargo[i]).join(' y ') + '.'}
              </p>
              <button
                className="ob-go"
                disabled={!yourTurn || !planReady}
                onClick={() => act('route', { index: chosen, cards: selected })}
              >
                {yourTurn ? 'Completar ruta' : 'Turno de ' + name(s.turn)}
                <ArrowRight />
              </button>
              <div className="ob-actions">
                <button
                  disabled={!yourTurn || s.traded}
                  onClick={() => {
                    neg(true)
                    mark(-1)
                    pick([])
                  }}
                >
                  <ArrowLeftRight />
                  Canjear
                </button>
                <button
                  disabled={!yourTurn}
                  onClick={() => act('pass')}
                  title={
                    hand.length >= 9 ? 'Descarta las dos primeras y roba dos' : 'Robar dos cartas y pasar'
                  }
                >
                  Robar y pasar
                </button>
              </div>
            </>
          )}
          <p className="ob-log">{s.log[0] ?? 'Las manos son privadas. Cada turno dura 35 s.'}</p>
        </aside>
      </main>
      <footer>
        {hand.map((c, i) => (
          <button
            key={i}
            onClick={() => card(i)}
            aria-pressed={selected.includes(i)}
            style={{ borderColor: paint[c], color: paint[c] }}
          >
            <Mark n={c} />
            <b>{cargo[c]}</b>
          </button>
        ))}
      </footer>
    </section>
  )
}
