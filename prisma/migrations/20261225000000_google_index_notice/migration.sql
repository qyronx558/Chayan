CREATE TABLE "GoogleIndexNotice" (
    "path" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GoogleIndexNotice_pkey" PRIMARY KEY ("path")
);

CREATE INDEX "GoogleIndexNotice_sentAt_idx" ON "GoogleIndexNotice"("sentAt");
