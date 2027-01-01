# OceanSurvival

![A shark over the reef](../../apps/web/public/ocean.jpg)

Survival in one large ocean for 1 to 12 players. Choose from 17 species and hatch at 10% growth. As you grow, your length, maximum health, damage, speed and stamina increase. The three dials show health, food and stamina. Press **Tab** to check growth, length, speed, attack strength and your diet. Wild animals of every species live there too, so it also works alone.

## First minute

1. Pick an animal and where to hatch. The swatches above the preview pair six natural tones with four markings. Each species remembers its own selection for this session. Press **Hatch**.
2. Click the water. The mouse steers, **W** swims forward and **S** turns you around. **Shift** sprints, **Space** rises and **Ctrl** dives. Toggle **V** or click **Free look** to move the camera independently of your heading.
3. Tap **Q** to track foods on your growth diet and the next migration zone. Tap again to turn tracking off. Other food fills your stomach without increasing your size.
4. When the bite cue lights up, left-click to bite or eat. Right-click for your ability, including the shark’s ram. The jaws need about a second between bites, longer for big animals. The **Bite** gauge shows when they are ready.
5. Press **R** somewhere quiet. Stamina returns slowly as you swim and faster while resting. Resting takes you from nearly dead to full health in about 12 seconds.

Press **F** to pin a target in reach when you’re at least 20% longer. A pin holds prey for up to 2.4 seconds and deals less damage than a quick bite. **E** releases your catch. When free, crabs and octopuses can use **E** to hide inside bottles, crates and shells.

**M** opens and closes the map. Swim inside any of the 17 marked circles for 0.15 percentage points of growth per second. Each area extends from the surface to the seabed. Follow your regional circuit in order for four extra points at each stop and eight at the final stop.

A larger body needs more food. The same mouthful fills less of an adult’s stomach than a hatchling’s. The bite cue warns you before you eat another member of your species or scavenge its remains. Cannibalism counts as an off-diet meal and gives you pale skin with dark spots until your next hatch. Occasionally, you may see a wild animal with those markings.

## Becoming Prime

Before reaching 100% growth, eat at least one meal, eat only foods or prey listed under **Preferred diet**, and visit all five or six stops on your regional migration circuit. You can visit the stops in any order for Prime. Following the numbers in sequence also grants the usual migration bonuses. **Tab** shows your completed stops and the next route bonus.

A perfect diet means every meal was on your list. A good diet means at least 60% were on the list. Anything below that is poor. Even one off-diet meal before adulthood rules out Prime for this life. Hatching again resets your diet and route.

Eligible adults grow automatically to 150% over two minutes. Survive that long and your Prime animal is 50% longer, has 50% more health and attack power, swims 10% faster and gains 25% more stamina than a regular adult. Prime eyes resolve distant silhouettes even in the dark water of the trenches. Wild Prime animals are exceptionally rare.

## Zones

| Zone | Risk | What is there |
| --- | --- | --- |
| Antarctica | High | Ice, krill, squid, seals and orcas |
| Tropical reef | Low | Beaches, coral, seagrass, monk seals and the occasional shark |
| Open sea | Medium | Krill for whales, sharks, few places to hide, resting rocks for gulls |
| Fishing zone | Very high | The most food, plus boats with nets and harpoons |
| Sanctuary | Safe | Nobody can attack. Animals past 50% growth are pushed out |

Nets fade in and out of view. Once caught you have 17 seconds to tear free by mashing **Space**, **A** and **D**. A harpoon shows a red aim line for 1.7 seconds first. Whales and orcas are too strong for nets and can ram boats.

## Animals

| Animal | Hatches in | Growth diet | Ability |
| --- | --- | --- | --- |
| Clownfish | Tropics, open sea, Antarctica | Algae, shrimp, krill, coral microbes, meat | Dart. Hunters lose you inside a school |
| Blue tang | Tropics | Algae, seagrass, coral microbes | Reef dash |
| Yellowfin tuna | Open sea, tropics | Small fish, squid, shrimp, krill | Surge |
| Lionfish | Tropics | Shrimp, small fish, meat | Spine flare |
| Turtle | Tropical beach | Seagrass | Shell blocks 85% of damage |
| Crab | Tropics | Algae, seagrass, coral microbes, shrimp, urchins, meat, small fish, squid | Pinch and ride bigger animals |
| Octopus | Tropics | Shrimp, urchins, small fish, meat | Camouflage without a time limit. Sprinting leaves ink and reveals you |
| Ray | Tropics, open sea | Shrimp, urchins, small fish | Sting poisons and partly blinds |
| Penguin | Antarctica | Small fish, krill, squid | Torpedo. Overheats in the tropics |
| Monk seal | Tropical beach | Small fish, squid, shrimp | Slipstream. Dashes toward shore |
| Leopard seal | Antarctica | Small fish, krill, squid, meat | Lunge with a bleeding bite |
| Dolphin | Open sea | Small fish, squid | Barrel roll that nothing can hit |
| Shark | Open sea | Small fish, squid, meat, monk seals and other listed prey | Ram. Sees the blood trail of wounded animals |
| Orca | Antarctica | Small fish, squid, meat | Grabs prey and rams boats |
| Whale | Open sea | Krill | Tail slam |
| Whale shark | Open sea | Krill | Tail slam |
| Seagull | Tropics | Small fish, meat, shrimp, urchins | Snatches small animals. Freezes over Antarctica |

