import { useEffect, useMemo, useRef, useState } from 'react'
import { Coins, DoorOpen, Lock, PersonStanding, Shirt, Sparkles, Trash2, Wrench } from 'lucide-react'
import type { GameProps } from '../../packages/game-sdk'
import { Stage } from '../common/stage'
import {
  Banner,
  Btn,
  Coach,
  Count,
  Countdown,
  Feed,
  Hud,
  Key,
  Modal,
  Scores,
  Slot,
  useFeed,
} from '../common/ui'
import { inks, timeCode } from '../common/net'
import { cats, multiplier, places, toolOf, tools, wardrobe, type Cat, type Tool, type Wear } from './data'
import { skins } from './norbert'
import { Link, builder } from './scene'
import type { View } from './sim'
import castle from './art/castle.webp'
import lab from './art/lab.webp'
import moon from './art/moon.webp'
import rink from './art/rink.webp'
import toys from './art/toys.webp'
import './style.css'

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
const slots: [Wear, string][] = [
  ['skin', 'Fabric'],
  ['hat', 'Hats'],
  ['face', 'Face'],
  ['body', 'Outfit'],
]
// Small pictures of every toy and garment, by id.
const icons = import.meta.glob<string>('./icons/*.webp', { eager: true, import: 'default' }),
  icon = (id: string) => icons[`./icons/${id}.webp`]
