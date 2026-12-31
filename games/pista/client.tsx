import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { GameProps } from '../../packages/game-sdk'
import { Stage, type World } from '../common/stage'
import { Banner, Feed, Hud, useFeed } from '../common/ui'
import { Builder, Party } from './builder'
import { Photo, Podium } from './ceremony'
import { Show, type Note } from './game'
import { Race } from './hud'
import type { View } from './net'
import { Garage } from './shop'
import './style.css'

type Big = Extract<Note, { kind: 'big' }>
export default function Game(p: GameProps) {
  const [show, setShow] = useState<Show>(),
    early = useRef<unknown[]>([]),
    live = useRef<Show>(undefined)
  const build = useMemo(
    () => (w: World) => {
      const s = new Show(w)
      live.current = s
      // Messages that came in while the scene was being built
      early.current.forEach((e) => s.event(e))
      early.current = []
      setShow(s)
      return (dt: number, t: number) => s.update(dt, t)
    },
    [],
  )
  const { subscribe } = p
  useEffect(
    () =>
      subscribe((e) =>
        live.current ? live.current.event(e) : early.current.push(e) > 200 && early.current.shift(),
      ),
    [subscribe],
  )
  useEffect(() => () => live.current?.dispose(), [])
  return (
    <div className="arc pista">
      <Stage p={p} build={build} />
      {show && <Interface show={show} view={p.state as View} />}
    </div>
  )
}
function Interface({ show, view }: { show: Show; view: View }) {
  useSyncExternalStore(show.watch, () => show.version)
  const [feed, push] = useFeed(3.6, 4),
    [big, setBig] = useState<Big & { id: number }>()
  useEffect(() => {
    let n = 0,
      timer = 0
    const off = show.hear((e) => {
      if (e.kind === 'feed') push(e.text, e.tone)
      else if (e.kind === 'big') {
        setBig({ ...e, id: ++n })
        window.clearTimeout(timer)
        timer = window.setTimeout(() => setBig(undefined), 2400)
      }
    })
    return () => {
      off()
      window.clearTimeout(timer)
    }
  }, [show, push])
  const { scene } = show,
    seated = view.seats.some((s) => s.id === show.id)
  return (
    <Hud skin="paper" audio={show.w.audio} className={'at-' + scene}>
      {scene === 'studio' && seated && <Garage show={show} view={view} />}
      {(scene === 'drive' || scene === 'race' || scene === 'watch') && <Race show={show} view={view} />}
      {scene === 'edit' && <Builder show={show} view={view} />}
      {scene === 'build' && seated && <Party show={show} view={view} />}
      {scene === 'photo' && <Photo view={view} />}
      {scene === 'podium' && <Podium show={show} view={view} />}
      <Feed list={feed} />
      {big && scene !== 'studio' && <Banner id={big.id} title={big.text} sub={big.sub} tone={big.tone} />}
    </Hud>
  )
}
