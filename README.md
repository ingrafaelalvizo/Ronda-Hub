# Ronda

Ronda is a local, English-language hub for 25 desktop browser games. Every game offers two ways in: **Play** and **Create party**. Guests can save designs and return to the same profile. One game is featured each day and changes at local midnight, so every game gets its turn.

Choose **Gambling** for [Poker, Roulette, Plinko and Blackjack](docs/play-guide.md#gambling). Each table seats up to six players and stays open until everyone leaves or the party picks another game. Start with $1,000 in play money. Chips have no cash value.

[Play Ronda](http://127.0.0.1:3210/) · [Controls for every game](docs/play-guide.md) · [Engineering workshops](docs/play-guide.md#engineering) · [Current scope and verification](docs/PROGRESS.md)

![Flight Crew over the islands](apps/web/public/vuelo.jpg)

## Launch on Windows

1. Install Node.js 24 and pnpm 10.32.1. If Node is present, `npm.cmd install -g pnpm@10.32.1` adds pnpm. The launcher also recognizes Corepack.
2. Double-click [Play.cmd](Play.cmd) in the project root. On first launch it installs dependencies from the lockfile, builds the client and initializes the embedded database. Reopening the launcher reuses the running server. The game data lives in `data/` by default.
3. Open [the hub](http://127.0.0.1:3210/) in desktop Chrome or Firefox. Choose a guest name or click the avatar to save a local account. Use a keyboard and mouse for play. The phone layout is intended for browsing and organizing a room.
4. In PowerShell, run `pnpm.cmd stop` in this directory for an orderly shutdown. Restart with `.\Play.cmd` after code changes. For a launch without a new browser window run `.\Play.cmd --no-open`.

## Import as one Vercel project

Import this repository at `./` with the Vite preset. Leave the build settings at their defaults. The root [Vercel configuration](vercel.json) builds the browser games and one Node function for the API and WebSockets. Use Fluid compute. Import your private `.env.local` through **Environment Variables → Import .env**. Never commit the file.

| Variable | Setting for guest play |
| --- | --- |
| `RONDA_GUEST_SECRET` | A private random 32-byte value. To generate a new one, run `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. |
| `RONDA_FIREBASE_ENABLED` | `1` turns on accounts and cloud saves. `0` keeps everyone a guest. |
| `RONDA_FIREBASE_API_KEY` | The Firebase web key. Needed for accounts. |

Leave `HOST`, `PORT`, `DATA_DIR` and `APP_ORIGIN` unset in Vercel. Each deployment accepts its own HTTPS origin. For a local packaging check, run `pnpm run build:vercel` and `node tests/vercel.mjs`.

**Hosting limits.** Vercel ends every connection after five minutes and can run several copies of the function that share nothing. Ronda opens the next connection before the old one ends. Each player’s browser carries a signed copy of the party, so the party, its code and a browser-hosted match come back on whichever copy answers. Players who land on different copies look for each other again, which can take a few seconds. Games that run **On the Ronda server** still end if their copy stops, and guest progress, projects and recordings are temporary. The function runs in one region, set by `regions` in [vercel.json](vercel.json). Pick the one closest to your players.

## One server that stays on

For the steadiest play with friends, use one Node server that is always running. Nothing has to reconnect, and parties also survive a restart. [render.yaml](render.yaml) sets this up on [Render](https://render.com/docs/infrastructure-as-code): choose **New → Blueprint**, pick this repository and fill in the two Firebase values. It needs a paid plan, because the free one sleeps and has no disk. With accounts on, also add the new domain in Firebase under **Authentication → Settings → Authorized domains**.

On any other host, run `pnpm build:host` and `pnpm start:host` behind HTTPS with these variables:

| Variable | Setting |
| --- | --- |
| `HOST` | `0.0.0.0` |
| `DATA_DIR` | A folder on a disk that survives restarts. |
| `APP_ORIGIN` | The exact HTTPS address of the site. Render fills this in by itself. |
| `RONDA_SINGLE_HOST` | `1` in a container, so that a leftover lock file never blocks the start. Only ever run one copy. |
| `RONDA_BROWSER_GAMES` | `1` runs supported games in the host player’s browser by default, which suits a small server. |

With four matches running on it, the server used about 330 MB of memory and a bit over half a core of a desktop processor.

## Accounts and cloud saves

Players can sign up with an email and password or with Google, or keep playing as guests. An account keeps the nickname, avatar, favorites, results and game progress in one small document that only its owner can open. A guest who signs up keeps everything earned so far. [Accounts and cloud saves](docs/firebase.md) lists the steps in the Firebase console: publish the security rules and add your site's domain.

## Play together

**Play** asks who is playing. **Just me** starts alone. **Friends can join** starts a party around you, and **Invite** in the top bar gives you its code.

**Create party** opens the **Party** tab:

1. Share the code or **Copy invite link**. Friends choose **Join with code** or open the link. They stay in the party from one game to the next.
2. The owner picks a game, sets it up and presses **Start game**. Everyone comes along. Members see the same game and its settings, press **I’m ready** and can suggest another one.
3. To play something else, the owner presses **Change game** in the top bar. Everyone returns to the Party tab and waits for the next pick.

You can invite friends in the middle of a game. Most games let them in right away. In Hackathon, Ink Relay, Coast Rush, Tide Club, River Crowns, Reef Rescue, Dub Club, Harbor Holdings, Color Current and the four casino games they watch a player until the next round and then take a seat. The arrows in the top bar switch between players.

A code works for as long as its party exists. The owner can replace it at any time. Whoever loses the connection keeps their seat for two minutes, and a party stays open for 30 minutes after everybody is gone. A party holds up to 12 people. To try it on one computer, open the link in a different browser profile or a private window. Two tabs in one profile share a session. Links from the earlier Spanish version also work.

### Host friends over the internet

1. Open the published website, choose **Create party** on a game and set **Connection → Where the game runs** to **In my browser**. Share the party code or link. Everyone uses the same website. You can play from different networks without installing anything or opening a router port.
2. Guests choose **Connect directly** for a WebRTC data channel to the host, or **Use relay** to send game data through the website. Only use the direct option with people you trust, since peers can see one another’s network address. The host runs the simulation either way. **Relay** also works if a network blocks a direct connection. Click the connection badge to see the route or change your preference.
3. The owner presses **Start game** and keeps their tab open. Closing that tab or leaving ends the hosted game. A guest can refresh and rejoin while the party exists. The host’s connection and computer affect the whole room. Round scores are temporary, and supported saves use a separate browser slot. Choose **On the Ronda server** for account progress or if the host has a weak upload connection.

Browser hosting supports the games below in multiplayer modes, for parties that only invited people can join. The website handles invitations, connection setup and optional relay. Established direct players can continue a round if the hub loses the room, but new invitations and relay need the hub. For reliable rendezvous, host the site on a persistent Node instance. Direct connections use [Cloudflare’s public STUN service](https://developers.cloudflare.com/realtime/sfu/get-started/connection-patterns/) for network discovery.

### Solo on this device

**Play → Just me** runs a local simulation in Beyonders, GalaxyKeepers, Code Blue Hospital, Car Mechanic, Flight Crew, OceanSurvival, Hollowdeep, Poor Norbert, Fifth Line, Rain District, Reef Rescue, Skybreak and Tide Club when the mode supports one player. Once loaded, the game can continue through a network outage. Closing or reloading the page ends the match. Local saves are separate from online progress. Open **Connection** and choose **On the Ronda server** to use server saves or reconnect to an active game.

Start in **Roleplay** to hand-fly a jet in Flight Crew, run a shift in Code Blue Hospital or work on an engine swap in Car Mechanic. **Openworld** includes the galactic war of Beyonders, the oceans of OceanSurvival and the star system in GalaxyKeepers. **Horror** includes the shark hunt in Reef Rescue and the dark facilities in GalaxyKeepers. Try **War** for jet combat or team firefights, **Art** for music, drawing and dubbing, and **Engineering** for the garage, circuit bench and portal lab. You can also browse **Sports** and **Strategy**.

### Two computers on a trusted private network

For a player-hosted session on your own Wi-Fi or Ethernet, open **Host LAN.cmd** on one Windows computer or run `pnpm host:lan`. Everyone, including the host, opens the printed address on port 3211. Choose **Create party** and share its code. Keep the host terminal open throughout the game. Press Ctrl+C to stop. This guest-only host uses a separate database in `data/lan`. If you have multiple adapters, set `LAN_IP` to the private IPv4 address you want to use before starting. Use only a trusted private network. No port forwarding is needed.

The regular server listens only on this computer. To share that same database on a private LAN, stop it and restart from the project folder in PowerShell.

```powershell
pnpm.cmd stop
$env:HOST = '0.0.0.0'
.\Play.cmd --no-open
ipconfig
```

Open the host computer's private IPv4 address and port 3210 on both machines, for example `http://192.168.1.50:3210/`. Copy invitations from that address. Each device interprets 127.0.0.1 as itself. A different origin also has a separate browser cookie, so save a local account before changing addresses. If Windows asks, allow access only on private networks.

Keep the port off the public internet. Plain LAN HTTP is unencrypted. Use localhost or a trusted HTTPS origin for microphone access, MIDI and clipboard features. Virtual instruments and typed codes work without those permissions. Direct voice connections require a working peer route. No external relay is bundled.

To return to the local-only configuration in the same PowerShell session, run `pnpm.cmd stop`, `Remove-Item Env:HOST`, then `.\Play.cmd`.

## Development

| Command | Purpose |
| --- | --- |
| `pnpm.cmd install --frozen-lockfile` | Install workspace dependencies |
| `pnpm.cmd migrate` | Initialize the embedded database with the service stopped |
| `pnpm.cmd dev` | Start the API on 3210 and Vite on [5173](http://127.0.0.1:5173/) |
| `pnpm.cmd check` | Run TypeScript checking |
| `pnpm.cmd test` | Test gameplay, simulations, permissions, persistence and WebSockets |
| `pnpm.cmd build` | Generate the production client in `dist/` |
| `pnpm.cmd start` | Run the server in the foreground |
| `pnpm.cmd e2e` | Run Playwright on a separate database at 127.0.0.1 port 3458 against the build |
| `node tests/compat.mjs` | Check Firefox and WebKit against the running local hub |
| `node --import tsx tests/putts.mjs` | Search for verified putts on the golf courses |
| `node --import tsx tests/gallery.mjs` | Capture local game scenes on an isolated server |
| `node --import tsx tests/latency.mjs` | Compare two browser profiles with different simulated WebSocket delays |
| `node games/studio16/verify.mjs` | Decode recorded audio, measure impulses and exercise virtual input |
| `node tests/realtime.mjs` | Run a ten-minute clock check |
| `node --import tsx apps/server/load.ts` | Simulate two rooms in a test instance |

Playwright uses desktop Chrome on Windows when available. Otherwise install Chromium with `pnpm.cmd exec playwright install chromium`. To sample both clients during every game set `$env:CATALOG_PERF='1'` before running the browser tests. Playwright writes the timing samples to `.tmp/cadence.json`. The optional `LONG_MATCH=1` path waits through an entire shooter round. The usual session test closes the round using host controls.

## Reference

[Current play guide](docs/play-guide.md) · [Flight Crew](docs/flight-crew.md) · [Reef Rescue](docs/reef-rescue.md) · [Rain District and Skybreak](docs/art/combat.md) · [Beyonders](docs/art/beyonders.md) · [GalaxyKeepers](docs/art/galaxykeepers.md) · [OceanSurvival](docs/art/ocean.md) · [Hollowdeep](docs/art/cavern.md) · [Car Mechanic](docs/art/mechanic.md) · [Code Blue Hospital](docs/art/hospital.md) · [Engineering simulations](docs/play-guide.md#engineering)

The earlier Spanish documents on [architecture](docs/architecture.md), [audio](docs/studio.md), [assets](docs/assets.md), [backend](docs/backend.md) and [verification](docs/verification.md) preserve details of earlier builds. The current game list, controls and limitations are in the English guides above.
