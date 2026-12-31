# Flight Crew

Cloudline 067 seats one to eight people. The captain starts on the flight deck. Everyone else boards at the forward doors. The plane, assignments, cabin calls and alerts are shared across the room.

## A first flight

In the lobby, select Coral Bay, Sierra Fjord or Port Luma, then choose daylight, dusk or night. Weather and incidents default to random. Pick **Clear** and **None** for a quiet first run. Island hop lasts about four minutes. Regional flights have a longer cruise. Use **H** to request arrival during free flight.

For a one-minute landing drill, choose **Landing school**. You start 4 km from runway 36 with the gear and flaps down. Press **J** to fly the approach or **T** to watch the director demonstrate one. The drill keeps weather active and skips cabin calls and system failures. It awards a landing grade and practice medals. Career landings, fleet credits and liveries stay unchanged.

## Hand-flying a trip

1. **Secure the cabin** and select **Hand-fly** or press **J**. The crew manages speed and steers back toward the centreline when you release the bank controls. You set the flight path and handle gear and flaps.
2. Wait for **Rotate now**. Hold **↑** or drag up on the artificial horizon. Release at the gold target angle, usually around 9°. The aircraft holds the selected path. Press **G** to raise gear and **F** to retract flaps when prompted.
3. Tap **↑/↓** or drag the horizon to follow the changing angle. Level near 0° at cruise. The nose attitude can be higher than the flight path, especially at low speed. The magenta bars show path and centreline corrections. The left tape reads knots, the right reads feet and the lower line shows vertical speed in feet per minute.
4. Descend toward the indicated slope, typically around −3°. Lower gear and extend flaps when prompted. Aim for two white and two red approach lights. More red means low, more white means high. REF gives your target speed, falling to about 130 knots on short final.
5. During **Flare**, tap **↑** toward the changing path cue, easing the descent toward −1°. Touch down with wings level and the nose aligned. Press **T** to engage reverse thrust and hold **B** to shorten the rollout. Reverse disengages at low speed. Automatic braking will also stop the jet.

**Y** retries the final approach inside 7.4 km. An unsafe touchdown shows what went wrong and resets the approach. On a regular trip it also costs comfort. The game checks alignment, gear, bank, pitch, touchdown zone, speed below 177 knots and descent under 6 m/s. These are fictional game mechanics.

## Flight modes and weather

For an assisted takeoff, use **T** with the director on. The director rotates, climbs, changes gear and flaps, and can fly the whole approach. Steering overrides it until you release the controls. **J** lets you take over the path or return to the director during flight. **P** switches between the director and full manual control. Manual flight gives you control of thrust, a centred stick and trim. Adjust sensitivity or invert pitch through the sliders icon in the Flight mode panel.

Click the circular radar to cycle through 8, 20, 40 and 120 km. North stays up. The gold aircraft turns with your heading, the magenta line marks the route and the white dot marks your destination when in range. Open the route chart with **M** for an overview.

- **Thunderstorms** appear as amber and red bands on radar. Switch on wing heat with **I** and windshield wipers with **K**. A crew member assigned as engineer can also select **Heat wings**.
- **Crosswinds and storms** can bring wind shear on final approach. Watch for drift and a downdraft. Follow the path cue to regain the slope.
- **Cloudy** approaches can disappear into coastal fog. Use the slope lights and instruments until the runway comes back into view.

The overhead switches control the beacon, wing lights, cabin lights, wing heaters, seat belt sign and crew chime. Drag on the windshield to look around. Use **C** for a clean exterior view. Drag to orbit and scroll to zoom. Flight and crew inputs are disabled outside. **Click once or press C to return**. **V** switches between the flight deck and the cabin. Leaving the controls switches on the director.

| Control    | Flight deck                                                                            |
| ---------- | -------------------------------------------------------------------------------------- |
| J          | Hand-fly with automatic speed and course support, or return to the director            |
| T or W / S | Select full or idle power, or adjust thrust gradually. T after landing toggles reverse |
| Arrows     | Pitch and bank                                                                         |
| Q / E      | Steer the rudder                                                                       |
| P          | Toggle the flight director                                                             |
| R          | Engage gentler, self-levelling manual steering                                         |
| [ / ]      | Trim nose down or up in manual flight. Hold either on-screen trim button to repeat     |
| B          | Hold the brake on the ground or deploy speed brakes in flight                          |
| G / F / L  | Toggle gear, flaps or cabin lights                                                     |
| I / K / M  | Toggle wing heaters, wipers or route map                                               |
| Y          | Retry the final approach                                                               |
| H          | Request arrival in free flight                                                         |

## Crew duties

Open **Crew** to select a role or send an intercom message. The captain can assign teammates to roles or offer control to another player. The recipient must confirm the transfer. If the captain leaves, another member takes over with assistance enabled.

The captain also chooses one **Relief crew** duty. Switching duties takes three seconds. **Serve calls** handles an available order every nine seconds. **Buckle rows** secures one section every three seconds during a turbulence warning. **Watch weather** switches on the belt sign for weather events, heats the wings for storms and raises the speed target during wind shear. **Stand by** restores basic solo assistance.

Every crew member can see fuel, electrical power, radio, cargo, sensors and engine status. An amber warning appears up to 14 seconds before a system fails. The red alert identifies who can help, what to do and how long the team has until backup intervenes. Missed alerts cost comfort. The game covers absent specialists and opens up additional help if a task goes unanswered.

- **Captain** flies the route, watches the radar and acknowledges engine alerts. Click the crew chime to call the cabin.
- **Engineer** handles electrical, sensor, engine and fuel alerts. The front left panel can also be operated in person.
- **First officer** checks the tower code after power returns. Relay it for the captain to enter, or select the matching code yourself. The front right cabinet is the radio station.
- **Dispatch** matches the four cargo symbols from left to right. A mismatch restarts the sequence. Fuel running low is a reason to divert to Faro through Crew before the approach.
- **Cabin crew and passengers** answer calls and buckle each of the three cabin sections before turbulence. Seat numbers and distance arrows lead to requests. Medical calls need a kit from the wing exits.

Use WASD to walk, Shift to run, arrows or a mouse drag to look, B to buckle the current section and F by a seat to sit or stand. Press E near an active station or passenger. Stay close while helping. The rear galley has a trolley, and the rear right aisle has the cabin check. The two aisles connect at the forward doors, wing exits and galley.

Landing quality, comfort, fuel, tower response and cabin service contribute to the result. Each alert the crew resolves earns 22 points. A successful trip earns 25 extra points for rotating by hand and 50 for manually adjusting the final path inside 1.2 km and landing without the director. Successful trips unlock new liveries.

Run `npx vitest run games/vuelo` to check flight handling, cabin service, incident scheduling, control transfers and crew authority.
