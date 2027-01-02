// Crews: who you fly with, and how to get aboard.
import { useState } from 'react'
import { Check, Crown, DoorOpen, Lock, LockOpen, Pencil, Rocket, UserMinus, UserPlus, X } from 'lucide-react'
import { Btn } from '../common/ui'
import { crewSize } from './crews'
import { factions, hulls, roles } from './data'
import { usePick, type Live } from './live'
import { Empty, Keys, Sheet, placeName, style, type Page } from './sheet'
import { Bust } from './sketch'
import type { CrewView, View } from './wire'

type Person = View['crew'][number]
// What the list needs, without the numbers that change all the time.
const people = (v: View): Person[] => v.crew.map((c) => ({ ...c, hp: Math.round(c.hp * 20) / 20 }))
const doing = (c: Person, v: View, me: string) =>
  c.seat === 'pilot'
    ? 'Flying ' + placeName(c.place, v)
    : c.seat?.startsWith('gun')
      ? 'On a turret'
      : c.place === v.me.place
        ? 'Here with you'
        : placeName(c.place, v, me)
function Row({
  c,
  live,
  captain,
  children,
}: {
  c: Person
  live: Live
  captain?: boolean
  children?: React.ReactNode
}) {
  const dress = live.looks.get(c.id),
    me = c.id === live.me
  return (
    <li className={c.hp <= 0 ? 'is-down' : ''}>
      <span className="by-face is-small">{dress && <Bust look={dress.look} />}</span>
      <div>
        <b>
          {c.name}
          {me && <em>You</em>}
          {captain && (
            <em className="is-captain">
              <Crown /> Captain
            </em>
          )}
        </b>
        <small>
          {c.role ? roles[c.role].name : 'Choosing a side'}
          {c.ready && ' · ' + (c.hp <= 0 ? 'Down' : doing(c, live.v, live.me))}
        </small>
        <i className="by-thin" style={style({ '--f': c.hp })} />
      </div>
      <span className="by-acts">{children}</span>
    </li>
  )
}
export function CrewSheet({ live, link, send, close }: Page) {
  const crews = usePick(live, (v) => v.crews),
    list = usePick(live, people),
    place = usePick(live, (v) => v.me.place),
    mineId = usePick(live, (v) => v.me.crewId ?? ''),
    bay = usePick(live, (v) => {
      const c = v.crews.find((o) => o.id === v.me.crewId)
      return v.bays.find((b) => b.o === c?.captain) ?? null
    }),
    [name, type] = useState(''),
    [title, rename] = useState<string>()
  const faction = link.profile!.faction,
    of = (id: string) => list.find((c) => c.id === id),
    mine = crews.find((c) => c.id === mineId),
    lead = mine?.captain === live.me,
    sideOf = (c: CrewView) => of(c.captain)?.faction,
    others = crews.filter((c) => c !== mine),
    loose = list.filter(
      (c) => c.id !== live.me && !mine?.asks.includes(c.id) && !crews.some((k) => k.members.includes(c.id)),
    )
  const room = bay ? !!hulls[bay.k].deck : undefined
  return (
    <Sheet title="Crew" nav="crew" link={link} send={send} close={close}>
      <div className="by-two by-crews">
        <section>
          {mine ? (
            <>
              <div className="by-head2">
                {title === undefined ? (
                  <h2>{mine.name}</h2>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (title.trim()) send({ type: 'crewname', name: title.trim() })
                      rename(undefined)
                    }}
                  >
                    <input
                      autoFocus
                      value={title}
                      maxLength={24}
                      aria-label="Crew name"
                      onChange={(e) => rename(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Escape') return
                        e.preventDefault()
                        rename(undefined)
                      }}
                    />
                    <Btn size="small" type="submit" icon={<Check />}>
                      Save
                    </Btn>
                  </form>
                )}
                {lead && title === undefined && (
                  <Btn size="small" tone="ghost" icon={<Pencil />} onClick={() => rename(mine.name)}>
                    Rename
                  </Btn>
                )}
                <small>
                  {mine.members.length} of {crewSize}
                </small>
              </div>
              {lead && mine.asks.length > 0 && (
                <ul className="by-people is-asks">
                  {mine.asks.map((id) => {
                    const c = of(id)
                    return (
                      c && (
                        <Row key={id} c={c} live={live}>
                          <Btn
                            size="small"
                            tone="primary"
                            icon={<Check />}
                            onClick={() => send({ type: 'crewanswer', id, ok: true })}
                          >
                            Let in
                          </Btn>
                          <Btn
                            size="small"
                            icon={<X />}
                            aria-label={`Turn ${c.name} down`}
                            onClick={() => send({ type: 'crewanswer', id, ok: false })}
                          />
                        </Row>
                      )
                    )
                  })}
                </ul>
              )}
              <ul className="by-people">
                {mine.members.map((id) => {
                  const c = of(id)
                  return (
                    c && (
                      <Row key={id} c={c} live={live} captain={id === mine.captain}>
                        {lead && id !== live.me && (
                          <Btn
                            size="small"
                            tone="ghost"
                            icon={<UserMinus />}
                            onClick={() => send({ type: 'crewkick', id })}
                          >
                            Remove
                          </Btn>
                        )}
                      </Row>
                    )
                  )
                })}
              </ul>
              <div className="by-acts is-wide">
                {lead && (
                  <Btn
                    icon={mine.open ? <LockOpen /> : <Lock />}
                    onClick={() => send({ type: 'crewopen', on: !mine.open })}
                  >
                    {mine.open ? 'Joining: open to all' : 'Joining: ask you first'}
                  </Btn>
                )}
                <Btn icon={<DoorOpen />} onClick={() => send({ type: 'crewleave' })}>
                  Leave the crew
                </Btn>
              </div>
              <dl className="by-waysout">
                {!lead && (
                  <div>
                    <dt>Fly together</dt>
                    <dd>
                      {room === false
                        ? `The captain's ship has one seat. Fly beside it, or ask them to bring a bigger one.`
                        : bay
                          ? `${bay.u} stands on pad ${bay.pad + 1}. Hold E at its ramp to board.`
                          : `Hold E at the captain's ship in the hangar, or beam aboard from here.`}{' '}
                      Take a turret or the engine.
                    </dd>
                    {room !== false && mine.ship && place !== 'ship:' + mine.ship && (
                      <Btn
                        size="small"
                        icon={<Rocket />}
                        onClick={() => {
                          send({ type: 'crew', id: mine.captain })
                          close()
                        }}
                      >
                        Beam aboard
                      </Btn>
                    )}
                  </div>
                )}
                {lead && (
                  <div>
                    <dt>Fly together</dt>
                    <dd>Crew members may board your ship. Ships with turrets have seats for them.</dd>
                  </div>
                )}
                <div>
                  <dt>Fly your own</dt>
                  <dd>Board your own ship in the hangar. You stay in the crew and share its missions.</dd>
                </div>
              </dl>
            </>
          ) : (
            <>
              <div className="by-head2">
                <h2>Start a crew</h2>
              </div>
              <p className="by-note">
                Share one ship or fly side by side. Everyone keeps their own ship, rank and credits.
              </p>
              <form
                className="by-make"
                onSubmit={(e) => {
                  e.preventDefault()
                  send({ type: 'crewmake', name: name.trim() })
                }}
              >
                <label>
                  Crew name
                  <input
                    value={name}
                    maxLength={24}
                    placeholder={`${of(live.me)?.name ?? 'Your'}'s crew`}
                    onChange={(e) => type(e.target.value)}
                  />
                </label>
                <Btn tone="primary" type="submit" icon={<UserPlus />}>
                  Create crew
                </Btn>
              </form>
            </>
          )}
        </section>
        <section>
          <div className="by-head2">
            <h2>{mine ? 'Other crews' : 'Crews you can join'}</h2>
          </div>
          {!others.length && <Empty>No other crew yet.</Empty>}
          {others.map((c) => {
            const f = sideOf(c),
              same = f === faction,
              full = c.members.length >= crewSize
            return (
              <article
                key={c.id}
                className="by-other"
                style={style({ '--c': f ? factions[f].ink : undefined })}
              >
                <div>
                  <b>{c.name}</b>
                  <small>
                    {f ? factions[f].name + ' · ' : ''}
                    {c.members.length} of {crewSize} · Led by {of(c.captain)?.name ?? 'somebody'}
                  </small>
                </div>
                <span className="by-stack2">
                  {c.members.slice(0, 6).map((id) => {
                    const d = live.looks.get(id)
                    return (
                      <span key={id} className="by-face is-tiny" title={of(id)?.name}>
                        {d && <Bust look={d.look} />}
                      </span>
                    )
                  })}
                </span>
                {same ? (
                  <Btn
                    size="small"
                    tone={c.open ? 'primary' : 'plain'}
                    disabled={full}
                    onClick={() => send({ type: 'crewjoin', id: c.id })}
                  >
                    {full ? 'Full' : c.open ? (mine ? 'Switch' : 'Join') : 'Ask to join'}
                  </Btn>
                ) : (
                  <small>Another side</small>
                )}
              </article>
            )
          })}
          {loose.length > 0 && (
            <>
              <h3>On their own</h3>
              <ul className="by-people is-plain">
                {loose.map((c) => (
                  <Row key={c.id} c={c} live={live}>
                    {c.faction && (
                      <small style={{ color: factions[c.faction].ink }}>{factions[c.faction].name}</small>
                    )}
                  </Row>
                ))}
              </ul>
            </>
          )}
          <h3>Say hello</h3>
          <p className="by-emotes">
            {['Wave', 'Cheer', 'Dance', 'Salute'].map((t, i) => (
              <span key={t}>
                <Keys k={String(i + 1)} /> {t}
              </span>
            ))}
          </p>
        </section>
      </div>
    </Sheet>
  )
}
