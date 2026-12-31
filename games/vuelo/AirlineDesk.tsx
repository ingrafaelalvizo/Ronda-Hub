import { useState } from 'react'
import { Check, Coins, Plane, Send, X } from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import {
  airframes,
  colors,
  accents,
  logos,
  marks,
  sample,
  validDesign,
  normalizeName,
  pastEarnings,
  type Airline,
  type Design,
} from './airline'
import './airline.css'

function Hangar({ draft, aircraft }: { draft: Design; aircraft: number }) {
  const color = colors[draft.color],
    line = accents[draft.accent]
  const span = aircraft === 1 ? 1.24 : 1
  return (
    <svg
      viewBox="0 0 510 153"
      role="img"
      aria-label={draft.name + ' · ' + airframes[aircraft].name + ' preview'}
    >
      <defs>
        <linearGradient id="air-jet" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".55" stopColor="#ecf8fc" />
          <stop offset="1" stopColor="#99b1c4" />
        </linearGradient>
      </defs>
      <ellipse cx="246" cy="136" rx="189" ry="5" fill="#000e22" opacity=".36" />
      <path fill={color} d="M403 80L375 14Q375 11 382 11L398 11Q402 11 407 17L459 80Z" />
      <text x="408" y="52" textAnchor="middle" fontSize="30" fill={line}>
        {logos[draft.logo]}
      </text>
      <path fill="#dff8ff" d="M398 72L476 56L482 64L443 80Z" />
      <path
        fill="url(#air-jet)"
        d="M30 95Q25 88 49 77Q69 58 96 58L374 58Q399 59 439 75L480 80Q483 85 472 87L400 102Q371 107 345 107H78Q44 105 30 95"
      />
      <path fill={color} d="M38 95H390L480 81L469 86L395 100H49Z" />
      <path fill={line} d="M50 100H395L382 102H55Z" />
      <path fill="#14344e" d="M49 79L66 68H82V77L70 79Z" />
      <path stroke="#fff" d="M71 68L67 79" />
      {Array.from({ length: 30 }, (_, i) => (
        <rect key={i} fill="#133351" x={90 + i * 10} y="84" width="4" height="5" rx="2" />
      ))}
      <text
        fill="#163952"
        fontSize={Math.min(16, 206 / Math.max(1, draft.name.length))}
        fontWeight="900"
        fontStyle="italic"
        x="90"
        y="79"
      >
        {draft.name.slice(0, 20).toUpperCase()}
      </text>
      <text fill="#163952" fontSize="10" x="394" y="86">
        {airframes[aircraft].code}
      </text>
      <g transform={'translate(196 95) scale(' + span + ' 1)'}>
        <path fill="#7692a8" d="M0 8L124 -13L154 -12L67 12H3Z" />
        <path fill="url(#air-jet)" d="M0 5L124 -15L154 -14L67 10L0 8Z" />
        <path fill={color} d="M125 -15L143 -29H154L151 -12Z" />
      </g>
      <g transform={'translate(171 110) scale(' + (aircraft === 2 ? 1.19 : 1) + ')'}>
        <path fill="#6a89a1" d="M4 -12L45 -8L56 -2L45 8L4 10Z" />
        <rect x="-3" y="-14" width="41" height="28" rx="7" fill={color} />
        <path stroke={line} strokeWidth="3" d="M3 -10L36 -8" />
        <ellipse rx="7" ry="14" fill="#b8cedb" />
        <ellipse rx="5" ry="10" fill="#103049" />
      </g>
    </svg>
  )
}

