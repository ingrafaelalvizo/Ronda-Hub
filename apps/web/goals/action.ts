import { limits, zones } from '../../../games/distrito/map'
import { coreGoal, modeOf, waypoint } from '../../../games/distrito/objectives'
import type { GoalReader, Goal } from './types'

const local = (players: any[], id: string | number) => players?.find((p) => p.id === id)
const seconds = (time: number) => Math.max(0, Math.ceil(time)) + 's'
const closeTo = (a: any, b: any, d: number) => Math.hypot(a.x - b.x, a.z - b.z) < d

const vuelo: GoalReader = ({ state: s, id, options }) => {
  const me = local(s?.a, id),
    pilot = !me || s.pilot === id,
    walking = me?.walk
  const seat = s?.jobs?.[0]?.seat,
    needsKit = s?.jobs?.[0]?.kind === 7 && !me?.carrying
  const km = s && (s.length * (s.alt ? 0.65 : 1) - s.d) / 1000
  const landing = ['Approach', 'Flare'].includes(s?.phase)
  const school = options.route === 'final'
  const raise = s?.invert ? '↓' : '↑'
  const section = me?.z < -5.9 ? 1 : me?.z < 5.2 ? 2 : 4
  const unbelted = s?.squall > 0 && s.belts !== 7
  const assigned = (role: string) =>
    s?.roles?.[id] !== role && Object.values(s?.roles ?? {}).includes(role) && s.elapsed - s.faultAt < 12
  const engineer = s?.roles?.[id] === 'Engineer'
  const controls: Goal['controls'] = [
    ['J', 'Hand-fly with speed and course support, or return to the director'],
    ['↑ / ↓', 'Set the flight path. Release to hold it when hand-flying'],
    ['← / →', 'Bank left or right'],
    ['T', school ? 'Begin an assisted approach' : 'Assisted takeoff, then full or idle thrust'],
    ['T after landing', 'Toggle reverse thrust'],
    ['Y on final', 'Retry the approach'],
    ['W / S', 'Adjust thrust'],
    ['P', 'Toggle flight director'],
    ['M', 'View the route map'],
    ['I', 'Toggle wing anti-ice'],
    ['K', 'Toggle windshield wipers'],
    ['Crew', 'Assign roles and choose a relief duty'],
    ['R', 'Level the wings'],
    ['G / F', 'Gear or flaps'],
    ['Drag', 'Thrust levers or yoke'],
    ['Radar', 'Click to change range'],
    ['B', 'Hold the cockpit brakes'],
    ['Q / E', 'Rudder'],
    ['[ / ]', 'Adjust trim'],
    ['C', 'Outside view · C or click to return'],
    ['V', 'Cockpit or cabin'],
    ['WASD', 'Walk in cabin'],
    ['E', 'Help at a seat or station'],
    ['B', 'Buckle this cabin section'],
    ['F', 'Sit or stand in cabin'],
    ['Q', 'Open or latch a nearby overhead bin'],
    ['R in cabin', 'Turn around in the aisle'],
    ['Hold Space', 'Brace against turbulence in the cabin'],
    ['Rear galley', 'Prepare lunch or juice and load the trolley'],
    ['Airline', 'Propose a design or manage the fleet before takeoff'],
  ]
  if (options.route === 'free') controls.push(['H', 'Begin approach'])
  let next = school ? 'J to fly the approach · T for auto land' : 'J to hand-fly · T for assisted takeoff'
  if (s?.landed)
    next =
      pilot && !walking && !me?.exterior && s.v > 8
        ? s.reverse
          ? 'Hold B to stop on the runway'
          : 'T for reverse thrust · hold B to brake'
        : 'Touchdown · check your landing grade'
  else if (me?.exterior) next = 'C or click to return to the cockpit'
  else if (s?.phase === 'Rotate' && pilot && !s.assist) next = 'Hold ' + raise + ' to lift the nose and climb'
  else if (s?.phase === 'Flare' && pilot && !s.assist) next = 'Ease up toward a −1° path for touchdown'
  else if (s?.cargo)
    next = assigned('Dispatch')
      ? 'Dispatch must match the cargo symbols'
      : 'Match the cargo symbols in order · ' + s.matched + '/' + s.cargo.length
  else if (me?.seat >= 0) next = 'F to stand up and help the cabin'
  else if (s?.stall && pilot)
    next = walking ? 'V to return to the flight deck' : 'Lower the nose and hold W for power'
  else if (s?.fire === 1)
    next = pilot
      ? walking
        ? 'V to return to the flight deck'
        : 'Click Isolate engine on the flight deck'
      : 'Go to the forward left fire station'
  else if (s?.fire === 2)
    next = engineer
      ? 'Click Discharge foam on the systems panel'
      : walking
        ? 'E at forward left to discharge foam'
        : pilot && (s.a?.length === 1 || s.elapsed - s.fireAt > 14)
          ? 'Click Discharge foam on the systems panel'
          : pilot
            ? 'Send crew to the forward left extinguisher'
            : 'V to reach the forward left power panel'
  else if (engineer && s?.wx?.name === 'Thunderstorm' && !s.antiIce)
    next = 'Click Heat wings before ice builds up'
  else if (pilot && s?.ice > 8 && !s.antiIce)
    next = walking ? 'V to reach anti-ice on the flight deck' : 'I to clear ice from the wings'
  else if (s && (!s.bus || !s.sensor))
    next = assigned('Engineer')
      ? walking
        ? 'E at the forward left power panel'
        : 'Ask the engineer to reset the breaker'
      : 'Click Reset breaker on the systems panel'
  else if (s?.leak)
    next = assigned('Engineer')
      ? walking
        ? 'E at the forward left power panel'
        : 'Ask the engineer for cross-feed'
      : 'Click Open cross-feed on the systems panel'
  else if (s && !s.radio)
    next = !pilot
      ? 'Click Relay code to help the pilot'
      : walking
        ? 'V to reach the radio on the flight deck'
        : s.a.length > 1 &&
            s.elapsed - s.faultAt < 12 &&
            !(s.broadcast === 'Tower code ' + s.code && s.until > s.elapsed)
          ? 'Ask your crew for the tower code'
          : 'Match the radio to the tower code'
  else if (walking) {
    if (school) next = 'V to check the approach from the cockpit'
    else if (unbelted)
      next = !(s.belts & section) ? 'B to buckle this cabin section' : 'Move to the next unbuckled section'
    else if (me.holding > 0) next = 'Stay beside this passenger to finish'
    else if (me.making) next = 'Stop the preparation meter in the green zone'
    else if (s.jobs?.[0]?.kind === 10) next = 'Reach the bag, open its bin with Q, stow it and latch the bin'
    else if (s.jobs?.[0]?.kind === 8 && me.dish !== 8) next = 'Prepare lunch in the rear galley'
    else if (s.jobs?.[0]?.kind === 9 && me.dish !== 9) next = 'Pour a drink at the galley or pantry'
    else if (s.jobs?.[0]?.kind === 5 && s.jobs[0].worry != null)
      next = 'Find the nervous passenger and choose a response'
    else if (needsKit) next = 'E at a wing exit to collect first aid'
    else if (seat != null)
      next = 'Go to seat ' + (1 + Math.floor(seat / 7)) + 'ABCDEFG'[seat % 7] + ' and press E'
    else if (pilot) next = 'V to return to the flight deck'
    else next = me.carrying ? 'Watch the cabin for a call light' : 'E at the wing exits to collect a tray'
  } else if (!pilot)
    next = school
      ? 'Call out speed, gear and slope for the pilot'
      : 'V to enter the cabin and help passengers'
  else if (s?.started || s?.power > 0.05) {
    if (!s.y && !s.assist) next = 'Hold ' + raise + ' at ' + Math.round(s.rotation * 1.944) + ' kt to rotate'
    else if (landing && km < 4.6 && !s.gear && s.y > 2) next = 'G to lower the landing gear'
    else if (landing && km < 4.6 && !s.flaps) next = 'F to extend the flaps'
    else if (!landing && s.gear && s.y > 22) next = 'G to retract the landing gear'
    else if (!landing && s.flaps && s.v > 94) next = 'F to retract the flaps'
    else if (s.wx?.name === 'Thunderstorm' && !s.antiIce) next = 'I for wing heat · K for wipers'
    else if (s.wx?.shear > 0.1) next = 'Watch for sink · follow the path cue'
    else if (!s.flight) next = 'H when ready to approach the runway'
    else if (s.guided) next = 'Tap ↑/↓ to match the gold path cue'
    else if (!s.assist) next = 'Centre the magenta bars · P for assistance'
    else if (landing) next = 'J to hand-fly or let the director land'
    else if (unbelted) next = 'Crew → Buckle rows, or V to help in person'
    else if (seat != null) next = 'Crew → Serve calls, or V to help in person'
    else next = 'Open Crew to assign roles and relief duties'
  }
  return {
    win: school
      ? 'Follow the glide slope and land on runway 36. Practice does not change your career.'
      : options.route === 'free'
        ? 'Explore freely, then press H and land before fuel runs out.'
        : 'Land safely at ' +
          (options.destination === 'harbor'
            ? 'Port Luma'
            : options.destination === 'alpine'
              ? 'Sierra Fjord'
              : 'Coral Bay') +
          ' before fuel runs out. Help passengers for points.',
    next,
    controls,
    progress: !s
      ? undefined
      : s.landed
        ? 'Landing ' + Math.round(s.quality) + '/100'
        : s.flight
          ? Math.max(0, km).toFixed(1) + ' km to runway'
          : Math.floor(s.fuel) + '% fuel',
    urgent:
      !s || s.landed
        ? undefined
        : s.stall
          ? 'Stall · regain airspeed'
          : s.fire
            ? 'Engine fire'
            : s.ice > 35 && !s.antiIce
              ? 'Wing icing'
              : s.fuel < 12
                ? 'Low fuel'
                : s.leak
                  ? 'Fuel leak'
                  : unbelted
                    ? 'Turbulence · secure the cabin'
                    : s.advisory
                      ? s.advisory.role + ' · ' + s.advisory.system + ' · ' + seconds(s.advisory.seconds)
                      : s.wx?.name || undefined,
    medals: school
      ? [
          ['Hand landing', 'Adjust the final path yourself and land', !!s?.handLanding],
          ['First try', 'Land without retrying the approach', !!s?.landed && !s.retries],
          ['Smooth arrival', 'Touch down at less than 2.4 m/s', !!s?.landed && s.touch < 2.4],
        ]
      : [
          ['Cabin care', 'Help a passenger in person', me?.helped > 0],
          ['Troubleshooter', 'Fix a fault or buckle a cabin section', me?.fixes > 0],
          ['Soft landing', 'Land together with a grade of 70 or more', !!s?.landed && s.quality >= 70],
        ],
  }
}

