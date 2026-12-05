-- CreateTable
CREATE TABLE "SeoPage" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "live" BOOLEAN NOT NULL DEFAULT true,
    "metaTitle" TEXT,
    "metaDescription" TEXT,
    "focusKeyword" TEXT,
    "canonical" TEXT,
    "noindex" BOOLEAN NOT NULL DEFAULT false,
    "ogImage" TEXT,
    "tldr" TEXT,
    "faq" JSONB,
    "seoScore" INTEGER NOT NULL DEFAULT 0,
    "aiScore" INTEGER NOT NULL DEFAULT 0,
    "issues" JSONB,
    "issueCount" INTEGER NOT NULL DEFAULT 0,
    "criticalCount" INTEGER NOT NULL DEFAULT 0,
    "contentHash" TEXT,
    "contentAt" TIMESTAMP(3),
    "auditedAt" TIMESTAMP(3),
    "views24h" INTEGER NOT NULL DEFAULT 0,
    "views7d" INTEGER NOT NULL DEFAULT 0,
    "velocity" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "searchVisits7d" INTEGER NOT NULL DEFAULT 0,
    "aiVisits7d" INTEGER NOT NULL DEFAULT 0,
    "socialVisits7d" INTEGER NOT NULL DEFAULT 0,
    "gscClicks" INTEGER NOT NULL DEFAULT 0,
    "gscImpressions" INTEGER NOT NULL DEFAULT 0,
    "gscCtr" DOUBLE PRECISION,
    "gscPosition" DOUBLE PRECISION,
    "indexStatus" TEXT,
    "indexCheckedAt" TIMESTAMP(3),
    "lastPingedAt" TIMESTAMP(3),
    "overriddenAt" TIMESTAMP(3),
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "templates" JSONB,
    "aiBots" JSONB,
    "llmsAuto" BOOLEAN NOT NULL DEFAULT true,
    "llmsIntro" TEXT,
    "indexNowEnabled" BOOLEAN NOT NULL DEFAULT false,
    "indexNowKey" TEXT,
    "qualityGateEnabled" BOOLEAN NOT NULL DEFAULT false,
    "qualityGateMinScore" INTEGER NOT NULL DEFAULT 55,
    "viralThreshold" DOUBLE PRECISION NOT NULL DEFAULT 3,
    "competitors" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "visibilityEnabled" BOOLEAN NOT NULL DEFAULT false,
    "visibilityPerRun" INTEGER NOT NULL DEFAULT 5,
    "reportEnabled" BOOLEAN NOT NULL DEFAULT false,
    "reportEmail" TEXT,
    "privateJobLimit" INTEGER NOT NULL DEFAULT 1500,
    "scheduleEnabled" BOOLEAN NOT NULL DEFAULT true,
    "credentials" JSONB,
    "lastScanAt" TIMESTAMP(3),
    "lastScanResult" JSONB,
    "lastPingAt" TIMESTAMP(3),
    "lastGscAt" TIMESTAMP(3),
    "gscSummary" JSONB,
    "trends" JSONB,
    "lastReportAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "SeoSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoQuery" (
    "id" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "page" TEXT NOT NULL,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "ctr" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "position" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeoQuery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoKeyword" (
    "id" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "cluster" TEXT,
    "targetPath" TEXT,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "position" DOUBLE PRECISION,
    "rankingPages" INTEGER NOT NULL DEFAULT 0,
    "aiCitedRate" DOUBLE PRECISION,
    "lastCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoKeyword_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiVisibilityCheck" (
    "id" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "engine" TEXT NOT NULL,
    "cited" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER,
    "citedUrl" TEXT,
    "sources" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "answer" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiVisibilityCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoRedirect" (
    "id" TEXT NOT NULL,
    "fromPath" TEXT NOT NULL,
    "toPath" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL DEFAULT '404',
    "hits" INTEGER NOT NULL DEFAULT 0,
    "lastHitAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoRedirect_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SeoPage_path_idx" ON "SeoPage"("path");

-- CreateIndex
CREATE INDEX "SeoPage_seoScore_idx" ON "SeoPage"("seoScore");

-- CreateIndex
CREATE INDEX "SeoPage_aiScore_idx" ON "SeoPage"("aiScore");

-- CreateIndex
CREATE INDEX "SeoPage_velocity_idx" ON "SeoPage"("velocity");

-- CreateIndex
CREATE INDEX "SeoPage_views7d_idx" ON "SeoPage"("views7d");

-- CreateIndex
CREATE INDEX "SeoPage_criticalCount_idx" ON "SeoPage"("criticalCount");

-- CreateIndex
CREATE INDEX "SeoPage_entityType_live_idx" ON "SeoPage"("entityType", "live");

-- CreateIndex
CREATE UNIQUE INDEX "SeoPage_entityType_entityId_key" ON "SeoPage"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "SeoQuery_query_idx" ON "SeoQuery"("query");

-- CreateIndex
CREATE INDEX "SeoQuery_page_idx" ON "SeoQuery"("page");

-- CreateIndex
CREATE INDEX "SeoQuery_impressions_idx" ON "SeoQuery"("impressions");

-- CreateIndex
CREATE UNIQUE INDEX "SeoKeyword_keyword_key" ON "SeoKeyword"("keyword");

-- CreateIndex
CREATE INDEX "AiVisibilityCheck_keyword_createdAt_idx" ON "AiVisibilityCheck"("keyword", "createdAt");

-- CreateIndex
CREATE INDEX "AiVisibilityCheck_engine_createdAt_idx" ON "AiVisibilityCheck"("engine", "createdAt");

-- CreateIndex
CREATE INDEX "AiVisibilityCheck_createdAt_idx" ON "AiVisibilityCheck"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SeoRedirect_fromPath_key" ON "SeoRedirect"("fromPath");

-- CreateIndex
CREATE INDEX "SeoRedirect_active_idx" ON "SeoRedirect"("active");

-- CreateIndex
CREATE INDEX "SeoRedirect_hits_idx" ON "SeoRedirect"("hits");

