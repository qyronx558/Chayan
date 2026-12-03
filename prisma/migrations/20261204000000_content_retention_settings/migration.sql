-- CreateTable
CREATE TABLE "ContentRetentionSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "jobGraceDays" INTEGER NOT NULL DEFAULT 30,
    "privateJobGraceDays" INTEGER NOT NULL DEFAULT 30,
    "lastRunAt" TIMESTAMP(3),
    "lastResult" JSONB,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "ContentRetentionSettings_pkey" PRIMARY KEY ("id")
);

