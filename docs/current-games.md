# Ronda game handoff

**30 December 2026** · [Earlier printable edition](../output/pdf/ronda-game-handoff.pdf) · [Developer reference](#developer-reference)

This guide covers eleven games in the current Ronda build. Use the game sections to host a session and the developer reference to find rules, interfaces and tests. The two-player checks are suggested playthroughs.

| Game | Players | Time | What the group does |
| --- | --- | --- | --- |
| [Beyonders](art/beyonders.md) | 1-8 | 20 min or open | Pick a side in a galactic war, fly customizable ships, board others and take on missions across six worlds. |
| [GalaxyKeepers](art/galaxykeepers.md) | 1-8 | 15–60 min | Fly to hostile worlds as a crew, grab loot and pay the Guild's quota. |
| [Hollowdeep](art/cavern.md) | 1-8 | Until everyone is gone or ends the trip | Explore an endless cave with friends, mine glowing gems, trust your gear at your own risk and set a depth record. |
| [Poor Norbert](../games/buddy/data.ts) | 1-8 | Endless, or 2 to 5 minutes | Throw, launch and patch up a ragdoll together, play timed mayhem, or take turns being the dummy. |
| [OceanSurvival](art/ocean.md) | 1-12 | Endless | Grow from hatchling to Prime as a sea animal or dive and photograph wildlife as a human investigator. |
| [Car Mechanic](art/mechanic.md) | 1-6 | 8–40 min | Repair cars by hand with a different job for each player. |
| [Code Blue Hospital](art/hospital.md) | 1-6 | 6–18 min | Choose treatments, perform surgery and look after patients as ambulances arrive. |
| [Hackathon](#hackathon) | 1-4 | 5 min | Hide your files, break into rival networks and steal theirs. |
| [Rain District](#rain-district) | 2-10 + solo practice | 3 min + overtime | Charge up in the rain, swing on a storm cable and hold the Storm Core. |
| [Flight Crew](#flight-crew) | 1-8 | About 4 or 13 min | Share cockpit and cabin duties, resolve faults and land together. |
| [Circuit Works](#circuit-works) | 1-4 | Open by default | Build and test a machine together, or reveal private designs for a vote. |
| [River Crowns](#river-crowns) | 2-8 + solo practice | 5-20 min | Grow a kingdom in private, then trade, form alliances or conquer land. |
| [Studio 16](#studio-16) | 1-6 | Open or 1–5 min | Record together or vote on a live set with a solo for each player. |

## Playing together

**Launch Ronda on Windows**<br>
Run [Play.cmd](../Play.cmd) from the project root for the standard local build. For a live development session, use `pnpm dev` and open the address Vite prints. Use desktop Chrome or Firefox with a keyboard and mouse.

**Start a game**<br>
Select **Play** to see the goal, first move and settings. Choose **Just me** or **Friends can join**. **Create party** opens the Party tab, where the owner sets up the game while friends arrive. Rain District and River Crowns offer solo practice separately from their regular modes.

**Bring friends**<br>
Share the party link or its six-character code, before or during a game. The party stays together across games. Newcomers watch fixed-seat games until the next round. On one computer, use separate browser profiles or a private window. Two tabs in the same profile share an identity.

**Read the next move**<br>
The target in the top bar shows the next action and urgent events. Open it for the objective, controls and three medals. The match clock keeps running. Medals stay with the current profile in this browser.

**Switch or leave**<br>
The owner uses **Change game** to take everyone back to the party and pick the next one. Members suggest games there. **Leave → Back to the party** steps out alone. Save shared work and finish uploads first.

## Hackathon

**Free for all · 1-4 players · 5 min** · [Gameplay image](../apps/web/public/hackathon.jpg)

Everyone plays for themselves. Bots fill the empty seats. Most files when time runs out wins.

Choose a computer on the map to see its **Files**, **Firewall** and **Terminal**. Press **T** to type commands. Try `help`, `ls` or `cd PC3`. Use `take` and `put` to move files during setup. On a rival’s locked machine, `unlock` starts the interactive puzzle. Press **Esc** to return to the map.

1. **Hide.** You start with eight files on your machines. Move them with **−** and **+**, place your four defences and press **Ready**. You have 45 seconds.
2. **Break in.** Click a rival, then press **Space** on their router. Each lock is one short puzzle with its instructions on top. Open a machine to see what is behind it.
3. **Steal.** Files move one at a time. Tap **Space** to pull faster.
4. **Kick thieves out.** A red bar tells you who is in your network. Press **F** to go there, then kick them. That changes the password, so they must open the lock again.
5. **Use your gadget.** Opening a PC or server gives you one. **G** fires it at the rival you are looking at.

The last 30 seconds are a rush. Then the podium shows the ranking and each player's best moment.

### Setup

Choose two, three or four networks. Bots fill the free seats at Relaxed, Normal or Sharp skill.

### Defences

Two **firewalls** add a second lock. The **zap trap** stuns the first intruder. The **decoy** holds two fake files that get stolen first.

**Two-player check**<br>
Have a friend open your router. The red bar should name them. Kick them out and check that their screen returns to the lock.

## Rain District

**Objective shooter · 2-10 players · 3 min + overtime** · [Gameplay image](../apps/web/public/distrito.jpg)

Read the objective marker first. Eliminations alone decide Team deathmatch. In the other modes, controlling space or bringing a flag home scores the points.

### Storm charge

Standing in the rain fills your charge. Roofs stop it, and hits and eliminations add some. Hold **Q** to pull yourself along a storm cable for 25. **F** calls a **Thunderstrike** where you aim for 100. A ring on the ground warns everyone before it lands.

The weather is an event of its own. **Downpour** charges everyone faster. **Flash flood** slows the streets and makes them conduct lightning. **Lightning storm** strikes marked circles. **Blackout** cuts the lights. Each one is announced a few seconds ahead.

### Setup

Storm Core on Dock 04 is the default. Central Station is the second arena. Regular rooms use human players. Practice is solo with seven bots and any objective. Set Recruit, Regular or Veteran, or press **B** in practice.

### What scores in each mode

**Storm Core.** Everyone plays for themselves. Pick up the glowing core and hold it for 40 seconds in total. The carrier is visible to all. **G** throws the core.

**King of the hill.** Everyone plays for themselves. Stand alone inside the ring to bank time. Another player inside stops scoring. Accumulate 45 seconds or lead at the buzzer. The hill first moves after 32 seconds, then every 38 seconds.

**Capture the flag.** Bring the enemy flag back while your own is at base. Touch your dropped flag to return it, or wait for its 15-second reset. First team to three captures wins. Otherwise the higher capture count wins at time.

**Team deathmatch.** The team with more eliminations at the end wins. There is no separate kill target.

**Uplink.** Hold the relay uncontested for one point per second. Fill the meter for a ten-point bonus. Extra teammates speed it up. The relay moves after capture or 32 seconds. Reach 90 or finish ahead.

### Move, shoot and adapt

Click to capture the mouse. **WASD** moves, **Shift** sprints, **C** or **Ctrl** slides and **Space** jumps or kicks off a wall. A normal jump rises about 1.34 m. Take the stairs to elevated routes. Both arenas measure 304 m on each side. They have breakable cover and a synchronized 54-second lighting and rain cycle.

Hold right mouse to aim and left to shoot at the same time. **R** reloads, **G** uses the kit gadget and **1-4** selects Carbine, Breacher, Marksman or SMG. A mid-life change normally waits for respawn. **H** changes armor. A respawn takes about 2.45 seconds.

Hold **M** for the map or **Tab** for scores. **O** adjusts mouse sensitivity, aim sensitivity, field of view and inversion locally. **Esc** releases the pointer. Matches continue in settings. There is no aim assist.

**Read a fight.** Each weapon has its own kick and recovery. **V** inspects it. Reloads change with the magazine state. The Breacher can interrupt shell loading to fire. Thin cover can reduce damage and a second wall stops the shot. Watch the hit and elimination cues, the incoming damage direction and the landing reaction. Listen for footsteps on different surfaces. **O** toggles the short replay of the elimination. **Space** skips it.

### Overtime

The clock runs for 180 seconds. Tied whole scores trigger up to 30 seconds of overtime. Uplink instead extends a gap of six points or less. Unresolved ties can draw.

Look settings stay on this device. Reduced motion suppresses the lightning pulse. Carbine carries a frag, Breacher a wall charge, Marksman a pulse dart and SMG a launch charge.

**What to watch on the scoreboard.** Hill control is cumulative and uses whole seconds for a tie. In Uplink, the meter moves toward a team’s end only while that team is alone in the zone. Each extra teammate adds 15% capture speed. A gap below half a point at the end counts as a draw. The three-minute clock continues through respawns and settings changes.

### Achievements

- **Wrecking crew** requires five objects destroyed.
- Earn **Hill leader** with ten seconds of solo control, **Flag runner** with one capture, **Team player** with two assists or **Relay runner** with ten seconds inside the relay. Only the active mode’s medal appears.
- **On a roll** requires three kills in one life.

**Two-player check**<br>
In Hill, stand together inside the ring. Neither timer should advance. Step outside while your friend stays in. Only their banked time should rise.

## Flight Crew

**Cooperative flight · 1-8 players · About 4 or 13 min** · [Gameplay image](../apps/web/public/vuelo.jpg)

Get the aircraft safely to the runway before fuel runs out. The crew shares a score, so a passenger request or a radio call can matter as much as the landing.

### Setup

Island hop to Coral Bay in daylight is the default. Weather and incidents roll separately. Regional takes about 13 minutes. In Free flight, **H** requests approach and the limit is 25 minutes. Choose Sierra Fjord or Port Luma, dusk or night, or fix the forecast and incident for practice.

### Fly from the cockpit

**Before takeoff**, open **Airline**. Friends can propose a name, badge and two colors. The host selects the livery and manages the fleet on the host profile. Successful flights earn virtual credits with service, medal and route bonuses. The Cloudliner is the starting plane. The Albatross costs 150 and uses less fuel. The Swift costs 275 and has faster throttle response and stronger brakes. All three share the cockpit.

The captain starts at the controls. Press **T** or drag the paired thrust levers to full. The flight director guides takeoff and approach. Drag the artificial horizon to steer, then release to center. **W/S** adjusts thrust and arrows steer. **P** toggles the director and **R** levels the aircraft. Hold **B** for brakes or the trim buttons for fine adjustments.

Click radar to cycle 8, 20, 40 and 120 km. Overhead switches control lights, heat, seat belts and the chime. **M** opens the chart, **I** heats the wings and **G/F** control gear and flaps. **C** gives a clean exterior view with flight inputs disabled. Click or press **C** to return. **V** switches cabin and cockpit. A pilot handoff needs acceptance in **Crew**.

### Divide responsibilities

**Captain and engineer.** The captain isolates a damaged engine. The engineer discharges foam, resets breakers or opens cross-feed for a leak. A player at the forward left panel can help. Consider diverting to Faro before approach if fuel is low.

**First officer and dispatch.** Restore power before the officer relays or enters the tower code. Dispatch repeats four cargo symbols in order. Amber alerts give up to 14 seconds of warning. Red alerts have 32 seconds, or 26 for an engine event. Missing a response costs comfort.

**Cabin crew.** Walk with **WASD**, use **E** near a passenger or station, **F** to sit or stand and **B** to buckle each of three sections. The wing exits supply trays and first aid. Follow call lights and stay close until service completes.

Hold **Space** to brace in turbulence. **R** turns you around in the aisle. Use **Q** beside a matching bin to open or latch it. Pick up a loose bag, stow it and secure the bin. Two people can share the job. In the rear galley, stop the preparation meter in the green band for meals and drinks. Load the trolley for service. Read what an anxious passenger says before choosing a response.

### Land and score

Approach level, near the centerline, with gear down and flaps out. Aim for about 130 knots. Touchdown needs under 177 knots and a descent below 6 m/s. An unstable approach costs comfort and can trigger a go-around. Landing grade, fuel, comfort, radio, service and 22 points per resolved alert count. Successful landings unlock liveries for the owner’s career.

Random scheduling gives two events on Island hop or Free flight and three on Regional. A selected incident is followed by an engine alert. None disables scheduled alerts. If a specialist is absent, other players can cover the task. The aircraft and emergencies use simplified game rules.

**How the game grades a landing.** The simulation checks distance to the threshold and centerline, gear, speed, descent, bank and heading. An unstable touchdown costs 20 comfort. A successful landing adds 380 plus the landing grade. The crew also earns twice the remaining comfort, remaining fuel, up to 130 for passenger service, 30 for tower readback, 22 per resolved alert, up to 60 for the best service chain and 40 for a working radio. Touching down below 2.3 m/s gives another 90. The score is shared.

### Achievements

- **Cabin care** requires helping a passenger in person.
- **Troubleshooter** unlocks when you fix a fault or buckle a cabin section.
- **Soft landing** requires a team landing grade of at least 70.

**Two-player check**<br>
Choose Radio outage and Clear. Have the crew restore power, relay the code and confirm it. Switch outside with C and click back to verify the cockpit returns.

## Circuit Works

**Invention workshop · 1-4 players · Open by default** · [Gameplay image](../apps/web/public/pulso.jpg)

In Workshop, everyone edits one invention and tests how it behaves. In Showcase, each player builds privately and the group votes on the results.

### Setup

Default is **Workshop**, Real world, Motion alarm, Guided kit, no timer. Choose a working example to start live or an empty bench to build from scratch. Optional timers run for 5, 10, 20 or 30 minutes. Showcase needs 2-4 players.

### Choose a project and assemble it

**Real world** includes alarms, clocks, chips, cameras, vehicles and a free bench. **Sci-fi** adds a fusion core, powered exosuit and flying car. Guided kits leave connections for the players to finish.

### Drive or operate a build

Open **Field test** on a powered machine. The car runs a course, the robot collects batteries and the rover visits beacons. Fly the drone or flying car through gates. Launch and land the rocket, complete the exosuit course or dive and surface in the submersible. The robotic arm loads bins and the sorting line routes parcels.

Use **WASD** or arrows to steer, **E/Q** for height and **Space** for the machine’s special action. **P** pauses and displays telemetry. **R** retries. **Esc** returns to the bench. Co-op players can test separate copies of the same design and see each other on the course. Showcase keeps trials private.

The simulator samples power at launch. Mass, component positions, cooling, energy, terrain and impacts affect the run. Hard hits can detach parts from the test copy. The original build stays intact. Forces, buoyancy and structural damage are gameplay approximations.

**Build in 3D.** Place a plate or chassis, then mount a battery, motor or controls on its deck. Moving the base carries its mounted parts. Drag to align, **R** rotates, **Delete** removes and **Ctrl+Z** undoes. Drag the mat to orbit, right-drag to pan, scroll to zoom and **F** to fit.

**Wire the same model.** Select an output, pick the receiving part and click a lit input. Orange carries electrical power, yellow carries signals and violet carries shaft power. **Wiring** opens the synchronized diagram. **Space** runs or pauses. Step, reset and inspect readings or warnings. The simulator simplifies electrical returns and allows overlapping parts.

### Test the default motion alarm

Use **Connect this pair** three times in the project guide, or wire the latch to the siren and lamp controls and the battery to the lamp power input. Run it, arm the switch and toggle the sensor’s **Simulate** on and off. The siren should stay on until you press reset.

### Finish, share or compete

**Workshop.** Complete the project check or set your own free-build goal. A timer sends the group to review, where the host can continue. Save before leaving. The project owner has 12 blueprint slots. Players can export designs or insert a saved build as a module.

**Showcase.** Reveal when everyone is ready, the host calls it or time expires. **Test a copy** leaves the entry intact. Each person has one vote, including for their own design. Most votes wins and ties stand. The host can close after a vote.

**Parcel factory** is a separate activity with a 16-level campaign, Rush hour, Race and Free build.

Each bench accepts 256 parts and 512 wires. Logic chips have built-in supplies. A guided test checks the project’s behavior. In Showcase, the vote decides the winner.

**What survives a test.** The Wiring view and 3D bench edit the same design. In Showcase, a test copy can be changed without altering a submitted entry. The room can finish voting when everyone votes, or the host can close it after at least one vote. Workshop results count each player’s building actions. Choose **Insert as a module** to bring a saved design into an existing build.

### Achievements

- **Maker** rewards your first part placement or connection.
- **Breadboard** takes five placements or connections.
- For **Bench tested**, change the project and pass its test. Free build substitutes **Live circuit** for running a wired output after building. Showcase substitutes **Fan favorite** for earning a vote.

**Two-player check**<br>
One person moves the chassis in 3D. Have a partner check that its mounted parts move with it and its wiring stays connected. Then run the machine.

## River Crowns

**City strategy · 2-8 players · 5-20 min** · [Gameplay image](../apps/web/public/pacto.jpg)

Build a working economy before the river opens. Once you see the other kingdoms, decide whether a pact, a raid or more growth will put you ahead.

### Setup

Default is Rival cities, Prosperity, 10 minutes total with the first two private. Fill the river adds bots up to four capitals. Shared city gives everyone one capital. Two alliances alternates team seats. Free city is solo practice. Choose 5, 10, 15 or 20 minutes total. Settle for 60, 90, 120 or 180 seconds. New players cannot join mid-match.

### Settle before contact

Start with empty plots, no goods or residents and three hearts. Place a free **House** to get a hall and four inhabitants. Your first farm and sawmill are free too. Press **H** to gather four each of wood, stone and grain plus three gold once every eight seconds.

Assign workers for production every six seconds. **1-0** selects a building, click to place and **U** upgrades. Upgrade the hall to grow from 20 to 25 to 30 plots. Drag and scroll to navigate. **Space** returns home. A workshop opens the **M** market.

### When the river opens

**T** offers trade, passage, mutual defense or an alliance. A temporary ally shares vision and score while the pact lasts. Outside fixed teams, each kingdom can have one such ally. A temporary pact alone cannot trigger a last-standing victory.

**R** opens raids. Scout the target first. Two grain and two gold give you a 45-second window to launch. Build barracks, then **G** trains a guard for five grain and four gold. Send one to eight guards down one of five lanes. Inspect threats with **F**. Counter Vanguard with **Z** spears, Rams with **X** swords and Riders with **C** archers.

An attack must beat the defense. Each success takes one heart. At zero, the victor inherits the entire realm, including annexed provinces and treasury. Pick a province to build there. The defeated ruler spectates.

### What wins

The last surviving capital or fixed team wins in any mode. Otherwise **Prosperity** compares gold + residents + one point per three combined wood, stone and grain at timeout. The 340 marker shows progress. **Last kingdom standing** breaks timeouts by lands, then prosperity.

**Wonder** targets six monument power. **Dominion** targets 90 cumulative bridge-seconds. Highest score wins if time expires first.

Shared city and solo Free city include a computer rival even with Players only. In a private room, unanimous agreement permits saving and resuming with the same players, government, victory rule, duration and settlement length.

**Example at timeout.** A crown with 20 gold, 12 wood, 8 stone, 11 grain and 16 residents has 46 prosperity. The 31 combined goods give 10 after rounding down. Count residents across every province. A temporary alliance combines the partners’ scores while it is active. In Dominion, two bridges held for 15 seconds add 30 bridge-seconds.

### Achievements

- **Founding day** requires a house, farm and sawmill.
- **Royal pact** requires signing an alliance.
- **Empire builder** requires ruling at least two lands.

**Two-player check**<br>
Use Rival cities with Players only. Compare the private opening with the reveal, sign a temporary alliance and watch the score change without losing either capital.

## Studio 16

**Music collaboration · 1-6 players · Free play or Live concert** · [Gameplay image](../apps/web/public/studio16.jpg)

**Free play** opens the shared recorder. **Live concert** lets the band vote for an open jam or a scored piece.

### Setup

In **Free play**, choose 2, 4 or 8 bars for a new loop. Eight is the default. A new project starts at 108 BPM in 4/4 with looping and overdub on. An existing owner project reopens with its saved settings. Click the tempo to change length, meter or BPM.

### Live concert

Choose the short opening theme or full MIDI arrangement at setup. Choose piano, bass, guitar, drums, synth or bells. Pick Easy, Normal or Hard for your part. Preview 24 original tracks and [six classical pieces](../games/studio16/songbook-data/SOURCES.md), then vote. **Open jam** has no clock. The host can start after everyone votes or 15 seconds after the first vote. The host’s vote breaks a tie if it is among the leaders.

Press **D F J K** or click the lanes as notes reach the line. Hold long notes until their tails reach the line, then release. Each player gets about 12 seconds of free improvisation on their instrument. The rest of the band plays accompaniment. Play the labeled keys, click or drag over the instrument, change octave with **Z/X** and cheer with **Space**. After the song, compare scores and vote for an encore.

### Make a loop together

**Pick a track.** Piano, Bass, Guitar, Drums, Synth, Sampler, Input 1 and Input 2 share one timeline. Press **Record**, play **A S D F**, the mouse or MIDI, then **Finish take** or let the loop finish. **Space** plays or pauses. Stop rewinds.

**Split the tracks.** Editors can record different tracks together. A take reserves its track. Finish recordings before changing shared playback or tempo. Edit notes on the grid or audio clips on the waveform. Mix gain, pan, mute, solo, delay and reverb. Check solo and mute if a part seems missing.

**Choose how to listen.** Direct and Synced jam affect live monitoring. Recording keeps the player’s timing. Optional live voice in private or friends rooms stays out of the mix. Record a microphone to an Input track when it belongs in the song.

### Save, export and close

The owner manages editor and listener roles. Editors can save. The server autosaves the owner’s project and keeps up to 20 versions. After everyone leaves, the owner can access versions through game details. Conflicting edits are preserved as alternate takes.

Ask every contributor to enable **Let the party export my takes**. Export a stereo or individual-track WAV, or choose **All notes** for MIDI. MIDI omits recorded audio. Wait for uploads to finish. The owner uses **Save and end session**. Each person gets one point per track containing their current material.

A track holds 256 notes or 16 clips. Sampler uses one clip. Audio import takes up to 40 seconds from a file up to 12 MB. The browser can keep one pending take for up to 24 hours after a failed upload.

**What gets saved.** A saved project belongs to its original owner, even after a room leadership change. Personal key bindings and a pending upload live in the browser. The shared project retains up to four previous takes per track. WAV export includes one loop and a 2.5-second effects tail. Live conversation stays outside the recorded project.

### Achievements

- **First take** requires notes or audio on a track.
- **Multi-instrumentalist** requires your work on two tracks.
- **In the mix** requires playing at least three audible tracks including one of yours. A muted, zero-gain or solo-excluded track does not count.

**Two-player check**<br>
Record drums and bass on separate tracks, then add a third part. Play all three, save and reopen with the same owner. Verify that the original parts return.

## Developer reference

**Where to start**<br>
Each folder under `games/` has a `manifest.ts` for lobby options, `server.ts` for authoritative rules and `client.tsx` for the playable interface. The same mode key can mean different things across games.

**Shared behavior**<br>
`apps/web/goals/guide.tsx` filters the setup options. Read `action.ts`, `creative.ts` and `hackathon.ts` in that folder for prompts and medals. `apps/server/hub.ts` and `apps/server/store.ts` manage rooms and owner saves.

**How to check a change**<br>
From the repo root, `pnpm check` checks types, `pnpm test` runs the unit suite and `pnpm e2e` runs the browser suite. For a smaller check, use `pnpm exec vitest run games/hackathon` with the relevant folder. Run the pair check on the game page using two profiles.

### Hackathon code

[games/hackathon](../games/hackathon/) · [Setup](../games/hackathon/manifest.ts) · [Server](../games/hackathon/server.ts) · [Client](../games/hackathon/client.tsx)

[game.ts](../games/hackathon/game.ts) holds the rules and [shared.ts](../games/hackathon/shared.ts) the numbers and private views. [puzzles.ts](../games/hackathon/puzzles.ts) defines the six locks and [bots.ts](../games/hackathon/bots.ts) plays the empty seats.

**Test coverage**<br>
[game.test.ts](../games/hackathon/game.test.ts), [puzzles.test.ts](../games/hackathon/puzzles.test.ts), [tests/e2e/hackathon.spec.ts](../tests/e2e/hackathon.spec.ts)

### Rain District code

[games/distrito](../games/distrito/) · [Setup](../games/distrito/manifest.ts) · [Server](../games/distrito/server.ts) · [Client](../games/distrito/client.tsx)

`core`, `hill`, `ctf`, `team`, `control` or `practice`. Practice uses `exercise` for its objective.

[server.ts](../games/distrito/server.ts) and [objectives.ts](../games/distrito/objectives.ts) settle scores. [map.ts](../games/distrito/map.ts) and [operator.ts](../games/distrito/operator.ts) handle movement. [power.ts](../games/distrito/power.ts) draws the electricity. [aim.ts](../games/distrito/aim.ts) stores look settings. [weather.ts](../games/distrito/weather.ts) schedules the storm events. It works with [storm.ts](../games/distrito/storm.ts), [lights.ts](../games/distrito/lights.ts) and [scene.ts](../games/distrito/scene.ts) to control visibility.

**Test coverage**<br>
[distrito.test.ts](../games/distrito/distrito.test.ts), [traversal.test.ts](../games/distrito/traversal.test.ts), [weather.test.ts](../games/distrito/weather.test.ts), [storm.test.ts](../games/distrito/storm.test.ts)

### Flight Crew code

[games/vuelo](../games/vuelo/) · [Setup](../games/vuelo/manifest.ts) · [Server](../games/vuelo/server.ts) · [Client](../games/vuelo/client.tsx)

`route` selects `express`, `regional` or `free`. `weather` and `incident` both default to `random`.

[server.ts](../games/vuelo/server.ts) owns the flight and scoring. [director.ts](../games/vuelo/director.ts) and [systems.ts](../games/vuelo/systems.ts) govern control and faults. [Cockpit.tsx](../games/vuelo/Cockpit.tsx), [SystemsPanel.tsx](../games/vuelo/SystemsPanel.tsx) and [cabin.ts](../games/vuelo/cabin.ts) expose crew actions.

**Test coverage**<br>
[director.test.ts](../games/vuelo/director.test.ts), [cabin.test.ts](../games/vuelo/cabin.test.ts), [tests/expansion.test.ts](../tests/expansion.test.ts)

### Circuit Works code

[games/pulso](../games/pulso/) · [Setup](../games/pulso/manifest.ts) · [Server](../games/pulso/server.ts) · [Client](../games/pulso/client.tsx)

`workshop` and `showcase` use the 3D bench. `team`, `rush`, `vs` and `sandbox` select parcel activities.

[bench/Workbench.tsx](../games/pulso/bench/Workbench.tsx) and [bench/Assembly.tsx](../games/pulso/bench/Assembly.tsx) manage the bench. [bench/server.ts](../games/pulso/bench/server.ts) owns sharing and votes. [bench/engine.ts](../games/pulso/bench/engine.ts), [bench/power.ts](../games/pulso/bench/power.ts) and [bench/motion.ts](../games/pulso/bench/motion.ts) simulate parts. [sim.ts](../games/pulso/sim.ts) handles parcels.

**Test coverage**<br>
[bench/assembly.test.ts](../games/pulso/bench/assembly.test.ts), [bench/engine.test.ts](../games/pulso/bench/engine.test.ts), [bench/room.test.ts](../games/pulso/bench/room.test.ts), [tests/e2e/workshop.spec.ts](../tests/e2e/workshop.spec.ts)

### River Crowns code

[games/pacto](../games/pacto/) · [Setup](../games/pacto/manifest.ts) · [Server](../games/pacto/server.ts) · [Client](../games/pacto/client.tsx)

`cities`, `united`, `teams` or `practice`. `win` selects `prosper`, `standing`, `wonder` or `guard`.

[server.ts](../games/pacto/server.ts) handles settlement, diplomacy, annexation and victory. [shared.ts](../games/pacto/shared.ts) defines costs and combat. [realms.tsx](../games/pacto/realms.tsx), [panels.tsx](../games/pacto/panels.tsx) and [client.tsx](../games/pacto/client.tsx) expose player commands.

**Test coverage**<br>
[rules.test.ts](../games/pacto/rules.test.ts), [server.test.ts](../games/pacto/server.test.ts)

### Studio 16 code

[games/studio16](../games/studio16/) · [Setup](../games/studio16/manifest.ts) · [Server](../games/studio16/server.ts) · [Client](../games/studio16/client.tsx)

`bars` applies to new free-play projects. `arrangement` selects short or full scores for [concert sessions](../games/studio16/concert/).

[session.ts](../games/studio16/session.ts), [shared.ts](../games/studio16/shared.ts) and [server.ts](../games/studio16/server.ts) govern tracks, editing and takes. [Editor.tsx](../games/studio16/Editor.tsx), [capture.ts](../games/studio16/capture.ts), [upload.ts](../games/studio16/upload.ts), [audio.ts](../games/studio16/audio.ts) and [voice.ts](../games/studio16/voice.ts) cover the editor, recording, mix and live voice.

**Test coverage**<br>
[studio.test.ts](../games/studio16/studio.test.ts), [tests/e2e/session.spec.ts](../tests/e2e/session.spec.ts), [tests/e2e/remix.spec.ts](../tests/e2e/remix.spec.ts)

**Related guides**<br>
[Launch and invitations](../README.md) · [Play guide](play-guide.md) · [Flight Crew](flight-crew.md) · [Studio 16 notes in Spanish](studio.md)

This is a source review of the local working tree. The multiplayer checks are suggested playthroughs. The original [project handoff](HANDOFF.md) predates these revisions.
