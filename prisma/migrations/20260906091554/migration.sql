-- AlterTable
ALTER TABLE "Chat" ADD COLUMN     "description" TEXT,
ADD COLUMN     "iconId" INTEGER,
ADD COLUMN     "name" TEXT;

-- CreateIndex
CREATE INDEX "Message_chatId_idx" ON "Message"("chatId");

-- CreateIndex
CREATE INDEX "Message_fromId_idx" ON "Message"("fromId");

-- CreateIndex
CREATE INDEX "Message_createdAt_idx" ON "Message"("createdAt");

-- AddForeignKey
ALTER TABLE "Chat" ADD CONSTRAINT "Chat_iconId_fkey" FOREIGN KEY ("iconId") REFERENCES "Attachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
