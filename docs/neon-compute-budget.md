# Neon compute budget (Free plan: 100 CU-hrs / month)

## How Neon bills compute

`CU-hrs = compute size (CU) × hours awake`

- Any query wakes the compute. It suspends only after **5 idle minutes**, and the Free plan can't change that delay.
- Every wake therefore costs at least 5 minutes, even for a single query.
- With autoscaling at `0.25 ↔ 2 CU`, heavy writes push the compute to 2 CU, which costs **8×** the base rate.

At 0.25 CU, 100 CU-hrs is about **400 awake hours a month (about 13 h a day)**. At 2 CU it is only 50 hours.

## Why November 2026 ran out (110 CU-hrs by Nov 25)

1. Autoscaling went up to 2 CU during ingest and feed upserts.
2. There were about 14 separate cron wakes a day: ingest every 4h, private feeds every 3h at other hours, district shards for about 2h, plus expiry. Each one cost its run time plus 5 minutes.
3. During the 10–30 min LLM phase, ingest sent dedupe and insert queries every few minutes, so the DB never reached 5 idle minutes.
4. List pages regenerated every 6h on visitor and crawler hits, even though ingest and feeds already refresh them on demand.

## What keeps it under budget now

| Setting | Where | Value |
|---|---|---|
| Autoscaling | Neon console → Branch `production` → Compute → Edit | **min 0.25, max 0.25 CU** |
| Scale to zero | Neon console (Free plan default) | on, 5 min |
| Central + state ingest | `content-ingest.yml` | `15 */6 * * *` |
| Private job feeds | `private-job-feeds.yml` | `20 */6 * * *` (same wake window as ingest) |
| District shards | `content-ingest.yml` | `30 0 * * *`, 15 min per shard (`INGEST_DISTRICT_TIME_BUDGET_MS`) |
| Expire jobs | `content-ingest.yml` | `25 18 * * *` (inside the 18:15 window) |
| Ingest DB access | `scripts/ingest/run.ts` | dedupe lookups in one burst after harvest; writes every 60 posts and at the end |
| List page ISR backstop | `src/app/(public)/*/page.tsx` | 24h (on-demand revalidation does the real refresh) |

Rough budget: crons are awake about 4 h a day × 0.25 CU, about 30 CU-hrs a month. That leaves about 70 CU-hrs (about 9 h a day awake) for visitors.

## Rules for anything new

- New scheduled work must run **inside an existing window** (minutes `:15`–`:30` of hours 0, 6, 12 and 18 UTC), not on its own schedule.
- Never poll the database from a timer that runs while nobody is watching. Gate it on `document.visibilityState`.
- In long jobs, read everything up front and write in a few batches. Don't query in between slow network or LLM calls.
- Before raising autoscaling above 0.25 CU, check Neon → Monitoring → Compute, and keep the max at 0.5 CU or below.

## Checking usage

Neon console → Project → Usage. The target is **≤ 3 CU-hrs a day**. Under Monitoring, the compute should show *Idle* between the cron windows.

## Admin controls (super admin)

- **Job feeds → Overview**: pause or resume the feed sync, start a sync now (only due sources, or all of them), and watch or cancel GitHub runs. Starting, watching and cancelling runs needs `INGEST_GITHUB_TOKEN`.
- **Job feeds → Sources**: filter by All / On / Off / Problems / Never synced, then switch the selected sources on or off, or India only / all countries, in one go.
- **Content bot → Overview**: running runs can now be cancelled.
- **Job feeds / Content bot → Cleanup**: the daily expiry job deletes postings that expired more than N days ago (30 by default). Postings that something still depends on are kept. The tab shows a preview, lets you change the grace days, and has a manual "Delete now" button.
