# Database cost and capacity (Neon)

## Load we plan for

| Parameter | Value | Source |
|---|---|---|
| Visits per day | 20,000+ | product target, December 2026 |
| Pages per visit | ~3 | analytics history |
| Analytics beacons | 1 per visit (views are batched and sent when the tab is hidden) | `src/components/analytics/page-view-store.ts` |
| Peak beacons | ~3.5/s (5× the daily average) | `capacity.py --dau 20000 --requests-per-user 3` |
| Public pages and list APIs | served from the CDN / ISR cache | `src/lib/cache.ts` (`publicApiResponse`) |

At this load, one Postgres node is far from saturated (well under 1% of a node's write or storage capacity). The cost drivers are **compute hours awake**, **write amplification** and **storage growth**, not throughput.

## What each visit costs the database

| | Before (Dec 2026) | Now |
|---|---|---|
| Rows written per page view | 1 new `PageViewEvent` row (7 indexes, user agent, IP hash, session id) | adds to an existing counter row |
| Statements per beacon | 1 insert + 1–2 per entity view | 1 transaction of 3–6 multi-row upserts |
| Rows kept | ~1 per page view for 180 days (~11M rows at 60k views/day) | daily counters: one row per page, source and day (17× fewer rows on our own history), 400 days; hourly: 8 days |
| Admin dashboard | loaded up to 30k–100k raw rows into Node per view | `GROUP BY` over the counters in SQL |
| Personal data | IP hash, user agent, session id per view | none |

Tables: `PageViewHourly` (viral radar, last 24h, heatmap), `PageViewDaily` (reports, trending, SEO), `WebVitalDaily` (bucketed histogram), `AnalyticsDay` (one row per day: totals, devices, bots, time on page). The write path lives in `src/lib/analytics/ingest.ts` (pure) and `src/lib/analytics/counter-store.ts` (SQL).

Invariants:
- Counters only ever add (`views = views + EXCLUDED.views`), so concurrent beacons never lose a count. Keys are sorted before writing, so two beacons can't deadlock. Covered by `tests/integration/analytics-local`.
- Entity counters join against the parent table, so a forged id is ignored instead of failing the batch.
- Every row is derived data. GA4 is the system of record for detailed traffic; losing a counter row loses a number on a chart, nothing more.

## Retention (enforced daily)

`scripts/ingest/expire.ts` runs `runAnalyticsRollup()` (`src/lib/analytics/rollup.ts`) in the main shift. It finalises yesterday's `AnalyticsDay` row and deletes:

| Table | Kept |
|---|---|
| `PageViewHourly` | 8 days |
| `PageViewDaily` | 400 days |
| `WebVitalDaily` | 90 days |
| `PageViewEvent`, `WebVitalEvent` (legacy, no longer written) | 30 days, until a follow-up migration drops them |

## Connections

Vercel functions are serverless: every warm instance holds its own Prisma pool. Point production `DATABASE_URL` at Neon's **pooled** host (`-pooler`) with `pgbouncer=true&connection_limit=5&pool_timeout=10`. Migrations need the **direct** host: set it as the `DIRECT_DATABASE_URL` Actions secret, which `database-migrate.yml` prefers when present.

## Indexes

`npx tsx scripts/db/index-audit.ts` (read-only) lists b-tree indexes that repeat a unique key or the leading column of a composite index, and indexes never scanned since statistics were reset. Migration `20261218000001_drop_redundant_indexes` removed the 49 redundant ones it found. Before dropping a "never scanned" index, run the audit against **production** after a few weeks of traffic; local numbers mean nothing.

## Stored pages

Public pages are rebuilt when their content changes, not on a short timer. Each script sends the exact pages it changed to `/api/cron/revalidate`. The timers are only a safety net:

| Pages | Timer |
|---|---|
| Private job pages | not stored: rendered on request, CDN copy for 1 hour (ISR writes for 60,000+ pages cost more than rendering) |
| Job, result, admit card, answer key, admission, syllabus and exam pages | 30 days |
| Category, state, district and company pages | 7 days |
| Home, lists, RSS, sitemaps | 1 day (news sitemap 6 h); private-job sitemaps change only on this timer |

Countdowns ("Closes tomorrow") are worked out in the browser (`src/hooks/useNow.ts`). Checked on a production build with a local database: 90 repeat visits to six pages made 0 queries. Any new write path **must** revalidate the slugs it changed, or visitors see the old page for weeks.

## The jobs globe on the home page

| What | Cost |
|---|---|
| Job counts (`/api/jobs/map`) | Read from Neon about once a day for all visitors together (`src/lib/job-map/map-data.ts`). No cache tag, so the feed sync doesn't trigger extra reads |
| Function calls | About one per CDN region every 6 hours |
| Pictures and 3D code | Static files, kept by browsers for a year (`/globe/*`). A new picture needs a new file name |
| When it loads | Computers: after the first mouse move, key or scroll. Phones: only on a tap. Crawlers that don't interact load only the still picture |

## Scheduled work

All scheduled content work is a **shift** (`scripts/agents/shift.ts`, [newsroom-schedule.md](newsroom-schedule.md)). Each task of a shift has up to three steps, and all tasks go through them together:

1. `read`: lookups. The connection is closed afterwards.
2. `work`: web sites, agents, link checks. **No queries**, so Neon can sleep.
3. `write`: everything is saved in one opening, then one refresh list goes to the site.

New scheduled work must be a `ShiftTask` in an existing shift, not a schedule of its own. A quick check answers from `.ingest-memory/` and opens the database only for a new notice. Every shift ends with a `SHIFT SUMMARY` line that shows how often and how long the database was open.

Private feeds and the SEO scan read and save as they go, so they run in step 3 and make up most of its length.

## When to move up a rung

| Signal (Neon → Monitoring) | Next step |
|---|---|
| p95 query time over 100 ms, or CPU over 70% for most of the day | Raise the compute max one step, then add a read replica for admin, analytics and SEO reads |
| Beacon transactions waiting on the `AnalyticsDay` row (lock waits in `pg_stat_activity`) | Drop the per-beacon `AnalyticsDay` upsert and derive views and visitors from `PageViewDaily` in the rollup |
| `PageViewDaily` over ~20M rows | Shorten retention, or roll path-level rows older than 90 days up to per-template totals |

## Admin controls (super admin)

- **Job feeds → Overview**: pause or resume the feed sync, start a sync now (only due sources, or all of them), and watch or cancel GitHub runs. Starting, watching and cancelling runs needs `INGEST_GITHUB_TOKEN`.
- **Job feeds → Sources**: filter by All / On / Off / Problems / Never synced, then switch the selected sources on or off, or India only / all countries, in one go.
- **Content bot → Overview**: running runs can now be cancelled.
- **Job feeds / Content bot → Cleanup**: the daily expiry job deletes postings that expired more than N days ago (30 by default). Postings that something still depends on are kept. The tab shows a preview, lets you change the grace days, and has a manual "Delete now" button.
