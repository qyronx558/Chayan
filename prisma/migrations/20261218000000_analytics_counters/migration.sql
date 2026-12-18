-- DropIndex
DROP INDEX "JobView_jobId_idx";

-- DropIndex
DROP INDEX "PrivateJobView_privateJobId_idx";

-- AlterTable
ALTER TABLE "AnalyticsDay" ADD COLUMN     "botViews" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "desktopViews" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "mobileViews" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "tabletViews" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "timeOnPageCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "timeOnPageSec" BIGINT NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "PageViewHourly" (
    "hour" TIMESTAMP(3) NOT NULL,
    "path" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "aiEngine" TEXT NOT NULL DEFAULT '',
    "entityType" TEXT NOT NULL DEFAULT '',
    "entityId" TEXT NOT NULL DEFAULT '',
    "views" INTEGER NOT NULL DEFAULT 0,
    "sessions" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PageViewHourly_pkey" PRIMARY KEY ("hour","path","source","aiEngine","entityType","entityId")
);

-- CreateTable
CREATE TABLE "PageViewDaily" (
    "date" DATE NOT NULL,
    "path" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "aiEngine" TEXT NOT NULL DEFAULT '',
    "entityType" TEXT NOT NULL DEFAULT '',
    "entityId" TEXT NOT NULL DEFAULT '',
    "views" INTEGER NOT NULL DEFAULT 0,
    "sessions" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PageViewDaily_pkey" PRIMARY KEY ("date","path","source","aiEngine","entityType","entityId")
);

-- CreateTable
CREATE TABLE "WebVitalDaily" (
    "date" DATE NOT NULL,
    "template" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "bucket" INTEGER NOT NULL,
    "samples" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WebVitalDaily_pkey" PRIMARY KEY ("date","template","metric","bucket")
);

-- CreateIndex
CREATE INDEX "PageViewHourly_entityType_entityId_hour_idx" ON "PageViewHourly"("entityType", "entityId", "hour");

-- CreateIndex
CREATE INDEX "PageViewDaily_entityType_entityId_date_idx" ON "PageViewDaily"("entityType", "entityId", "date");


-- Backfill: carry existing raw page views and vitals into the counter tables.
-- Raw tables stay (no longer written) until a later release drops them.
CREATE TEMP TABLE "_ClassifiedView" AS
SELECT
  e."createdAt",
  e."path",
  COALESCE(e."entityType", '') AS "entityType",
  CASE WHEN e."entityType" IS NULL THEN '' ELSE COALESCE(e."entityId", '') END AS "entityId",
  e."deviceType",
  e."sessionId",
  CASE
    WHEN r ~ '^https?://(www\.)?(chayanjobs\.(in|com)|localhost|127\.0\.0\.1)([:/]|$)' THEN 'internal'
    WHEN r LIKE ANY (ARRAY['%chatgpt.com%','%chat.openai.com%','%perplexity.ai%','%gemini.google.com%','%bard.google.com%','%copilot.microsoft.com%','%bing.com/chat%','%claude.ai%','%you.com%','%phind.com%','%meta.ai%','%deepseek.com%','%grok.com%']) THEN 'ai'
    WHEN trim(r) = '' THEN 'direct'
    WHEN r LIKE ANY (ARRAY['%google.%','%bing.com%','%yahoo.%','%duckduckgo.com%','%yandex.%','%baidu.com%','%ecosia.org%','%search.brave.com%']) THEN 'search'
    WHEN r LIKE ANY (ARRAY['%facebook.com%','%fb.com%','%t.co%','%twitter.com%','%x.com%','%instagram.com%','%linkedin.com%','%whatsapp%','%wa.me%','%t.me%','%telegram%','%youtube.com%','%reddit.com%','%quora.com%','%pinterest.%']) THEN 'social'
    ELSE 'other'
  END AS "source",
  CASE
    WHEN r LIKE ANY (ARRAY['%chatgpt.com%','%chat.openai.com%']) THEN 'ChatGPT'
    WHEN r LIKE '%perplexity.ai%' THEN 'Perplexity'
    WHEN r LIKE ANY (ARRAY['%gemini.google.com%','%bard.google.com%']) THEN 'Gemini'
    WHEN r LIKE ANY (ARRAY['%copilot.microsoft.com%','%bing.com/chat%']) THEN 'Copilot'
    WHEN r LIKE '%claude.ai%' THEN 'Claude'
    WHEN r LIKE '%you.com%' THEN 'You.com'
    WHEN r LIKE '%phind.com%' THEN 'Phind'
    WHEN r LIKE '%meta.ai%' THEN 'Meta AI'
    WHEN r LIKE '%deepseek.com%' THEN 'DeepSeek'
    WHEN r LIKE '%grok.com%' THEN 'Grok'
    ELSE ''
  END AS "aiEngine",
  (e."sessionId" IS NOT NULL
    AND row_number() OVER (PARTITION BY e."sessionId" ORDER BY e."createdAt") = 1) AS "isLanding"
