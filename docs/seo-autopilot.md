# SEO autopilot

**Admin → SEO desk → Autopilot** is a set of AI agents that fix weak pages for Google and AI search (ChatGPT, Perplexity, Gemini, AI Overviews). They draft improvements, prove them correct with hard checks, and either wait for a super admin's approval or, once an agent has earned it, apply clean changes on their own. **Super admins only.** Every `/api/admin/seo/agent/*` route uses `seoGuard()`.

It is a pipeline, not a free-roaming agent. The model never gets tools, database access or publish rights. It returns JSON for a short list of allowed fields, and deterministic code does everything else.

```
TRIAGE (SQL, no AI) → QUEUE → DRAFT (Gemini) → CHECKS (rules + AI reviewer)
  → PROPOSAL → approve (human) | autopilot (earned) → APPLY (revertible)
  → MEASURE (after measureDays) → autopilot eligibility and auto-pause
```

## Setup

1. **Release as usual.** The migration `20261206000000_seo_autopilot` runs with `prisma migrate deploy`.
2. **Gemini key.** Paste it in *Settings → Connections*. It is the same key the desk already uses. Without it, only the free agents (Links, Freshness) work.
3. **Autopilot → Controls.** Set the monthly budget and limits, then switch the autopilot **On** in Mission Control. It starts **off**, and every agent starts in **Propose** mode (or Off).
4. Optional: `INGEST_GITHUB_TOKEN` (already used by the feeds panel) enables **Run now → Full run in background**, which uses GitHub shards.

The scheduled run is the **"SEO autopilot" step in `private-job-feeds.yml`**. It runs after the SEO scan, in the same Neon wake window, so it adds no wake-up of its own. Setting the repo variable `SEO_SCHEDULE=off` skips it, along with the scan. The kill switch in the panel makes every run exit straight away.

## Agents

| Agent | Writes | AI | Autopilot |
|---|---|---|---|
| Search snippet (`meta`) | metaTitle, metaDescription, focusKeyword | Gemini, 5–8 pages per call | once earned |
| AI answers (`answer`) | tldr, faq | Gemini | once earned |
| Internal links (`links`) | relatedLinks (rendered after the FAQ) | none (SQL) | once earned |
| Freshness (`freshness`) | a link to the result or admit card on closed pages | none | once earned |
| Body text (`body`) | blog content and excerpt, job summary, description | Gemini, section-level edits | **never** |

Facts are never written. That covers dates, fees, vacancies, eligibility and links. Each agent may write only its own fields from `registry.ts`, and the protected-field check enforces this.

To add an agent, write one file in `src/lib/seo-agent/agents/` and add one entry to `AGENTS` in `registry.ts`. The settings, API filters and UI (cards, filters, palette, cost estimate) are generated from the registry.

## Checks (all must pass)

A draft that fails any of these checks is **blocked**. It is never applied, and the reasons are shown to the reviewer.

1. **Only allowed fields.** A write outside the agent's own fields is blocked.
2. **Facts match the page.** Every number, date, amount and capitalised name in the draft must already appear on the page. A body edit must keep exactly the same set of numbers.
3. **Score improves.** `auditDoc()` runs on the page before and after the change. The SEO or AI score must rise, and no new critical issue may appear.
4. **Google spam and AdSense policy.** The draft is checked for:
   - clickbait and false promises (a built-in list plus your banned phrases);
   - keyword stuffing and shouting;
   - length limits;
   - FAQ validity for rich results;
   - hidden text and unsafe markup (compared against `sanitizeRichHtml`);
   - removed links, and keeping the official link.
5. **Not templated.** Near-duplicate drafts within a batch are blocked (scaled-content abuse). The change must also be large enough to be meaningful.
6. **AI reviewer.** A second Gemini pass with its own prompt. It can only reject: its pass never overrides a failed rule.
7. **Prompt injection.** Page text is passed as quoted data, the output is validated with zod, and the model has no tools.

Autopilot applies a change only when every check is a clean **pass** (a warning means a human decides), the agent is eligible, and the daily apply cap has not been reached. When a change is applied, the page fingerprint is checked again. If someone edited the page after the draft, the proposal becomes **Stale**.

## Earning and losing autopilot

Each agent unlocks autopilot after it has (thresholds are in *Controls → Autopilot rules*):
- at least `minDecided` proposals reviewed (default 50);
- an approval rate of at least `minApprovalRate` (default 90%);
- no change reverted by a human in the last `revertWindowDays` (default 30);
- more measured wins than losses.

Changes the autopilot applies and that stay live count as approved. If an agent stops meeting the bar, its autopilot is switched off automatically and a Telegram message goes out.

**Outcomes.** `measureDays` (default 28) after a change, its Search Console clicks, CTR and position are compared with the baseline stored at apply time. The change is marked improved, no change or lost traffic. With **auto-revert** on, changes that lost traffic are reverted automatically. Otherwise they are flagged.

## Cost and compute

- **Budget:** tokens × the ₹ price per million tokens set in Controls. The monthly budget is a hard stop, checked before every AI call. Each run also has a cap on calls and on pages.
- **Batch mode:** about 50% cheaper. Meta and answer drafts go to the Gemini Batch API and are collected in the next window.
- **Neon:** reads happen in one burst at the start of a run. The AI phase runs with the database idle, and writes happen in one burst at the end. Watching a live run reads the GitHub API, not Postgres.
- **Scale:** triage ranks pages in SQL by expected gain (impressions, quick-win positions 4–20, views, AI visits, trend), and a run takes only the top N. For large backfills, use **Full run in background** with up to 16 shards. Tasks are claimed with `FOR UPDATE SKIP LOCKED`, so two shards never take the same page.

## Workspace

- **Mission control:** kill switch, next run, Run now (quick, dry run, background with a cost estimate), KPIs, the pipeline, agent cards (mode, eligibility ring, 30-day sparkline), and activity.
- **Review:** a virtualized inbox beside the detail pane. The detail pane has:
  - a word diff (side by side or inline), with unverified terms highlighted;
  - Google and AI-answer previews;
  - the checks and the reviewer's verdict;
  - Search Console context;
  - Edit (every check runs again on save), Reject with reasons, bulk approve for proposals that pass, saved views, and undo from the toast.
- **Queue:** ranked tasks with pin, move to top and remove.
- **History:** live changes with their outcome, one-click revert, and an impact report by agent and type.
- **Runs:** run history with a step log, plus live GitHub runs with cancel.
- **Controls:** budget, schedule and scale, autopilot rules, content policy, and priority weights with a live top-10 preview. Unsaved changes collect in a sticky save bar.

Keyboard: `Ctrl K` opens the palette, `1`–`6` switch views, `?` lists every shortcut. In Review, `J`/`K` move, `A` approves, `E` edits, `R` rejects, `X` selects, and `Shift A` approves the selection.

Other entry points: *Inventory* has a **Queue for agent** bulk action, the *Page editor* has an Autopilot panel, and the *Front page* desk status shows an autopilot row.

## Run by hand

```bash
npm run seo-agent:dry                            # draft and check, write nothing
npm run seo-agent -- --max-tasks 10 --agents meta
npx tsx scripts/seo-agent/run.ts --shard 1/4     # one shard of four
npx tsx scripts/seo-agent/run.ts --scheduled     # what the feeds workflow runs
```

Each command needs `DATABASE_URL`. Add `GEMINI_API_KEY` (or a key saved in the panel) for the AI agents, and `NEXT_PUBLIC_APP_URL` plus `CRON_SECRET` so applied changes refresh the live pages.
