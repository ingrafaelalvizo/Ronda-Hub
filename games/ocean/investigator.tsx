import {
  Anchor,
  ArrowUp,
  Camera,
  Crosshair,
  Download,
  HeartPulse,
  Gauge,
  Waves,
  Wind,
  Zap,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Btn, Key, Modal } from '../common/ui'
import { species } from './data'
import { aboard, canBoard, canDrive, cruise, harpoonRange, tank } from './dive'
import { subjectName } from './expedition'
import { Lock } from './move'
import type { Full, Game } from './scene'
import './investigator.css'

export function InvestigatorCard({ waiting, start }: { waiting: boolean; start: () => void }) {
  return (
    <section className="oc-about">
      <small>{species.human.title} · First person</small>
      <h2>Human</h2>
      <p>{species.human.line}</p>
      <dl>
        <dt>Departure</dt>
        <dd>Tropical reef</dd>
        <dt>Kit</dt>
        <dd>Camera and harpoon</dd>
        <dt>Air</dt>
        <dd>{tank} seconds per dive</dd>
        <dt>Boat</dt>
        <dd>Yours to drive anywhere at {cruise.full} m/s</dd>
        <dt>Research</dt>
        <dd>100 points per new species</dd>
      </dl>
      <Btn tone="primary" size="large" sound="go" disabled={waiting} onClick={start}>
        Board research boat
      </Btn>
    </section>
  )
}

export function DiveGuide() {
  return (
    <>
      <li className="oc-guide">
        <b>Research boat</b>
        <span>Swim to the orange marker. Press E at the surface to climb aboard.</span>
      </li>
      <li>
        <b>Air supply</b>
        <span>Hold Space to surface and refill. Hold Ctrl to descend.</span>
      </li>
      <li>
        <b>Driving</b>
        <span>
          Press E at the wheel, then use W and S for the throttle, A and D to steer and Shift for full speed.
          Press E again to let go.
        </span>
      </li>
      <li>
        <b>Field kit</b>
        <span>Switch tools with F or right click. Left click to take a picture or fire the harpoon.</span>
      </li>
      <li>
        <b>Film roll</b>
        <span>Tab opens the journal. Click a photo to download it.</span>
      </li>
      <li className="is-key">M closes this chart.</li>
    </>
  )
}

function Instrument({
  icon: Icon,
  label,
  value,
  max = 100,
  readout,
}: {
  icon: typeof Wind
  label: string
  value: number
  max?: number
  readout?: string
}) {
  return (
    <div
      className={value / max < 0.22 ? 'low' : ''}
      role="meter"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemax={max}
      aria-valuemin={0}
    >
      <Icon size={17} />
      <span>{label}</span>
      <i>
        <b style={{ width: (100 * value) / max + '%' }} />
      </i>
      <strong>{readout ?? Math.round((value / max) * 100) + '%'}</strong>
    </div>
  )
}

function Journal({ g, v }: { g: Game; v: Full }) {
  const photos = g.expedition.photos,
    log = v.me!.dive!.record
  return (
    <div className="oc-journal">
      <h3>
        {log.length} species recorded · {log.length * 100} research points
      </h3>
      <p>
        {log.length
          ? log.map(subjectName).join(' · ')
          : 'Center wildlife in the viewfinder and left click to record a species.'}
      </p>
      <p>Download any of the last 12 photos before leaving this game.</p>
      <div>
        {photos.map((p) => (
          <a key={p.id} href={p.image} download={'survey-' + p.id + '-' + subjectName(p.subject) + '.jpg'}>
            <img src={p.image} alt={subjectName(p.subject)} />
            <span>
              <Download size={15} />
              {subjectName(p.subject)} · {p.depth} m
            </span>
          </a>
        ))}
      </div>
    </div>
  )
}

