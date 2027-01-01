import type { GoalReader } from './types'
import type { BenchView } from '../../../games/pulso/bench/types'
import { startName, workshop } from '../../../games/pulso/bench/choices'
import { free, minBid, price, stake, type Harbor } from '../../../games/borough/wharf'
import { full, hues, legal, type View as Cards } from '../../../games/spectrum/cards'
import type { InkState } from '../../../games/tinta/model'
import { scripts, type Film } from '../../../games/cabina/model'
import type { Studio } from '../../../games/studio16/shared'
import type { View as Lab } from '../../../games/paradox/wire'
import type { View as Circuit } from '../../../games/pista/net'
import type { View as Keepers } from '../../../games/galaxykeepers/sim'
import { canReviveAtStation, place, rules } from '../../../games/galaxykeepers/data'
import { inShip } from '../../../games/galaxykeepers/ground'
import { layoutOf } from '../../../games/galaxykeepers/layout'
import { Lock } from '../../../games/galaxykeepers/walk'

function warning(seconds: number, label: string) {
  return seconds > 0 && seconds <= 6 ? `${label} · ${Math.ceil(seconds)}s` : undefined
}

const borough: GoalReader = ({ state, id, now, options }) => {
  const s = state as Harbor | null
  const me = s?.sailors.find((p) => p.id === id)
  const turn = s?.who === id
  const offer = s?.deal?.to === id
  const a = s?.auction
  const bid = a && me && a.leader !== id && minBid(a) <= me.cash
  const lots = s?.lots.filter((l) => id && l.owner === id).length ?? 0
  const next = () => {
    if (!s || !me) return 'Click a die to sail to a property'
    if (s.over) return 'Check your net worth in the standings'
    if (offer) return 'Review the offer and answer the deal'
    if (turn && s.deal) return 'Wait for the reply or cancel your deal'
    if (turn && s.action === 'move') return 'Click a die to sail its route'
    if (turn && s.action === 'buy')
      return free(s, me) >= price(me.pos)
        ? 'Click Buy to collect rent on this lot'
        : 'Pass this lot to auction'
    if (turn) return 'Click End turn to hand over the dice'
    if (bid) return `Bid ¤${minBid(a)} for the auction lot`
    if (!me.call && free(s, me) >= stake) return 'Predict the next roll with Short or Long'
    return 'Open Holdings to check your contracts'
  }
  return {
    win: `Have the highest net worth after ${s?.max ?? options.rounds ?? 16} tides. Buy lots, earn rent and repay debt.`,
    next: next(),
    progress: s ? `Tide ${s.round}/${s.max} · ${lots} lots` : undefined,
    urgent:
      s && !s.over
        ? offer
          ? warning((s.deal!.until - now) / 1000, 'Deal expires')
          : turn
            ? warning((s.until - now) / 1000, 'Turn ends')
            : bid
              ? warning((a.until - now) / 1000, 'Bids close')
              : undefined
        : undefined,
    controls: [
      ['Click die', 'Sail the chosen route'],
      ['Buy', 'Claim the property'],
      ['Click lot', 'Upgrade or offer a trade'],
      ['Holdings', 'Review contracts and loans'],
    ],
    medals: [
      ['First deed', 'Own a harbor lot', lots > 0],
      ['Going once', 'Win an auction', (me?.hammers ?? 0) > 0],
      ['Signed and sealed', 'Complete a private contract', !!me?.done.length],
    ],
  }
}

const spectrum: GoalReader = ({ state, id, now, options }) => {
  const s = state as Cards | null
  const me = s?.players.find((p) => p.id === id)
  const turn = s?.who === id,
    playing = s?.phase === 'play'
  const teams = s?.teams ?? options.mode === 'teams'
  const need = Math.ceil(Number(s?.rounds ?? options.rounds ?? 1) / 2)
  const events = s?.events.filter((e) => e.who === id) ?? []
  const call = me?.call && now < me.call.until
  const catchable = s?.players.find(
    (p) => p.team !== me?.team && p.call && now >= p.call.from && now < p.call.until,
  )
  const next = () => {
    if (!s || !me) return 'Drag a matching card to either current'
    if (!playing) return s.over ? 'Check the match results' : 'Check the scores before the next deal'
    if (call) return 'Press Call last card!'
    if (catchable) return 'Press Catch before they call'
    if (turn && s.pending) return 'Play a +2 to pass the draw pile on'
    if (turn && me.flow >= full && me.count > 1) return 'Open Surge to spend your full flow'
    for (const card of s.hand) {
      const lane = s.top.findIndex((_, i) => legal(s, id, card, i))
      if (lane < 0) continue
      const name = card.h === -1 ? card.v : hues[card.h] + ' ' + card.v
      return `${turn ? 'Drag' : 'Jump in with'} ${name} ${turn ? 'to the ' : 'on the '}${lane ? 'right' : 'left'}`
    }
    return turn ? 'Click Draw & pass to pick up a card' : 'Watch for an exact card to jump in'
  }
  return {
    win: `${teams ? 'Help your team empty one hand' : 'Empty your hand'} first to win ${need === 1 ? 'the round' : need + ' rounds'}.`,
    next: next(),
    progress: me ? `${me.count} cards · ${me.wins}/${need} wins` : undefined,
    urgent: !playing
      ? undefined
      : call
        ? warning((me!.call!.until - now) / 1000, 'Call now')
        : turn && s.pending
          ? `Stack or take +${s.pending}`
          : turn
            ? warning((s.until - now) / 1000, 'Turn ends')
            : catchable
              ? 'Catch window open'
              : undefined,
    controls: [
      ['Drag card', 'Match a hue or symbol'],
      ['Draw & pass', 'Take a card and end your turn'],
      ['Call last card!', 'Protect your final card'],
      ['Surge', 'Spend eight flow'],
    ],
    medals: [
      ['Double spark', 'Play a number matching both currents', events.some((e) => e.t === 'play' && e.spark)],
      ['Cut in', 'Play an identical card out of turn', events.some((e) => e.t === 'play' && e.jump)],
      ['Clear waters', 'Win a round' + (teams ? ' with your team' : ''), (me?.wins ?? 0) > 0],
    ],
  }
}

