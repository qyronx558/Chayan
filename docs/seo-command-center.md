# SEO command center

`/admin/seo` is a single panel for monitoring and fixing every public page for classic search (Google, Bing) and AI search (ChatGPT, Perplexity, Gemini, Google AI Overviews, Copilot). **Super admins only.** The page redirects anyone else, and every `/api/admin/seo/*` route returns 403 for other roles.

## Setup

1. **Release as usual.** The migration runs on its own: `deploy-dev.yml` and `release-production.yml` both run `prisma migrate deploy`.
2. **Admin → SEO center → Settings → Connections.** Paste the keys you want; every one is optional. Each card has **Save & test**, **Test** and **Remove**:
   - **Google Search Console:** paste the service-account JSON, add its email as a user in Search Console, press Test and pick your property.
   - **Gemini / Perplexity / OpenAI:** paste the key.
   - **Telegram:** paste the bot token, message the bot, press Test and pick the chat.

   Keys are stored AES-256-GCM encrypted with a key derived from `CRON_SECRET`, which already has the same value on Vercel and in GitHub. Both the site and the scheduled runner can read them; the database alone cannot. Server env vars still work as a fallback; a key saved in the panel wins.
3. Nothing else. The first scheduled run sees the empty inventory and does a full scan, or you can press **Build inventory now** on Overview. **Settings → Scheduled SEO work** turns the schedule on or off.

The weekly email goes out from the live site, which has `RESEND_API_KEY`. The GitHub runner asks the site to send it through `/api/cron/seo?tasks=report`.

## What runs when (and what it costs)

Scheduled work is the **"SEO scan" task at the end of the newsroom main shift** (`scripts/agents/seo-steps.ts`). It uses the same Neon wake window, so it adds no extra compute wake-ups. `scripts/seo/run.ts --tier auto` picks the tier:

| Tier | When | Tasks |
|---|---|---|
| frequent | a run within 20 h of the last daily one | incremental scan (only rows changed since the last scan), traffic snapshot, IndexNow ping for changed URLs |
| daily | first run after 20 h | Google Trends, Search Console sync, AI visibility (`visibilityPerRun` keywords, default 5), full scan, traffic, ping, weekly report (sends once per 7 days) |

Cost controls:
- Scans hash each page and write only changed rows, in bulk statements.
- Private jobs are capped at the top `privateJobLimit` (default 1,500) by views, plus any page with an override.
- Traffic, viral and source aggregation runs as SQL over the existing `PageViewEvent` index. Nothing new is logged per page view.
- Public pages read overrides through React `cache` + ISR, so there is no extra query per visitor, and a failure never breaks the page.
- The admin UI mounts only the open tab and pauses refetching while the browser tab is hidden.
- The cron route `/api/cron/seo?tasks=frequent|daily|<task,...>` (Bearer `CRON_SECRET`) exists for manual runs. Nothing schedules it on Vercel.

## Tabs

- **Overview**: site health, average SEO / AI-readiness scores, issues by rule (click one to filter the inventory), worst pages, E-E-A-T coverage, last scan / ping / GSC sync, and Run now buttons.
- **Inventory**: every page across jobs, private jobs, results, admit cards, answer keys, admissions, syllabus and blog. Filter by type, issue, severity, score, override or noindex. Bulk actions: refresh (bumps the modified date, revalidates the page and pings IndexNow), noindex / index, reset overrides, AI fill (at most 10 per run; skips pages that already have overrides, and skips drafts with numbers that are not in the source).
- **Page editor**: issue list, Google snippet preview, override meta title / description / focus keyword / canonical / noindex / OG image / TL;DR / FAQ, an AI draft you review before saving, Search Console queries, change history with one-click revert, and feature / pin on the home page.
- **Viral**: pages accelerating now, compared with their 7-day hourly baseline (a *breakout* is ≥ the viral threshold and ≥ 10 views), with source split, Google Trends job/exam topics, and zero-result / rising on-site searches (content gaps).
- **AI search**: AI-referral traffic by engine and page, AI crawler allow/block (written to `robots.txt`), llms.txt settings, a keyword visibility tracker, and share of voice against competitor domains.
- **Search**: Search Console totals and trend, top queries, quick wins (position 4–20 with weak CTR), cannibalization, and Core Web Vitals p75 by template.
- **Keywords**: target keywords with clusters and target pages, metrics from GSC, and the AI citation rate.
- **Content**: expired-but-indexable pages (redirect to the result / admit card, or noindex), stale but visited pages, broken job → admit card → result link chains (suggested only when titles are similar and the years match), and the redirect manager with captured 404s and the closest live page.
- **Settings**: title / description templates per content type (`{title}`, `{organization}`, `{year}`, `{lastDate}`, `{vacancies}`, …; a clause whose token is empty is dropped), AI crawler rules, llms.txt, IndexNow, quality gate, viral threshold, competitors, visibility checks per run, weekly report.

## Public outputs

- `generateMetadata` on all 8 detail templates applies super-admin overrides. Templates apply only when enabled. Page content is never changed.
- **Quick answer** box (TL;DR) and **FAQ** section with `FAQPage` JSON-LD render only when set.
- `/news-sitemap.xml`: last 48 h. `/llms.txt` and `/llms-full.txt`: generated, cached for 6 h. `/indexnow-key.txt`: served only while IndexNow is on.
- `sitemap.xml` and the private-job sitemaps drop noindexed pages. Thin jobs are excluded everywhere.
- Unknown detail URLs follow an active redirect (308). Otherwise the 404 is recorded, and its hit count is approximate because Next caches the not-found page.

## Quality gate

When it is on (**Settings**), content-bot posts must also reach `qualityGateMinScore` (default 55) on facts, title and summary to be auto-approved. Posts that fail go to the normal review queue instead of being dropped.

## Testing

- Unit tests: `npx vitest run tests/unit/lib/seo tests/unit/app/robots.test.ts`.
- End-to-end API test against a **throwaway local** Postgres. It is skipped unless `SEO_TEST_DATABASE_URL` is set, and refuses to run against a non-local server:
  ```bash
  export SEO_TEST_DATABASE_URL="postgresql://postgres@127.0.0.1:55432/seotest?schema=public"
  DATABASE_URL=$SEO_TEST_DATABASE_URL npx prisma migrate deploy
  DATABASE_URL=$SEO_TEST_DATABASE_URL npx tsx scripts/seo/seed-test.ts
  DATABASE_URL=$SEO_TEST_DATABASE_URL npx tsx scripts/seo/run.ts --tasks full-scan,traffic
  npx vitest run tests/integration/seo-local
  ```

## Not built (on purpose)

- Per-request AI-crawler hit logging. It would need middleware on every request, which costs too much compute on the free plan. Crawler access is controlled through `robots.txt` instead.
- "Who published first" competitor tracking. Share of voice from AI citation checks is used instead.
- hreflang: the site has no Hindi versions yet.
