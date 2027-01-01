Game: `games/vuelo` (Flight Crew). Co-op airliner: pilots fly, crew walk the cabin and handle incidents.
Weak today: sparse sea and islands, empty-looking cabin, stiff people, thin crew work, long quiet stretches.
Target: a warm, funny, cinematic crew simulator where every player always has something to do.
- Flight model: believable airliner (lift, stall, flaps, gear drag, trim, ground effect, crosswind, turbulence, touchdown quality, tyre smoke, braking), assist levels for beginners. Clear approach guidance (glide path, runway lights).
- Aircraft: rich exterior (flexing wings, moving surfaces, lights, contrails, reflections), a real cockpit with working instruments and clickable switches, volumetric-looking clouds, islands with towns, airport with ground vehicles and jet bridge.
- Cabin: galley, seats, overhead bins, lavatory, 30+ animated passengers with moods, needs and personalities (sleeping, eating, spilling, crying baby, nervous flyer, someone in the wrong seat, an escaped cat). Crew carry trays, push the trolley, extinguish fires, calm people, buckle everyone before turbulence. Physics-like slides when the plane banks: what the pilots do is felt in the cabin.
- Incidents as a director with rising tension and short hands-on fixes that need cooperation between cockpit and cabin (radio codes read aloud, breakers, fuel cross-feed, medical, bird strike, engine fire). Options keep their keys and values.
- End: landing score, passenger reviews with jokes, crew awards, medals, and continuing career with small aircraft liveries and unlocks saved by `ctx.save`.
- Solo must work: AI co-pilot/crew that can hold a role.
- Interaction prompts in world space, crew task board, intercom pings and emotes. Remove the text strip.
- Sound: cabin hum, engines, chimes, announcements as synth voice-like murmurs, wind, calm music that tightens in incidents.
e2e uses key T for takeoff, `.cl-tab` (contains "Captain" for the pilot), and buttons "Hand over to …" / "Take control from …".