const missions = [
  'Fly through all 16 gates in order as fast as you can.',
  'Shoot down six enemy jets as fast as you can.',
  'Keep the transport flying for 90 seconds.',
  'Fly through nine gates. Stay below 60 m to avoid radar.',
  'Dodge the missiles and survive 60 seconds without crashing.',
  'Shoot down the Baroness before she takes you down.',
]
const cielo: GoalReader = ({ state: s, id, options }) => {
  const j = local(s?.a, id),
    task = s?.task,
    practice = !!task || options.mode === 'practice'
  const mission = task?.n ?? 0,
    gates = practice && (mission === 0 || mission === 3)
  const escort = practice ? mission === 2 : options.mode === 'escort',
    teams = options.mode === 'teams'
  const incoming = s?.rockets?.some((rocket: any) => rocket.lock === id),
    f = s?.me
  const controls: Goal['controls'] = [
    ['Click / arrows', 'Steer'],
    ['W / S', 'Adjust thrust'],
    ['Shift', 'Afterburner'],
    ['X', 'Drift brake'],
    ['Space', 'Fire cannon'],
    ['E', 'Fire locked missile'],
    ['C', 'Swap missiles'],
    ['F', 'Drop flares'],
    ['G', 'Use special'],
    ['Z / right click', 'Focus aim'],
    ['Hold V', 'Tactical radar'],
    ['O', 'Flight settings'],
    ['T', practice && !mission ? 'Toggle raiders' : 'Next target'],
  ]
  const win = practice
    ? missions[mission]
    : escort
      ? !j
        ? 'Defend the transport for three minutes as Azure, or destroy it as Crimson.'
        : j.team
          ? 'Destroy the transport before three minutes are up.'
          : 'Keep the transport flying for three minutes.'
      : teams
        ? 'Win as a squadron by scoring the most points in three minutes.'
        : 'Shoot down rivals to score the most points in three minutes.'
  let next = 'Steer toward a rival and hold Space'
  if (task?.done)
    next = task.medal ? 'Mission clear · pick another mission' : 'Retry the mission from the mission menu'
  else if (s?.over) next = 'Check the final standings'
  else if (j?.dead) next = 'Pick a target for your next flight'
  else if (f?.f?.stall) next = 'Lower your nose and hold W to recover'
  else if (incoming)
    next = f?.flare > 0 ? 'Bank hard while flares recharge' : 'F to decoy the incoming missile'
  else if (mission === 3 && task?.spotted > 0.3) next = 'Descend below 60 m to evade radar'
  else if (gates) next = 'Steer through gate ' + (1 + (j?.gate ?? 0))
  else if (practice && mission === 4) next = 'Bank away from incoming missiles'
  else if (s?.lock && f?.ammo?.[f.weapon] > 0 && !f?.reload?.[f.weapon])
    next = 'E to launch at the locked target'
  else if (f?.overheat) next = 'Release Space to cool the cannon'
  else if (escort)
    next = j?.team ? 'Line up the transport and hold Space' : 'Intercept jets near the transport'
  else if (f?.target) next = 'Keep the target centered for missile lock'
  const progress = !j
    ? undefined
    : gates
      ? j.gate + '/' + (mission === 0 ? 16 : 9) + ' gates'
      : escort
        ? Math.round(s.freight / 4.2) + '% hull · ' + seconds(practice ? 90 - task.t : 180 - s.t)
        : practice
          ? mission === 4
            ? seconds(60 - task.t) + ' to survive'
            : task.left + ' enemies left'
          : teams && s.sides
            ? s.sides[j.team] + ' vs ' + s.sides[1 - j.team]
            : j.score + ' pts · ' + seconds(180 - s.t)
  return {
    win,
    next,
    controls,
    progress,
    urgent:
      !j || j.dead || s.over || task?.done
        ? undefined
        : f?.f?.stall
          ? 'Stall'
          : incoming
            ? 'Missile incoming'
            : escort && s.freight < 100
              ? 'Transport critically damaged'
              : !practice && s.t > 165
                ? 'Final ' + seconds(180 - s.t)
                : undefined,
    medals: [
      ['Wing clip', 'Shoot down a rival', j?.kills > 0],
      ['Flying ace', 'Reach three kills in one life', j?.streak >= 3],
      ['Mission pilot', 'Earn a medal in any solo mission', task?.medal > 0],
    ],
  }
}

