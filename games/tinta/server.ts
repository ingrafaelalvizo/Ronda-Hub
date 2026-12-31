import { randomInt } from 'node:crypto'
import type { GameContext, GameServer } from '../../packages/game-sdk'
import { valid, similarity, speedWords, studyCard, type Page, type InkState } from './model'
import { prompts } from './prompts'

export default function ink(ctx: GameContext): GameServer {
  const speed = ctx.options.mode === 1,
    creature = ctx.options.mode === 2,
    copy = ctx.options.mode === 3
  const ids = ctx.players().map((p) => p.id),
    active = new Set(ids),
    n = ids.length
  const names = Object.fromEntries(ctx.players().map((p) => [p.id, p.name]))
  const pool = speed ? [...speedWords] : [...prompts]
  const secret = ids.map(() => pool.splice(randomInt(pool.length), 1)[0])
  const seed = randomInt(4),
    two = n === 2 && !speed && !creature && !copy
  const chains: Page[][] = ids.map((_, i) =>
    two || speed
      ? [{ author: '', text: secret[i] }]
      : copy
        ? [{ author: '', text: 'Original', strokes: studyCard(seed + i) }]
        : [],
  )
  const total = speed ? n : copy ? 1 : creature ? 3 : Number(ctx.options.length)
  const showLength = copy || speed ? 2 : total
  const seconds = Number(ctx.options.seconds) * 1000
  let round = two ? 1 : 0,
    start = ctx.now(),
    end = start + seconds + (copy ? 5500 : 0)
  let mode: InkState['mode'] = 'work',
    cursor = 0,
    paused = 0,
    wait = 0,
    winner = -1,
    finished = false
  const ready = new Set<string>(),
    draft = new Map<string, Page>(),
    votes = new Map<string, number[]>()
  const selected = new Map<string, number>()
  const points = Object.fromEntries(ids.map((id) => [id, 0]))
  const lastReaction = new Map<string, number>(),
    stickers = new Map<string, number>(),
    feedback = new Map<string, string>()
  const host = () => ids.find((id) => active.has(id)) ?? ids[0]
  const key = (id: string) => (ids.indexOf(id) - round + Number(two) + 10 * n) % n
  const drawing = (id: string) => (speed ? ids[round] === id : creature || copy || !!(round % 2))
  const challenge = (id: string) => (ctx.options.challenge && drawing(id) ? (key(id) + round) % 4 : undefined)
  const counts = (category = 0) =>
    chains.map((_, i) => [...votes.values()].filter((v) => v[category] === i).length)
  const awards = () => [0, 1, 2].map((i) => (votes.size ? counts(i).indexOf(Math.max(...counts(i))) : -1))
  const scores = () =>
    ids.map((id, i) => ({
      id,
      points: speed || copy ? points[id] : counts()[i],
      detail: speed
        ? 'Speed points'
        : copy
          ? 'Memory match %'
          : i === winner
            ? 'Favorite transformation'
            : 'Story votes',
    }))
  const all = () =>
    active.size > 0 && [...active].every((id) => ready.has(id) || (speed && id === ids[round]))
  function next() {
    if (mode !== 'work') return
    if (speed) {
      const artist = ids[round]
      chains[round].push(draft.get(artist) ?? { author: artist, missed: true, strokes: [] })
    } else
      for (const id of ids) {
        const page = draft.get(id)
        if (copy && page?.strokes) {
          page.score = similarity(chains[key(id)][0].strokes!, page.strokes)
          points[id] = page.score
        }
        chains[key(id)].push(
          page?.text || page?.strokes?.length
            ? page
            : {
                author: id,
                missed: true,
                text: drawing(id) || round ? undefined : secret[ids.indexOf(id)],
                strokes: drawing(id) ? [] : undefined,
              },
        )
      }
    ready.clear()
    draft.clear()
    stickers.clear()
    feedback.clear()
    round++
    start = ctx.now()
    if (round >= total) {
      mode = 'show'
      end = start + 3300
    } else end = start + seconds
    ctx.changed()
  }
  function show(skip = false) {
    if (mode !== 'show') return
    paused = wait = 0
    cursor = skip ? (Math.floor(cursor / showLength) + 1) * showLength : cursor + 1
    start = ctx.now()
    if (cursor >= showLength * n) {
      mode = 'vote'
      end = start + 35000
    } else end = start + (chains[Math.floor(cursor / showLength)][cursor % showLength].strokes ? 4300 : 3300)
    ctx.changed()
  }
  function endVote() {
    winner = awards()[0]
    mode = 'end'
    end = ctx.now() + 30000
    ctx.changed()
  }
  function finish() {
    if (!finished) {
      finished = true
      ctx.finish(scores())
    }
  }
  function work(id: string, a: Record<string, unknown>) {
    if (a.round !== round || ready.has(id) || (copy && ctx.now() < start + 5500)) return
    const page: Page = { author: id }
    if (drawing(id)) {
      const rule = challenge(id)
      if (!Array.isArray(a.strokes) || a.strokes.length > (rule === 0 ? 3 : 120) || !a.strokes.every(valid))
        return
      if (
        JSON.stringify(a.strokes).length > 56000 ||
        a.strokes.filter((s) => s.tool === 'Fill').length > 8 ||
        (rule === 1 && a.strokes.some((s) => !['erase', '#4f82ec'].includes(s.color)))
      )
        return
      page.strokes = a.strokes
      page.challenge = rule
    } else {
      if (typeof a.text !== 'string' || a.text.length > 110) return
      page.text = a.text.trim()
      if (speed && a.type === 'send') {
        if (page.text.toLowerCase() !== secret[round]) {
          feedback.set(id, 'Try again!')
          ctx.changed()
          return
        }
        const score = 20 + Math.ceil(((end - ctx.now()) * 80) / seconds)
        points[id] += score
        points[ids[round]] += 30
        feedback.set(id, 'Correct! +' + score)
      }
    }
    draft.set(id, page)
    if (speed && drawing(id)) {
      ctx.changed()
      return
    }
    if (a.type !== 'send' || !(page.text || page.strokes?.length)) return
    ready.add(id)
    if (all()) next()
    else ctx.changed()
  }
  return {
    join(p) {
      if (ids.includes(p.id)) active.add(p.id)
      ctx.changed()
    },
    leave(id) {
      active.delete(id)
      if (mode === 'work' && active.size && (all() || (speed && ids[round] === id))) next()
      else if (mode === 'vote' && active.size && [...active].every((id) => votes.has(id))) endVote()
      ctx.changed()
    },
    view(id): InkState {
      const v: InkState = {
        mode,
        names,
        host: host(),
        start,
        end,
        round,
        total,
        ready: [...ready],
        points,
        stickers: [0, 1, 2, 3].map((i) => [...stickers.values()].filter((u) => u === i).length),
      }
      if (mode === 'work') {
        if (active.has(id)) {
          const artist = ids[round]
          v.task = {
            previous: speed
              ? artist === id
                ? chains[round][0]
                : draft.get(artist)
              : creature || copy
                ? undefined
                : chains[key(id)].at(-1),
            challenge: challenge(id),
            suggestion: round || speed || copy || creature ? '' : secret[ids.indexOf(id)],
            draft: draft.get(id),
            draw: drawing(id),
            artist: speed ? artist : undefined,
            feedback: feedback.get(id),
            hint: speed ? secret[round].replace(/./g, '_ ') : undefined,
            study: copy && ctx.now() < start + 5500 ? chains[key(id)][0].strokes : undefined,
          }
        }
      } else if (mode === 'show') {
        const i = Math.floor(cursor / showLength),
          chain = chains[i]
        v.reveal = {
          head: chain[0],
          chain: i,
          pages: chain.slice(0, (cursor % showLength) + 1),
          paused,
          elapsed: wait,
        }
      } else {
        const summary = ({ author, text, score }: Page) => ({ author, text, score })
        v.gallery = chains.map((c, i) => ({
          head: summary(c[0]),
          tail: summary(c.at(-1)!),
          pages: i === (selected.get(id) ?? 0) ? c : [],
        }))
        v.choice = votes.get(id)?.[0]
        if (mode === 'end') {
          v.counts = counts()
          v.winner = winner
          v.awards = awards()
        }
      }
      return v
    },
    action(id, raw) {
      if (finished || !active.has(id) || !raw || typeof raw !== 'object') return
      const a = raw as Record<string, unknown>,
        now = ctx.now(),
        value = a.value as number
      if (mode === 'work' && now < end) {
        if (a.type === 'draft' || a.type === 'send') work(id, a)
        if (a.type === 'sticker' && ready.has(id) && Number.isInteger(value) && value >= 0 && value < 4) {
          stickers.set(id, value)
          ctx.changed()
        }
      } else if (mode === 'show') {
        if (
          a.type === 'reaction' &&
          [0, 1, 2].includes(value) &&
          now - (lastReaction.get(id) ?? -Infinity) > 900
        ) {
          lastReaction.set(id, now)
          ctx.emit({ type: 'reaction', id, value })
        }
        if (host() !== id || a.start !== start) return
        if (a.type === 'next' || a.type === 'skip') show(a.type === 'skip')
        if (a.type === 'pause') {
          if (paused) {
            const delta = now - paused
            start += delta
            end += delta
            paused = 0
          } else {
            paused = now
            wait = now - start
          }
          ctx.changed()
        }
      } else if (
        (mode === 'vote' || mode === 'end') &&
        a.type === 'story' &&
        Number.isInteger(value) &&
        value >= 0 &&
        value < n
      ) {
        selected.set(id, value)
        ctx.changed()
      } else if (mode === 'vote' && a.type === 'vote' && !votes.has(id)) {
        const ballot = [a.index, a.funny ?? a.index, a.artist ?? a.index] as number[]
        if (!ballot.every((i) => Number.isInteger(i) && i >= 0 && i < n)) return
        votes.set(id, ballot)
        if ([...active].every((id) => votes.has(id))) endVote()
        else ctx.changed()
      } else if (mode === 'end' && a.type === 'done' && id === host()) finish()
    },
    tick() {
      if (mode === 'work' && speed && !active.has(ids[round]) && active.size) {
        next()
        return
      }
      if ((paused && ctx.now() - paused < 25000) || ctx.now() < end) return
      if (mode === 'work') next()
      else if (mode === 'show') show()
      else if (mode === 'vote') endVote()
      else finish()
    },
    scores,
    dispose() {
      draft.clear()
      chains.length = 0
      active.clear()
    },
  }
}