const tinta: GoalReader = ({ state, id, options, now }) => {
  const s = state as InkState | null
  const mode = Number(options.mode ?? 0),
    speed = mode === 1,
    creature = mode === 2,
    copy = mode === 3
  const own = !!s?.ready.includes(id),
    host = s?.host === id,
    voted = s?.choice != null
  const pages = s?.reveal?.pages ?? s?.gallery?.flatMap((g) => g.pages) ?? []
  const art = pages.some((p) => p.author === id && !p.missed && !!p.strokes?.length)
  const points = s?.points[id] ?? 0
  const votes = s?.counts?.[Object.keys(s.names).indexOf(id)] ?? 0
  const next = () => {
    if (s?.mode === 'end') return host ? 'Press Results to finish the round' : 'Save your favorite story'
    if (s?.mode === 'vote')
      return voted ? 'Browse the other stories' : 'Pick your favorites and press Cast votes'
    if (s?.mode === 'show') return host ? 'Press Next to advance the reveal' : 'React to the reveal'
    if (own) return 'Send a sticker while the others finish'
    const t = s?.task
    if (s && !t) return 'Watch for the next reveal'
    if (copy)
      return t?.study || !s ? 'Memorize the lines before they disappear' : 'Redraw the picture from memory'
    if (creature) return 'Draw your part of the creature'
    if (speed)
      return t?.artist === id ? 'Sketch the secret word for the group' : 'Type a guess as the sketch appears'
    if (t?.draw) return 'Draw the prompt on your canvas'
    return t?.previous ? 'Describe the drawing in one sentence' : 'Write a prompt for the next artist'
  }
  return {
    win: speed
      ? 'Score the most points by guessing quickly and drawing clues others can guess.'
      : copy
        ? 'Redraw the picture from memory for the highest match percentage.'
        : creature
          ? 'Draw three parts together and win the most votes for your creature.'
          : 'Pass drawings and guesses around. Win the most votes for your story’s transformation.',
    next: next(),
    progress: s
      ? speed
        ? `${points} pts · ${Math.min(s.round + 1, s.total)}/${s.total}`
        : copy && s.mode !== 'work'
          ? `${points}% match`
          : s.mode === 'work'
            ? `Page ${s.round + 1}/${s.total}`
            : s.mode === 'show'
              ? `Story ${(s.reveal?.chain ?? 0) + 1}/${Object.keys(s.names).length}`
              : voted
                ? 'Votes sent'
                : 'Gallery'
      : undefined,
    urgent:
      s?.mode === 'work' && !own
        ? warning((s.end - now) / 1000, 'Page closes')
        : s?.mode === 'vote' && !voted
          ? warning((s.end - now) / 1000, 'Voting ends')
          : undefined,
    controls: [
      ['Drag', 'Draw on the canvas'],
      speed ? ['Guess', 'Submit your answer'] : ['Send page', 'Pass your contribution'],
      ['Cast votes', 'Submit your favorites'],
      ['Save story', 'Keep a copy on this device'],
    ],
    medals: [
      ['On display', 'Get your drawing into the reveal', art],
      ['On the jury', 'Cast your votes', voted],
      speed
        ? ['Quick draw', 'Score 100 speed points', points >= 100]
        : copy
          ? ['Photographic', 'Match at least 70% of the original', points >= 70]
          : ['Crowd favorite', 'Receive a story vote', votes > 0],
    ],
  }
}

