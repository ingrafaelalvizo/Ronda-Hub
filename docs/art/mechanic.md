# Car Mechanic

![An engine on the hoist](../../apps/web/public/mechanic.jpg)

First-person car repair for 1 to 6 players. Take cars apart with two animated hands, put them back together and turn the key before the clock runs out. It replaces Track Workshop in the catalog.

## How a car works

1. Read the customer's complaint, then look closely at the parts. **F** shows hidden faults.
2. Take a tool from the red cart. **1–3** keep three on your belt.
3. Hold **left mouse** on a bolt and draw circles. Left loosens, right tightens. The dial shows the force and **E** opens the manual with the right numbers.
4. Click a part to take it. Aim at its place and click to fit it. **Right mouse** turns it, **Q** puts it down.
5. Close the hood, take your tools out and turn the key at the driver's window.

The same gesture idea covers everything: pull plugs and hoses, pump the lift, crank the hoist and tilt a jug to pour.

## Jobs

Tyre, front brakes, battery, drive belt, radiator, spark plugs, oil change, muffler and the **engine swap**. For the swap you unplug the old engine, unbolt it, hoist it out, build the new one on the stand and lower it in.

## Co-op jobs

With two or more players nobody can do everything. Roles rotate with every car.

| Role | Only they can | The catch |
| --- | --- | --- |
| Magnet hands | Turn bolts | Loose metal sticks to them. **Space** shakes it off |
| Big hands | Carry heavy parts | Nothing stays still in their hands |
| X-ray goggles | See hidden faults, handle wires and hoses | They see the world in a mirror |
| Roller skates | Fetch small parts fast | They never quite stop |
| Air hose | Use the impact gun, pour fluids | Tied to the compressor by a short hose |
| Shop boss | Read the manual, run the lift and hoist | May not touch a single part |

Whoever reads the manual never turns the bolts, so the crew has to talk. Turn this off in the room settings with **Everyone does everything**.

## The test drive

A perfect repair drives away smoothly. Mistakes decide the ending: explosion, engine on the floor, seized engine, lost wheel, stall, boil-over, failed brakes, backfire, electrical fire, a forgotten tool through the hood, dragging muffler, dead battery, driving off the raised lift or oil smoke.

## Under the hood

`rules.ts` holds the car as a set of parts, bolts and leads. `plan.ts` works out what is left to do and gives the hints. `inspect.ts` grades the repair and picks the ending. `cinema.ts` films it. A scripted mechanic finishes every job with five stars at every difficulty, using at most 72% of the time on the hardest one. Real players will need longer.
