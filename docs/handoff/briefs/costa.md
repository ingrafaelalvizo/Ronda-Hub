Game: `games/costa` (Coast Rush). Arcade street racing: Port Meridian city circuit plus two assisted coastal courses. Weak today: flat grey roads, boxy lifeless city, simple car model, thin handling, plain HUD.
Target: a premium arcade racer at golden hour turning to neon night.
- Handling: proper arcade model on the server (slip angle drift with counter-steer, weight shift, grip surfaces, nitro with stages, slipstream, near-miss and drift chains, wall scrape, takedown-style shoves), local prediction with `predict.ts` or the existing scheme if it is already better, smooth remotes, filtered keyboard steering, analog gamepad, assists that help beginners without driving for them.
- Cars: 5+ distinct, well-modelled cars (curved bodies through lathe/extrude/custom geometry, glass, lights that really light the road, rims, brake glow, body roll, damage deformation or loose panels). Selection screen with a turntable. Keep the workshop car link (`ctx.workshopCar`, "My workshop build" button) working exactly.
- World: wet reflective streets, signs, shops, trees, parked cars, overpass, harbour, tunnel with light bands, moving trams, pedestrians who dive aside, day-to-night change through the race, coast courses with cliffs, sea and spray.
- Traffic with believable behaviour, police-free. Shortcuts and risk/reward routes.
- Modes keep keys `race` and `practice`. Add bots to fill the grid when friends are few, rubber-banded gently. Ghosts stay in time trial. Podium finish, photo-finish slow motion, results with best moments.
- HUD: position, laps, splits, map with rivals, rev arc, nitro stages, drift score, rival name tags, rear-view on key. Prompts instead of the text strip.
- Sound: engine by rpm and gear, tyre squeal, wind, nitro, traffic horns, race music with intensity.
e2e needs `.tach`, `.tach .bignum` (speed number), the `Mode`, `Garage` options, the "My workshop build" button with class `chosen` when active, and driving with W.