Adult whales reach 32 m, whale sharks 18 m, orcas 11.9 m and sharks 7 m. Whales and whale sharks filter-feed by holding **left mouse** while swimming through krill. After the last bite, the school needs a minute to begin recovering. Krill then return one at a time.

Look for solitary octopuses, small fish and crabs among the tropical coral. Dive down at open-sea migration stops to find hunting sharks above rays, crabs and octopuses on the seafloor. Watch for both sardine schools and individual fish. A much larger hunter swallows its prey whole. Animals of similar size have to fight, and a wounded animal turns on its attacker unless the attacker is far bigger. Penguins flee from leopard seals and other hunters. Sharks, like dolphins and orcas, can leap: sprint up at a steep angle and break the surface. Fish stay peaceful even on Fierce. Leopard seals hunt their own kind too. Orcas travel in pods of up to three, including calves. Some orcas, dolphins and whales swim with their young and turn back when a calf falls behind. Monk seals alternate between resting on tropical beaches and diving for fish. Antarctic penguins take turns leaving the colony to feed in the water. Grown hunters need deep water, so the shallows protect newborns.

## Settings

Session of 10, 20 or 40 minutes, or endless. Wild animals can be calm, normal or fierce. Players hunting players can be turned off. When enabled, friendly fire applies to friends too. A cyan star marks a friend’s name, and their map marker is cyan. The bite and pin prompts also warn when the target is a friend. Score combines best growth, kills, meals, time alive and escapes.

## Under the hood

`world.ts` describes the 1.8 km map as a pure function, so server and browser agree without sending terrain. `move.ts` is one movement step shared by the server and the local prediction. `sim.ts` holds the rules, `wild.ts` the animals' behaviour, `people.ts` the tour boats and their divers, `dive.ts` the drivable boat and `fleet.ts` the fishing boats. In the browser, `anatomy.ts` sculpts a body with a hinged jaw, teeth, tongue and throat from a list of cross-sections. `swimmers.ts` and `beasts.ts` use it to build the animated models, `rig.ts` bends them with a wave that travels from head to tail, `boats.ts` draws the boats, `sound.ts` plays the recordings, `sea.ts` the terrain, water and light, and `flora.ts` everything else in the water.

## Human investigator

Choose **Human** and **Board research boat** to start in first person on a tropical survey boat. Follow the arrows with **W** to step off the bow. Swim with **WASD**, look with the mouse, dive with **Ctrl** or **C** and hold **Space** to surface. The mask cuts visibility to about 9–14 metres. The only soundtrack underwater is the sea, with breath and wildlife sounds. Humans stay the same size and cannot eat other humans.

- The tank holds 150 seconds of air and refills at the surface. Humans never get hungry. Follow the compass arrow or check **M** for the boat. Press **E** beside the hull near the surface to climb aboard.
- Press **E** at the wheel to drive. **W** and **S** work the throttle, **A** and **D** steer and **Shift** gives full speed. Press **E** again to let go. The boat stays where you leave it.
- Click once to capture the mouse. Aim with the viewfinder and left-click to photograph. Each new species earns 100 points. **Tab** opens the field journal. Click a photo to download its JPEG. Only the 12 most recent frames stay in the browser and they disappear when you leave the game.
- **F** or right-click switches between the camera and harpoon. Left-click fires up to 12 metres. Reloading takes 2.6 seconds. The harpoon respects the room’s player combat setting.
- Seven tour boats sail every zone. They look for player animals, drop divers who swim over, follow and take flash photographs, then pick them up and move on. Swimmers also float off the tropical beaches. Along the Antarctic shoreline, researchers from a large orange vessel photograph penguins. These visitors cannot attack or trap wildlife, but hunters can attack them.

## Sound

Swimming, splashes, bites, waves, breathing, the boat engine and the calls of whales, orcas, dolphins, seals, penguins and gulls are real recordings. Animals call from where they are, and water dulls them with distance. All are CC0 or public domain. [Sources and authors](../../apps/web/public/ocean/CREDITS.md).
