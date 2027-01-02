# Beyonders

![A Republic Talon defends Concord Ring above Solace](../../apps/web/public/covers/beyonders.webp)

A space opera for 1 to 8 players. Pick a side in a galactic war, fly your own ship, jump between six worlds, board other ships and beam down to large planets. Friends can share one ship or work against each other.

## Your first minutes

1. Pick a side, then a role. Shape your character in the wardrobe: body, head, face, outfit, colors and saber. Everything is free, and **U** reopens it later.
2. You wake up in your side's station, together with everyone else on that side. Signs and floor lines lead to the hangar, the mission desk, the shops and the medbay.
3. Your ship stands on a pad in the hangar. Hold **E** next to it to board, walk to the pilot seat and hold **E** again to take off.
4. In flight the mouse steers, **W** and **S** set the throttle, and the target in the top bar shows the next step of your mission. Press **M** to jump to another world.
5. Planets are too big to fly into. Reach the orbit marker and hold **E** to beam down. Hold **H** on a planet to beam back up once nobody has hurt you for five seconds.

## Fighting

**Guns heat up.** There is no ammunition. Every shot adds heat to the ring around the crosshair, and a gun that gets too hot locks up until it has cooled. Press **R** to cool it yourself. A bright window passes while it cools: press **R** again inside the window and the gun is ready at once. Miss it and you wait.

**Going down.** At zero health you go down instead of dying. You can crawl, and a friend can help you up by holding **E**. Without help you die after 30 seconds. Enemies can finish you off while you are down, and you can do the same to them, so a downed soldier is worth a shot before a comrade reaches them.

**Dying.** Choose between respawning at your station or respawning as someone else, with a new side, role and look. Each side keeps its own progress.

## Crews

The first player to arrive in a shared game opens a crew, and friends who come later join it unless they choose to fly alone. Press **P** to rename it, manage it or start another. Up to six people share one, from any side: inside a crew nobody is an enemy, and a finished mission pays everyone.

**Getting aboard.** Hold **E** near the steps of a ship. You may press it early and keep walking. At the ship of a crew you are not in yet, the same press joins the crew and then takes you aboard. When the ship is somewhere else, hold **H** to beam to it. From a planet, **H** takes you back to the ship that brought you. Single seat ships have no room for friends. A leader can keep the crew open or approve each request.

## Sides and roles

| Side               | Roles                  | Work                                                                                                   |
| ------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------ |
| **Republic**       | Trooper, Force wielder | Inspect freighters, free towns and hostages, treat the sick, repair generators, clear pirates          |
| **Separatists**    | Cyborg, Force wielder  | Invade towns and leave guard bots, cut the power, take captives, raid convoys, break blockades         |
| **Bounty Hunters** | Bounty hunter          | Hunt targets, crack vaults, smuggle goods between worlds, deliver people alive, capture ships, salvage |

- **Republic Force wielders** carry a blue, green or purple saber and use Force push and Stasis.
- **Separatist Force wielders** carry a red or purple saber and use Lightning and Choke, which lifts the target off the ground.
- Both jump very high and block shots with the right mouse button.
- **Troopers, cyborgs and hunters** choose a gun and two of four powers. Hunters also have a jetpack: hold **Space**.

A town belongs to whoever holds its beacon. The markers under your credits count the towns of each side. **Galactic war** ends when one side controls enough of them.

## Ships

Every side has two free ships and one to save for. Buy and change ships at the shipyard of a station, along with paint, decals, weapons, engines, shields and fuel tanks.

| Side           | Single seat | Crewed | Flagship                                               |
| -------------- | ----------- | ------ | ------------------------------------------------------ |
| Republic       | Talon       | Warden | Aurora, a corvette with a real bridge                  |
| Separatists    | Stiletto    | Scarab | Harrow, a war frigate                                  |
| Bounty Hunters | Jackal      | Nomad  | Corsair's Luck, a battered saucer with a ring corridor |

Crewed ships have rooms to walk through. One player flies while the others take turrets. Crew members hold **H** on foot to beam aboard, or use the crew panel (**P**).

Damage shows. Ships smoke, burn and lose parts before they explode. Ion weapons make it easier to leave a ship drifting instead.

**Boarding.** Target a freighter and press **H** to hail it. Innocent crews stop, and some guilty ones run. Shoot runaways until they drift, then get close and hold **E**. Talk to the captain, compare the papers, and arrest them or let them go.

## Places

| World      | Land                          | Station nearby    |
| ---------- | ----------------------------- | ----------------- |
| **Solace** | Meadows, rivers and farms     | Concord Ring      |
| **Kharat** | Desert and canyons            | The Rusty Lantern |
| **Veyra**  | Forest with very tall trees   |                   |
| **Nerith** | Ocean with towns on platforms |                   |
| **Morrow** | Volcanic rock and lava        | Iron Synod        |
| **Hyoth**  | Ice                           |                   |

Every world has towns, wildlife, vehicles and a few secrets. Space hides signals too: fly close and hold **E** to scan them.

## Keys

| In a ship         |                                | On foot               |                                   |
| ----------------- | ------------------------------ | --------------------- | --------------------------------- |
| **W S**           | Throttle                       | **WASD**, **Shift**   | Move, run                         |
| **A D**           | Roll. Tap twice to dodge       | **Space**, **C**      | Jump, crouch                      |
| **Shift**, **C**  | Boost, drift                   | **Left mouse**        | Attack                            |
| **Left mouse**    | Fire                           | **Right mouse**       | Aim or block                      |
| **T**             | Lock a target                  | **Q G**               | Powers                            |
| **Right mouse**   | Launch a missile               | **R**                 | Cool the gun                      |
| **R**             | Repair                         | **E**                 | Use, board, help a friend up      |
| **Z**             | Autopilot                      | **1** or **X**, **B** | Take out or hide, put weapon down |
| **H**, hold **E** | Hail. Board, dock or beam down | **N**, **Z**          | Helmet on or off, sit             |
| **V**, **F**      | Change view, leave the seat    | **V**, hold **H**     | Change view, beam up              |

**M** opens the map of wherever you are, **J** your missions, **I** your gear and stats, **P** the crew, **U** the wardrobe and **F1** the help. The gear button holds the game's own settings: volume, mouse, field of view, crosshair, screen effects and keys.

## Performance

All geometry, textures and planets are generated on the device, so there is nothing large to download. Only the world you are on stays loaded. Distant ships use a simple model, and rooms bake their light once. On an older computer, choose **Low** or **Medium** graphics in **Settings**.

## For developers

- Rules live in `sim.ts`, with ships in `space.ts`, people in `field.ts` and missions in `jobs.ts`. They run without a renderer.
- `jobs.test.ts` plays every kind of mission to the end with the same actions a client can send. Run it after changing missions, towns or boarding.
- `fallen.test.ts` covers going down, finishing off, weapon heat, crews and ships on their pads.
- `prefs.ts` holds the settings. They stay in the browser. `moods.ts` gives every zone its light, colour and sound.
- `scene.ts` connects the view. `skies.ts` paints planets and nebulas once into textures. `planet-*.ts` and `ground*.ts` build the worlds.
