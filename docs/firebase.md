# Player accounts

Players can use Ronda as a guest, or create an account with an email and password or with Google. An account keeps the nickname, favorites, results and game progress on every computer.

Accounts are **off by default**. Guests and local player-ID accounts work without Firebase, and so do builds and tests.

## Turn accounts on

Do these steps once, in this order.

1. **Publish the access rules.** Open the [Firestore rules](https://console.firebase.google.com/project/ronda-hub/firestore/rules) of `ronda-hub`, replace the text with [infra/firestore.rules](../infra/firestore.rules) and choose **Publish**. If other apps share this database, add only the `rondaPlayers` block to your existing rules. Until the rules are published, sign-in works, but progress stays on the server and players see a short notice.
2. **Add your site address.** Under [Authentication → Settings → Authorized domains](https://console.firebase.google.com/project/ronda-hub/authentication/settings), add the domain of your public site. `localhost` is already there. Add `127.0.0.1` as well if you want the Google button to work at that address. Email and password work at any address.
3. **Turn them on for this computer.** Put these lines in `.env.local` in the project folder, and restart Ronda. Git ignores this file.

   ```
   RONDA_FIREBASE_ENABLED=1
   RONDA_FIREBASE_API_KEY=your-web-api-key
   ```

4. **Turn them on for Vercel.** Add the same two variables to the project, plus `RONDA_GUEST_SECRET` if it is not there yet, and deploy again. A private service account key is not needed.

The web API key identifies the project and is sent to browsers. It does not give access to anybody's data.

To turn accounts off, set `RONDA_FIREBASE_ENABLED=0` and restart. Stored progress is kept.

### Options

- `RONDA_TEST_EMAILS`: a list of emails separated by commas. Only these people can use an account, and they must confirm their email first. Leave it empty to let everybody in.
- `APP_ORIGIN`: the exact public address when you run your own server behind HTTPS. Accounts refuse plain HTTP from other computers.
- `RONDA_FIREBASE_ADMIN_JSON` or `GOOGLE_APPLICATION_CREDENTIALS`: optional Admin credentials. With them the server saves on its own instead of using each player's sign-in, refuses disabled accounts at once, and can import version 1 profiles from `rondaProfiles`. Keep them on the server and out of Git.

Real environment variables win over `.env.local` and `.env.firebase.local`. Tests never read those files.

## What is stored

Each player has one document, `rondaPlayers/{their Firebase user id}`:

| Field                       | Content                                                                                                                                                              |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`, `avatar`            | Nickname and picture                                                                                                                                                 |
| `favorites`, `recent`       | Game names                                                                                                                                                           |
| `stats`                     | Rounds, best and last result, and badges per game                                                                                                                    |
| `saves`                     | OceanSurvival animal, Beyonders character, records in Code Blue Hospital, Car Mechanic, Flight Crew, Skybreak and Paradox Lab, GalaxyKeepers medals, and goal titles |
| `version`, `rev`, `updated` | Used to avoid overwriting newer data                                                                                                                                 |

Studio projects, audio, level designs, shared worlds, rooms, chat, positions and friends are not uploaded. Friends and projects stay on the server where they were made. Firebase Auth keeps the email and password. Ronda's server never receives the password and does not store the email.

## How saving works

- A change is sent about three seconds later. While somebody keeps playing, there is at most one write every 25 seconds. Equal data is not sent.
- Leaving a room, disconnecting, signing out and a normal shutdown send the rest immediately.
- When two devices changed the same game, the save with more progress stays, and the player is told.
- Without a connection, progress stays in the server's database (or in the browser for solo games) and is sent later.
- Signing up as a guest keeps the same player. If the account and the guest both have progress, Ronda asks what to do.
- The profile shows **Saved**, **Saving**, **Not in the cloud yet** or **Only on this device**.

One hour of steady play is at most about 145 writes per player, and usually far fewer. Compare this with the [free Firestore quota](https://firebase.google.com/docs/firestore/quotas).

## Limits to know about

- Solo and browser-hosted games run on a player's computer, so that player could change their own progress. The server checks its size and shape. A browser host could also report extra progress for a guest, but it cannot replace a save with a clearly smaller one.
- Vercel can stop a function before a delayed write. Leaving a room saves at once, so at most the last seconds of play are at risk. A server that keeps running does not have this limit.

## Check it

`pnpm exec vitest run apps` and `pnpm exec playwright test account` use a fake Firebase on this computer. They never contact the real project.