const distrito: GoalReader = ({ state: s, id, options }) => {
  const j = local(s?.a, id),
    mode = modeOf(s?.objective ?? (options.mode === 'practice' ? options.exercise : options.mode)),
    hill = mode === 'hill',
    ctf = mode === 'ctf',
    team = mode === 'team',
    core = mode === 'core',
    target = zones[s?.zone],
    inside = j && target && Math.hypot(j.x - target[0], j.z - target[1]) < limits.radius && j.y < 4.5
  const left = s && (s.extra ? limits.time + limits.extra : limits.time) - s.t
  let next = core
    ? 'Grab the storm core and stay alive'
    : hill
    ? 'Reach the gold ring and hold it alone'
    : team
      ? 'Aim with right mouse and hold left to fire'
      : ctf
        ? 'Steal the other team’s flag'
        : 'Hold Shift to sprint to the gold relay'
  if (s?.over) next = 'Check the final standings'
  else if (j?.respawn > 0) next = '1–4 to choose your next kit'
  else if (j?.reload > 0) next = 'Move behind cover while reloading'
  else if (j?.ammo === 0) next = 'R to reload behind cover'
  else if (j?.hp < 30) next = 'Slide into cover with C to heal'
  else if (ctf && j && s.flags?.length === 2) next = waypoint(s, j).title
  else if (core && j && s.core) {
    const w = waypoint(s, j)
    next = j.volt >= 100 && s.core.carrier !== id ? 'F to call lightning on the carrier' : w.title + ' · ' + w.task
  } else if (team) next = 'Watch your flanks and fire from cover'
  else if (hill)
    next = inside
      ? s.owner === -2
        ? 'Clear the contested hill'
        : 'Stay alone in the ring to score'
      : 'Follow the hill marker to the ring'
  else if (inside)
    next = s.owner === -2 ? 'Shoot enemies inside the relay' : 'Hold the ring until the bonus lands'
  else if (j && s.owner === j.team) next = 'Join allies in the ring to charge faster'
  else if (j && s.owner >= 0) next = 'Enter the ring to stop enemy scoring'
  return {
    win: core
      ? `Hold the storm core for ${coreGoal} seconds in total. Drop the carrier to take it.`
      : hill
      ? 'Hold the hill alone for 45 seconds or lead at time. Contested time earns nothing.'
      : ctf
        ? 'Take their flag to your base with your flag home. Capture three or lead at time.'
        : team
          ? 'Score more eliminations than the other team before time runs out.'
          : 'Hold the relay for 1 point per second and 10 per link. Reach 90 or lead at the buzzer.',
    next,
    progress: j
      ? core
        ? Math.floor(j.hill) + '/' + coreGoal + ' s with the core'
        : hill
        ? Math.floor(j.hill) + '/45 s in control'
        : (j.team ? 'Copper ' : 'Cobalt ') +
          Math.floor(s.score[j.team]) +
          (ctf ? '/3 flags' : team ? ' kills' : '/' + limits.score + ' pts')
      : undefined,
    urgent:
      !j || s.over || j.respawn
        ? undefined
        : s.extra
          ? mode === 'control'
            ? 'Overtime · take a 7-point lead'
            : 'Overtime · take the lead'
          : ctf && s.flags?.[j.team]?.carrier
            ? 'Your flag is moving'
            : mode === 'control' && s.owner >= 0 && s.owner !== j.team && Math.abs(s.signal) > 5
              ? 'Enemy closing on 10 points'
              : left < 15
                ? 'Final ' + seconds(left)
                : j.hp < 30
                  ? 'Low health'
                  : undefined,
    controls: [
      ['Click', 'Capture mouse and fire'],
      ['Right click', 'Aim while firing'],
      ['Q', 'Grapple. Costs storm charge'],
      ['F / X', 'Call lightning at full storm charge'],
      ['WASD', 'Move'],
      ['Shift', 'Sprint'],
      ['C / Ctrl', 'Slide'],
      ['Space', 'Jump, wall kick or skip killcam'],
      ['H', 'Cycle armor'],
      ['Hold M', 'Expand district map'],
      ['O', 'Aim, view and killcam settings'],
      ['V', 'Inspect weapon'],
      ['G', 'Use gadget, or throw the core'],
      ['R', 'Reload'],
      ['1–4', 'Select next kit'],
      ['Tab', 'Scoreboard'],
      ...(options.mode === 'practice' ? [['B', 'Change bot difficulty'] as [string, string]] : []),
    ],
    medals: [
      ['Wrecking crew', 'Break five objects', j?.walls >= 5],
      core
        ? ['Storm chaser', 'Hold the core for 10 seconds', j?.hill >= 10]
        : hill
        ? ['Hill leader', 'Hold the hill alone for 10 seconds', j?.hill >= 10]
        : ctf
          ? ['Flag runner', 'Capture a flag', j?.flags > 0]
          : team
            ? ['Team player', 'Assist on two eliminations', j?.assists >= 2]
            : ['Relay runner', 'Spend 10 seconds inside the relay', j?.links >= 10],
      ['On a roll', 'Score three kills in one life', j?.best >= 3],
    ],
  }
}

