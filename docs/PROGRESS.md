# Ronda development status

[Launch instructions](../README.md) · [Play guide](play-guide.md) · [Desktop catalog](screens/english/hub-1366.jpg) · [Phone catalog](screens/english/hub-390.jpg)

> Most games were rebuilt on 30 December 2026. See the [play guide](play-guide.md) for the current games and [cloud profiles](firebase.md) for save behavior. The verification below describes the earlier build.

## Playable build

The local server hosts 18 games. The site, game controls, tutorials, room messages and new invites are in English. Existing profile and project data stay in their original language. The two main cards rotate on the browser's local calendar. Search, categories and favorites still use the same game IDs.

The three retired games, Jardín compartido, Último compás and Sobremesa orbital, have no published entry, game client bundle or server registration. Existing saves and source files are preserved. Old invite routes still open in the English client.

All 18 games have a local cover and an in-game preview. The full-size previews show actual browser sessions. The two tabletop covers use the same cards and illustrated port as the games. The new 3D scenes are stylized and procedural. The shooter uses synthesized sound and respects the reduced motion setting.

| Area | Current milestone | Remaining limits |
| --- | --- | --- |
| [Flight Crew](flight-crew.md) | Wide-body jet, walkable 168-seat cabin, working instruments, assistance, captain transfer, departures, diversions and landings | Simplified aerodynamics. Scenic clouds and terrain. Bounded free flight. |
| Coast Rush | Free steering, manual or automatic gearbox, traffic, braking cues, drafting, close passes, nitro, collision damage and separate time-trial records | Traffic follows fixed loops. The other two circuits retain assisted steering. |
| [Skybreak and Rain District](art/combat.md) | Air combat and navigation, two urban maps with interiors, breakable building sections, relay objectives, grapple boost, sliding and combat feedback | Assisted jet controls, approximate terrain collisions and fixed building frames. Use C for slide when a browser reserves Ctrl shortcuts. |
| River Crowns | Settlement economy, tiered construction, guard training, scouting, five attack lanes, walls, watchtowers, trade, passage and alliances | City conflicts resolve with timed orders and calculated strength. There is no real-time individual troop pathfinding. |
| [Reef Rescue](reef-rescue.md) | Larger archipelago, divers, stuns, sonar, diving, timed extraction, resuscitation, solo training on either side | Automated practice opponents have limited behaviors. |
| Harbor Holdings and Color Current | Ferry routes, rent, development and property offers. Two color-matching piles with extra turns, wilds and action cards. Both have solo opponents. | Original rules and artwork. Human balance testing is pending. |
| [Engineering](play-guide.md#engineering) | Five rebuilt games: a parcel factory, a rocket builder with orbital flight, a hacking duel with a simulated PC, a portal and echo platformer, and a car garage with track editor and racing. | Bots tuned the balance. Sound, gamepads and long human matches are not verified. |

## Verification

- TypeScript and the production build passed. The automated suite passed 156 tests in 17 files. This includes 18 engineering tests with successful solutions, hidden checks, ownership, saving, replay and limits.
- All 10 production browser scenarios passed, including daily rotation and English invite links. Two independent Chrome profiles visited the entire catalog by party vote. The browser walkthrough exercised handoff on the aircraft, acceleration in the city, shooting, putting, turn-taking and a return to the hub. An isolated two-client workshop harness also completed an objective in each of the five workshops. The factory check delivered twelve parcels with zero collisions and passed the hidden shift.
- A party of three can record notes, approve a shared mix, export a stereo WAV, enter a shooter and reopen the saved music. Tests use virtual input. Real audio interfaces and acoustic latency still need a physical session.
- In the [local frame samples](screens/english/frame-timing.json), Chrome recorded four seconds per game on each client. Across 36 samples the 95th percentile interval between animation callbacks was 7.0–7.1 ms, with no intervals above 50 ms. These are short callback samples. They do not measure frames presented by the GPU, sustained performance, input delay or network jitter.
- Firefox recorded three notes, exported a 20.278-second stereo file and fired in Fifth Line. The Windows WebKit test engine exposed WebGL 2 but lacked Web Audio. It displayed the studio fallback and fired with silent controls. It did not capture the pointer. Hardware Safari, phones as game controllers, remote connections, accessibility sessions and long human matches remain unverified.
- The home page was captured at widths of 390, 1280, 1366, 1440 and 1920 pixels. The document width matched the viewport in each check. Individual games primarily target keyboard and mouse.

## Next milestone

Extend factory challenge authoring to editable scanner positions, conveyor timing and load schedules. Add a verified solution to each new challenge, then test those challenges with independent players. Continue the other campaigns with new mechanics, including deeper rocket construction, programmable robot environments and additional temporal objects. The full programming IDE, advanced creation tools and campaign achievement integration remain open.

The [earlier progress log](previous-progress.md) and Spanish design notes describe previous builds. No public deployment was performed.
