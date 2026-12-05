CREATE TYPE "ChatVisibility" AS ENUM ('PUBLIC', 'PRIVATE');
CREATE TYPE "ChatKind" AS ENUM ('GROUP', 'DIRECT');
CREATE TYPE "ChatMemberRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');
CREATE TYPE "RequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

DROP INDEX "Message_chatId_idx";
DROP INDEX "Message_createdAt_idx";
CREATE INDEX "Message_chatId_createdAt_idx" ON "Message"("chatId", "createdAt");

ALTER TABLE "User" ADD COLUMN "lastSeenAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Message" DROP CONSTRAINT "Message_chatId_fkey";
ALTER TABLE "Message" ADD CONSTRAINT "Message_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "Chat"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Chat" ADD COLUMN "visibility" "ChatVisibility" NOT NULL DEFAULT 'PRIVATE';
ALTER TABLE "Chat" ADD COLUMN "kind" "ChatKind" NOT NULL DEFAULT 'GROUP';
ALTER TABLE "Chat" ADD COLUMN "directKey" TEXT;
ALTER TABLE "Chat" ADD COLUMN "inviteCode" TEXT;

CREATE TABLE "ChatMember" (
  "id" SERIAL NOT NULL,
  "chatId" INTEGER NOT NULL,
  "userId" INTEGER NOT NULL,
  "role" "ChatMemberRole" NOT NULL DEFAULT 'MEMBER',
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "addedById" INTEGER,
  CONSTRAINT "ChatMember_pkey" PRIMARY KEY ("id")
);

INSERT INTO "ChatMember" ("chatId", "userId", "role", "joinedAt")
SELECT "A", "B", CASE WHEN "Chat"."creatorId" = "B" THEN 'OWNER'::"ChatMemberRole" ELSE 'MEMBER'::"ChatMemberRole" END, CURRENT_TIMESTAMP
FROM "_UserChats"
JOIN "Chat" ON "Chat"."id" = "_UserChats"."A";

INSERT INTO "ChatMember" ("chatId", "userId", "role", "joinedAt")
SELECT "Chat"."id", "Chat"."creatorId", 'OWNER'::"ChatMemberRole", CURRENT_TIMESTAMP
FROM "Chat"
WHERE NOT EXISTS (
  SELECT 1 FROM "ChatMember"
  WHERE "ChatMember"."chatId" = "Chat"."id" AND "ChatMember"."userId" = "Chat"."creatorId"
);

CREATE TABLE "FriendRequest" (
  "id" SERIAL NOT NULL,
  "senderId" INTEGER NOT NULL,
  "receiverId" INTEGER NOT NULL,
  "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FriendRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Friendship" (
  "id" SERIAL NOT NULL,
  "userId" INTEGER NOT NULL,
  "friendId" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Friendship_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ChatInvite" (
  "id" SERIAL NOT NULL,
  "chatId" INTEGER NOT NULL,
  "inviterId" INTEGER NOT NULL,
  "inviteeId" INTEGER NOT NULL,
  "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ChatInvite_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AuditLog" (
  "id" SERIAL NOT NULL,
  "actorId" INTEGER,
  "source" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "entity" TEXT,
  "entityId" TEXT,
  "metadata" JSONB,
  "ipAddress" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Chat_inviteCode_key" ON "Chat"("inviteCode");
CREATE UNIQUE INDEX "Chat_directKey_key" ON "Chat"("directKey");
CREATE INDEX "Chat_visibility_createdAt_idx" ON "Chat"("visibility", "createdAt");
CREATE UNIQUE INDEX "ChatMember_chatId_userId_key" ON "ChatMember"("chatId", "userId");
CREATE INDEX "ChatMember_userId_joinedAt_idx" ON "ChatMember"("userId", "joinedAt");
CREATE UNIQUE INDEX "FriendRequest_senderId_receiverId_key" ON "FriendRequest"("senderId", "receiverId");
CREATE INDEX "FriendRequest_receiverId_status_createdAt_idx" ON "FriendRequest"("receiverId", "status", "createdAt");
CREATE INDEX "FriendRequest_senderId_status_createdAt_idx" ON "FriendRequest"("senderId", "status", "createdAt");
CREATE UNIQUE INDEX "Friendship_userId_friendId_key" ON "Friendship"("userId", "friendId");
CREATE INDEX "Friendship_friendId_idx" ON "Friendship"("friendId");
CREATE UNIQUE INDEX "ChatInvite_chatId_inviteeId_key" ON "ChatInvite"("chatId", "inviteeId");
CREATE INDEX "ChatInvite_inviteeId_status_createdAt_idx" ON "ChatInvite"("inviteeId", "status", "createdAt");
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

ALTER TABLE "ChatMember" ADD CONSTRAINT "ChatMember_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "Chat"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatMember" ADD CONSTRAINT "ChatMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatMember" ADD CONSTRAINT "ChatMember_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FriendRequest" ADD CONSTRAINT "FriendRequest_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FriendRequest" ADD CONSTRAINT "FriendRequest_receiverId_fkey" FOREIGN KEY ("receiverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_friendId_fkey" FOREIGN KEY ("friendId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatInvite" ADD CONSTRAINT "ChatInvite_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "Chat"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatInvite" ADD CONSTRAINT "ChatInvite_inviterId_fkey" FOREIGN KEY ("inviterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatInvite" ADD CONSTRAINT "ChatInvite_inviteeId_fkey" FOREIGN KEY ("inviteeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

DROP TABLE "_UserChats";
