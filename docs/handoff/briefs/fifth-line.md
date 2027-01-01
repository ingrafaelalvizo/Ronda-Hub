Game: `games/fifth-line` (Fifth Line). Acrobatic one-rifle FPS with twin grapples for 2–8 and solo practice. It has its own renderer (`render.ts`, `art.ts`, `effects.ts`), it does not use the shared stage. It looks good. Move it to the shared `render.ts` pipeline/`Sky`/`Sound`/`Particles` if that gives a clear gain, or upgrade its own.
Target: the most satisfying swing-and-snipe game on the web.
- Movement: rope physics with real pendulum, reel, slack and wrap release boosts, wall-run or wall-kick, air dash, slide-hop, landing roll, speed lines, FOV kick, camera tilt. Exact client prediction (keep the existing netcode guarantees).
- Rifle: scope, bolt animation with hands, shot weight, tracer ribbons, slow-motion feel only on the local kill camera, midair and no-scope bonuses, five rounds restored on elimination.
- Characters: animated third-person acrobats with cape or scarf cloth, two visible cables, swing poses, tumble on elimination, skins per player.
- Arenas: both existing arenas with sun-baked life (laundry, birds, market, fountain, bells), more height and swing routes, moving elements. Add one new arena with a different mood if time allows (options validate: only add a new choice value, keep existing ones).
- Bots good enough to practise against and to fill matches (`practice` and FFA with few players). Practice adds gate runs with medals, ghosts and target drills.
- Match flow: warm-up, streaks, bounty on the leader, final-kill replay, awards.
- HUD minimal and stylish with prompts that disappear. Sensitivity, FOV and crosshair settings.
Existing `match.test.ts` is thorough. Keep its guarantees. E2E tests in `tests/e2e` mention fifth-line selectors: grep them before renaming classes or labels.
