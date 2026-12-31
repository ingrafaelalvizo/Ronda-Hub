# Flight Crew

Cloudline 067 seats one to eight people. The captain starts on the flight deck. Everyone else boards at the forward doors. The plane, assignments, cabin calls and alerts are shared across the room.

## A first flight

In the lobby, select Coral Bay, Sierra Fjord or Port Luma, then choose daylight, dusk or night. Weather and incidents default to random each flight. Pick a particular forecast or incident to practice, or pick Clear and None for a quiet run. Island hop lasts about four minutes. Regional flights have a longer cruise. Free flight stays open until you request arrival with H, subject to a 25-minute time limit.

Secure the cabin, then choose **Take off**, press **T**, or drag the paired thrust levers up to full. With the director lit, the aircraft rotates as it reaches the indicated lift speed, climbs and follows its route. Leave the director on for a guided approach. The airspeed tape reads knots, the right tape reads feet and the lower line shows vertical speed in feet per minute. REF shows the target speed in flight.

Drag the artificial horizon to bank and pitch. Start anywhere on the display. Drag up to climb, down to descend, left or right to turn. Release to centre your input. Adjust sensitivity or invert pitch through the sliders icon in the Flight mode panel. Manual flight uses a centred stick with trim. The director resumes following the route when you release the stick in assisted flight.

Click the circular radar to cycle through 8, 20, 40 and 120 km. North stays up. The gold aircraft turns with your heading, the magenta line marks the route and the white dot marks your destination when in range. Amber and red bands mark storm fronts. Open the route chart with M for an overview. Watch the ice percentage and use Anti-ice as a storm arrives. The engine gauges show current output, which takes a moment to catch up with the levers.

The overhead switches control the beacon, wing lights, cabin lights, wing heaters, seat belt sign and crew chime. Drag on the windshield to look around. Use **C** for a clean exterior view. Drag to orbit and scroll to zoom. Flight and crew inputs are disabled outside. **Click once or press C to return**. **V** switches between the flight deck and the cabin. Leaving the controls switches on the director.

| Control    | Flight deck                                                                        |
| ---------- | ---------------------------------------------------------------------------------- |
| T or W / S | Select full or idle power, or adjust thrust gradually                              |
| Arrows     | Pitch and bank                                                                     |
| Q / E      | Steer the rudder                                                                   |
| P          | Toggle the flight director                                                         |
| R          | Engage gentler, self-levelling manual steering                                     |
| [ / ]      | Trim nose down or up in manual flight. Hold either on-screen trim button to repeat |
| B          | Hold the brake on the ground or deploy speed brakes in flight                      |
| G / F / L  | Toggle gear, flaps or cabin lights                                                 |
| I / M      | Toggle wing heaters or route map                                                   |
| H          | Request arrival in free flight                                                     |

On approach, line up on runway 36 with gear down and flaps out. The guide above the dashboard shows course and descent corrections. Aim for about 130 knots. The game checks for a level touchdown near the threshold below 177 knots with a descent under 6 m/s. An unstable touchdown costs comfort and restarts the approach. The flight model and emergency tasks are fictional game mechanics.

## Crew duties

Open Crew to select a role or send an intercom message. The captain can offer control to another player. The recipient must confirm the transfer. If the captain leaves, another member takes over with assistance enabled.

Every crew member can see fuel, electrical power, radio, cargo, sensors and engine status. An amber warning appears up to 14 seconds before a system fails. The red alert identifies who can help, what to do and how long the team has until backup intervenes. Missed alerts cost comfort. The game covers absent specialists and opens up additional help if a task goes unanswered.

- **Captain** flies the route, watches the radar and acknowledges engine alerts. Click the crew chime to call the cabin.
- **Engineer** handles electrical, sensor, engine and fuel alerts. The front left panel can also be operated in person.
- **First officer** checks the tower code after power returns. Relay it for the captain to enter, or select the matching code yourself. The front right cabinet is the radio station.
- **Dispatch** matches the four cargo symbols from left to right. A mismatch restarts the sequence. Fuel running low is a reason to divert to Faro through Crew before the approach.
- **Cabin crew and passengers** answer calls and buckle each of the three cabin sections before turbulence. Seat numbers and distance arrows lead to requests. Medical calls need a kit from the wing exits.

Use WASD to walk, Shift to run, arrows or a mouse drag to look, B to buckle the current section and F by a seat to sit or stand. Press E near an active station or passenger. Stay close while helping. The rear galley has a trolley, and the rear right aisle has the cabin check. The two aisles connect at the forward doors, wing exits and galley.

Landing quality, comfort, fuel, tower response and cabin service contribute to the result. Each alert the crew resolves earns 22 points. Successful landings unlock new liveries for future flights.

Run `npx vitest run games/vuelo` to check flight handling, cabin service, incident scheduling, control transfers and crew authority.
