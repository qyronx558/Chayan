-- AlterTable
ALTER TABLE "SeoPage" ADD COLUMN     "relatedLinks" JSONB;

-- CreateTable
CREATE TABLE "SeoAgentSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "scheduleEnabled" BOOLEAN NOT NULL DEFAULT true,
    "modes" JSONB,
    "entityTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "maxTasksPerRun" INTEGER NOT NULL DEFAULT 40,
    "maxLlmCallsPerRun" INTEGER NOT NULL DEFAULT 30,
    "maxAppliesPerDay" INTEGER NOT NULL DEFAULT 25,
    "monthlyBudgetInr" DOUBLE PRECISION NOT NULL DEFAULT 500,
    "priceInPerMInr" DOUBLE PRECISION NOT NULL DEFAULT 8.5,
    "priceOutPerMInr" DOUBLE PRECISION NOT NULL DEFAULT 34,
    "minPriority" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cooldownDays" INTEGER NOT NULL DEFAULT 30,
    "rejectCooldownDays" INTEGER NOT NULL DEFAULT 30,
    "measureDays" INTEGER NOT NULL DEFAULT 28,
    "autoRevert" BOOLEAN NOT NULL DEFAULT false,
    "criticMode" TEXT NOT NULL DEFAULT 'all',
    "draftModel" TEXT,
    "criticModel" TEXT,
    "groqFallback" BOOLEAN NOT NULL DEFAULT false,
    "batchMode" BOOLEAN NOT NULL DEFAULT false,
    "shards" INTEGER NOT NULL DEFAULT 1,
    "weights" JSONB,
    "eligibility" JSONB,
    "bannedPhrases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "maxKeywordDensity" DOUBLE PRECISION NOT NULL DEFAULT 0.035,
    "lastOutcomeAt" TIMESTAMP(3),
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoAgentSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoAgentTask" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "agent" TEXT NOT NULL,
    "priority" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "openKey" TEXT,
    "reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL DEFAULT 'triage',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "runId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoAgentTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoAgentProposal" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "agent" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "fields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "seoBefore" INTEGER NOT NULL DEFAULT 0,
    "seoAfter" INTEGER NOT NULL DEFAULT 0,
    "aiBefore" INTEGER NOT NULL DEFAULT 0,
    "aiAfter" INTEGER NOT NULL DEFAULT 0,
    "checks" JSONB NOT NULL,
    "critic" JSONB,
    "risk" TEXT NOT NULL DEFAULT 'low',
    "sourceHash" TEXT,
    "model" TEXT,
    "promptVersion" TEXT,
    "tokensIn" INTEGER NOT NULL DEFAULT 0,
    "tokensOut" INTEGER NOT NULL DEFAULT 0,
    "costMicros" INTEGER NOT NULL DEFAULT 0,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "autoApplied" BOOLEAN NOT NULL DEFAULT false,
    "appliedAt" TIMESTAMP(3),
    "revertedAt" TIMESTAMP(3),
    "revertedById" TEXT,
    "baseline" JSONB,
    "outcome" JSONB,
    "outcomeLabel" TEXT,
    "outcomeAt" TIMESTAMP(3),
    "runId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoAgentProposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoAgentRun" (
    "id" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "shard" TEXT,
    "githubRunId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'running',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "triaged" INTEGER NOT NULL DEFAULT 0,
    "claimed" INTEGER NOT NULL DEFAULT 0,
    "proposed" INTEGER NOT NULL DEFAULT 0,
    "blocked" INTEGER NOT NULL DEFAULT 0,
    "applied" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "llmCalls" INTEGER NOT NULL DEFAULT 0,
    "tokensIn" INTEGER NOT NULL DEFAULT 0,
    "tokensOut" INTEGER NOT NULL DEFAULT 0,
    "costMicros" INTEGER NOT NULL DEFAULT 0,
    "steps" JSONB,
    "error" TEXT,

    CONSTRAINT "SeoAgentRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoAgentBatchJob" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "agent" TEXT NOT NULL,
    "chunks" JSONB NOT NULL,
    "taskIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "collectedAt" TIMESTAMP(3),
    "error" TEXT,

    CONSTRAINT "SeoAgentBatchJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoAgentView" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'inbox',
    "name" TEXT NOT NULL,
    "filters" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeoAgentView_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentRevision" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "before" TEXT,
    "after" TEXT,
    "source" TEXT NOT NULL DEFAULT 'AGENT',
    "proposalId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentRevision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SeoAgentTask_openKey_key" ON "SeoAgentTask"("openKey");

-- CreateIndex
CREATE INDEX "SeoAgentTask_status_pinned_priority_idx" ON "SeoAgentTask"("status", "pinned", "priority");

-- CreateIndex
CREATE INDEX "SeoAgentTask_entityType_entityId_idx" ON "SeoAgentTask"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "SeoAgentTask_agent_status_idx" ON "SeoAgentTask"("agent", "status");

-- CreateIndex
CREATE INDEX "SeoAgentProposal_status_createdAt_idx" ON "SeoAgentProposal"("status", "createdAt");

-- CreateIndex
CREATE INDEX "SeoAgentProposal_agent_status_idx" ON "SeoAgentProposal"("agent", "status");

-- CreateIndex
CREATE INDEX "SeoAgentProposal_appliedAt_idx" ON "SeoAgentProposal"("appliedAt");

-- CreateIndex
CREATE INDEX "SeoAgentProposal_entityType_entityId_idx" ON "SeoAgentProposal"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "SeoAgentRun_startedAt_idx" ON "SeoAgentRun"("startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SeoAgentBatchJob_name_key" ON "SeoAgentBatchJob"("name");

-- CreateIndex
CREATE INDEX "SeoAgentView_userId_scope_idx" ON "SeoAgentView"("userId", "scope");

-- CreateIndex
CREATE INDEX "ContentRevision_entityType_entityId_createdAt_idx" ON "ContentRevision"("entityType", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "ContentRevision_proposalId_idx" ON "ContentRevision"("proposalId");

-- AddForeignKey
ALTER TABLE "SeoAgentProposal" ADD CONSTRAINT "SeoAgentProposal_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "SeoAgentTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