const cabina: GoalReader = ({ state, id, options, now }) => {
  const s = state as Film | null
  const mode = Number(options.mode ?? 0),
    battle = mode === 2,
    voted = s?.selected != null
  const script = scripts[Number(options.film)] ?? scripts[0]
  const mine = (s?.lines ?? [])
    .map((line, i) => ({ line, i }))
    .filter(({ line, i }) => line.owner === id || i === s?.ownEnding)
  const votes = mine.reduce((n, { i }) => n + (s?.votes[i] ?? 0), 0)
  const changed = mine.some(({ line, i }) => line.voiced || line.caption !== script.lines[s!.roles[i]]?.[0])
  const ready = !!s?.ready.includes(id)
  const next = () => {
    if (s?.phase === 'vote')
      return voted
        ? 'Save captions to keep the reel'
        : battle
          ? 'Pick a rival ending to vote for'
          : 'Pick a line and press Vote for'
    if (s?.phase === 'screen') return 'Watch for the funniest delivery'
    if (ready) return 'Watch for the premiere'
    if (s?.recording.includes(id)) return 'Finish recording your take'
    if (changed) return 'Press Ready for premiere'
    if (battle) return 'Choose a punchline for the last scene'
    return mode === 1 ? 'Apply a caption to fit your secret mood' : 'Edit your caption and press Apply'
  }
  return {
    win: battle
      ? 'Write the ending that wins the most votes at the premiere.'
      : mode === 1
        ? 'Perform your secret mood and win the most votes for your lines.'
        : mode === 3
          ? 'Dub your lines without seeing the others and win the most votes.'
          : 'Rewrite or perform your lines and win the most votes at the premiere.',
    next: next(),
    progress: s
      ? s.phase === 'edit'
        ? `${s.ready.length}/${s.cast.length} ready`
        : s.phase === 'screen'
          ? 'Premiere'
          : `${votes} votes received`
      : undefined,
    urgent:
      s?.phase === 'edit' && !ready
        ? warning((s.until - now) / 1000, 'Premiere starts')
        : s?.phase === 'vote' && !voted
          ? warning((s.until - now) / 1000, 'Voting ends')
          : undefined,
    controls: [
      ['Select line', 'Choose one of your scenes'],
      ['Rehearse', 'Preview your delivery'],
      ['Ready for premiere', 'Lock in your lines'],
      ['Vote for', 'Choose a favorite'],
    ],
    medals: [
      ['Fresh take', 'Change a caption or share a voice take', changed],
      ['Film critic', 'Vote for a performance', voted],
      ['Applause', 'Earn a vote for one of your lines', votes > 0],
    ],
  }
}

const studio16: GoalReader = ({ state, id, options, now }) => {
  if (options.mode === 'concert' || state?.concert) {
    const p = state?.players?.find((p: any) => p.id === id)
    const solo = state?.solos?.find((s: any) => s.start <= now && s.end > now)
    const jam = state?.song === 'jam'
    return {
      win: 'Vote on a set. Hit your part in time and improvise when the spotlight reaches you.',
      next:
        state?.phase === 'results'
          ? 'Review the band score and choose an encore'
          : !state || state.phase === 'vote'
            ? p?.vote
              ? state.owner === id
                ? 'Start set when the band is ready'
                : 'Wait for the conductor'
              : 'Choose your instrument and vote for a song'
            : solo
              ? solo.id === id
                ? 'Your solo · improvise on the full instrument'
                : 'Cheer the soloist with Space'
              : jam
                ? 'Jam freely with the band'
                : state.start > now
                  ? 'Get ready for the downbeat'
                  : p?.difficulty === 'Very hard'
                    ? 'Tap circles on the beat and follow the curves'
                    : 'Play when the notes reach the line',
      controls: [
        ['D F J K', 'Play the four lanes. Hold long notes through the tail, then release.'],
        ['Pointer', 'Very Hard · tap circles and follow moving targets'],
        ['A to K', 'Free keys during solos and jams'],
        ['Z / X', 'Change octave during solos and jams'],
        ['Space', 'Cheer'],
      ],
      progress: p ? (p.points ?? 0) + ' pts · ' + (p.best ?? 0) + ' streak' : undefined,
      urgent: solo?.id === id ? 'Solo · ' + Math.ceil((solo.end - now) / 1000) + 's' : undefined,
      medals: [
        ['Sound check', 'Play a live note', (p?.notes ?? 0) > 0 || p?.hits > 0],
        ['In time', 'Hit a five-note streak or jam 20 notes', p?.best >= 5 || (jam && p?.notes >= 20)],
        ['Spotlight', 'Play a solo or cheer three times', p?.soloNotes > 0 || p?.cheers >= 3],
      ],
    }
  }
  const s = state as Studio | null
  const tracks = s?.project.tracks ?? []
  const own = tracks.filter(
    (t) => t.notes.some((n) => n.author === id) || t.clips.some((c) => c.author === id),
  )
  const parts = tracks.filter((t) => t.notes.length || t.clips.length)
  const solo = tracks.some((t) => t.solo)
  const live = parts.filter((t) => !t.mute && t.gain > 0 && (!solo || t.solo))
  const relay = s?.challenge,
    listening = s?.project.listeners.includes(id),
    recording = s?.artists[id]?.recording
  const next = () => {
    if (listening) return 'Listen for the next layer in the mix'
    if (recording) return 'Play your part and press Finish take'
    if (relay) {
      if (!relay.first) return 'Record a two-bar sound on Input 1'
      if (!relay.beatBy)
        return relay.first.author === id
          ? 'Pass the beat to another player'
          : 'Make a beat from the recorded sound'
      if (!relay.instrumentBy)
        return [relay.first.author, relay.beatBy].includes(id)
          ? 'Pass the melody to a third player'
          : 'Record an instrument over the beat'
      return 'Compare the original and the full mix'
    }
    if (!own.length) return 'Select a track and press Record'
    if (parts.length < 3) return 'Record another part on an empty track'
    if (live.length < 3) return 'Bring three tracks into the mix'
    if (!s?.transport.playing) return 'Press Play to hear the whole loop'
    return s.owner === id ? 'Save your finished loop' : 'Listen for a part to adjust in the mix'
  }
  return {
    win: relay
      ? 'Turn a sound into a beat, add a third player’s melody and compare the mix.'
      : 'Build a three-track loop together. Play the mix and save the project.',
    next: next(),
    progress: `${parts.length} tracks · ${own.length} yours`,
    controls: [
      ['Record', 'Start a take on the selected track'],
      ['A S D F', 'Play notes'],
      ['Finish take', 'Keep the performance'],
      ['Play', 'Listen to the mix'],
    ],
    medals: [
      ['First take', 'Add notes or audio to a track', own.length > 0],
      ['Multi-instrumentalist', 'Contribute to two tracks', own.length >= 2],
      [
        'In the mix',
        'Play three audible tracks including yours',
        !!s?.transport.playing && !relay?.original && live.length >= 3 && own.some((t) => live.includes(t)),
      ],
    ],
  }
}