export function AirlineDesk({ p, close }: { p: GameProps; close: () => void }) {
  const s = p.state
  const owner = p.me.id === s.airlineOwner
  const manager = p.players.find((m) => m.id === s.airlineOwner)?.name ?? 'Host'
  const airline: Airline | null = s.airline
  const proposals: (Design & { id: string })[] = s.pitches
  const [draft, setDraft] = useState<Design>(
    () => airline ?? proposals.find((d) => d.id === p.me.id) ?? sample,
  )
  const [confirm, setConfirm] = useState(-1)
  const proposal = { ...draft, name: normalizeName(draft.name) }
  const active = airline?.active ?? 0
  const credits = airline?.credits ?? pastEarnings(s.career.landings)
  const submitted = owner ? airline : proposals.find((d) => d.id === p.me.id)
  const saved =
    submitted &&
    proposal.name === submitted.name &&
    draft.color === submitted.color &&
    draft.accent === submitted.accent &&
    draft.logo === submitted.logo
  const save = () => {
    if (!validDesign(proposal) || saved) return
    p.send({ type: 'airline', key: proposal.name, n: draft.color, x: draft.accent, z: draft.logo })
  }
  const paint = (key: 'color' | 'accent', palette: string[]) => (
    <div className="air-swatches">
      {palette.map((c, i) => (
        <button
          key={c}
          aria-pressed={draft[key] === i}
          aria-label={(key === 'color' ? 'Body' : 'Stripe') + ' ' + (i + 1)}
          style={{ backgroundColor: c }}
          onClick={() => setDraft({ ...draft, [key]: i })}
        />
      ))}
    </div>
  )
  return (
    <div
      className="air-backdrop"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          close()
        }
      }}
    >
      <section className="air-desk" role="dialog" aria-modal="true" aria-label="Airline hangar">
        <header>
          <div>
            <small>Airline · {manager}’s crew</small>
            <h2>{airline?.name ?? 'Start an airline'}</h2>
          </div>
          <strong>
            <Coins size={17} />
            {credits.toLocaleString()} credits
          </strong>
          <button autoFocus onClick={close} aria-label="Return to flight">
            <X size={21} />
          </button>
        </header>
        <div className="air-work">
          <div>
            <div className="air-preview">
              <Hangar draft={proposal} aircraft={active} />
            </div>
            <label>
              Airline name
              <input
                maxLength={20}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') save()
                }}
              />
            </label>
            <div className="air-grid">
              <span>Emblem</span>
              <div className="air-symbols">
                {logos.map((icon, i) => (
                  <button
                    aria-label={marks[i]}
                    aria-pressed={draft.logo === i}
                    key={icon}
                    onClick={() => setDraft({ ...draft, logo: i })}
                  >
                    {icon}
                  </button>
                ))}
              </div>
              <span>Paint</span>
              {paint('color', colors)}
              <span>Stripe</span>
              {paint('accent', accents)}
            </div>
            <button className="air-apply" disabled={!validDesign(proposal) || !!saved} onClick={save}>
              {saved ? <Check size={17} /> : owner ? <Plane size={17} /> : <Send size={17} />}
              {saved
                ? owner
                  ? 'Saved to this airline'
                  : 'Sent to ' + manager
                : !validDesign(proposal)
                  ? 'Use 2–20 letters or numbers'
                  : owner
                    ? airline
                      ? 'Save design'
                      : 'Found airline'
                    : 'Send design to ' + manager}
            </button>
          </div>
          <div className="air-fleet">
            <h3>
              Fleet{' '}
              <small>
                {airline?.fleet.length ?? 1} / {airframes.length} aircraft
              </small>
            </h3>
            {airframes.map((model, i) => {
              const flown = i === active
              const owned = flown || airline?.fleet.includes(i)
              const buying = !owned && confirm === i
              const disabled = !owner || !airline || flown || (!owned && model.price > credits)
              return (
                <div className="air-model" key={model.code} data-active={flown}>
                  <div>
                    <b>{model.name}</b> <small>{model.code}</small>
                    <small>{model.trait}</small>
                  </div>
                  <button
                    disabled={disabled}
                    title={
                      !airline
                        ? 'Found an airline to manage the fleet'
                        : !owner
                          ? 'Only the host can manage the fleet'
                          : !owned
                            ? 'Buy for ' + model.price + ' virtual credits'
                            : 'Choose aircraft'
                    }
                    onClick={() => {
                      if (!owned && !buying) {
                        setConfirm(i)
                        return
                      }
                      p.send({ type: 'aircraft', key: buying ? 'buy' : 'select', n: i })
                      setConfirm(-1)
                    }}
                  >
                    {flown
                      ? 'Selected'
                      : owned
                        ? 'Select'
                        : buying
                          ? 'Buy · ' + model.price
                          : model.price + ' cr'}
                  </button>
                </div>
              )
            })}
            <p>
              Earn 100 credits per landing, up to 40 for a medal, 5 per service (max 40) and 65 for regional
              routes. Credits stay with the host’s airline.
            </p>
            <h3>Crew designs</h3>
            {proposals.length ? (
              proposals.map((v) => (
                <button key={v.id} className="air-suggest" onClick={() => setDraft(v)}>
                  <b style={{ backgroundColor: colors[v.color], color: accents[v.accent] }}>
                    {logos[v.logo]}
                  </b>
                  {v.name} · {p.players.find((m) => m.id === v.id)?.name}
                  <small>Try on</small>
                </button>
              ))
            ) : (
              <p>
                {owner
                  ? 'Friends can send designs from this panel. Try one on and save it for the crew.'
                  : 'Send a design to the host. Only the host can save it and spend fleet credits.'}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
