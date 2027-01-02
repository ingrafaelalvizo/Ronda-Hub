# Hollowdeep

A first-person caving trip for one to eight friends. The cave is different every time, has no bottom, and only new depth counts for the record.

## How a trip works

- **Going down.** Passages, crawlways, shafts, ladders, ice slides, flooded tunnels and bridges lead from chamber to chamber. Dust in your lamp light drifts towards the next way down. Limestone, ice and old mines take turns.
- **Equipment.** Pickaxe, rope, flares, mask and air tank can be faulty. Hold **T** to test a tool and hold it again to repair it. Nothing stops you from skipping the test.
- **Ropes.** Orange rings mark the edge of a shaft. Hold **E** to fix a rope, **T** to test the knot and **E** to climb. From the bottom you can pull your rope down and use it again.
- **Light.** The lamp never runs out. A falling rock or an explosion can break it, and then it needs a battery.
- **Air.** It gets worse with depth and in gas pockets. Masks use up filters. Under water you hold your breath or open a tank.
- **Tight tunnels.** Some are blocked by bones you have to pull aside. In some, bugs pour out of the walls. Hurry through or go back. A flare keeps them away.
- **Earthquakes.** The ground warns you first. Hold **C**, or you may fall. Rocks come loose from the ceiling, more of them the deeper you are.
- **Creatures.** Spiders, centipedes, bats and the matriarch only defend their home. There are fists, a knife and a pickaxe, but no guns.
- **Going down for good.** A caver without health is down for one minute. A friend can help them up. Alone, hold **E** to spend your own first aid kit.
- **The end.** Open the pack with **Tab** and choose **End the trip** to light a stick of dynamite. Friends close by feel it too, and can go on without you.

The server keeps the best depth, value and number of trips for the host's account. Solo games keep their own record in the browser.

## Settings

| Setting | Choices |
| --- | --- |
| The cave | Dangerous, Gentle, Merciless |
| When a friend dies | They are gone, or return at the next camp |
| Equipment | Full kit, or almost nothing |

## How it is built

| File | Job |
| --- | --- |
| `games/cavern/cave.ts` | Endless cave from one seed: distance field, chambers, passages, water, contents |
| `games/cavern/walk.ts` | Movement shared by server and client prediction |
| `games/cavern/sim.ts` | Rules, creatures, gear, earthquakes, snapshots |
| `games/cavern/mesher.ts`, `mesh.worker.ts`, `rock.ts` | Surface nets in two workers and the rock, ice and water shaders |
| `games/cavern/dressing.ts`, `beings.ts`, `models.ts` | Props, bridges, ropes, creatures and cavers |
| `games/cavern/scene.ts`, `sound.ts`, `client.tsx` | First-person view, ambience and interface |

Only the seed crosses the network. Each client builds the same rock around its caver, and explosions are sent as craters. Changing the generator changes every cave, so `cavern.test.ts` walks the passages of several seeds.