// Circuit Works sends a flat, five-number machine record for each jam or busy part.
type Shop = {
  mode: string
  phase: string
  paused: boolean
  crew: { id: string; team: number; built: number; kicked: number; hold: number }[]
  od: { g: number[]; w: { n: number }[]; shut: boolean }[]
  st: number[]
  level: number
  result?: { stars: number }
  progress: number[]
  shift: number
  sent: number
  streak: number
  hearts: number
  left: number
  ready: string[]
  sides?: { done: number; charges: number; dark: number; got: number }[]
  total: number
  winner: number
}
const invention: GoalReader = ({ state, id, options, now }) => {
  const field = state?.field
  if (field) {
    const result = field.state.result
    return {
      win: field.goal,
      next:
        result === 'pass'
          ? 'Test passed · Esc returns to the bench'
          : result
            ? 'R to try again or Esc to tune your build'
            : field.goal,
      progress: Math.floor(field.state.t) + 's',
      controls: [
        ['WASD / arrows', 'Pilot your build'],
        ['Space', 'Brake, jump or grab'],
        ['E / Q', 'Climb or descend'],
        ['P / R', 'Pause or restart'],
        ['Esc', 'Return to the bench'],
      ],
      medals: [
        ['Test pilot', 'Start a field test', true],
        ['On course', 'Drive or fly for ten seconds', field.state.t >= 10],
        ['Proven design', 'Pass the field test', result === 'pass'],
      ],
    }
  }
  const s = state as BenchView | undefined
  const versus = options.mode === 'showcase'
  const show = s?.phase === 'exhibit'
  const finish = s?.phase === 'results'
  const mine = s?.makers.find((p) => p.id === id)
  const left = s?.until ? Math.ceil((s.until - now) / 1000) : 0
  const free = (s?.project ?? options.project) === 'free'
  const next = () => {
    if (show) return s.votesFor ? 'Explore the other inventions' : 'Test each build and vote for a favorite'
    if (finish) return 'See how your invention did'
    if (s?.phase === 'review') return 'Review the build or keep making'
    if (mine?.ready) return 'Waiting for the other inventors'
    if (!s)
      return free || options.seed === 'blank'
        ? 'Pick a part and click the work mat'
        : options.seed === 'demo'
          ? 'Try the switches on the live circuit'
          : 'Connect the glowing sockets'
    if (!s.board.parts.length) return 'Choose a part and click the mat'
    if (s.hint) return 'Connect the highlighted sockets'
    if (!s.board.wires.length) return 'Link matching sockets on two parts'
    if (!s.running) return 'Press Space to run the circuit'
    if (s.passed)
      return versus ? 'Press Ready to exhibit your invention' : 'Test a variation or save your design'
    if (Object.values(s.readings).some((r) => r.warn)) return 'Inspect the part with a warning'
    return versus ? 'Tune your build, then press Ready' : 'Adjust a control and check its output'
  }
  return {
    win: versus
      ? 'Build in private. Show your invention and win the most votes, even with two players.'
      : free
        ? 'Invent a working circuit together. Test, tune and save it.'
        : 'Make the ' +
          startName(options).toLowerCase() +
          ' work together. Follow the test steps on your bench.',
    next: next(),
    progress: s
      ? show || finish
        ? s.makers.filter((m) => m.voted).length + ' votes'
        : s.board.parts.length + ' parts · ' + s.board.wires.length + ' links'
      : undefined,
    urgent: left > 0 && left <= 15 ? 'Build ends in ' + left + 's' : undefined,
    controls: [
      ['Output → input', 'Connect parts'],
      ['Drag', 'Move part or orbit'],
      ['Right drag', 'Pan in 3D'],
      ['R', 'Rotate part'],
      ['Wheel', 'Zoom'],
      ['Space', 'Run or pause'],
      ['F', 'Fit design'],
      ['Ctrl + Z', 'Undo'],
    ],
    medals: [
      ['Maker', 'Place or wire a part', (s?.built ?? 0) > 0],
      ['Breadboard', 'Make five connections or placements', (s?.built ?? 0) >= 5],
      versus
        ? ['Fan favorite', 'Earn a vote in the showcase', !!finish && (mine?.total ?? 0) > 0]
        : free
          ? [
              'Live circuit',
              'Connect parts and run a live output',
              !!s?.built &&
                !!s.board.wires.length &&
                s.running &&
                s.board.wires.some((w) => s.readings[w.to]?.active),
            ]
          : ['Bench tested', 'Finish a project test after making a change', !!s?.passed && s.edits > 0],
    ],
  }
}
const pulso: GoalReader = ({ state, id, options, now }) => {
  if (workshop(options.mode) || state?.workshop) return invention({ state, id, options, now })
  const s = state as Shop | null,
    mode = s?.mode ?? options.mode
  const versus = mode === 'vs',
    rush = mode === 'rush',
    free = mode === 'sandbox'
  const me = s?.crew.find((p) => p.id === id),
    side = me && s?.sides?.[me.team]
  const jam = s?.st.some((v, i) => i % 5 === 1 && v > 0)
  const built = me?.built ?? 0
  const orders = s?.od.filter((o) => !o.shut) ?? []
  const sent = orders.reduce((sum, o) => o.g.reduce((n, x) => n + x, sum), 0)
  const quota = orders.reduce((sum, o) => o.w.reduce((n, x) => n + x.n, sum), 0)
  const start = versus
    ? 'Press Enter when your route is ready'
    : rush
      ? 'Press Enter to open the doors'
      : 'Press Enter to start the shift'
  const next = () => {
    if (s?.phase === 'done')
      return s.level + 1 === s.progress.length
        ? 'Check your stars in the campaign'
        : 'Select Next order to keep shipping'
    if (s?.phase === 'over') return 'Review your final shipment count'
    if (s?.phase === 'pick') return 'Vote for a factory upgrade'
    if (s?.paused) return 'Press Space to resume the belts'
    if (me && me.hold >= 0) return 'Click a belt to drop the parcel'
    if (jam && !versus) return 'Click a jammed part to repair it'
    if (s?.phase === 'plan' && versus && s.ready.includes(id))
      return 'Check your belt direction before launch'
    if (!built && !sent) return 'Drag a belt from a chute toward a truck'
    if (s?.phase === 'plan') return start
    if (side?.charges && s?.phase === 'run') return 'Use a trick to slow the opposing line'
    return 'Route the next parcel to a matching truck'
  }
  return {
    win: versus
      ? 'Fill all your trucks before the other team.'
      : rush
        ? 'Ship as many trucks as possible before the factory runs out of hearts.'
        : free
          ? 'Build a working factory and deliver a parcel to a truck.'
          : 'Fill every truck order to clear the level. Earn stars for time, parts and energy.',
    next: next(),
    progress: s
      ? side
        ? `${side.done}/${s.total} trucks`
        : rush
          ? `${s.sent} trucks · ${s.hearts} HP`
          : quota
            ? `${sent}/${quota} parcels`
            : `${built} parts built`
      : undefined,
    urgent:
      s && !s.paused && s.phase === 'run'
        ? rush && s.hearts === 1
          ? 'Last heart'
          : side?.dark
            ? 'Power outage'
            : jam && !versus
              ? 'Belt jam'
              : undefined
        : s?.phase === 'plan'
          ? warning(s.left, 'Shift starts')
          : undefined,
    controls: [
      ['Drag', 'Lay a belt'],
      ['R', 'Rotate part'],
      ['Right click', 'Remove part'],
      free ? ['Space', 'Pause or resume'] : ['Enter', versus ? 'Ready up' : 'Start shift'],
      ['Click parcel', 'Pick up or drop'],
    ],
    medals: [
      ['Line builder', 'Place five parts', built >= 5],
      rush
        ? ['Express', 'Ship three trucks in a row', (s?.streak ?? 0) >= 3]
        : versus
          ? ['First freight', 'Fill a truck with your team', (side?.done ?? 0) > 0]
          : free
            ? ['Mechanic', 'Kick a jammed part', (me?.kicked ?? 0) > 0]
            : ['Order up', 'Finish a factory level', s?.phase === 'done' && !!s.result],
      rush
        ? ['Rush veteran', 'Ship ten trucks', (s?.sent ?? 0) >= 10]
        : versus
          ? ['Dispatch champion', 'Win a factory race', s?.phase === 'over' && !!me && s.winner === me.team]
          : free
            ? ['Assembly line', 'Place twenty parts', built >= 20]
            : ['Triple star', 'Earn all three stars in a single run', s?.result?.stars === 7],
    ],
  }
}