const photo: Record<string, string> = { toys, lab, rink, castle, moon }
export default function PoorNorbert(p: GameProps) {
  const link = useMemo(() => new Link(), []),
    build = useMemo(() => builder(link), [link])
  const v = p.state as View
  const [tool, setTool] = useState('hand'),
    [cat, setCat] = useState<Cat>('hands'),
    [panel, setPanel] = useState<'' | 'wear' | 'rooms'>(''),
    [feed, push] = useFeed(3.2, 4),
    [banner, setBanner] = useState<{
      id: number
      title: string
      sub?: string
      tone?: 'good' | 'bad' | 'accent'
    }>(),
    [shy, setShy] = useState(''),
    [hint, setHint] = useState(true)
  const done = useRef({ grab: false, toy: false, buy: false })
  const name = (id: string) =>
    id === p.me.id ? 'You' : (p.players.find((q) => q.id === id)?.name ?? 'Somebody')
  const play = v.mode === 'play',
    pilot = v.pilot === p.me.id,
    me = v.h.find((h) => h[0] === p.me.id)
  const owned = (t: Tool) => v.own[tools.indexOf(t)] === '1'

  const select = (t: Tool) => {
    if (!owned(t)) {
      if (!play) return
      if (v.bank < t.cost) {
        setShy(t.id)
        window.setTimeout(() => setShy(''), 420)
        link.world?.audio.play('error', { gain: 0.6 })
        return
      }
      p.send({ type: 'buy', key: 'tool', id: t.id })
      done.current.buy = true
    }
    if (t.id !== 'hand') done.current.toy = true
    link.tool = t.id
    setTool(t.id)
    setCat(t.cat)
    // A purchase has to land before the toy can be equipped.
    p.send({ type: 'tool', id: t.id })
  }
  const latest = useRef({ v, select, cat, tool, panel, name, push })
  latest.current = { v, select, cat, tool, panel, name, push }

  useEffect(() => {
    let n = 0,
      shown = 0
    const note = (title: string, sub?: string, tone?: 'good' | 'bad' | 'accent') => {
      setBanner({ id: ++n, title, sub, tone })
      window.clearTimeout(shown)
      shown = window.setTimeout(() => setBanner(undefined), 2300)
    }
    link.event = (e) => {
      const { name, push } = latest.current
      if (e.type === 'grab' && e.by === p.me.id) done.current.grab = true
      else if (e.type === 'bought') {
        const list = e.kind === 'tool' ? tools : e.kind === 'place' ? places : wardrobe
        push(`${name(e.by)} unlocked ${list.find((q) => q.id === e.id)?.name}`, 'good')
        if (e.kind === 'place') p.send({ type: 'place', id: e.id })
      } else if (e.type === 'apart')
        note('In pieces!', e.by ? `${name(e.by)} took him apart. +${e.c}` : 'He did that himself', 'accent')
      else if (e.type === 'whole') note('Good as new', 'Mostly', 'good')
      else if (e.type === 'rip') push('A limb came off. It will find its way back', 'info')
      else if (e.type === 'bonk')
        push(`Norbert hit ${name(e.who) === 'You' ? 'your' : name(e.who) + "'s"} hand`, 'bad')
      else if (e.type === 'pilot')
        note(
          name(e.by) === 'You' ? 'You are Norbert!' : `${name(e.by)} is Norbert`,
          name(e.by) === 'You' ? 'Run, jump, and throw things at their hands' : 'Get him!',
          'accent',
        )
      else if (e.type === 'finale') note('Time is up!', undefined, 'accent')
      else if (e.type === 'tidy') push('Tidied up', 'info')
    }
    return () => window.clearTimeout(shown)
  }, [link])
  // Keeps the server on the same toy, for example right after buying it.
  useEffect(() => {
    if (!me) return
    const t = toolOf(tool)
    if (t && tools[me[4] as number]?.id !== tool && owned(t)) p.send({ type: 'tool', id: tool })
  }, [v.own, me?.[4], tool])
  useEffect(() => {
    const at = (d: number) => {
      const { cat, select, v } = latest.current
      const list = tools.filter((t) => t.cat === cat && v.own[tools.indexOf(t)] === '1')
      if (!list.length) return
      const i = list.findIndex((t) => t.id === latest.current.tool)
      select(list[(i + d + list.length) % list.length])
    }
    const shelf = (d: number) => {
      const i = cats.findIndex((c) => c.id === latest.current.cat)
      setCat(cats[(i + d + cats.length) % cats.length].id)
      link.world?.audio.play('tab')
    }
    const key = (e: KeyboardEvent) => {
      if (e.repeat || (e.target as Element)?.closest?.('input,textarea,select') || latest.current.panel)
        return
      if (e.code === 'KeyQ') shelf(-1)
      else if (e.code === 'KeyE') shelf(1)
      else if (e.code === 'KeyF') p.send({ type: 'taunt' })
      else if (/^Digit[1-9]$/.test(e.code)) {
        const t = tools.filter((t) => t.cat === latest.current.cat)[+e.code[5] - 1]
        if (t) latest.current.select(t)
      }
    }
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element)?.closest?.('.ui-modal')) return
      at(e.deltaY > 0 ? 1 : -1)
    }
    window.addEventListener('keydown', key)
    window.addEventListener('wheel', wheel, { passive: true })
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('wheel', wheel)
    }
  }, [link])

  useEffect(() => {
    setHint(true)
    const id = window.setTimeout(() => setHint(false), 3200)
    return () => window.clearTimeout(id)
  }, [tool])
  const chain = v.combo > 1,
    times = multiplier(v.combo),
    rank = [...v.h].sort((a, b) => (b[8] as number) - (a[8] as number)),
    current = toolOf(tool)!
  const list = tools.filter((t) => t.cat === cat)
  const mood =
    v.hp <= 0
      ? 'In pieces'
      : v.hp < 0.25
        ? 'Held together by one thread'
        : v.hp < 0.6
          ? 'Losing stuffing'
          : v.hp < 0.86
            ? 'A little ruffled'
            : 'Fully stuffed'
  return (
    <div className="arc norbert">
      <Stage p={p} build={build} />
      <div className="nb-numbers" ref={(el) => void (link.numbers = el)}>
        {Array.from({ length: 26 }, (_, i) => (
          <span key={i} />
        ))}
      </div>
      <div className="nb-bubble" data-on="0" ref={(el) => void (link.bubble = el)} role="status" />
      <Hud skin="candy" audio={link.world?.audio} accent="#ffc62f">
        <Slot at="top-left">
          <div className="nb-status">
            <b>Norbert</b>
            <i style={{ '--hp': v.hp } as React.CSSProperties}>
              <u style={{ background: v.hp < 0.3 ? '#ff5347' : v.hp < 0.6 ? '#ffab2e' : undefined }} />
            </i>
            <small>
              {mood}
              {v.n > 0 && ` · sewn back ${v.n}×`}
            </small>
          </div>
          {v.h.length > 1 && (
            <div className="nb-crew">
              <Scores
                rows={rank.map((h) => ({
                  id: h[0] as string,
                  name: name(h[0] as string),
                  sub: v.pilot === h[0] ? 'is Norbert' : undefined,
                  value: (h[8] as number).toLocaleString('en-US'),
                  me: h[0] === p.me.id,
                  color: hex(inks[h[1] as number]),
                }))}
              />
            </div>
          )}
          <Feed list={feed} />
        </Slot>
        <Slot at="top">
          {!play && v.phase !== 'count' && (
            <div className={'nb-clock' + (v.left < 11 ? ' is-late' : '')}>
              {timeCode(Math.ceil(v.left))}
              {v.turn && (
                <small>
                  Turn {v.turn[0]} of {v.turn[1]}
                </small>
              )}
            </div>
          )}
          {!p.spectating && !pilot && !chain && !banner && (
            <Coach
              id="buddy"
              steps={[
                { text: 'Hold left click on Norbert, then flick and let go', done: done.current.grab },
                { text: 'Pick a toy from the shelf and click near him', done: done.current.toy },
                {
                  text: 'Spend your coins on a locked toy',
                  done: done.current.buy || !play || p.options.toys === 'all',
                },
              ]}
            />
          )}
          {chain && (
            <div className="nb-combo" key={Math.floor(v.combo / 8)} data-hot={times >= 3}>
              <b>{v.combo}</b>
              <span>
                hits
                <em>×{times}</em>
              </span>
              <i style={{ '--left': v.chain } as React.CSSProperties} />
            </div>
          )}
        </Slot>
        {banner && <Banner id={banner.id} title={banner.title} sub={banner.sub} tone={banner.tone} />}
        {!play && <Countdown left={v.phase === 'count' ? v.left - 0.6 : -2} go="Go!" />}
        <Slot at="top-right">
          {play && (
            <div className="nb-bank" title="Coins shared by the room">
              <Coins />
              <Count value={v.bank} />
            </div>
          )}
          <div className="nb-side">
            <Btn icon={<Shirt />} onClick={() => setPanel('wear')}>
              Dress him
            </Btn>
            <Btn icon={<DoorOpen />} onClick={() => setPanel('rooms')}>
              Rooms
            </Btn>
            {play && (!v.pilot || pilot) && (
              <Btn icon={<PersonStanding />} on={pilot} onClick={() => p.send({ type: 'pilot' })}>
                {pilot ? 'Leave his body' : 'Be Norbert'}
              </Btn>
            )}
            {play && v.p.length > 8 && (
              <Btn icon={<Trash2 />} onClick={() => p.send({ type: 'tidy' })}>
                Tidy up
              </Btn>
            )}
          </div>
        </Slot>
        {!p.spectating && !pilot && (
          <Slot at="bottom" gap={6} className="nb-shelf">
            {hint && (
              <div className="nb-tip" key={tool}>
                <b>{current.name}</b> {current.tip}
              </div>
            )}
            <div className="nb-cats" role="tablist">
              <Key>Q</Key>
              {cats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={c.id === cat}
                  onClick={() => (setCat(c.id), link.world?.audio.play('tab'))}
                >
                  {c.name}
                </button>
              ))}
              <Key>E</Key>
            </div>
            <div className="nb-tools">
              {list.map((t, i) => {
                const have = owned(t),
                  rich = v.bank >= t.cost
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={[
                      'nb-tool',
                      t.id === tool && 'is-on',
                      !have && 'is-locked',
                      !have && rich && 'is-ready',
                      shy === t.id && 'is-shy',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-pressed={t.id === tool}
                    aria-label={have ? t.name : `${t.name}, costs ${t.cost}`}
                    onPointerEnter={() => link.world?.audio.play('hover')}
                    onClick={(e) => {
                      link.world?.audio.unlock()
                      link.world?.audio.play('pick')
                      select(t)
                      if (e.detail) e.currentTarget.blur()
                    }}
                  >
                    <em>{i + 1}</em>
                    <img src={icon(t.id)} alt="" draggable={false} />
                    <b>{t.name}</b>
                    {!have && (
                      <i>
                        {rich ? <Coins /> : <Lock />}
                        {t.cost}
                      </i>
                    )}
                  </button>
                )
              })}
            </div>
          </Slot>
        )}
        {pilot && (
          <Slot at="bottom">
            <div className="nb-pilot">
              <span>
                <Key>A</Key>
                <Key>D</Key> Run
              </span>
              <span>
                <Key>W</Key> Jump
              </span>
              <span>
                <Key>LMB</Key> Hold to grab, let go to throw
              </span>
              <span>
                <Key>F</Key> Taunt
              </span>
            </div>
          </Slot>
        )}
        {panel === 'wear' && (
          <Modal title="Norbert's wardrobe" close={() => setPanel('')} wide>
            <div className="nb-wear">
              {slots.map(([slot, title]) => (
                <section key={slot}>
                  <h3>{title}</h3>
                  <div>
                    {slot !== 'skin' && (
                      <button
                        type="button"
                        aria-pressed={!v.look[slot]}
                        onClick={() => p.send({ type: 'wear', key: slot, id: '' })}
                      >
                        <span className="nb-none" />
                        <b>None</b>
                      </button>
                    )}
                    {wardrobe
                      .filter((q) => q.slot === slot)
                      .map((q) => {
                        const have = v.wear[wardrobe.indexOf(q)] === '1',
                          rich = v.bank >= q.cost
                        return (
                          <button
                            key={q.id}
                            type="button"
                            className={have ? '' : 'is-locked'}
                            disabled={!have && (!rich || !play)}
                            aria-pressed={v.look[slot] === q.id}
                            onClick={() => {
                              link.world?.audio.play('pop')
                              if (!have) p.send({ type: 'buy', key: 'wear', id: q.id })
                              p.send({ type: 'wear', key: slot, id: q.id })
                            }}
                          >
                            {slot === 'skin' ? (
                              <span
                                className="nb-swatch"
                                style={{
                                  background:
                                    q.id === 'zebra'
                                      ? 'repeating-linear-gradient(20deg,#f4f1ec 0 8px,#2b2733 8px 15px)'
                                      : hex(skins[q.id].body),
                                  borderColor: hex(skins[q.id].trim),
                                }}
                              />
                            ) : (
                              <img src={icon('wear-' + q.id)} alt="" />
                            )}
                            <b>{q.name}</b>
                            {!have && (
                              <i>
                                <Coins />
                                {q.cost}
                              </i>
                            )}
                          </button>
                        )
                      })}
                  </div>
                </section>
              ))}
            </div>
          </Modal>
        )}
        {panel === 'rooms' && (
          <Modal title="Pick a room" close={() => setPanel('')} wide>
            <div className="nb-rooms">
              {places.map((q, i) => {
                const have = v.spots[i] === '1'
                return (
                  <button
                    key={q.id}
                    type="button"
                    disabled={!have && (v.bank < q.cost || !play)}
                    aria-pressed={v.place === q.id}
                    onClick={() => {
                      if (have) p.send({ type: 'place', id: q.id })
                      else p.send({ type: 'buy', key: 'place', id: q.id })
                      setPanel('')
                    }}
                  >
                    <span style={{ backgroundImage: `url(${photo[q.id]})` }} />
                    <b>{q.name}</b>
                    <small>{q.tip}</small>
                    {!have && (
                      <i>
                        <Coins />
                        {q.cost}
                      </i>
                    )}
                  </button>
                )
              })}
            </div>
          </Modal>
        )}
        {v.phase === 'end' && (
          <Modal title={rank[0]?.[0] === p.me.id ? 'You win!' : `${name(rank[0]?.[0] as string)} wins!`}>
            <div className="nb-end">
              <Sparkles />
              <Scores
                ranked
                rows={rank.map((h) => ({
                  id: h[0] as string,
                  name: name(h[0] as string),
                  value: (h[8] as number).toLocaleString('en-US'),
                  me: h[0] === p.me.id,
                  color: hex(inks[h[1] as number]),
                  sub: h[11] ? `Took him apart ${h[11]}×` : undefined,
                }))}
              />
              <p>
                <Wrench /> Norbert has asked for a day off.
              </p>
            </div>
          </Modal>
        )}
      </Hud>
    </div>
  )
}
