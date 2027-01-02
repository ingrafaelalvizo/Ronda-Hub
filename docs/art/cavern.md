# Hollowdeep

A first-person caving trip for one to eight friends. The cave is different every time, has no bottom, and only new depth counts for the record.

## How a trip works

- **Going down.** Passages, crawlways, shafts, ladders, ice slides, flooded tunnels and bridges lead from chamber to chamber. Dust in your lamp light drifts towards the next way down. Limestone, ice and old mines take turns.
- **No way back.** Once everyone is five levels below the oldest open one, the rock groans and the passages far above fall in. There is always some cave left to turn back into, but never the entrance. This keeps memory and network traffic flat on endless trips.
- **Your belt.** Five places, on keys **1–5**. Open the pack and drag anything from the blanket onto a place, or point at it and press the number. The choice is remembered. Press the same number again, or **H**, for empty hands.
- **Equipment.** Pickaxe, rope, flares, mask and air tank can be faulty. Hold **T** to test a tool and hold it again to repair it. Nothing stops you from skipping the test.
- **Ropes.** Orange rings mark the edge of a shaft. Hold **E** to fix a rope, **T** to test the knot and **E** to climb. From the bottom you can pull your rope down and use it again.
- **Light.** The lamp never runs out, but its contact is bad: now and then it stutters, and deeper down it may go dark for a second or two. A falling rock or an explosion can break it, and then it needs a battery.
- **Ice.** Frozen lakes and snow crusts crack a little with every step, more when you run, carry a lot or cross together, and sometimes a single step does far too much. Cracks never heal. Crouch and crawl to spread your weight, one at a time. Broken lake ice drops you into freezing water, a snow crust into the chamber below.
- **Finds.** 44 first sightings go into the journal. Brush fossils clean, photograph cave paintings and small animals with **E**. The first of each kind pays the whole team.
- **Air.** It gets worse with depth and in gas pockets. Masks use up filters. Under water you hold your breath or open a tank.
- **Tight tunnels.** Some are blocked by bones you have to pull aside. In some, bugs pour out of the walls. Hurry through or go back. A flare keeps them away.
- **Earthquakes.** The ground warns you first. Hold **C**, or you may fall. Rocks come loose from the ceiling, more of them the deeper you are.
- **Creatures.** Spiders, centipedes, bats and the matriarch only defend their home. There are fists, a knife and a pickaxe, but no guns.
- **Going down for good.** A caver without health is down for one minute. A friend can help them up. Alone, hold **E** to spend your own first aid kit.
- **The end.** Open the pack with **Tab** and choose **End the trip** to light a stick of dynamite. Friends close by feel it too, and can go on without you.

The server keeps the best depth, value and number of trips for the host's account. Solo games keep their own record in the browser.

## Settings

| Setting            | Choices                                   |
| ------------------ | ----------------------------------------- |
| The cave           | Dangerous, Gentle, Merciless              |
| When a friend dies | They are gone, or return at the next camp |
| Equipment          | Full kit, or almost nothing               |

## How it is built

| File                                                   | Job                                                                                                                                         |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `games/cavern/cave.ts`                                 | Endless cave from one seed: distance field, chambers, passages, water, contents                                                             |
| `games/cavern/walk.ts`                                 | Movement shared by server and client prediction                                                                                             |
| `games/cavern/sim.ts`                                  | Rules, creatures, gear, earthquakes, snapshots                                                                                              |
| `games/cavern/mesher.ts`, `mesh.worker.ts`, `rock.ts`  | Surface nets in two workers and the rock, ice and water shaders                                                                             |
| `games/cavern/bake/`                                   | Sculpts hands, gear, cavers, fossils and animals from distance fields. `node --import tsx games/cavern/bake/run.ts` writes `art/models.bin` |
| `games/cavern/sculpted.ts`, `crowd.ts`                 | Loads those models, their cloth, steel and rubber material, and draws them in three detail levels                                           |
| `games/cavern/hands.ts`, `beings.ts`                   | Your own hands, other cavers and creatures                                                                                                  |
| `games/cavern/dressing.ts`, `decals.ts`, `models.ts`   | Props, bridges, ropes, ice, paintings, chalk and loose rock                                                                                 |
| `games/cavern/light.ts`                                | Lamp pattern, flicker and glare                                                                                                             |
| `games/cavern/synth.ts`, `sound.worker.ts`, `sound.ts` | Every sound is made in code on a worker. There is no music, only the cave and its echo                                                      |
| `games/cavern/scene.ts`, `client.tsx`                  | First-person view and interface                                                                                                             |

Only the seed crosses the network. Each client builds the same rock around its caver, and explosions are sent as craters. Changing the generator changes every cave, so `cavern.test.ts` walks the passages of several seeds.
