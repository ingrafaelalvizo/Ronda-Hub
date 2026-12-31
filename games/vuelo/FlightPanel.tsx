import { useEffect, useRef } from 'react'
import { Plane, X, CloudRain, Wind, Sun, Moon } from 'lucide-react'
import { clamp, timeCode } from '../common/net'
import { alternate, ports, destination, cells, lighting } from './plans'
import { elevation } from './land'

export function Chart({ s, close }: { s: any; close: () => void }) {
  const dest = destination(s.destination),
    arriving = s.alt ? alternate : ports[dest]
  const land = useRef<HTMLCanvasElement>(null)
  const destD = s.length * (s.alt ? 0.65 : 1)
  const distance = Math.max(0, destD - s.d)
  const frac = clamp(s.d / s.length, 0, 1)
  const dark = lighting(s.time, frac).night > 0.45
  useEffect(() => {
    const g = land.current?.getContext('2d')
    if (!g) return
    for (let x = 0; x < 500; x++)
      for (let y = 0; y < 145; y++) {
        const h = elevation(dest, (y - 72) * 49, (s.length * x) / 500)
        g.fillStyle =
          h < -12
            ? '#093a56'
            : h < 0
              ? '#125977'
              : h < 12
                ? '#d7c280'
                : h < 58
                  ? '#588967'
                  : h < 143
                    ? '#407463'
                    : h < 219
                      ? '#325a56'
                      : h < 342
                        ? '#657671'
                        : h < 460
                          ? '#adbdbc'
                          : '#e6e9f8'
        g.fillRect(x, y, 1, 1)
      }
  }, [dest, s.length])
  return (
    <section className="cl-chart" aria-label="Route map">
      <header>
        <span>ALB</span>
        <Plane size={18} />
        <strong>
          {arriving.name} · {arriving.code}
        </strong>
        <button onClick={close} aria-label="Close route map">
          <X size={15} />
        </button>
      </header>
      <div className="cl-chart-map">
        <canvas ref={land} width={500} height={145} />
        {s.weather === 'storm' &&
          cells(s.length).map(([a, b]) => (
            <div className="cl-front" key={a} style={{ left: a * 100 + '%', width: (b - a) * 100 + '%' }}>
              <CloudRain size={18} />
            </div>
          ))}
        <i style={{ width: s.alt ? '65%' : '100%' }} />
        <b style={{ left: '1%' }}>ALB</b>
        <b style={{ left: '65%' }}>FAR</b>
        <b style={{ right: '1%' }}>{ports[dest].code}</b>
        <Plane
          className="cl-marker"
          size={24}
          style={{
            left: clamp(frac * 100, 2.5, 97.5) + '%',
            top: clamp(50 + s.x / 71, 4, 96) + '%',
            transform: 'translate(-50%,-50%) rotate(' + (45 + s.yaw * 57.296) + 'deg)',
          }}
        />
      </div>
      <footer>
        <span>
          {(distance / 1000).toFixed(1)} km left ·{' '}
          {s.gs > 20 ? 'ETA ' + timeCode(distance / s.gs) : arriving.tag}
        </span>
        <span>
          <Wind size={15} />
          {s.wind.toFixed(1)} m/s
        </span>
        <span>
          {dark ? <Moon size={14} /> : <Sun size={14} />}
          {dark ? 'Night' : 'Day'}
        </span>
      </footer>
      <p>
        {s.weather === 'storm'
          ? 'Striped bands mark storm cells. Press I to protect the wings from ice.'
          : 'Faro is your alternate airfield. Dispatch can divert before the approach.'}
      </p>
    </section>
  )
}
