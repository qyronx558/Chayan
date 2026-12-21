-- CreateTable
CREATE TABLE "McpConnection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "clientIdHash" TEXT NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "codeChallenge" TEXT NOT NULL,
    "codeExpiresAt" TIMESTAMP(3) NOT NULL,
    "codeUsedAt" TIMESTAMP(3),
    "accessHash" TEXT,
    "accessExpiresAt" TIMESTAMP(3),
    "refreshHash" TEXT,
    "previousRefreshHash" TEXT,
    "refreshExpiresAt" TIMESTAMP(3),
    "refreshedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "McpConnection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "McpConnection_codeHash_key" ON "McpConnection"("codeHash");

-- CreateIndex
CREATE UNIQUE INDEX "McpConnection_accessHash_key" ON "McpConnection"("accessHash");

-- CreateIndex
CREATE UNIQUE INDEX "McpConnection_refreshHash_key" ON "McpConnection"("refreshHash");

-- CreateIndex
CREATE UNIQUE INDEX "McpConnection_previousRefreshHash_key" ON "McpConnection"("previousRefreshHash");

-- CreateIndex
CREATE INDEX "McpConnection_userId_createdAt_idx" ON "McpConnection"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "McpConnection" ADD CONSTRAINT "McpConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

