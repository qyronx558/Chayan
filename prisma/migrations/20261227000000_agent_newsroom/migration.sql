-- CreateEnum
CREATE TYPE "ApplyMode" AS ENUM ('ONLINE', 'OFFLINE', 'EMAIL', 'WALK_IN');

-- CreateEnum
CREATE TYPE "AgentActionKind" AS ENUM ('CREATE', 'UPDATE', 'UNPUBLISH', 'DELETE', 'RESTORE');

-- CreateEnum
CREATE TYPE "FollowUpStage" AS ENUM ('APPLY_LINK', 'ADMIT_CARD', 'ANSWER_KEY', 'RESULT');

-- CreateEnum
CREATE TYPE "ExamEventKind" AS ENUM ('NOTIFICATION', 'ADMIT_CARD', 'EXAM', 'ANSWER_KEY', 'RESULT');

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "applicationEmail" TEXT,
ADD COLUMN     "applyMode" "ApplyMode",
ADD COLUMN     "officialLinks" JSONB,
ADD COLUMN     "vacancyDetails" JSONB;

-- AlterTable
ALTER TABLE "Result" ADD COLUMN     "officialLinks" JSONB;

-- AlterTable
ALTER TABLE "AdmitCard" ADD COLUMN     "officialLinks" JSONB;

-- AlterTable
ALTER TABLE "AnswerKey" ADD COLUMN     "officialLinks" JSONB;

-- AlterTable
ALTER TABLE "Admission" ADD COLUMN     "officialLinks" JSONB;

-- AlterTable
ALTER TABLE "Syllabus" ADD COLUMN     "officialLinks" JSONB;

-- CreateTable
CREATE TABLE "AgentAction" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "agent" TEXT NOT NULL,
    "kind" "AgentActionKind" NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "slug" TEXT,
    "reason" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "undoneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobUpdate" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SourceHealth" (
    "sourceId" TEXT NOT NULL,
    "lastCheckedAt" TIMESTAMP(3) NOT NULL,
    "lastOkAt" TIMESTAMP(3),
    "lastNoticeAt" TIMESTAMP(3),
    "failures" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,

    CONSTRAINT "SourceHealth_pkey" PRIMARY KEY ("sourceId")
);

-- CreateTable
CREATE TABLE "FollowUpWatch" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "stage" "FollowUpStage" NOT NULL,
    "dueFrom" TIMESTAMP(3) NOT NULL,
    "dueUntil" TIMESTAMP(3) NOT NULL,
    "doneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FollowUpWatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamEvent" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "kind" "ExamEventKind" NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "cycleYear" INTEGER NOT NULL,
    "officialSite" TEXT NOT NULL,
    "officialDate" TIMESTAMP(3),
    "officialNoticeUrl" TEXT,
    "releasedAt" TIMESTAMP(3),
    "releaseUrl" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "factsChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamRelease" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "releasedOn" DATE NOT NULL,
    "sources" JSONB NOT NULL,

    CONSTRAINT "ExamRelease_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AgentAction_runId_idx" ON "AgentAction"("runId");

-- CreateIndex
CREATE INDEX "AgentAction_entity_entityId_idx" ON "AgentAction"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AgentAction_createdAt_idx" ON "AgentAction"("createdAt");

-- CreateIndex
CREATE INDEX "JobUpdate_jobId_createdAt_idx" ON "JobUpdate"("jobId", "createdAt");

-- CreateIndex
CREATE INDEX "SourceHealth_failures_idx" ON "SourceHealth"("failures");

-- CreateIndex
CREATE INDEX "FollowUpWatch_doneAt_dueFrom_dueUntil_idx" ON "FollowUpWatch"("doneAt", "dueFrom", "dueUntil");

-- CreateIndex
CREATE UNIQUE INDEX "FollowUpWatch_jobId_stage_key" ON "FollowUpWatch"("jobId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "ExamEvent_slug_key" ON "ExamEvent"("slug");

-- CreateIndex
CREATE INDEX "ExamEvent_published_idx" ON "ExamEvent"("published");

-- CreateIndex
CREATE UNIQUE INDEX "ExamEvent_examId_kind_key" ON "ExamEvent"("examId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "ExamRelease_eventId_year_key" ON "ExamRelease"("eventId", "year");

-- AddForeignKey
ALTER TABLE "JobUpdate" ADD CONSTRAINT "JobUpdate_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowUpWatch" ADD CONSTRAINT "FollowUpWatch_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamEvent" ADD CONSTRAINT "ExamEvent_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamRelease" ADD CONSTRAINT "ExamRelease_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ExamEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