const costa: GoalReader = ({ state: s, id, options }) => {
  const j = local(s?.a, id),
    laps = Number(options.laps || 2),
    solo = options.mode === 'practice'
  const gates = !options.arena || options.arena === 'city' ? 12 : 8
  const final = j?.cp === gates * laps - 1
  let next = 'W to accelerate toward the next gate'
  if (s?.phase === 'garage')
    next = j?.ready ? 'Release W until the final start light' : 'Choose a car, then press W to ready up'
  else if (s?.phase === 'grid')
    next = s.t < -0.5 ? 'Wait until the last half second' : 'W now for a launch boost'
  else if (j?.finish || s?.phase === 'podium') next = 'Check your lap times on the podium'
  else if (j?.wreck > 0) next = 'Wait for your car to respawn'
  else if (j?.item) next = 'Press F to use your ' + j.item
  else if (j?.slide) next = 'Straighten up to bank the drift'
  else if (j?.boost >= 50 && !j.turbo) next = 'Shift to use nitro on the straight'
  else if (final) next = 'Hold W across the finish line'
  else if (j?.speed > 20) next = 'Tap Space on a turn to start a drift'
  return {
    win: solo
      ? 'Pass every gate for ' +
        laps +
        (laps === 1 ? ' lap.' : ' laps.') +
        ' Beat your fastest lap against your ghost.'
      : 'Pass every gate and finish first after ' + laps + (laps === 1 ? ' lap.' : ' laps.'),
    next,
    progress: j
      ? j.finish
        ? 'Finish ' + j.finish.toFixed(2) + 's'
        : 'Lap ' + Math.min(laps, j.lap + 1) + '/' + laps + ' · Gate ' + ((j.cp % gates) + 1) + '/' + gates
      : undefined,
    urgent:
      !j || s.phase !== 'race' || j.finish
        ? undefined
        : s.slow
          ? 'Photo finish'
          : final
            ? 'Last gate'
            : j.damage > 80
              ? 'Heavy damage'
              : undefined,
    controls: [
      ['W / S', 'Accelerate or brake'],
      ['A / D', 'Steer'],
      ['Space', 'Drift on a turn'],
      ['Shift', 'Nitro'],
      ...(!solo && options.pickups !== 'off' ? [['F / R3', 'Use your pickup'] as [string, string]] : []),
      ['R', 'Return to road'],
      ['V / C', 'Camera or look back'],
    ],
    medals: [
      ['Street style', 'Bank a style chain', j?.bestChain > 0],
      ['Speed trap', 'Reach 180 km/h', j?.topSpeed >= 50],
      ['Chequered flag', 'Complete all laps', j?.finish > 0],
    ],
  }
}

