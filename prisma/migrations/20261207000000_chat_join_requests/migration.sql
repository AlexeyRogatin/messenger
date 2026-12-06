ALTER TYPE "ChatVisibility" ADD VALUE 'REQUEST';

-- Ensure existing group chats also have shareable invitation codes.
UPDATE "Chat"
SET "inviteCode" = replace(gen_random_uuid()::text, '-', '')
WHERE "kind" = 'GROUP' AND "inviteCode" IS NULL;

CREATE TABLE "ChatJoinRequest" (
  "id" SERIAL NOT NULL,
  "chatId" INTEGER NOT NULL,
  "userId" INTEGER NOT NULL,
  "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ChatJoinRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ChatJoinRequest_chatId_userId_key" ON "ChatJoinRequest"("chatId", "userId");
CREATE INDEX "ChatJoinRequest_chatId_status_createdAt_idx" ON "ChatJoinRequest"("chatId", "status", "createdAt");
CREATE INDEX "ChatJoinRequest_userId_status_createdAt_idx" ON "ChatJoinRequest"("userId", "status", "createdAt");

ALTER TABLE "ChatJoinRequest" ADD CONSTRAINT "ChatJoinRequest_chatId_fkey"
  FOREIGN KEY ("chatId") REFERENCES "Chat"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatJoinRequest" ADD CONSTRAINT "ChatJoinRequest_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
