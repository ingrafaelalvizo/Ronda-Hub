import { Armchair, CookingPot, CupSoda, Hand, Luggage, Navigation, ShoppingCart } from 'lucide-react'
import { requests, seatName, seatPos, stations, zone, type Job, type Walker } from './cabin'
import {
  atPantry,
  bagPrompt,
  binFor,
  byBin,
  inGalley,
  juice,
  lunch,
  luggage,
  nearestBin,
  ready,
  worries,
} from './galley'
import type { Flight } from './director'
import './service.css'

// The two aisles only connect at the doors. Point to a crossing before a
// passenger on the opposite side, and to the kitchen before a missing order.
export function CabinGuide({ me, jobs }: { me: Walker; jobs: Job[] }) {
  const dist = (p: { x: number; z: number }) => Math.hypot(me.x - p.x, me.z - p.z)
  const urgent = jobs.find((j) => j.kind === 7)
  const next = urgent ?? jobs.find((j) => j.kind === me.dish) ?? jobs[0]
  if (!next) return null
  const home = seatPos(next.seat)
  const station =
    next.kind === 7 && (!me.carrying || (me.dish && !me.cart))
      ? 6
      : next.kind === lunch && me.dish !== lunch
        ? 2
        : next.kind === juice && me.dish !== juice
          ? dist(stations[5]) < dist(stations[2])
            ? 5
            : 2
          : -1
  const dst = stations[station] ?? home
  const across = Math.abs(dst.x) > 0.5 && me.x * dst.x < 0 && Math.abs(me.x) > 0.63
  const via = [-17.3, -0.65, 16.6]
    .map((z) => ({ z, d: Math.abs(z - me.z) + Math.abs(z - dst.z) }))
    .sort((a, b) => a.d - b.d || Math.abs(me.z - a.z) - Math.abs(me.z - b.z))[0].z
  const route = across
    ? Math.abs(via - me.z) < 0.55
      ? 'Cross to the other aisle'
      : 'Cross at ' + (via < -4 ? 'front doors' : via > 4 ? 'rear doors' : 'wing exits')
    : station === 2
      ? 'Rear galley'
      : station === 6
        ? 'First aid at wing exits'
        : station === 5
          ? 'Juice at wing exits'
          : 'Seat ' + seatName(next.seat)
  const x = (z: number) => Math.max(5, Math.min(175, (z + 18) * 5))
  const y = (v: number) => (v < 0 ? 23 : 8)
  const destY = y(dst.x || me.x)
  return (
    <div className="fc-aisles">
      <b>{route}</b>
      <svg viewBox="0 0 180 31" role="img" aria-label="Crew position and service route">
        <path
          d="M5 8H173V23H5Z M87 8V23"
          fill="none"
          stroke="#496274"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <path
          d={'M' + x(me.z) + ' ' + y(me.x) + (across ? ' H' + x(via) + ' V' + destY : '') + ' H' + x(dst.z)}
          fill="none"
          stroke="#97ffe7"
          strokeWidth="2"
        />
        {jobs.map((j) => {
          const p = seatPos(j.seat)
          return <circle key={j.seat} cx={x(p.z)} cy={y(p.x || me.x)} r="2.9" fill="#ffbc4a" />
        })}
        <circle cx={x(dst.z)} cy={destY} r="5" stroke="#ffbc4a" fill="none" strokeWidth="1.7" />
        <circle cx={x(me.z)} cy={y(me.x)} r="4.5" fill="#abffeb" stroke="#0a283b" strokeWidth="1.4" />
      </svg>
      <small>
        Front <span>Wing exits</span> Rear
      </small>
    </div>
  )
}

type Props = {
  s: Flight
  me: Walker
  job?: Job
  seat: number
  action?: string
  prompt?: string
  aid: () => void
  choose: (type: string, key?: string, n?: number) => void
}

