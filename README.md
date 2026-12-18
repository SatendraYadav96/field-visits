# Field visits

A small React Native app for a field agent who visits shops all day. She logs a visit, sees today's
visits, and trusts that nothing is lost when the signal drops.

Built for the ID8NXT Mobile Application Developer take-home ("Works without signal").

## Run it

```bash
npm install && npm start
```

Then press `a` for an Android emulator, `i` for the iOS simulator, or scan the QR code with Expo Go
on a phone. `npm run web` opens it in a browser tab instead. Nothing else is needed: the app ships
with a fake sync endpoint, so it runs with no server, no network and no account.

```bash
npm test        # 21 tests: the queue and retries, the screens, the form
npm run typecheck
```

## What it does

- **Today's visits.** Newest first, with the outcome, the note, and a sync status on every row.
- **Log a visit.** Shop name, outcome (sale / no sale / shop closed / come back later), and an
  optional note. Saving writes to the phone and returns to the list immediately.
- **Sync, and retry when it fails.** Every visit carries its own status. Failures keep the visit,
  schedule a retry with backoff, and show a Retry button. A background attempt runs every 20
  seconds and whenever the app comes back to the foreground.
- **States.** A loading state while storage opens, an empty state that says what to do next, an
  error state if storage will not open, inline form errors, and a per-row error with the reason and
  the number of tries.

## How the offline part works

The phone's storage is the source of truth. The network is a side effect.

1. Save writes the visit to AsyncStorage with `status: 'pending'`. The screen updates from storage.
2. The queue drains: each unsent visit is written as `syncing`, sent, then written as `synced` or
   `failed`.
3. A failed send keeps the record, increments `attempts`, stores the error, and sets `nextRetryAt`
   using exponential backoff (2s, 4s, 8s, 16s, 32s, then a 60s ceiling, each wobbled by up to 20%
   so a team's phones do not all retry in the same second).
4. A visit left in `syncing` means the app died mid-send. On the next launch `normalizeVisits()` turns
   it back into a retry. Nothing is dropped, ever.
5. Each visit's `id` is generated on the phone and sent with it, so a retry is the same visit to the
   endpoint rather than a second one.

After five failed attempts the app stops retrying on its own and waits for the agent to tap Retry,
so a phone in a dead zone does not retry all day. The visit stays on the phone either way.

```
app  --save-->  AsyncStorage  --drain-->  transport  --POST /visits-->  endpoint
                     ^                        |
                     +---- failed: retry -----+
```

## Seeing the failure path

The default endpoint is in-app (`src/sync/transport.ts`) and fails about a third of the time on
purpose, so the retry is visible on the first launch. To force it:

```bash
EXPO_PUBLIC_SYNC_FAILURE_RATE=1 npx expo start   # every send fails
```

To sync to a real HTTP endpoint instead, there is a dependency-free stub in `server/`:

```bash
node server/stub-server.js                        # http://localhost:4000
EXPO_PUBLIC_SYNC_URL=http://localhost:4000 npx expo start
```

On a physical phone use your machine's LAN address instead of localhost. The stub is deliberately
flaky too (`FAILURE_RATE=0.25`), stores each visit id once, and returns `duplicate: true` for a retry.

## Layout

```
App.tsx                        two screens behind a tiny state switch
src/types.ts                   Visit, VisitStatus, outcomes
src/visits.ts                  create/validate/format, status labels, normalize-on-launch
src/storage/repository.ts      VisitRepository interface + in-memory implementation
src/storage/asyncStorageRepository.ts
src/sync/syncEngine.ts         the queue: drain, backoff, attempt ceiling, manual retry
src/sync/backoff.ts
src/sync/transport.ts          in-app fake endpoint, HTTP transport, selection
src/useVisits.ts               state, storage, auto-sync on a timer and on foreground
src/screens/                   TodayScreen, NewVisitScreen
src/components/                VisitRow, StatusChip
__tests__/syncEngine.test.ts
server/stub-server.js          optional HTTP endpoint, no dependencies
```

## Decisions

- **React Native with Expo**, because the brief allows any of the four stacks and this is the one I
  work in daily. Expo means `npm install && npm start` and no Xcode or Android Studio setup to
  review it.
- **No navigation library.** Two screens behind a state switch. Adding React Navigation for this
  would be more moving parts than the feature.
- **Storage is the source of truth, not React state.** The queue reloads from disk on every drain, so
  a remount, a re-render or a fast refresh can never invent or lose a visit.
- **`syncing` is written to disk before the request goes out.** That is what makes a crash mid-send
  recoverable instead of invisible.
- **The sync engine takes its dependencies as arguments** (storage, transport, clock, random), which
  is why the tests can drive backoff and the attempt ceiling with a fake clock and no timers.
- **A fake endpoint by default.** A reviewer can run the app in one command and watch the retry
  happen, instead of needing a server.

## Tests

`npm test` covers the parts that are easy to get wrong and hard to see:

- a saved visit is sent and marked synced
- a failed send keeps the visit and schedules the retry at the right time
- the retry clock is respected, and "Sync now" overrides it
- a synced visit is never sent twice
- the attempt ceiling stops automatic retries but keeps the record
- manual Retry gives a given-up visit fresh attempts
- one failing visit does not block the rest of the queue
- two overlapping syncs do not send the same visit twice
- a visit the app closed mid-send comes back as retryable after a restart
- backoff doubles, caps, and wobbles within bounds
- the form rejects an empty shop name and an over-long note
- the screens render their loading, empty, error and failed-sync states, and the form saves what was
  typed and keeps itself open with an explanation when the phone cannot save

## Putting it on GitHub

The brief wants a public repository. From this folder:

```bash
git init
git add -A
git commit -m "Field visits: offline-first visit log"
git branch -M main
git remote add origin git@github.com:<your-username>/field-visits.git
git push -u origin main
```

Create the empty public repo on GitHub first. Nothing in this folder is a secret: there are no keys,
no `.env` values and no employer code, and `node_modules` is ignored.

## What I would do next

**The one thing: make the phone the only writer, and let the server catch up.** Right now a visit is
one row with one status. The moment two devices, or a background sync while the app is closed, are in
play, that status becomes a lie. I would move the visits into SQLite (`expo-sqlite`) with an append-only
outbox, so a sync attempt is a row that is added, not a field that is overwritten, and the screen reads
a projection of it. That gives a real audit trail of what was tried and when, and makes it safe to sync
from a background task.

Then, in order:

- A shop-front photo per visit (the first stretch). Store the file locally, sync the file separately
  from the record, and show the row as synced only when both are up. The record can arrive before its
  photo; the photo must not be able to block the record.
- A real background sync with `expo-background-task`, so visits go up without the app being open, with
  the OS deciding when there is network rather than a 20 second timer.
- Network-aware retries with `expo-network`: skip attempts while the device knows it is offline, and
  drain the queue the moment it reconnects, instead of waiting for the backoff clock.
- Conflict handling on the server: today the endpoint accepts whatever arrives. With edits it would
  need a version per visit and a rule for two devices logging the same shop.
- A "stuck" counter for the agent: if a visit has failed more than a few times, say so plainly at the
  top of the list rather than only on the row, so nobody discovers at the end of the day that the
  phone has been offline since lunch.

## If I ran out of time

Nothing was skipped for time. The three stretches are not done: there is no photo, no screen
recording, and the test suite covers the sync and retry logic (the second stretch) rather than the UI.