const firstStep: Record<string, string> = {
  'clock-in': 'Press E beside a cube to lift it',
  'through-the-wall': 'Click a pale panel to open a portal',
  'long-way-down': 'Place a portal below your drop',
  'yesterdays-help': 'Hold Q on the switch to record an echo',
  'a-step-in-time': 'Hold Q to record a jump',
  'which-way-is-down': 'Use E at the gravity lever',
  'red-light': 'Move a cube into the laser beam',
  'bounce-house': 'Drop onto blue gel for a high bounce',
  'assembly-line': 'Follow the belts toward the lift',
  updraft: 'Ride a fan to the upper platform',
  'orbital-post': 'Aim a portal into the orb path',
  'ten-seconds-ago': 'Hold Q to record a button press',
  sideways: 'Jump with the changing gravity',
  paradox: 'Use Q to record a helper',
}

const paradox: GoalReader = ({ state, id, options }) => {
  const s = state as Lab | null,
    mode = s?.mode ?? options.mode
  const party = mode === 'party',
    race = mode === 'race',
    sandbox = mode === 'sandbox',
    contest = race || party
  const player = s?.who.find((row) => row[0] === id)
  const w = s?.world,
    a = w?.a.find((row) => row[0] === player?.[1])
  const score = player?.[2] ?? 0,
    round = s?.round ?? 0
  const cleared = s?.phase === 'clear' && !!s.result
  const next = () => {
    if (s?.phase === 'map') return 'Select an unlocked chamber'
    if (s?.phase === 'edit' || (!s && sandbox)) return 'Press Enter to test your chamber'
    if (s?.phase === 'clear')
      return sandbox ? 'Return to the editor to save your room' : 'Choose the next chamber'
    if (s?.phase === 'end') return 'Check the final scores'
    if (s?.phase === 'score') return 'Check the round standings'
    if (s?.phase === 'ready') return 'Line up for the start signal'
    if (race && w?.done) return 'Watch the remaining runners finish'
    if (party) {
      if (!s) return 'Check the rule for this arena'
      if (s.key === 'hot-seat' || s.key === 'crown-shaft') return 'Stand alone in the crown light'
      if (s.key === 'cube-heist') return a?.[10] ? 'Carry the cube to your base' : 'Press E to pick up a cube'
      return a?.[10] ? 'Aim and click to throw at a rival' : 'Press E beside a ball to grab it'
    }
    if (w?.gather) return 'Get everyone through the exit'
    if (w?.me?.rec) return 'Stop recording with Q to release your echo'
    if (a?.[10]) return 'Carry the cube to the pressure plate'
    if (w?.g.filter((row) => row[0] === player?.[1]).length === 1)
      return 'Place the second portal on a pale panel'
    if ((a?.[13] ?? 0) > 0 || w?.e.length) return 'Use Space to jump toward the exit'
    return firstStep[s?.key ?? ''] ?? 'Use A and D to move toward the exit'
  }
  return {
    win: party
      ? `Win the most points over ${s?.rounds ?? options.rounds ?? 3} arenas by following each round’s rule.`
      : race
        ? `Reach the exit first for the most points over ${s?.rounds ?? options.rounds ?? 3} races.`
        : sandbox
          ? 'Build a chamber, test it and prove it by reaching the exit.'
          : 'Solve each chamber and get the whole group through the exit.',
    next: next(),
    progress: contest
      ? `Round ${round}/${s?.rounds ?? options.rounds ?? 3} · ${score} pts`
      : w
        ? `${Math.floor(w.time)}s · ${w.me?.used[2] ?? 0} falls`
        : undefined,
    urgent: w?.gather
      ? warning(w.gather, 'Exit closing')
      : contest && s?.phase === 'play' && !w?.done
        ? warning(s.left, 'Time left')
        : undefined,
    controls: [
      ['A D', 'Move'],
      ['Space', 'Jump'],
      ['E', 'Grab or interact'],
      ['Left / right click', 'Place portals when available'],
      sandbox ? ['Enter', 'Test your chamber'] : ['Q', 'Record an echo when available'],
    ],
    medals: contest
      ? [
          ['On the board', 'Earn a point', score > 0],
          [
            'Round leader',
            'Finish a round in first place',
            (s?.phase === 'score' || s?.phase === 'end') &&
              !!player &&
              player[3] > 0 &&
              s.who.every((r) => r[3] <= player[3]),
          ],
          [
            'Lab champion',
            'Top the final standings',
            s?.phase === 'end' && score > 0 && s.who.every((r) => r[2] <= score),
          ],
        ]
      : [
          ['Breakthrough', 'Clear a chamber', cleared],
          ['Clean escape', 'Clear a chamber without a fall', cleared && s.result!.falls === 0],
          ['Perfect puzzle', 'Earn all three stars on one clear', cleared && s.result!.stars === 7],
        ],
  }
}

