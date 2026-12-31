# Code Blue Hospital

![Two surgeons repairing a heart](../../apps/web/public/hospital.jpg)

Run a hospital together, 1 to 6 players. Walk the building in third person. Treatments switch to first person and the mouse becomes your hand.

## A patient, start to finish

1. Meet someone in the waiting room with **E** and lead them to an exam bed. Heavy cases travel on a stretcher, and a second player can push too.
2. Read the condition the patient reports. Check high fevers with the thermometer, heart problems with the stethoscope, absent reflexes with the hammer and eyes with the penlight before lens surgery. Other cases go straight to the treatment choice.
3. Choose a prescription, injection, IV fluids, minor procedure, surgery, observation or physical therapy. A wrong order hurts your reputation and can kill the patient. Get medicines from the pharmacy. A fracture with an absent reflex needs an X-ray before casting.
4. After big treatments they rest in a ward bed. Check on them if they feel worse.
5. Send them home when they are well.

## Treatments, easy to hard

Click in the ward to look around with the centered ring. **Esc** releases the mouse. Orders use the regular pointer. A white crosshair with a dark outline shows where you’re aiming during procedures. Use the contact marker to place the working tip. Follow the guides to stretch a joint, stitch a cut or repair a cloudy lens. Other procedures include splinter removal, casts, toy removal, appendix surgery, resuscitation and heart repair. Hold **right mouse** to steady your breath. During surgery **F** gives sleep gas and **Q** soaks up fluid. A second player can join any operation to pass tools with **R**, hold the opening wide and work the suction.

## Trouble

Ambulances, a crash with three patients, power cuts, a sneeze outbreak, a VIP, broken machines, someone collapsing in the waiting room and a sleepwalker heading for the street.

## The shift

Cure enough patients before time runs out. Reaching the goal is worth up to four stars. The fifth needs about a third more patients and careful work. Money buys eight upgrades at the front desk, such as faster shoes, more beds or a second theatre. AI nurses can help small crews. Shifts last 6, 10 or 18 minutes.

## Under the hood

`sim.ts` runs patients, staff, events and scoring. `proc.ts` defines every treatment as small steps such as trace, hold, stitch or time a click. `field.ts` draws the work area and `people.ts` the characters. Balance comes from simulated doctors, not from full matches between people.