export function CabinActions({ s, me, job, seat, action, prompt, aid, choose }: Props) {
  const seated = me.seat >= 0
  const galley = inGalley(me)
  const pantry = atPantry(me)
  const bag = job?.kind === luggage && byBin(me, binFor(job.seat)) ? job : undefined
  const bin = bag ? binFor(bag.seat) : nearestBin(me)
  const open = s.openBins.includes(bin)
  const nervous = job?.kind === 5 && job.worry !== undefined
  const need = (job?.kind === lunch || job?.kind === juice) && me.dish !== job.kind
  const meal = s.jobs.find((j) => (j.kind === lunch || j.kind === juice) && j.kind !== me.dish)
  const tip = me.stumble
    ? 'Regaining balance…'
    : me.making
      ? me.making === lunch
        ? 'Heat the meal, then plate it in the green zone.'
        : 'Stop pouring in the green zone.'
      : nervous
        ? worries[job.worry!].concern
        : me.braced
          ? 'Holding the rail · move slowly'
          : s.squall > 4.7 && s.squall < 10 && !seated
            ? 'Hold Space or sit down · jolt in ' + Math.ceil(s.squall - 4.7) + 's'
            : bag
              ? 'Return the bag to the overhead bin in row ' + (Math.floor(bin / 2) + 1)
              : job?.kind === 7 && (!me.carrying || (me.dish && !me.cart))
                ? 'Pick up first aid at the wing exits.'
                : meal
                  ? requests[meal.kind] +
                    ' for ' +
                    seatName(meal.seat) +
                    (meal.kind === lunch
                      ? ' · Prepare at rear left'
                      : ' · Prepare at wing exits or rear left')
                  : me.cart && !me.dish
                    ? 'Prepare three servings at a time in the rear galley.'
                    : me.dish && galley
                      ? 'R to turn back down the aisle'
                      : me.steps < 2 && !s.jobs.length
                        ? 'WASD walk · Shift run · Drag to look'
                        : ''
  return (
    <div className="cl-walk fc-service">
      <header>
        <b>
          <Navigation size={16} />
          {seated ? 'Seat ' + seatName(me.seat) : zone(me.z)}
        </b>
        {s.sign && <span>Seat belts on</span>}
        {s.openBins.length > 0 && (
          <span>
            {s.openBins.length} {s.openBins.length === 1 ? 'bin open' : 'bins open'}
          </span>
        )}
        {me.carrying && !me.making && (
          <span>{me.dish ? requests[me.dish] + ' ×' + me.portions : 'Supplies ready'}</span>
        )}
        {tip && <span>{tip}</span>}
      </header>
      {me.making > 0 && (
        <div className="fc-prep">
          <div
            role="meter"
            aria-label="Preparation"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(me.meter * 100)}
          >
            <i style={{ left: me.meter * 100 + '%' }} />
          </div>
          <button data-action className={ready(me) ? 'chosen' : ''} onClick={() => choose('plate')}>
            <kbd>E</kbd>
            {me.making === lunch ? 'Plate lunch' : 'Stop pouring'}
          </button>
        </div>
      )}
      {!me.stumble && !me.making && !seated && nervous && (
        <section>
          {worries.map((w, n) => (
            <button key={w.response} onClick={() => choose('service', 'calm', n)}>
              {w.response}
            </button>
          ))}
        </section>
      )}
      {!me.stumble && !me.making && (
        <section>
          {action && !seated && !nervous && !need && (
            <button
              data-action
              className="chosen"
              disabled={!!bag?.holder && bag.holder !== me.id && open}
              onClick={aid}
            >
              <kbd>E</kbd>
              {action === 'supplies'
                ? me.dish
                  ? 'Swap for supplies'
                  : 'Take supplies'
                : action !== 'service'
                  ? prompt
                  : bag
                    ? bagPrompt(me, bag, open)
                    : job?.kind === 5
                      ? 'Listen'
                      : prompt}
              <i style={{ width: me.holding * 100 + '%' }} />
            </button>
          )}
          {!seated && (galley || pantry) && (
            <>
              {galley && (
                <button onClick={() => choose('prepare', '', lunch)}>
                  <CookingPot size={16} />
                  Heat lunch
                </button>
              )}
              <button onClick={() => choose('prepare', '', juice)}>
                <CupSoda size={16} />
                Pour juice
              </button>
            </>
          )}
          {!seated && (galley || me.cart) && (
            <button onClick={() => choose('cart')}>
              <ShoppingCart size={16} />
              {me.cart ? 'Stow trolley' : 'Push trolley'}
            </button>
          )}
          {!seated && bin >= 0 && (
            <button data-bin onClick={() => choose('bin', '', bin)}>
              <kbd>Q</kbd>
              <Luggage size={16} />
              {open ? (bag?.holder === me.id ? 'Stow in' : 'Close') : 'Open'} bin {Math.floor(bin / 2) + 1}
            </button>
          )}
          {!seated && (s.squall > 0 || me.braced) && (
            <button data-rail className={me.braced ? 'chosen' : ''}>
              <kbd>Space</kbd>
              <Hand size={16} /> Hold rail
            </button>
          )}
          {seat >= 0 && !me.cart && (
            <button onClick={() => choose('seat')}>
              <kbd>F</kbd>
              <Armchair size={16} />
              {seated ? 'Stand up' : 'Sit ' + seatName(seat)}
            </button>
          )}
        </section>
      )}
    </div>
  )
}