const pista: GoalReader = ({ state, id, options, now }) => {
  const s = state as Circuit | null,
    mode = s?.mode ?? options.mode
  const free = mode === 'free',
    trial = mode === 'trial',
    party = mode === 'party'
  const me = s?.seats.find((q) => q.id === id),
    mine = s?.results.find((q) => q.id === id)
  const finish = !!mine && mine.time > 0,
    rounds = Number(s?.rounds ?? (party ? 5 : (options.races ?? 3)))
  const best = s?.shelf.find((t) => t.id === me?.track)?.mine
  const medal = best?.medal ?? 0
  const next = () => {
    if (s?.phase === 'photo') return 'Review the finish order'
    if (s?.phase === 'final') return me?.ready ? 'Check the final points' : 'Press Finish to close the series'
    if (s?.phase === 'podium')
      return me?.ready
        ? 'Check your race time'
        : s.round === s.rounds
          ? 'Press Standings for the final table'
          : party
            ? 'Press Next round to build again'
            : 'Press Next race to continue'
    if (s?.phase === 'build')
      return me?.picks ? 'Place a kit on a highlighted slot' : 'Check the hazards before the race'
    if (s?.phase === 'race') return 'Hold W through each checkpoint in order'
    if (me?.where === 'edit')
      return s?.undo ? 'Press Test drive to try your changes' : 'Snap a piece onto the end of the track'
    if (me?.where === 'drive')
      return trial && best ? 'Follow the ghost and beat its lap' : 'Hold W to drive through the checkpoints'
    if (free) return 'Select Build a track in the garage'
    if (trial) return 'Choose a track and press Drive'
    if (me?.ready) return 'Check the track before the start'
    return s && s.seats.filter((q) => q.here && !q.bot).length > 1
      ? 'Choose a car and press Ready'
      : 'Choose a car and press Race'
  }
  return {
    win: free
      ? 'Build a connected track, test drive it and save your design.'
      : trial
        ? 'Set a clean lap time and beat the gold target on your track.'
        : party
          ? 'Place hazards and win the most points across five one-lap races.'
          : rounds === 1
            ? 'Finish every lap and score the most points in this race.'
            : `Earn the most points over ${rounds} races by finishing ahead of your rivals.`,
    next: next(),
    progress: s
      ? trial
        ? best
          ? `Best ${best.time.toFixed(2)}s`
          : 'Set a lap'
        : free
          ? `${s.draft.pieces} track pieces`
          : `Race ${s.round}/${rounds} · ${me?.points ?? 0} pts`
      : undefined,
    urgent:
      s?.until && ['race', 'build', 'shop'].includes(s.phase)
        ? warning(
            (s.until - now) / 1000,
            s.phase === 'build' ? 'Build ends' : s.phase === 'shop' ? 'Start' : 'Race ends',
          )
        : undefined,
    controls: [
      ['W / S', 'Drive or brake'],
      ['A / D', 'Steer'],
      ['Space', 'Drift'],
      ['Shift', 'Boost'],
      ['R', 'Reset to last checkpoint'],
    ],
    medals: trial
      ? [
          ['Against the clock', 'Record a lap on this track', (best?.time ?? 0) > 0],
          ['Silver lining', 'Hold a silver lap or better', medal >= 2],
          ['Golden ghost', 'Hold a gold lap or better', medal >= 3],
        ]
      : free
        ? [
            ['Track designer', 'Edit your track', (s?.undo ?? 0) > 0],
            ['Five changes', 'Make five edits in the workshop', (s?.undo ?? 0) >= 5],
            [
              'Shakedown',
              'Test drive an edited track',
              me?.where === 'drive' && me.track === 'draft' && !!s?.undo,
            ],
          ]
        : [
            ['Checkered flag', 'Finish a race', finish],
            ['Clean run', 'Finish without a checkpoint reset', finish && mine.resets === 0],
            ['Pole to post', 'Finish a race in first place', finish && mine.place === 1],
          ],
  }
}

