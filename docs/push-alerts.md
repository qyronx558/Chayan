# Push alerts

Visitors tap **Follow** on a job, document or exam page and get browser notifications. No account, no SMS, no paid service.

## What is sent

| Alert | When | Shift |
|---|---|---|
| Admit card, answer key, result | an approved post is linked to the followed job | every shift with news |
| Details changed | a `JobUpdate` was written | every shift with news |
| Exam page | `ExamEvent.releasedAt` was set | every shift with news |
| Closing soon | 3 days or fewer before the last date, once per date | main |

Alerts go out after the shift has refreshed the pages, so the page behind a notification is up to date. Posts published in Admin or through the Claude connector are found by the next evening or main shift, or by a quick check that publishes something. **Posts waiting for review send nothing**; the alert goes out after approval.

A device with more than 3 new alerts gets one summary that opens `/following`.

## Parts

| Part | File |
|---|---|
| Button, explanation, list | `src/components/push/`, `src/app/(public)/following/` |
| Browser side | `src/lib/push/client.ts`, `public/sw.js` (never stores pages) |
| Saving | `PUT /api/push/follow` replaces the whole list of a device; an empty list deletes the device |
| Finding news | `src/lib/push/events.ts` |
| Sending | `src/lib/push/deliver.ts`, `scripts/agents/follow-alerts.ts` |

Rules that must stay true:

- One alert per device and event. `PushDelivery` is claimed before sending. A temporary failure gives the claim back; a crash between the two loses that alert rather than sending it twice.
- Only addresses of Google, Mozilla, Apple and Microsoft are accepted (`endpoint.ts`), because our own computer sends requests to them.
- Page views never call the server. The list of follows is kept in the browser.
- A followed job is not deleted by the cleanup. Follows end after 18 months.

## Set up

1. `npx web-push generate-vapid-keys`: one pair for dev, another for production. **Never change a pair in use: every follower would be lost.**
2. Set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (the site's `https://` address):
   - Vercel, Preview (dev) and Production. Do not mark the public key as *Sensitive*: the build must be able to read it.
   - `.env.newsroom` in the live folder
   - GitHub environment `Automation`, for the backup run
3. Without the public key the button is hidden. Without all three nothing is sent.

## Test on a phone, then launch

1. On the dev site, follow a test job with Android Chrome, and with an iPhone from the home screen. "Alerts are on" must appear.
2. Publish a result linked to that job, then run `npx tsx scripts/agents/follow-alerts.ts` with the dev values of `DATABASE_URL` and the three keys.
3. The notification must arrive and open the result page.
4. Add `"production"` to `pushAlerts` in `src/lib/features.ts` and publish a release. Then run `npm run newsroom:update`.

## Load

Sending happens while the database is open, 50 devices at a time with a 10-second limit each. That is fine up to some ten thousand followers per shift. If the `alerts for followers` step takes over 5 minutes, read all recipients first and send with the database closed.

## Tests

```bash
npx vitest run tests/unit/lib/push
AGENT_TEST_DATABASE_URL=postgresql://...@localhost:5432/chayan_push_test npx vitest run tests/integration/push-local
npm run test:e2e:push   # needs a running site, see the file
```
