-- News that the newsroom publishes on QuickX. It stays off until a super admin starts it.
CREATE TABLE IF NOT EXISTS "NewsSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "maxPerDay" INTEGER NOT NULL DEFAULT 6,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,
    CONSTRAINT "NewsSettings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "NewsStory" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "sources" JSONB NOT NULL,
    "updates" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NewsStory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "NewsStory_postId_key" ON "NewsStory"("postId");
CREATE INDEX IF NOT EXISTS "NewsStory_createdAt_idx" ON "NewsStory"("createdAt");
ALTER TABLE "NewsStory" DROP CONSTRAINT IF EXISTS "NewsStory_postId_fkey";
ALTER TABLE "NewsStory" ADD CONSTRAINT "NewsStory_postId_fkey" FOREIGN KEY ("postId") REFERENCES "BlogPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
