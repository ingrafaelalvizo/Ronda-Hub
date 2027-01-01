Game: `games/cabina` (Dub Club). Players dub short animated films with voice or captions for 1–6. Weak today: two tiny near-static films, small stage, form-like panel.
Target: a silly recording-studio party with films people want to perform.
- Films: at least 6 original shorts of 30 to 60 seconds in distinct illustrated styles, fully animated in canvas or SVG/WebGL (acting characters with lip shapes, eyes, gestures, camera moves, lighting, props, transitions, effects), 2 to 4 roles each. Keep `Lunar Mail` and `Reef Café` as values 0 and 1, much improved, and append the new ones. Mouths follow the recorded audio level and captions.
- Studio: a lovely animated recording booth and small cinema: curtains, seats with the players' avatars, popcorn, applause sign, on-air light. Script rolls karaoke-style with cues, countdown, waveform, retake, per-take trimming, voice effects done locally with Web Audio (robot, giant, chipmunk, echo, phone, underwater), sound-effect pads and background music choices for the director.
- Modes: Story (as written), Improv (secret mood or prop cards change the lines), Caption battle (everyone writes, vote), and Blind dub (hear nothing of the others until the premiere) as a new option whose default keeps today's behaviour.
- Premiere: synchronised playback for everyone, live reactions, votes and awards, poster generator, saved premieres.
- Privacy: keep the present rules exactly: nothing is recorded or shared without an explicit press, takes are shared only on confirmation, microphone refusal still leaves the full captions path. Keep the permission flow and server ownership checks.
- Interface readable, big, theatrical. Works at 1024x640.
`cabina.test.ts` and e2e tests in `tests/e2e` mention cabina: grep and keep the promises.
