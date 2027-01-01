Game: `games/tinta` (Ink Relay). Telephone drawing game for 2–10. Weak today: small tool set, plain page, no show at the end, waiting time.
Target: a drawing party with the warmth of an illustrated sketchbook and a hilarious finale.
- Drawing engine: pressure-aware smooth strokes (pointer events, coalesced, predicted), brushes with character (ink, pencil, marker, crayon, watercolour, spray), fill bucket, shapes, eyedropper, custom palette, layers of two, transform, symmetry, eraser, undo/redo, zoom and pan, shortcuts, reference grid. Resolution independent and compact on the wire. Must feel great with mouse, touch and pen.
- Interface: a real desk scene in depth with paper texture, taped notes, pencils that move when picked, stamps, a little ink-blob mascot who reacts to time and progress. Friends appear as doodled avatars showing drawing/finished state live without revealing content.
- Flow: prompt suggestions by category, nobody idle (waiting players colour a shared doodle wall or vote stickers), late joiners and leavers handled, private drafts.
- Finale: a theatre-like album reveal that replays every drawing stroke by stroke with sound, guess captions typed on, reactions flying in, votes for funniest, best artist, biggest derail, awards, saved album gallery and export as an image/GIF-like replay if feasible locally.
- Modes: keep the present options and values. Add quick modes such as "Speed sketch" (draw and guess live with points), "Exquisite creature" (each draws a part) and "Copycat" (memory drawing scored by similarity), as a new `mode` option whose default keeps the relay.
- Sound: pencil and brush sounds that follow speed, paper, stamps, cozy music.
`tinta.test.ts` and e2e tests in `tests/e2e` mention tinta: grep and keep the promises.
