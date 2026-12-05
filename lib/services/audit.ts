import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../db/prisma";

export interface AuditInput {
  actorId?: number | null;
  source: "USER" | "ADMIN" | "SYSTEM";
  action: string;
  entity?: string;
  entityId?: number | string;
  metadata?: Prisma.InputJsonObject;
  ipAddress?: string | null;
}

async function getEntitySnapshot(entity?: string, entityId?: number | string) {
  if (!entity || entityId === undefined) return null;
  const id = Number(entityId);
  if (!Number.isInteger(id) || id <= 0) return null;

  switch (entity) {
    case "User":
      return prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, avatarId: true, avatar: { select: { id: true, fileName: true, mimeType: true, fileSize: true } }, role: true, status: true, isBanned: true, bannedAt: true, bannedReason: true, createdAt: true } });
    case "Chat":
      return prisma.chat.findUnique({ where: { id }, select: { id: true, name: true, description: true, iconId: true, icon: { select: { id: true, fileName: true, mimeType: true, fileSize: true } }, visibility: true, kind: true, creatorId: true, createdAt: true, updatedAt: true, members: { select: { role: true, joinedAt: true, user: { select: { id: true, name: true, email: true } } } } } });
    case "Message":
      return prisma.message.findUnique({ where: { id }, select: { id: true, text: true, chatId: true, fromId: true, createdAt: true, editedAt: true, from: { select: { id: true, name: true, email: true } }, attachments: { select: { id: true, fileName: true, mimeType: true, fileSize: true } }, reactions: { select: { emoji: true, user: { select: { id: true, name: true } } } } } });
    case "Attachment":
      return prisma.attachment.findUnique({ where: { id }, select: { id: true, fileName: true, fileSize: true, mimeType: true, uploaderId: true, uploadedAt: true } });
    case "FriendRequest":
      return prisma.friendRequest.findUnique({ where: { id }, select: { id: true, status: true, createdAt: true, updatedAt: true, sender: { select: { id: true, name: true, email: true } }, receiver: { select: { id: true, name: true, email: true } } } });
    case "ChatInvite":
      return prisma.chatInvite.findUnique({ where: { id }, select: { id: true, status: true, createdAt: true, updatedAt: true, chat: { select: { id: true, name: true, visibility: true } }, inviter: { select: { id: true, name: true, email: true } }, invitee: { select: { id: true, name: true, email: true } } } });
    default:
      return null;
  }
}

export async function writeAuditLog(input: AuditInput) {
  const entitySnapshot = await getEntitySnapshot(input.entity, input.entityId);
  const metadata: Prisma.InputJsonObject = {
    ...(input.metadata ?? {}),
    ...(entitySnapshot ? { entitySnapshot: JSON.parse(JSON.stringify(entitySnapshot)) as Prisma.InputJsonValue } : {}),
  };

  return prisma.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      source: input.source,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId === undefined ? undefined : String(input.entityId),
      metadata,
      ipAddress: input.ipAddress,
    },
  });
}

export async function getAuditLogs(take = 100, skip = 0) {
  return prisma.auditLog.findMany({
    take: Number.isFinite(take) ? Math.min(Math.max(Math.trunc(take), 1), 200) : 100,
    skip: Number.isFinite(skip) ? Math.max(Math.trunc(skip), 0) : 0,
    orderBy: { createdAt: "desc" },
    include: { actor: { select: { id: true, name: true, email: true, role: true } } },
  });
}
