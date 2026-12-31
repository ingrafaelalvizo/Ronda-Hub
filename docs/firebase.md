# Cloud profiles for Ronda

Cloud access is **off by default**. Running the site, building it and running the tests require no Firebase credentials. There is no automatic migration of existing accounts or saves.

## What players can save

When enabled, open **My profile → Continue with Google** from a guest profile in the hub. The first login to a new profile uses the guest's current nickname and avatar. **Save profile** queues a nickname and avatar update. A Google profile has its own player ID. Guest friends and projects stay with the guest account. Save a guest account locally first if you need to return to it.

OceanSurvival keeps **one creature per Google account**. Leave the room while alive to keep it. Longer games also checkpoint every five minutes and at the end of the match. In a new game, choose **Resume** on the selection screen to use your animal, growth, color, markings, migration and Prime progress. Hatching a new animal will replace the slot at the next living checkpoint. A death or a diver session leaves the last checkpoint intact. Each player can resume only before their first spawn in a match.

The server starts a resumed creature in its home region with fresh health and stamina. It does not store coordinates, combat, scores, the world, other players, images, audio or files in Firebase. Skins are built-in color and pattern IDs. Normal gameplay, guests and local password accounts continue to use the existing Ronda server and embedded database.

## Enable later

1. In the [ronda-hub Firebase console](https://console.firebase.google.com/project/ronda-hub/overview), enable [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin) and authorize the host name of the site. For local testing, add the exact host you use, such as `127.0.0.1`.
2. Create the default Cloud Firestore database in production mode if needed. Keep direct client reads and writes to `rondaProfiles` denied. See [Firebase access rules](https://firebase.google.com/docs/firestore/security/get-started). The [example rules](../infra/firestore.rules) are for a dedicated database. In a shared database, preserve existing rules and check that no broader allow rule grants access to this collection. Only the server uses Firestore, through Admin SDK credentials and IAM.
3. Configure [Application Default Credentials](https://firebase.google.com/docs/admin/setup) on the Node host with permission to read and write Firestore documents. Prefer a managed service identity. If using a credentials file, keep it outside the project and set `GOOGLE_APPLICATION_CREDENTIALS` to its private path. Never place Admin credentials in browser code or Git.
4. Set `RONDA_FIREBASE_API_KEY` on the server to the web key for the registered Ronda app. A local checkout can instead use this one line in an ignored root file named `.env.firebase.local`. The key is supplied to the browser for Google sign-in. It cannot authorize a save by itself.
5. For a private playtest, set `RONDA_TEST_EMAILS` to a comma-separated list of approved Google email addresses. An empty list accepts all verified Google accounts. The server checks this list after Firebase Auth sign-in. It restricts Ronda profile access, not Firebase Auth account creation.
6. Only when ready for live Auth and profile data, set the **server process** environment variable `RONDA_FIREBASE_ENABLED=1` and restart Ronda. Use HTTPS and set `APP_ORIGIN` to the exact public origin without a trailing slash for remote play. Keep one server instance and a persistent local data directory.

### Vercel

The import file for guest play leaves Firebase disabled. The Vercel function checks the HTTPS request host automatically. For future cloud access, set `RONDA_FIREBASE_ADMIN_JSON` as a **sensitive, server-only** variable containing the service account JSON for `ronda-hub`, or configure Application Default Credentials. A file path on your computer is inaccessible to Vercel. Keep Admin credentials out of Git, browser variables and the guest import file. Enable the flag only for the intended environment after configuring Auth and Firestore. Cloud sessions, pending writes and read caches are per instance. Functions can shut down before a delayed save completes. For reliable cloud saves, use the persistent server described above.

Google sign-in can create a Firebase Auth account. The browser exchanges a fresh ID token for an HttpOnly Ronda session and clears in-memory Firebase authentication. Cloud sessions expire after 12 hours or a server restart. To disable cloud access again, unset the flag and restart. Shutdown flushes pending saves. Existing Firebase data is retained.

## Storage and usage

The server [verifies each sign-in](https://firebase.google.com/docs/auth/admin/verify-id-tokens) and reads one document per player on their first sign-in to the running server. Reconnecting, switching games and reading the creature picker use memory. Signing in alone does not create a Firestore document. There are no Firebase listeners, analytics, storage uploads or per-frame writes.

Each player uses a single versioned document under `rondaProfiles` keyed by a hash of the authenticated UID. Saving replaces this document. The server skips identical snapshots and combines edits over a five-minute interval. A graceful shutdown can flush a final pending change early. A crash can lose pending changes. Failed writes retry up to twice before waiting for another edit or shutdown.

For four people playing two hours each on one server, a changed checkpoint every five minutes would mean about **96 writes** plus any first or final changes and **four reads** on first sign-in. Compare this with the [published Firestore free quota](https://firebase.google.com/docs/firestore/quotas) of 20,000 writes and 50,000 reads per day on one free database. Other use in the same project also counts. Check usage in the console before increasing the test group.

Run `pnpm exec vitest run apps/server/cloud.test.ts games/ocean/ocean.test.ts` for isolated checks using a fake profile backend. No production data is needed.
