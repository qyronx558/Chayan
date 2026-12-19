-- CreateTable
CREATE TABLE "AdsSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "config" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "AdsSettings_pkey" PRIMARY KEY ("id")
);
