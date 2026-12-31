# Car Mechanic

![An engine on the hoist](../../apps/web/public/mechanic.jpg)

First-person car repair for 1 to 6 players. Take cars apart with two animated hands, put them back together and turn the key before the clock runs out. It replaces Track Workshop in the catalog.

Use **Highlight issues** or press **L** to mark problems on the car. **N** advances the selected marker. Each mechanic controls their own markers, which update as the crew fixes things.

Press **J** to open **Freestyle**. Swap to a sport motor, rev it, or add underglow, a wing and flame pipes. A clean sport build accelerates faster on delivery. Fuel in the wrong port sets off a blast and leaves a fault. Flush the spill in Freestyle before the final drive to avoid another explosion.

## How a car works

1. Read the customer's complaint and inspect the parts up close. **F** reveals hidden faults if you have the goggles. For a complete check, use the garage computer.
2. Take a tool from the red cart. **1–3** keep three on your belt.
3. Hold **left mouse** on a bolt and draw circles. Left loosens, right tightens. The dial shows the force and **E** opens the manual with the right numbers.
4. Click a part to take it. Aim at its place and click to fit it. **Right mouse** turns it, **Q** puts it down.
5. Close the hood, take your tools out and turn the key at the driver's window.

Pull plugs and hoses, pump the lift, crank the hoist and tilt a jug to pour.

## Garage computer

Press **G** to locate the laptop on the blue workbench. Click the screen to take the cable, then click the turquoise port on the front grille. Everyone sees a live list of the faults that would appear on the test drive, including missed bolts and fluid problems. **V** cycles through longer lists. Hold the connector and pull to unplug it, then press **Q** to return it.

## Paint and play

Press **G** repeatedly to locate the brush, cat, coffee mug, ball, inspection light, air duster and traffic cone. Every role can use them.

- Take the brush beside the laptop. Hold **left mouse** and move across a painted body panel to draw. **Right mouse** cycles through seven colours and an eraser, the wheel changes brush size and **Backspace** washes the entire car. The whole crew can see your work. Paint has no effect on the bill or stars. The clock pauses while you hold the brush solo and continues in co-op.
- Pick up Pistons from the sofa and click to pet the cat. Click while holding the mug to take a sip. **Q** sets either down.
- Click to toggle the inspection light. Aim the air duster at a spill or a loose object and click to send a burst of air.
- Grab a ball or cone, then hold and release **left mouse** to throw. **Right mouse** rotates objects and scrolling moves them closer or farther away.

## Jobs

Tyre, front brakes, battery, drive belt, radiator, spark plugs, oil change, muffler and the **engine swap**. For the swap you unplug the old engine, unbolt it, hoist it out, build the new one on the stand and lower it in.

## Co-op jobs

With two or more players nobody can do everything. Roles rotate with every car.

| Role | Only they can | The catch |
| --- | --- | --- |
| Magnet hands | Turn bolts | Loose metal sticks to them. **Space** shakes it off |
| Big hands | Carry heavy parts | Nothing stays still in their hands |
| X-ray goggles | See hidden faults through parts, handle engine wires and hoses | They see the world in a mirror |
| Roller skates | Fetch small parts fast | They never quite stop |
| Air hose | Use the impact gun, pour fluids | Tied to the compressor by a short hose |
| Shop boss | Read the manual, run the lift and hoist | May not touch a single part |

Whoever reads the manual never turns the bolts, so the crew has to talk. Turn this off in the room settings with **Everyone does everything**.

## The test drive

A perfect repair drives away smoothly. Mistakes decide the ending: explosion, engine on the floor, seized engine, lost wheel, stall, boil-over, failed brakes, backfire, electrical fire, a forgotten tool through the hood, dragging muffler, dead battery, driving off the raised lift or oil smoke.

## Under the hood

`rules.ts` holds the car as a set of parts, bolts and leads. `plan.ts` works out what is left to do and gives the hints. `inspect.ts` grades the repair and picks the ending. `cinema.ts` films it. A scripted mechanic finishes every job with five stars at every difficulty, using at most 72% of the time on the hardest one. Real players will need longer.