const fifthLine: GoalReader = ({ state: s, id, options, now }) => {
  const j = local(s?.actors, id),
    mode = s?.mode ?? options.mode,
    practice = mode === 'practice'
  const t = s?.now ?? now,
    left = (s?.end - t) / 1000,
    trial = j?.trial,
    drill = j?.drill
  const controls: Goal['controls'] = [
    ['WASD', 'Move'],
    ['Space', 'Jump'],
    ['Hold E / C', 'Swing, release to fly'],
    ['A / D', 'Steer your swing'],
    ['Shift', 'Slide or boost'],
    ['V', 'Dash'],
    ['Hold left click', 'Fire and cycle'],
    ['Right click', 'Scope while firing'],
    ['F', 'Cycle the bolt'],
    ['R', 'Reload'],
    ['Ctrl', 'Roll on landing'],
    ['O', 'Aim and view settings'],
  ]
  if (practice)
    controls.push(
      ['T', 'Six gates'],
      ['Y', '30-second target drill'],
      ['B', 'Duel bots'],
      ['X', 'Free practice'],
    )
  const win = !practice
    ? (mode === 'teams' ? 'Your team needs' : 'Earn') +
      ' the most style points in ' +
      (options.duration ?? 3) +
      ' min. Airborne kills earn extra.'
    : trial
      ? 'Swing through all six gates in order as fast as possible.'
      : drill
        ? 'Hit as many targets as you can in 30 seconds.'
        : j?.duelling
          ? 'Chain kills against the bots. Each kill restores all five rounds.'
          : 'Practice midair shots. Press T for six gates, Y for a timed drill or B for duels.'
  let next = practice && !j?.duelling ? 'Y to start a 30-second target drill' : 'Aim high and hold E to swing'
  if (s?.final || left <= 0) next = 'Review your best shots'
  else if (j?.hp === 0) next = 'Watch for rivals before you respawn'
  else if (trial)
    next = trial.finish ? 'T to try for a quicker run' : 'Swing through gate ' + (trial.gate + 1) + ' with E'
  else if (drill && drill.end <= t) next = 'Y to try to beat your hit count'
  else if (j?.reloadAt > t) next = 'Stay in cover while reloading'
  else if (j?.needsBolt) next = 'F to cycle the bolt for your next shot'
  else if (drill) next = 'Click a target to score a hit'
  else if (j?.airtime > 0.35) next = 'Click a rival now for an airborne kill'
  else if (j?.hp < 100) next = 'V to dash behind cover'
  else if (j && s.warmup > t) next = 'Practice a grapple before bots join'
  const progress = !j
    ? undefined
    : trial
      ? trial.gate + '/6 gates · ' + seconds(((trial.finish || t) - trial.start) / 1000)
      : drill
        ? drill.hits + (drill.hits === 1 ? ' hit · ' : ' hits · ') + seconds((drill.end - t) / 1000)
        : j.style + ' style · ' + seconds(left)
  return {
    win,
    next,
    progress,
    controls,
    urgent:
      !j || !j.hp || left <= 0
        ? undefined
        : left < 15
          ? 'Final ' + seconds(left)
          : drill?.end > t && drill.end - t < 5000
            ? 'Last shots'
            : s.bounty === id
              ? 'Bounty on you'
              : j.hp < 100
                ? 'One more hit will drop you'
                : undefined,
    medals: [
      ['Bullseye', 'Land a headshot', j?.headshots > 0],
      ['Airborne', 'Get a midair kill', j?.flights > 0],
      ['Triple threat', 'Eliminate three targets in one life', j?.peak >= 3],
    ],
  }
}

