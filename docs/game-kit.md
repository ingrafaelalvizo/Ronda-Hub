# Game kit

Shared building blocks in `games/common`. Read the source for full signatures. Every file has short usage comments.

## Runtime contract

- `games/<id>/server.ts` exports `(ctx: GameContext) => GameServer`. The server owns the rules, physics and scores. It ticks at a fixed 60 Hz. The helper `match(ctx, (room) => play)` in `net.ts` handles input packets and sends a view every `rate` ticks (default 3, so 20 Hz).
- `games/<id>/client.tsx` default-exports a React component with `GameProps`. `state` is the latest `view(id)`. `send(data)` delivers an action. Clients may send up to 140 messages per second and 512 KB per message. Keep views under about 20 KB. Send static data once with `ctx.emit(data, id)` or put it in a shared module.
- `games/<id>/manifest.ts` describes the entry. Keep `id`, option keys and `defaults` valid. `tests/e2e/catalog.spec.ts` opens every game from the hub.
- Never trust the client. Validate shape, range, ownership and phase of each action. A malformed action must not throw.
- `ctx.save(data)` persists one JSON document per room owner and game, `ctx.load()` returns it. Old saves exist. Check a `version` field and ignore unknown shapes.
- Players can join late when `lateJoin` is true, leave at any moment and reconnect. The match must survive all three.
- `paused` is true while a hub panel covers the game. Stop sending controls. `reducedMotion` disables shake, flashes and heavy motion. `volume` is 0 to 1.

## 3D: `stage.tsx`

```tsx
import { Stage, World } from '../common/stage'
function build(w: World) {
  w.sky(0xffc9a3, 700, 90, { top: 0x5a7fd0, clouds: 0.5 }) // horizon and fog color, far, near, sky look
  w.light.position.set(-6, 9, 4) // sun direction
  const tree = w.group(w.terrain, 4, 0, 2)
  w.part(tree, 0x7a4a30, 0, 1, 0, 0.4, 2, 0.4, 'tube') // color, center xyz, size whd, shape, finish
  w.part(tree, 0x59a14f, 0, 2.8, 0, 2, 2, 2, 'orb', { sway: 0.08, detail: 0.6 })
  return (dt, t) => {
    const body = w.item('player' + w.id, (g) => hero(w, g)) // created once, hidden when not requested
    w.move(body, w.s.x, 0, w.s.z, dt, w.s.yaw)
    w.camera.position.set(0, 8, 10)
    w.camera.lookAt(0, 0, 0)
  }
}
export default (p: GameProps) => <div className="arc"><Stage p={p} build={build} /></div>
```

- `terrain` parts are batched into instanced meshes after `build` returns. Do not keep references to them. Dynamic objects go through `item`, `group(w.scene)` or `mesh`.
- Shapes: `box`, `tube` (both with constant-width bevels), `orb` (smooth), `gem` and `cone` (faceted), `ring`. Finishes: `rough`, `metal`, `glow`, `bevel`, `detail`, `sway`, `flat`, `opacity`. Use `w.mesh(parent, geometry, colorOrMaterial)` for lathe, extrude and tube geometry. `render.patch(material, finish, true)` adds wear and wind to your own `MeshStandardMaterial`.
- Sun shadows follow `w.focus`, or the area ahead of the camera. Set `w.shadowRadius` to fit the scene. `w.relight(x, y, z)` changes the sun and ambient light.
- `w.look` grades the frame: `exposure`, `saturation`, `contrast`, `bloom`, `threshold`, `ao`, `aoRadius`, `shafts`, `vignette`, `aberration`, `rush` (speed blur), `hurt`, `flash`, `fade`.
- `w.fx.burst('sparks', x, y, z, { n: 30 })` and `w.fx.emit(...)`. See `presets` in `fx.ts`. `Ribbon` draws trails, skid marks and wakes. `label('text')` makes a world-space sprite.
- `w.shake(0.3)`, `w.sfx('crash', { x, y, z })`, `w.audio.play('coin')`, `w.audio.loop('motor', 'engine', { gain, freq })`, `w.audio.music('race')`, `w.audio.intensity = 0.8`.
- Input: `w.onKey`, `w.onUp`, `w.key('KeyW')`, `w.steer`, `w.throttle`, `w.onPointer`, `w.onMove`, `w.onWheel`, `w.floorPoint(x, y)`. Set `w.pointer = true` for mouse look. Gamepads emulate keys through `w.padMap`.

## Pixel art: `pixel.tsx`

`PixelStage` gives a 270-pixel-high canvas with three layers: `v.g` (lit), `v.glow` (blooms, ignores darkness), `v.top` (no lighting). Create sprites once with `sheet(w, h, frames, draw, outline)`. Draw with `v.px` (`box`, `line`, `oval`, `block`, `dither`, `map`) and the `ramp` palettes. Light the scene with `v.ambient` and `v.light(x, y, radius, color, power)`. `v.burst` makes particles. `v.mouse` is in world pixels. `v.toScreen` positions DOM labels.

## Physics and netcode

- `physics.ts`: 2D rigid bodies with stable stacking, joints (pin, weld, rope, slider, motor, breakable), ray casts, sensors, impact events and explosions. Positive y is up. Works on client and server.
- `predict.ts`: `Predictor` for the local actor and `Timeline` for remote ones. A player-controlled character or vehicle must react on the next frame, not after a round trip.

## Interface: `ui.tsx`

`Hud`, `Slot`, `Panel`, `Btn`, `Key`, `Prompts`, `Bar`, `Gauge`, `Count`, `Stat`, `Banner`, `Feed`, `Countdown`, `Modal`, `Tabs`, `Coach`, `Scores`, `Stars`. Skins: `glass`, `tech`, `paper`, `pixel`, `candy`. Override the `--ui-*` variables to give each game its own identity.

## Quality bar

1. **Playable in ten seconds.** The first screen shows what to do. `Coach` teaches by doing. Controls sit in `Prompts`. No walls of text.
2. **Feel.** Every action answers within a frame with motion, sound and a particle or light. Use anticipation, squash, overshoot and hit pauses. Nothing slides or snaps without easing.
3. **Living scenes.** Characters breathe, blink, walk and react. Water, plants, cloth, lights and crowds move. No static props in the center of attention.
4. **Readable.** The player, goal and threats stand out by value and color. The HUD hugs the edges and never covers the action. Text is at least 12 px and has contrast of 4.5:1 or more.
5. **Fun with friends.** Players can help, hinder, surprise and laugh at each other. Everyone has something to do every few seconds. Give rounds a clear end, a highlight and a reason to rematch.
6. **Fast.** At 1366×768 on `high` stay under 7 ms per frame uncapped, 500 draw calls and 1.2 M triangles. The server step stays under 2 ms. Do not allocate per frame in hot loops. Dispose of what you create.

## Bench

`node --import tsx tests/lab.mjs <game> --script <file.mjs> [--players 2] [--opts '{"mode":"coop"}'] [--uncapped]` runs the real hub, sockets and Chrome on an isolated in-memory database in about 13 seconds. It prints page and server errors, and saves screenshots to `.tmp/lab/<game>`. The header of `tests/lab.mjs` lists the script helpers. `t.warp(30)` advances the match without waiting.
