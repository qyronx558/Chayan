-- CreateTable
CREATE TABLE "PushDevice" (
    "id" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PushFollow" (
    "id" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "jobId" TEXT,
    "examEventId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushFollow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PushDelivery" (
    "deviceId" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushDelivery_pkey" PRIMARY KEY ("deviceId","eventKey")
);

-- CreateIndex
CREATE UNIQUE INDEX "PushDevice_endpoint_key" ON "PushDevice"("endpoint");

-- CreateIndex
CREATE INDEX "PushFollow_jobId_idx" ON "PushFollow"("jobId");

-- CreateIndex
CREATE INDEX "PushFollow_examEventId_idx" ON "PushFollow"("examEventId");

-- CreateIndex
CREATE UNIQUE INDEX "PushFollow_deviceId_jobId_key" ON "PushFollow"("deviceId", "jobId");

-- CreateIndex
CREATE UNIQUE INDEX "PushFollow_deviceId_examEventId_key" ON "PushFollow"("deviceId", "examEventId");

-- CreateIndex
CREATE INDEX "PushDelivery_sentAt_idx" ON "PushDelivery"("sentAt");

-- AddForeignKey
ALTER TABLE "PushFollow" ADD CONSTRAINT "PushFollow_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "PushDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PushFollow" ADD CONSTRAINT "PushFollow_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PushFollow" ADD CONSTRAINT "PushFollow_examEventId_fkey" FOREIGN KEY ("examEventId") REFERENCES "ExamEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PushDelivery" ADD CONSTRAINT "PushDelivery_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "PushDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A follow is about exactly one thing
ALTER TABLE "PushFollow" ADD CONSTRAINT "PushFollow_one_target_check" CHECK (num_nonnulls("jobId", "examEventId") = 1);
