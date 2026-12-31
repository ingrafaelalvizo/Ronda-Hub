# Code Blue Hospital

![Two surgeons repairing a heart](../../apps/web/public/hospital.jpg)

Run a hospital with 1 to 6 players. Press **V** to switch between third person and a first-person view through your doctor's eyes. Treatments move in close and the mouse becomes your gloved hand.

## Around the hospital

Try the toy cart on your right when you arrive. A turquoise ring marks the object in reach. Press **G** to grab it and **G** again to use it. Hold **R** to turn it, scroll to bring it closer or farther away, press **Q** to drop it, or click the left mouse button to toss it. Click into the scene first to capture the mouse. Your friends can pick up anything you put down.

Squeak Dr. Quack, hug Nurse Teddy, squeeze a stress heart or dribble a foam ball near a patient to cheer them up once per visit. A stress heart also steadies your hand for 30 seconds. Look for the desk bell and coffee mug at reception. Coffee helps you run faster for 45 seconds but makes your hands shake.

## A patient, start to finish

1. Meet someone in the waiting room with **E** and lead them to an exam bed. Heavy cases travel on a stretcher, and a second player can push too.
2. Press **E** at the bed. The first patient arrives with a diagnosis. About one in ten later arrivals needs an exam. Choose a tool with **1–5** or click its name. Follow the white rings with the highlighted tool to reveal the condition. You can use all five tools on anyone, and findings stay on the chart.
3. The green recommendation shows the next step. Choose it to start care, collect medicine at the pharmacy or move the patient to a specialist room. You can also prepare a prescription at the bed. Using a portable kit for a specialist procedure lowers the quality of that step by 15%. The chart lists the full sequence, including an X-ray before a cast when required.
4. After big treatments they rest in a ward bed. Check on them if they feel worse.
5. Send them home when they are well.

## Treatments, easy to hard

Use **B** at a bed to reopen the chart after choosing care or while someone rests. The procedure list lets you try the full sequence for any treatment, including CPR or surgery. Finishing the wrong procedure hurts the patient and the hospital’s reputation. It can be fatal and never counts as a cure. Press **X** to step away. Progress on an indicated operation stays with the patient.

Click in the ward to look around with the centered ring. **Esc** releases the mouse. A white crosshair shows where you're aiming during procedures. Use the contact marker to place the working tip. Follow the guides to stretch a joint, stitch a cut or repair a cloudy lens. Hold **right mouse** to steady your breath. During surgery **F** gives sleep gas and **Q** soaks up fluid. A second player can join an operation to pass tools with **R**, hold the opening wide and work the suction.

## Trouble

Ambulances, a crash with three patients, power cuts, a sneeze outbreak, a VIP, broken machines, someone collapsing in the waiting room and a sleepwalker heading for the street.

## The shift

Cure enough patients before time runs out. Reaching the goal is worth up to four stars. The fifth needs about a third more patients and careful work. Money buys eight upgrades at the front desk, such as faster shoes, more beds or a second theatre. AI nurses can help small crews. Shifts last 6, 10 or 18 minutes.

## Under the hood

`sim.ts` runs patients, staff, events and scoring. `proc.ts` defines treatment steps such as tracing, holding, stitching or timing a click. `field.ts` draws the work area and `people.ts` the characters. `objects.ts` handles shared prop movement and collisions, while `playthings.ts` draws the props and the doctor's grip. Automated tests use simulated doctors to check balance.