FROM (
  SELECT *, lower(coalesce("referrer", '') || ' ' || coalesce("utmSource", '')) AS r
  FROM "PageViewEvent"
  WHERE "userAgentClass" = 'human'
) e;

INSERT INTO "PageViewDaily" ("date", "path", "source", "aiEngine", "entityType", "entityId", "views", "sessions")
SELECT "createdAt"::date, "path", "source", "aiEngine", "entityType", "entityId", count(*), count(*) FILTER (WHERE "isLanding")
FROM "_ClassifiedView"
GROUP BY 1, 2, 3, 4, 5, 6;

INSERT INTO "PageViewHourly" ("hour", "path", "source", "aiEngine", "entityType", "entityId", "views", "sessions")
SELECT date_trunc('hour', "createdAt"), "path", "source", "aiEngine", "entityType", "entityId", count(*), count(*) FILTER (WHERE "isLanding")
FROM "_ClassifiedView"
WHERE "createdAt" >= now() - interval '8 days'
GROUP BY 1, 2, 3, 4, 5, 6;

INSERT INTO "AnalyticsDay" ("date", "views", "visitors", "mobileViews", "tabletViews", "desktopViews", "botViews")
SELECT
  d."date",
  coalesce(h."views", 0),
  coalesce(h."visitors", 0),
  coalesce(h."mobile", 0),
  coalesce(h."tablet", 0),
  coalesce(h."desktop", 0),
  d."bots"
FROM (
  SELECT date_trunc('day', "createdAt") AS "date", count(*) FILTER (WHERE "userAgentClass" <> 'human')::int AS "bots"
  FROM "PageViewEvent" GROUP BY 1
) d
LEFT JOIN (
  SELECT
    date_trunc('day', "createdAt") AS "date",
    count(*)::int AS "views",
    count(*) FILTER (WHERE "isLanding")::int AS "visitors",
    count(*) FILTER (WHERE "deviceType" = 'mobile')::int AS "mobile",
    count(*) FILTER (WHERE "deviceType" = 'tablet')::int AS "tablet",
    count(*) FILTER (WHERE "deviceType" NOT IN ('mobile', 'tablet'))::int AS "desktop"
  FROM "_ClassifiedView" GROUP BY 1
) h ON h."date" = d."date"
ON CONFLICT ("date") DO UPDATE SET
  "views" = EXCLUDED."views",
  "visitors" = EXCLUDED."visitors",
  "mobileViews" = EXCLUDED."mobileViews",
  "tabletViews" = EXCLUDED."tabletViews",
  "desktopViews" = EXCLUDED."desktopViews",
  "botViews" = EXCLUDED."botViews";

INSERT INTO "AnalyticsDay" ("date", "timeOnPageSec", "timeOnPageCount")
SELECT date_trunc('day', "createdAt"), sum(round("value"))::bigint, count(*)::int
FROM "WebVitalEvent"
WHERE "metric" = 'time-on-page'
GROUP BY 1
ON CONFLICT ("date") DO UPDATE SET
  "timeOnPageSec" = EXCLUDED."timeOnPageSec",
  "timeOnPageCount" = EXCLUDED."timeOnPageCount";

INSERT INTO "WebVitalDaily" ("date", "template", "metric", "bucket", "samples")
SELECT
  "createdAt"::date,
  CASE WHEN split_part(coalesce("path", '/'), '/', 2) = '' THEN '/' ELSE '/' || split_part("path", '/', 2) END,
  "metric",
  CASE WHEN "metric" = 'CLS'
    THEN width_bucket("value", ARRAY[0,0.01,0.025,0.05,0.075,0.1,0.15,0.2,0.25,0.3,0.4,0.5,0.75,1]::float8[])
    ELSE width_bucket("value", ARRAY[0,100,200,300,400,500,600,800,1000,1200,1500,1800,2000,2500,3000,3500,4000,5000,6000,8000,10000,15000,20000,30000]::float8[])
  END,
  count(*)
FROM "WebVitalEvent"
WHERE "metric" IN ('LCP', 'INP', 'CLS', 'FCP', 'TTFB')
GROUP BY 1, 2, 3, 4;
DROP TABLE "_ClassifiedView";
