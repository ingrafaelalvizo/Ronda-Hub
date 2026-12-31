# Rain District and Skybreak

Both games use server-side simulation, browser-rendered 3D, original procedural art and synthesized sound. The shared stage interpolates transforms, carries input, unlocks audio on user interaction and cleans up WebGL and audio resources when a player leaves.

## Rain District

![Lightning over Dock 04](../../apps/web/public/distrito.jpg)

Dock 04 and Central Station each span 304 × 304 metres. Choose an objective before starting. **Practice with bots** lets you try all five with a choice of opponent difficulty.

- In **Storm Core**, pick up the glowing core and hold it for 40 seconds in total. Everyone can see the carrier.
- In **King of the hill**, only time spent alone in the active zone counts. Drive rivals out before you step in.
- In **Capture the flag**, bring the opposing flag home. Intercept the enemy carrier if your flag is missing. The first team to three captures wins.
- In **Team deathmatch**, each elimination adds one point to the team score.
- In **Uplink**, control the relay together to build progress. A completed upload moves the fight to a new position.

Click inside the game to capture the pointer. Use **WASD** to move, **Shift** to sprint, **C** to slide and **Space** to jump or kick off a wall. Rain fills your storm charge and roofs stop it. Hold **Q** to swing on the grapple for 25 charge. **F** calls a Thunderstrike for 100. Hold right mouse to aim and left mouse to fire. **R** reloads, **G** throws the core or activates your gadget, **1–4** choose a kit and **H** cycles armor styles. Press **Tab** for scores or **O** for settings.

Glass, facade panels, decks and skylights can break. When a section gives way, the server updates cover and collision for everyone. Fixed steel frames stay in place. Debris is cosmetic.

Press **V** to inspect a weapon. Aim or fire to cancel. Ember climbs under sustained fire, Volt pulls sideways in bursts, Copper kicks hardest and Slate takes longer to settle. Reloading a magazine before it empties saves time. Copper loads shells individually. Tap fire to interrupt once there is a shell ready.

Rounds can cross a single thin pane of glass at reduced power. Ember and Slate can also pierce light panels. A steep angle makes a wall harder to penetrate. The white hit marker turns gold on a headshot and red on elimination. Side chevrons indicate penetration. Damage arcs stay aligned with incoming fire as you turn. Listen for wet footsteps, steel steps and impacts against cover.

After a gun elimination, **Space** skips the killcam and **O** lets you disable it. The replay uses the last moments of recorded player movement from the attacker's perspective. Scenery and effects continue in real time. Skipping keeps the same respawn time.

Tap **Ctrl** while moving and release it before the next movement key. Browsers can reserve combinations such as Ctrl+W even with the mouse captured. Use **C** for the same slide without a modifier.

[Inside an atrium](combat/distrito-atrium.jpg) · [Breaking through](combat/distrito-breach.jpg) · [Slide](combat/distrito-slide.jpg)

## Skybreak

![Afterburner turn over the Caldera](combat/cielo-turn.jpg)

Choose an airframe with **1–3** in the first 15 seconds. Use the **arrow keys** or hold the right mouse button and steer relative to screen center. **W/S** changes throttle, **Shift** engages afterburner, **X** brakes and **Q/R** rolls. **V** toggles cockpit view, **B** looks behind and **C** zooms. Bank and pitch affect speed, turn authority decreases at the extremes of the speed range, and a stall drops the nose. This flight model assists leveling and returns pilots who leave the sector.

Follow the orange gate marker and check relative altitude below the radar. In solo play the eight gates repair damage and refill boost. **T** toggles the enemy squadron. In escort play, either protect the gold transport or attack it with cannon fire. Use short bursts on **Space** or left click to avoid overheating. Track a hostile until the lock tone, then hit **E**, or hold it while tracking. Incoming missile alarms are the cue to release **F** flares. A flare cycle takes six seconds to recharge. Keep clear of the sea and rock formations. The collision model approximates the rock meshes with ellipsoids.

[Cockpit](combat/cielo-cockpit.jpg) · [Afterburner](combat/cielo-boost.jpg)

## Reproducing the checks

```sh
pnpm exec vitest run games/distrito/distrito.test.ts tests/cielo.test.ts
node tests/combat-preview.mjs distrito port
node tests/combat-preview.mjs cielo sunset
```

The preview script uses local Chrome and a temporary loopback Vite server on port 5367. It renders practice with the actual client and server simulation at 1366 × 716. Pass `--hook` or `--turn` to refresh the respective hub preview and canvas-only cover from that shot. The atrium check places the player beneath a skylight before sending jump input. All other shots use normal gameplay input from spawn. Timing and AI positions can vary. This review covers local play. It does not measure latency over a remote connection.


