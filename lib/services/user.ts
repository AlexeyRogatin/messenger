import { Status } from "../../generated/prisma/enums";
import type { User } from "../../generated/prisma/client";
import { prisma } from "../db/prisma";
import type { UserDto } from "../contracts";

const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  avatarId: true,
  avatar: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } },
  status: true,
  role: true,
  lastSeenAt: true,
  createdAt: true,
} as const;

export async function getUserById(id: number) {
  return prisma.user.findUnique({
    where: { id },
    select: publicUserSelect,
  });
}

export async function getUserModerationById(id: number) {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      role: true,
      isBanned: true,
      bannedReason: true,
    },
  });
}

export async function getUserWithPassword(email: string): Promise<User | null> {
  return prisma.user.findUnique({ where: { email: email.toLowerCase() } });
}

export async function getUserSessionById(id: number) {
  return prisma.user.findUnique({ where: { id }, select: { id: true, name: true, sessionVersion: true, isBanned: true } });
}

export async function revokeUserSessions(id: number) {
  return prisma.user.update({
    where: { id },
    data: { sessionVersion: { increment: 1 }, status: Status.OFFLINE, lastSeenAt: new Date() },
    select: { id: true, sessionVersion: true },
  });
}

export async function searchUsers(query: string, currentUserId: number, take = 30) {
  const normalized = query.trim();
  if (normalized.length < 2) return [];
  return prisma.user.findMany({
    where: {
      id: { not: currentUserId },
      isBanned: false,
      OR: [
        { name: { contains: normalized, mode: "insensitive" } },
        { email: { contains: normalized, mode: "insensitive" } },
      ],
    },
    select: publicUserSelect,
    take: Math.min(Math.max(take, 1), 50),
    orderBy: { name: "asc" },
  });
}

export async function createUser(input: {
  email: string;
  password: string;
  name: string;
}): Promise<UserDto> {
  return prisma.user.create({
    data: {
      email: input.email.toLowerCase(),
      password: input.password,
      name: input.name.trim(),
      role: "USER",
    },
    select: publicUserSelect,
  });
}

export async function updateUserProfile(
  id: number,
  input: { name?: string; status?: Status; avatarAttachmentId?: number | null },
) {
  const previous = await prisma.user.findUnique({ where: { id }, select: { avatarId: true } });
  if (!previous) throw new Error("Пользователь не найден");

  if (input.avatarAttachmentId !== undefined && input.avatarAttachmentId !== null && input.avatarAttachmentId !== previous.avatarId) {
    const attachment = await prisma.attachment.findFirst({
      where: {
        id: input.avatarAttachmentId,
        uploaderId: id,
        isUploaded: true,
        mimeType: { in: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"] },
        messages: { none: {} },
        chats: { none: {} },
        avatarFor: { is: null },
      },
      select: { id: true },
    });
    if (!attachment) throw new Error("Аватар должен быть новым загруженным изображением, принадлежащим вам");
  }

  const user = await prisma.user.update({
    where: { id },
    data: {
      name: input.name,
      status: input.status,
      ...(input.avatarAttachmentId !== undefined ? { avatarId: input.avatarAttachmentId } : {}),
    },
    select: publicUserSelect,
  });

  if (input.avatarAttachmentId !== undefined && previous.avatarId && previous.avatarId !== input.avatarAttachmentId) {
    await deleteUnusedAvatarAttachment(previous.avatarId);
  }

  return user;
}

async function deleteUnusedAvatarAttachment(attachmentId: number) {
  const attachment = await prisma.attachment.findUnique({
    where: { id: attachmentId },
    include: {
      _count: { select: { messages: true, chats: true } },
      avatarFor: { select: { id: true } },
    },
  });
  if (!attachment || attachment._count.messages || attachment._count.chats || attachment.avatarFor) return;
  const { removeStoredAttachment } = await import("./attachments");
  await prisma.attachment.delete({ where: { id: attachmentId } }).catch(() => undefined);
  await removeStoredAttachment(attachment.fileKey).catch(() => undefined);
}

export async function updateUserPresence(id: number, status: Status) {
  return prisma.user.update({
    where: { id },
    data: {
      status,
      lastSeenAt: status === Status.OFFLINE ? new Date() : undefined,
    },
    select: publicUserSelect,
  });
}

export async function setUserBannedStatus(id: number, isBanned: boolean, reason?: string) {
  return prisma.user.update({
    where: { id },
    data: {
      isBanned,
      bannedAt: isBanned ? new Date() : null,
      bannedReason: isBanned ? reason?.trim().slice(0, 250) || null : null,
      sessionVersion: { increment: 1 },
      status: Status.OFFLINE,
      lastSeenAt: new Date(),
    },
    select: { id: true, isBanned: true, bannedAt: true, bannedReason: true },
  });
}

export async function getAdminUsers(query: string, take = 50) {
  const normalized = query.trim();
  return prisma.user.findMany({
    where: normalized
      ? {
          OR: [
            { name: { contains: normalized, mode: "insensitive" } },
            { email: { contains: normalized, mode: "insensitive" } },
          ],
        }
      : {},
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      isBanned: true,
      bannedAt: true,
      bannedReason: true,
    },
    take: Math.min(Math.max(take, 1), 100),
    orderBy: { name: "asc" },
  });
}

export async function getUserStats() {
  const [users, online, chats, messages] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { status: { in: [Status.ONLINE, Status.AWAY] } } }),
    prisma.chat.count(),
    prisma.message.count(),
  ]);
  return { users, online, chats, messages };
}