const aleta: GoalReader = ({ state: s, id, options }) => {
  const j = local(s?.a, id),
    shark = s?.shark ?? (options.mode === 'practice' && options.training === 'shark')
  const count = s?.spots?.filter((b: any) => b.done === 1).length ?? 0
  const left = s && Math.min(180 - s.t, s.boat ? 38 + s.boat - s.t : Infinity)
  const near = (q: any) => j && closeTo(j, q, 3.2)
  const controls: Goal['controls'] = [
    ['WASD', 'Swim'],
    ['C', 'Sprint'],
    ['Shift', 'Swim quietly'],
  ]
  if (j?.safe || j?.lost)
    controls.splice(
      0,
      controls.length,
      ['WASD', 'Fly as a gull'],
      ['Space', 'Reveal the shark'],
      ['Q', 'Drop a gull bomb'],
    )
  else if (shark) controls.push(['E', 'Bite'], ['Q', 'Dive'], ['Space', 'Charge or breach'], ['F', 'Sonar'])
  else
    controls.push(
      ['Hold E', 'Repair or revive'],
      ['E', 'Pick up a battery'],
      ['Q', 'Harpoon'],
      ['Space', 'Decoy or time a repair'],
      ['F', 'Raft'],
    )
  if (!j && options.mode !== 'practice')
    controls.push(['Shark E / Q', 'Bite or dive'], ['Shark Space / F', 'Charge or scan'])
  const win = shark
    ? 'Stop every diver from reaching the boat before time runs out.'
    : !j && options.mode !== 'practice'
      ? 'Divers repair beacons and board the boat. The shark wins if nobody escapes.'
      : 'Repair ' + (s?.goal ?? 'the') + ' beacons together, then swim to the lifeboat before it leaves.'
  let next = 'Swim to an unlit beacon and hold E'
  if (shark) {
    if (j?.dive) next = 'Space to breach beside a diver'
    else if (!j?.cooldownBite && s?.a?.some((q: any) => !q.shark && !q.lost && !q.safe && near(q)))
      next = 'E to bite the nearby diver'
    else if (s?.boat) next = 'Guard the boat and intercept divers'
    else if (s?.noise?.length) next = 'Swim toward the noise markers'
    else if (j?.cooldown > 0) next = 'Patrol unlit beacons while sonar recharges'
    else next = 'F to scan for divers with sonar'
  } else if (j?.safe || (j?.lost && (j.wind || s.boat)))
    next = j.skill > 0 ? 'Fly over the shark and press Q' : 'Space near the shark to reveal it'
  else if (j?.lost) next = 'Catch ' + (3 - j.snack) + ' more fish to rejoin the crew'
  else if (j?.bleed)
    next =
      !j.wind && !s.a.some((q: any) => !q.shark && !q.safe && !q.lost && !q.bleed)
        ? 'Hold E to revive yourself'
        : 'Stay near a diver for a rescue'
  else if (s?.a?.some((q: any) => q.bleed && near(q))) next = 'Hold E to revive the diver beside you'
  else if (s?.boat) next = 'Swim north into the lifeboat circle'
  else if (j?.working >= 0 && j.ring > 0) next = 'Tap Space when the ring lines up'
  else if (j?.working >= 0) next = 'Keep holding E to finish the beacon'
  else if (s?.fear > 0.75) next = 'Hold Shift and hide in kelp'
  else if (j?.part >= 0) next = 'Carry the battery to a beacon and hold E'
  else if (s?.spots?.some((q: any) => q.done < 1 && near(q))) next = 'Hold E here to repair the beacon'
  else if (j && s.parts?.some((q: any) => closeTo(j, q, 2.8))) next = 'E to pick up the nearby battery'
  return {
    win,
    next,
    controls,
    progress: !s
      ? undefined
      : s.boat
        ? s.aboard + '/' + s.total + ' aboard · ' + seconds(left)
        : count + '/' + s.goal + ' lit · ' + seconds(left),
    urgent:
      !j || j.safe || j.lost
        ? undefined
        : j.bleed
          ? 'Rescue needed · ' + seconds(j.bleed)
          : s.fear > 0.75
            ? 'Shark close'
            : left <= 15
              ? 'Only ' + seconds(left) + ' left'
              : s.boat
                ? 'Lifeboat here'
                : undefined,
    medals: [
      ['Making waves', 'Score 90 points in one round', j?.score >= 90],
      ['Open water', 'Score 250 points in one round', j?.score >= 250],
      ['Safe passage', 'Board the boat as a diver', !!j?.safe && !shark],
    ],
  }
}

