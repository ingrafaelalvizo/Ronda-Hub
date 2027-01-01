# Ronda handoff

**Later build** · See the [current games guide](current-games.md) for the later free-for-all Hackathon, the Storm Core upgrade of Rain District, Flight Crew cabin and airline, Circuit Works field tests, and Studio 16 concerts. The original request below describes the earlier rebuild.

State on 30 December 2026. For the next developer or AI assistant.

## The request

The owner asked for every game to be upgraded to a commercial level: "AAA, pixel art and comfy games with actual animations, mechanics and interfaces", with real physics, better controls and real fun with friends. The engineering games were the weakest. Rules from the owner:

- **Do not change the music game** (`games/studio16`). It is identical to the original.
- Be economical and precise. Do not spend effort on repeated checks.
- Coast Rush was accepted as it is. Work on it only if the owner asks.

## Status

| Game | Folder | State |
| --- | --- | --- |
| Circuit Works | `games/pulso` | Rebuilt |
| Paradox Lab | `games/paradox` | Rebuilt |
| GalaxyKeepers | `games/galaxykeepers` | New, then upgraded with pirates, dark rooms, horrors, giants and new heroes. Latest upgrade: Tech, Exploration and Soldier roles, teleporter, guns with lights, five more worlds, deeper levels, weather, ragdolls, suits, achievements and a new helmet display. Replaces Rocket Workshop. See [its page](art/galaxykeepers.md) |
| Beyonders | `games/beyonders` | New. See [its page](art/beyonders.md) |
| Car Mechanic | `games/mechanic` | New. See [its page](art/mechanic.md) |
| Code Blue Hospital | `games/hospital` | New. See [its page](art/hospital.md) |
| OceanSurvival | `games/ocean` | New. See [its page](art/ocean.md) |
| Track Workshop | `games/pista` | Hidden from the catalog (`published: false`). Replaced by Car Mechanic. Source and saves kept |
| Hackathon | `games/hackathon` | Rebuilt as one free-for-all file heist. The other modes were removed |
| River Crowns | `games/pacto` | Rebuilt |
| Reef Rescue | `games/aleta` | Rebuilt |
| Tide Club | `games/mareas` | Rebuilt |
| Skybreak | `games/cielo` | Rebuilt |
| Rain District | `games/distrito` | Rebuilt, then upgraded with storm charge, grapple, Thunderstrike and Storm Core |
| Coast Rush | `games/costa` | Rebuilt. Stopped during a second round of fixes, tests pass |
| **Flight Crew** | `games/vuelo` | **Not started.** Old game on the new shared renderer |
| **Fifth Line** | `games/fifth-line` | **Not started** |
| **Harbor Holdings** | `games/borough` | **Not started.** Original restored, partial work archived |
| **Color Current** | `games/spectrum` | **Not started.** Original restored, partial work archived |
| **Ink Relay** | `games/tinta` | **Not started** |
| **Dub Club** | `games/cabina` | **Not started** |
| Studio 16 | `games/studio16` | Leave alone |

## Next steps, in order

1. Upgrade the six remaining games. A full design for each is in `docs/handoff/briefs/<folder>.md`. Read [builder rules](handoff/builder-rules.md), `briefs/common.md` and the [game kit](game-kit.md) first. The browser test depends on some selectors, listed in each brief.
2. Fix the known issues below.
3. Make covers for the newly upgraded games and update the [play guide](play-guide.md).

## Known issues

- **Hackathon balance.** Checked with simulated players only. A relaxed player beats Normal bots in about half of the matches and Sharp bots in 3 to 10 percent.
- **Coast Rush.** The bay course measured 58 fps uncapped with 131 ms hitches while other work was running. In the last review a rival car blocked the car-select view on the bay, the car model looked soft and the key strip was too busy. Some of this may already be fixed: not reviewed again.
- **GalaxyKeepers.** Balance is tuned with simulated crews and short bench runs, not full sessions between people.
- **River Crowns.** At 1024x640 the build bar touches the Market button.
- **Tide Club.** The tip card can cover the hole. The effect of each power-up is not tested.
- **Reef Rescue.** Bot rounds often end all saved or all caught. Players who rejoin mid-match return as a gull.
- **Skybreak.** No cockpit view. Caldera rock is dark. Escort balance is lightly tuned.
- **Rain District.** The Storm Core balance is tuned against bots only.
- **Pixel kit.** `games/common/pixel.tsx` has no zoom API (Circuit Works uses a cast) and some pixel skin text is under 12 px.
- **Old design notes.** `docs/art/apogeo.md`, `pista.md`, `pulso.md`, `pacto.md` and `docs/reef-rescue.md` describe earlier versions.

Nobody has checked in any upgraded game: sound by ear, gamepads, real network delay, or full matches between people.

## Architecture in short

React 19, Vite, three.js, TypeScript and a Node WebSocket server. Each game has `manifest.ts`, `server.ts` (authoritative, 60 Hz) and `client.tsx`. Shared parts are in `games/common`: renderer, particles, synthesized audio, interface kit, 2D physics, client prediction and pixel stage. All art and sound is procedural, with no downloads.

Saved projects belong to the owner. New formats keep old data under `legacy`. `apps/server/hub.ts` reads a player's car from the Track Workshop save for Coast Rush, so keep `plans.all.design.parts` valid. The workshop is hidden, so only cars saved earlier appear. `apps/server/saved-car.test.ts` covers this.

## Commands

Run from the project root.

```powershell
pnpm.cmd stop                # close the running hub
.\Play.cmd                   # rebuild if needed and open it
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vitest/vitest.mjs run games/<folder>
node --import tsx tests/lab.mjs <folder> --players 2 --script <file.mjs>
```

- `tests/lab.mjs` runs one game with real browsers on an isolated in-memory hub and saves screenshots. Its header lists the helpers.
- Browser tests without touching the live `dist/`:
  1. `node node_modules/vite/bin/vite.js build --outDir ../../.tmp/site/dist --emptyOutDir`
  2. Set `E2E_PORT` to a free port, then `node node_modules/@playwright/test/cli.js test -c docs/handoff/tools/e2e.config.ts`
- `docs/handoff/tools/covers.mjs` turns bench screenshots into covers. `sheet.mjs` makes contact sheets.
- The owner's hub uses port 3210 and serves `dist/`. Do not overwrite `dist/` while it runs.

## Last verification

After adding OceanSurvival, Car Mechanic and Code Blue Hospital and upgrading GalaxyKeepers:

- Type check and a private production build pass.
- All unit tests pass. The Circuit Works 1 ms timing check can fail while the computer is busy and passes when run alone.
- All 13 browser tests pass. One opens all 21 games with two players.
- Uncapped at 1366x768 on the development PC: OceanSurvival 280 to 350 fps, GalaxyKeepers 216 to 352, Code Blue Hospital about 250, Car Mechanic about 140.
- Balance in the new games comes from scripted players. Nobody has played full matches with friends or judged the sound.

## Backups (local only, `.tmp` is not in git)

- `.tmp/backup-before-upgrade-2026-12-30.tar.gz`: all original source.
- `.tmp/drafts/hackathon-robots.tar.gz`: earlier robot version of Hackathon.
- `.tmp/drafts/borough-spectrum-partial.tar.gz`: unfinished server work for Harbor Holdings and Color Current. A useful start, not reviewed.
- `.tmp/retired/`: the old shared engineering code, no longer used.

Nothing is committed. The repository has no commits yet, so a first commit is recommended before more work.
