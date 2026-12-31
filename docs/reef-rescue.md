# Reef Rescue

Two to ten players race to rescue the dive team or stop their escape. Host mode assigns the host as shark. Rotation changes the shark each round. In solo practice choose either a rescue diver against one shark or the shark against three automated divers.

## Rescue team

Reach any yellow beacon, stay in the ring and hold E. The repair count scales with crew size. Multiple divers can work together. When the quota is met, board the green lifeboat in the north within 38 seconds and before the three-minute round ends.

Use WASD to move. Hold Shift for quiet swimming. Space drops a noisy decoy for a few seconds. F launches a fast raft that absorbs one bite. Q emits a 9 m stun pulse with a 16-second cooldown. Time it for an approaching shark. Dive and temporary stun immunity can counter it. A downed teammate can be revived by holding E within 3.2 m before their timer runs out. The last diver cannot self-revive.

Red medical crates restore one heart. Blue crates recharge tools. Both respawn after 29 seconds. Mint arrows boost speed. Swirling currents pull swimmers off course.

## Shark

Face a diver and hold E to bite within 4.2 m. Space launches a charge, but hitting an island can stun you. Press Q to dive for 3.2 seconds. Diving hides the shark from distant divers and defeats shock pulses. Attacks require resurfacing. F briefly produces more precise sonar echoes, including quiet swimmers.

The server only sends nearby opponents, team positions and permitted signals. Movement echoes are rounded to an 8 m grid and sonar to a 2 m grid. Decoys intentionally resemble real signals. The minimap uses the same filtered view as the scene.

Run `npx vitest run games/aleta` to check stuns, sonar privacy, rescues, beacon activation and both bot routes.