const mareas: GoalReader = ({ state: s, id, options }) => {
  const b = local(s?.balls, id),
    player = local(s?.who, id),
    holes = Number(options.holes || 3)
  const controls: Goal['controls'] = [
    ['Drag back', 'Release to putt'],
    ['← / →', 'Aim'],
    ['↑ / ↓', 'Power'],
    ['Space', 'Putt'],
    ['Shift', 'Adjust precisely'],
    ['Right drag', 'Rotate view'],
    ['Wheel', 'Zoom'],
    ['V', 'Overhead view'],
  ]
  if (options.party === 'on') controls.push(['F', 'Use power-up'])
  const left = s && (s.until - s.f) / 60
  let next = 'Drag back, aim at the cup and release'
  if (s && s.phase !== 'play')
    next = s.ready.includes(id)
      ? 'Waiting for the other golfers'
      : s.phase === 'replay'
        ? 'Click Skip to end the replay'
        : s.phase === 'awards'
          ? 'Click Done to leave the awards'
          : s.hole + 1 < holes
            ? 'Click Next hole to continue'
            : 'Click Finish to see the results'
  else if (b?.sunk) next = 'Ball in · watch your friends finish'
  else if (b?.water) next = 'Wait for your ball to return'
  else if (b && !b.still) next = 'Watch the roll and line up your next putt'
  else if (b?.shots >= 9) next = 'Stroke limit · wait for the next hole'
  else if (b?.shots > 0) next = 'Use Shift with arrows for a precise putt'
  const sunk = (n: number) =>
    (!!b?.sunk && b.shots > 0 && b.shots <= n) || !!player?.card?.some((v: number) => v > 0 && v <= n)
  return {
    win: 'Finish all ' + holes + ' holes in the fewest strokes. A missed hole costs 10 strokes.',
    next,
    controls,
    progress: b ? 'Hole ' + (s.hole + 1) + '/' + holes + ' · ' + b.points + ' strokes' : undefined,
    urgent:
      !b || b.sunk || s.phase !== 'play'
        ? undefined
        : left < 15
          ? 'Hole closes in ' + seconds(left)
          : b.still && b.shots === 8
            ? 'Last putt'
            : undefined,
    medals: [
      ['In the cup', 'Sink a ball in three strokes or fewer', sunk(3)],
      ['Pearl diver', 'Collect a pearl on this course', !!player?.pearl],
      ['Ace', 'Make a hole in one', sunk(1)],
    ],
  }
}