export function Investigator({ g, v, children }: { g: Game; v: Full; children: ReactNode }) {
  const me = v.me!,
    b = me.body,
    d = me.dive!,
    deck = aboard(b),
    water = b.y < 0,
    tool = b.camera ? 'Camera' : 'Harpoon'
  const distance = Math.round(Math.hypot(b.x - b.bx!, b.z - b.bz!)),
    bearing = b.yaw + Math.atan2(b.bx! - b.x, b.z - b.bz!)
  const shot = g.expedition.photos[0]
  const warning =
    b.lock === Lock.held || b.lock === Lock.net
      ? 'Struggle · tap Space and movement keys'
      : water && d.air < 25
        ? 'Low air · hold Space to surface'
        : me.bleed > 0
          ? 'Bleeding'
          : ''
  const hint = b.helm
    ? 'W S  ·  Throttle     A D  ·  Steer     Shift  ·  Full speed     E  ·  Let go'
    : deck
      ? canDrive(b)
        ? 'E  ·  Take the wheel     Walk off the bow to dive'
        : 'Walk past the arrows to dive'
    : canBoard(b)
      ? 'E  ·  Climb aboard'
      : water
        ? 'Ctrl  ·  Descend     Space  ·  Surface'
        : b.land
          ? 'Walk into the water to dive'
          : 'Ctrl  ·  Dive'
  return (
    <>
      <div className={'oc-dive' + (water ? ' submerged' : '')}>
        <div className="oc-instruments">
          <Instrument icon={Wind} label="Air" value={d.air} max={tank} readout={Math.ceil(d.air) + ' s'} />
          <Instrument icon={HeartPulse} label="Health" value={me.hp} max={me.max} />
          <Instrument icon={Zap} label="Stamina" value={b.st} max={species.human.stamina} />
        </div>
        <div className="oc-depth">
          <Waves size={17} />
          {Math.max(0, -b.y).toFixed(1)} m
          <Anchor size={16} />
          {b.helm ? (
            <>
              <Gauge size={16} /> {Math.abs(b.bv ?? 0).toFixed(0)} m/s
            </>
          ) : deck ? (
            'On deck'
          ) : (
            <>
              <ArrowUp size={16} style={{ transform: 'rotate(' + bearing + 'rad)' }} />
              {distance} m
            </>
          )}
        </div>
        <div className={b.helm ? 'oc-wheel' : b.camera ? 'oc-viewfinder' : 'oc-sight'}>
          {b.helm ? null : b.camera ? (
            <>
              <i />
              <i />
              <i />
              <i />
            </>
          ) : (
            <Crosshair size={27} strokeWidth={1.4} />
          )}
        </div>
        {b.camera && b.cool > 0 && shot && (
          <div className="oc-developed" key={shot.id}>
            {subjectName(shot.subject)}
            {shot.first ? '  +100' : '  ·  Saved'}
          </div>
        )}
        <div className="oc-kit">
          <div>
            <Key>F</Key> {b.camera ? <Camera size={18} /> : <Crosshair size={18} />} <b>{tool}</b>
            <Key>Left click</Key>{' '}
            {b.camera
              ? 'Photograph'
              : b.cool > 0
                ? 'Reload ' + b.cool.toFixed(1) + ' s'
                : 'Fire · ' + harpoonRange + ' m'}
          </div>
          <div>
            <Key>E</Key> Boat <Key>Tab</Key> Journal · {g.expedition.photos.length} <Key>M</Key>{' '}
            Map
          </div>
        </div>
        <div className={'oc-dive-hint' + (warning ? ' low' : '')}>{warning || hint}</div>
      </div>
      {g.panel && (
        <div
          onKeyDownCapture={(e) => {
            if (e.code !== 'KeyM' || e.repeat) return
            e.preventDefault()
            e.stopPropagation()
            g.showPanel(g.panel === 'map' ? '' : 'map')
          }}
        >
          <Modal
            wide
            title={g.panel === 'map' ? 'Survey chart' : 'Field journal'}
            close={() => g.showPanel('')}
          >
            {g.panel === 'map' ? children : <Journal g={g} v={v} />}
          </Modal>
        </div>
      )}
    </>
  )
}