const galaxykeepers: GoalReader = ({ state, id, options }) => {
  const s = state as Keepers | undefined,
    me = s?.crew.find((c) => c.id === id),
    at = s && place(s.at),
    dest = s && place(s.ship.dest)
  const helm = layoutOf(me?.hull ?? 0).spots.find((v) => v.id === 'helm')!
  const aboard = (s?.items ?? []).reduce((a, q) => a + (inShip({ x: q[2], y: q[3], z: q[4] } as never, me?.hull ?? 0) ? Number(q[5]) : 0), 0)
  const loot = me?.bag.reduce((a, q) => a + q.value, 0) ?? 0
  const next = () => {
    if (!s || !me) return 'Pick a role and fly to a world with loot'
    if (s.over) return 'See how the expedition went'
    if (s.phase === 'choose') return me.picked ? 'Waiting for the crew' : 'Pick a lab role or hero and join the crew'
    if (me.recovery === 'abyss') return 'Spectate · Chasm deaths are permanent this run'
    if (me.lock === Lock.dead) {
      if (me.recovery === 'field') return 'Spectate · Crew can bring you aboard for free revival'
      const price = me.recovery === 'aboard' ? 'is free' : `costs ${rules.cloneFee} credits`
      return 'Spectate · Revival at Halo Bazaar ' + price
    }
    if (me.lock === Lock.down) {
      const help = s.crew.some((c) => c.lock < Lock.down)
        ? 'A crewmate can hold E to revive you'
        : inShip(me)
          ? 'Stay aboard for free station revival'
          : 'Crawl aboard for free station revival'
      return `Down · ${Math.ceil(me.bleed)}s left · ${help}`
    }
    if (me.dragging) return 'Bring the body aboard for free revival · G to release'
    if (s.phase === 'ground' && at?.kind === 'market' && s.crew.some(canReviveAtStation))
      return 'Revive fallen crew at Supplies'
    if (s.phase==='ground'&&me.battery===0&&!inShip(me))return 'Return to the ship to recharge your flashlight'
    if (s.phase === 'space') {
      if (s.cycles <= 0) return 'Sell your cargo at Halo Bazaar'
      return s.ship.auto || s.ship.pilot ? 'Fly to ' + dest?.name : s.captain === id ? 'Press M to choose a world' : 'The captain picks a world'
    }
    if (s.phase === 'launch') return 'Get to the ship'
    if (s.phase === 'landing') return 'Landing on ' + at?.name
    if (s.phase === 'ground' && inShip(me) && Math.hypot(me.x - helm.x, me.z - helm.z) < 2.3)
      return 'Face the cockpit controls and press E to leave'
    if (at?.kind === 'market') return aboard + loot > 0 ? 'Sell loot to the Appraiser' : 'Visit the shipyard or leave at the cockpit'
    if (at?.kind === 'mine') return 'Mine alloy and crystal'
    if (loot > 0) return me.x > 220 ? 'Carry the loot out and to the ship' : 'Drop the loot in the cargo bay'
    return me.x > 220 ? 'Scan with Z and search for valuables or a club' : 'Find the main entrance'
  }
  const down = me && me.lock < Lock.down && s?.crew.find((c) => c.lock === Lock.down)
  return {
    win:
      String(options.contract) === '99'
        ? 'Pay as many Guild quotas as you can. Each one gives you three cycles.'
        : 'Pay the Guild quota within three cycles each time. Loot sold at Halo Bazaar counts.',
    next: next(),
    progress: s ? `${s.paid + aboard}/${s.quota} cr · ${s.cycles} left` : undefined,
    urgent:
      s?.phase === 'launch'
        ? 'Ramp closes in ' + Math.ceil(s.left) + 's'
        : down
          ? `${down.name} is down · ${Math.ceil(down.bleed)}s · Hold E to revive`
          : s?.phase === 'ground' && at?.kind === 'danger' && rules.day - s.day < 60
            ? 'Ship leaves in ' + Math.max(0, Math.ceil(rules.day - s.day)) + 's'
            : undefined,
    controls: [
      ['WASD', 'Walk, or throttle in the pilot seat'],
      ['Mouse', 'Look, or steer the ship'],
      ['Shift', 'Run or boost'],
      ['C / Space', 'Crouch or jump'],
      ['Left mouse', 'Attack'],
      ['Right mouse', 'Look through the rifle scope'],
      ['R / Q', 'Reload, or holster to recharge. Buy ammo and gear at the ship’s bench'],
      ['Z', 'Scan nearby loot and its value on the ground'],
      ['J / U', 'Emotes or shipboard locker'],
      ['Space + direction', 'Boost while jumping as Quiller'],
      ['E', `Interact, revive within ${rules.bleed}s or drag bodies aboard. Chasm falls are permanent.`],
      ['B', 'Paint and turrets in space. Change ship at Halo Bazaar'],
      ['G / 1–6', 'Drop or select an item'],
      ['F', 'Light · The flashlight charges aboard the ship, weapon lights never run out. Flash three times to repel Gloam.'],
      ['T', 'Ping for the crew'],
      ['M', 'Star map, or the ship computer for Tech and Rocky'],
      ['L', 'Achievements'],
      ['X', 'Autopilot'],
      ['V', 'First or third person'],
    ],
    medals: [
      ['First haul', 'Bring 50 credits of loot aboard', aboard >= 50 || (s?.sold ?? 0) >= 50],
      ['Bounty hunter', 'Bring a bounty home', !!s?.bounties.some((b) => b.done)],
      ['Guild member', 'Pay a quota', (s?.term ?? 0) > 0 || !!s?.over?.win],
    ],
  }
}
export const creative: Record<string, GoalReader> = {
  borough,
  spectrum,
  tinta,
  cabina,
  studio16,
  pulso,
  paradox,
  pista,
  galaxykeepers,
}