const pacto: GoalReader = ({ state: s, options }) => {
  const city = s?.mine,
    own = local(s?.all, city?.id),
    mode = s?.goal ?? options.win,
    left = s && s.limit - s.seconds,
    settle = s?.phase === 'settle'
  const win =
    mode === 'guard'
      ? 'Hold bridges for 90 points, one per bridge each second, or lead at time.'
      : mode === 'wonder'
        ? 'Build six monuments first, or have the most when time runs out.'
        : mode === 'standing'
          ? 'Be the last kingdom standing, or own the most lands at time. Prosperity breaks ties.'
          : 'Lead in prosperity (economy + people) at time, or conquer every rival kingdom.'
  const has = (plot: string) => city?.plots?.includes(plot)
  const built = (plot: string) => !!city?.founded?.includes(plot)
  const alliance = !!s?.deals?.some((d: any) => d.live && d.clause === 'union')
  const lands = own?.lands?.length ?? 0
  const waiting = city?.gatherAt > s?.seconds
  let next = 'Click a glowing plot for your free house'
  if (s?.result) next = 'Review the final kingdom standings'
  else if (s?.eliminated) next = 'Select a ruler to watch their kingdom'
  else if (s?.incoming?.length) next = 'F to inspect the incoming raid'
  else if (city?.fires?.length) next = 'Click the water drop to fight the fire'
  else if (s?.deals?.some((d: any) => !d.live && d.b === city.id)) next = 'Open the letter to answer an offer'
  else if (city?.event) next = 'Choose a response to the city event'
  else if (!settle && city?.attack) next = 'Follow your raiders on the map'
  else if (
    !settle &&
    lands > 1 &&
    s.battles?.some(
      (b: any) => b.from === city.id && b.won && s.seconds - b.at < 20 && s.all[b.to]?.crown === city.id,
    )
  )
    next = 'Choose a new land to build there'
  else if (built('home')) {
    if (!built('field')) next = '2 then click a plot for your free farm'
    else if (!built('woodmill')) next = '3 then click a plot for your free sawmill'
    else if (!settle && s.all.length > 1 && s.seconds - s.reveal < 15)
      next = 'Select a ruler to compare kingdoms'
    else if (!waiting && (city.stock.rock < 6 || city.stock.coin < 4)) next = 'H to gather free supplies'
    else if (!settle && mode === 'guard' && s.bridges?.[Math.floor(city.id / 2)]?.owner < 0)
      next = 'Open Council to build your bridge'
    else if (!has('mine') && city.stock.wood >= 6 && city.stock.coin >= 3)
      next = '4 then click a plot to build a quarry'
    else if (mode === 'wonder' && city.stock.rock >= 12 && city.stock.wood >= 12 && city.stock.coin >= 7)
      next = '0 then click a plot for a monument'
    else if (!has('barracks') && city.stock.wood >= 8 && city.stock.rock >= 6 && city.stock.coin >= 3)
      next = '7 then click a plot for barracks'
    else if (has('barracks') && city.militia < 3 && city.stock.food >= 5 && city.stock.coin >= 4)
      next = 'G to train a guard'
    else if (!settle && s.all.length > 1 && !alliance)
      next = options.mode === 'teams' ? 'R to scout a rival alliance' : 'Choose a ruler to invite or attack'
    else if (city.stock.wood >= 6 && city.stock.rock >= 2) next = '1 then click a plot for more housing'
    else next = waiting ? 'Click a workplace to assign workers' : 'H to gather free supplies'
  }
  return {
    win,
    next,
    controls: [
      ['Click', 'Build on a glowing plot'],
      ['1–0', 'Choose a building'],
      ['H', 'Gather supplies every 8 seconds'],
      ['Drag / wheel', 'Pan or zoom'],
      ['Space', 'Return to capital'],
      ['U', 'Upgrade selected building'],
      ['M', 'Open market'],
      ['T', 'Treaties after the river opens'],
      ['G', 'Train a guard'],
      ['R', 'Plan a raid after reveal'],
      ['F', 'Inspect incoming raid'],
    ],
    progress: !own
      ? undefined
      : settle
        ? 'Reveal in ' + seconds(s.reveal - s.seconds)
        : s.eliminated
          ? 'Spectating'
          : own.score +
            (mode === 'standing' ? (own.score === 1 ? ' land' : ' lands') : ' pts') +
            ' · ' +
            seconds(left),
    urgent:
      !city || s.result || s.eliminated
        ? undefined
        : s.incoming?.length
          ? own?.hearts === 1
            ? 'Last heart under attack'
            : 'Raiders approaching'
          : city.fires?.length
            ? 'Buildings on fire'
            : left < 30
              ? 'Final ' + seconds(left)
              : undefined,
    medals: [
      [
        'Founding day',
        'Build a house, farm and sawmill',
        built('home') && built('field') && built('woodmill'),
      ],
      ['Royal pact', 'Sign an alliance with another ruler', alliance],
      ['Empire builder', 'Rule two or more lands', !s?.eliminated && lands >= 2],
    ],
  }
}

export const action: Record<string, GoalReader> = {
  vuelo,
  cielo,
  distrito,
  costa,
  'fifth-line': fifthLine,
  aleta,
  mareas,
  pacto,
}
