# Beyonders

![A Republic Talon defends Concord Ring above Solace](../../apps/web/public/covers/beyonders.webp)

A space opera for 1 to 8 players. Pick a side in a galactic war, fly your own ship, jump between six worlds, board other ships and beam down to large planets. Friends can share one ship or work against each other.

## Your first minutes

1. Pick a side, then a role. Shape your character in the wardrobe: body, head, face, outfit, colors and saber. Everything is free, and **U** reopens it later.
2. You start in the pilot seat. The mouse steers, **W** and **S** set the throttle, and the target in the top bar shows the next step of your mission.
3. Press **M** for the galaxy map. Pick a world for a hyperspace jump, or a station for the autopilot.
4. Planets are too big to fly into. Reach the orbit marker and hold **E** to beam down.
5. Hold **H** on a planet to beam back up. This works once nobody has hurt you for five seconds.

## Sides and roles

| Side               | Roles                  | Work                                                                                                    |
| ------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------- |
| **Republic**       | Trooper, Force wielder | Inspect freighters, free towns and hostages, treat the sick, repair generators, clear pirates           |
| **Separatists**    | Cyborg, Force wielder  | Invade towns and leave guard bots, cut the power, take captives, raid convoys, break blockades          |
| **Bounty Hunters** | Bounty hunter          | Hunt targets, crack vaults, smuggle goods between worlds, deliver people alive, capture ships, salvage |

- **Republic Force wielders** carry a blue, green or purple saber and use Force push and Stasis.
- **Separatist Force wielders** carry a red or purple saber and use Lightning and Choke, which lifts the target off the ground.
- Both jump very high and block shots with the right mouse button.
- **Troopers, cyborgs and hunters** choose a gun and two of four powers. Hunters also have a jetpack: hold **Space**.

A town belongs to whoever holds its beacon. The markers under your credits count the towns of each side. **Galactic war** ends when one side controls enough of them.

## Ships

Every side has two free ships and one to save for. Buy and change ships at the shipyard of a station, along with paint, decals, weapons, engines, shields and fuel tanks.

| Side           | Single seat | Crewed  | Flagship                                       |
| -------------- | ----------- | ------- | ---------------------------------------------- |
| Republic       | Talon       | Warden  | Aurora, a corvette with a real bridge          |
| Separatists    | Stiletto    | Scarab  | Harrow, a war frigate                          |
| Bounty Hunters | Jackal      | Nomad   | Corsair's Luck, a battered saucer with a ring corridor |

Crewed ships have rooms to walk through. One player flies while the others take turrets. Friends can beam aboard from the crew panel (**P**).

Damage shows. Ships smoke, burn and lose parts before they explode. Ion weapons make it easier to leave a ship drifting instead.

**Boarding.** Target a freighter and press **H** to hail it. Innocent crews stop, and some guilty ones run. Shoot runaways until they drift, then get close and hold **E**. Talk to the captain, compare the papers, and arrest them or let them go.

## Places

| World      | Land                          | Station nearby     |
| ---------- | ----------------------------- | ------------------ |
| **Solace** | Meadows, rivers and farms     | Concord Ring       |
| **Kharat** | Desert and canyons            | The Rusty Lantern  |
| **Veyra**  | Forest with very tall trees   |                    |
| **Nerith** | Ocean with towns on platforms |                    |
| **Morrow** | Volcanic rock and lava        | Iron Synod         |
| **Hyoth**  | Ice                           |                    |

Every world has towns, wildlife, vehicles and a few secrets. Space hides signals too: fly close and hold **E** to scan them.

## Keys

| In a ship              |                                  | On foot                |                          |
| ---------------------- | -------------------------------- | ---------------------- | ------------------------ |
| **W S**                | Throttle                         | **WASD**, **Shift**    | Move, run                |
| **A D**                | Roll. Tap twice to dodge         | **Space**, **C**       | Jump, crouch             |
| **Shift**, **C**       | Boost, drift                     | **Left mouse**         | Attack                   |
| **Left mouse**         | Fire                             | **Right mouse**        | Aim or block             |
| **T**, **Right mouse** | Lock a target, launch a missile  | **Q G**                | Powers                   |
| **R**                  | Repair                           | **R**                  | Reload                   |
| **Z**, **M**           | Autopilot, galaxy map            | **E**                  | Interact                 |
| **H**, hold **E**      | Hail. Board, dock or beam down   | Hold **H**             | Beam up                  |
| **V**, **F**           | Change view, leave the seat      | **V**, **J**, **U**    | View, missions, wardrobe |

## Performance

All geometry, textures and planets are generated on the device, so there is nothing large to download. Only the world you are on stays loaded. Distant ships use a simple model, and rooms bake their light once. On an older computer, choose **Low** or **Medium** graphics in **Settings**.

## For developers

- Rules live in `sim.ts`, with ships in `space.ts`, people in `field.ts` and missions in `jobs.ts`. They run without a renderer.
- `jobs.test.ts` plays every kind of mission to the end with the same actions a client can send. Run it after changing missions, towns or boarding.
- `scene.ts` connects the view. `skies.ts` paints planets and nebulas once into textures. `planet-*.ts` and `ground*.ts` build the worlds.
