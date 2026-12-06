import { prisma } from "../db/prisma";
import type { Prisma } from "../../generated/prisma/client";
import type { ChatSystemEventDto, MessageDto } from "../contracts";
import { removeStoredAttachment } from "./attachments";

function parseChatSystemEvent(value: Prisma.JsonValue | null): ChatSystemEventDto | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;

  const kind = value.kind;
  const actorId = value.actorId;
  const actorName = value.actorName;
  const targetId = value.targetId;
  const targetName = value.targetName;

  if (
    (kind !== "MEMBER_ADDED" && kind !== "MEMBER_LEFT" && kind !== "MEMBER_REMOVED") ||
    typeof actorId !== "number" || !Number.isSafeInteger(actorId) ||
    typeof actorName !== "string" ||
    typeof targetId !== "number" || !Number.isSafeInteger(targetId) ||
    typeof targetName !== "string"
  ) {
    return null;
  }

  return { kind, actorId, actorName, targetId, targetName };
}

export function toMessageDto<T extends { systemEvent: Prisma.JsonValue | null }>(
  message: T,
): Omit<T, "systemEvent"> & { systemEvent: MessageDto["systemEvent"] } {
  return {
    ...message,
    systemEvent: parseChatSystemEvent(message.systemEvent),
  };
}

export const messageInclude = {
  from: { select: { id: true, name: true, status: true, avatarId: true, avatar: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } } } },
  seenBy: { select: { id: true, name: true } },
  attachments: {
    select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true },
  },
  reactions: {
    select: { emoji: true, userId: true },
    orderBy: { createdAt: "asc" as const },
  },
};

export async function createMessage(
  chatId: number,
  userId: number,
  input: { text: string; attachments?: number[] },
) {
  const text = input.text.trim();
  const requestedAttachmentIds = input.attachments ?? [];
  if (requestedAttachmentIds.some((id) => !Number.isInteger(id) || id <= 0)) {
    throw new Error("Некорректный идентификатор вложения");
  }
  const attachmentIds = [...new Set(requestedAttachmentIds)];
  if (!text && !attachmentIds.length) throw new Error("Сообщение не может быть пустым");
  if (text.length > 10000) throw new Error("Сообщение слишком длинное");
  if (attachmentIds.length > 10) throw new Error("Можно прикрепить не более 10 файлов");

  return prisma.$transaction(async (transaction) => {
    if (attachmentIds.length) {
      const availableCount = await transaction.attachment.count({
        where: {
          id: { in: attachmentIds },
          uploaderId: userId,
          isUploaded: true,
          messages: { none: {} },
          chats: { none: {} },
          avatarFor: { is: null },
        },
      });
      if (availableCount !== attachmentIds.length) {
        throw new Error("Вложение не найдено, уже используется или принадлежит другому пользователю");
      }
    }

    const message = await transaction.message.create({
      data: {
        text,
        chatId,
        fromId: userId,
        attachments: attachmentIds.length
          ? { connect: attachmentIds.map((id) => ({ id })) }
          : undefined,
      },
      include: messageInclude,
    });
    await transaction.chat.update({ where: { id: chatId }, data: { updatedAt: new Date() } });
    return toMessageDto(message);
  });
}


export async function createChatMembershipMessage(
  chatId: number,
  actorId: number,
  targetId: number,
  action: "ADDED" | "LEFT" | "REMOVED",
) {
  const chat = await prisma.chat.findUnique({ where: { id: chatId }, select: { kind: true } });
  if (!chat || chat.kind !== "GROUP") return null;

  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set([actorId, targetId])] } },
    select: { id: true, name: true },
  });
  const actor = users.find((user) => user.id === actorId);
  const target = users.find((user) => user.id === targetId);
  if (!actor || !target) return null;

  const kind = action === "LEFT" ? "MEMBER_LEFT" : action === "REMOVED" ? "MEMBER_REMOVED" : "MEMBER_ADDED";
  const text = action === "ADDED"
    ? actorId === targetId ? `${target.name} присоединился к чату` : `${actor.name} добавил(а) ${target.name} в чат`
    : action === "LEFT"
      ? `${target.name} покинул(а) чат`
      : `${actor.name} удалил(а) ${target.name} из чата`;
  const message = await prisma.$transaction(async (transaction) => {
    const created = await transaction.message.create({
      data: {
        chatId,
        fromId: actorId,
        text,
        isSystem: true,
        systemEvent: {
          kind,
          actorId,
          actorName: actor.name,
          targetId,
          targetName: target.name,
        },
      },
      include: messageInclude,
    });
    await transaction.chat.update({ where: { id: chatId }, data: { updatedAt: new Date() } });
    return created;
  });
  return toMessageDto(message);
}

export async function updateMessage(
  messageId: number,
  userId: number,
  chatId: number,
  input: { text: string; attachments?: number[] },
) {
  const normalizedText = input.text.trim();
  const requestedIds = input.attachments;
  if (normalizedText.length > 10000) throw new Error("Сообщение слишком длинное");
  if (requestedIds && requestedIds.length > 10) throw new Error("Можно прикрепить не более 10 файлов");

  return prisma.$transaction(async (transaction) => {
    const existing = await transaction.message.findFirst({
      where: { id: messageId, chatId, fromId: userId },
      select: { id: true, isSystem: true, attachments: { select: { id: true } } },
    });
    if (!existing || existing.isSystem) throw new Error("Сообщение не найдено или принадлежит другому пользователю");

    const attachmentIds = requestedIds === undefined
      ? existing.attachments.map(({ id }) => id)
      : [...new Set(requestedIds)];
    if (attachmentIds.some((id) => !Number.isInteger(id) || id <= 0)) {
      throw new Error("Некорректный идентификатор вложения");
    }
    if (!normalizedText && !attachmentIds.length) throw new Error("Сообщение не может быть пустым");

    if (attachmentIds.length) {
      const available = await transaction.attachment.findMany({
        where: {
          id: { in: attachmentIds },
          uploaderId: userId,
          isUploaded: true,
          avatarFor: { is: null },
          OR: [
            { messages: { none: {} }, chats: { none: {} } },
            { messages: { some: { id: messageId } } },
          ],
        },
        select: { id: true },
      });
      if (available.length !== attachmentIds.length) {
        throw new Error("Вложение не найдено, уже используется или принадлежит другому пользователю");
      }
    }

    const updated = await transaction.message.update({
      where: { id: messageId },
      data: {
        text: normalizedText,
        editedAt: new Date(),
        attachments: { set: attachmentIds.map((id) => ({ id })) },
      },
      include: messageInclude,
    });

    const removedIds = existing.attachments.map(({ id }) => id).filter((id) => !attachmentIds.includes(id));
    const unused = removedIds.length ? await transaction.attachment.findMany({
      where: { id: { in: removedIds }, messages: { none: {} }, chats: { none: {} }, avatarFor: { is: null } },
      select: { id: true, fileKey: true },
    }) : [];
    if (unused.length) {
      await transaction.attachment.deleteMany({ where: { id: { in: unused.map(({ id }) => id) } } });
    }

    return { message: toMessageDto(updated), fileKeys: unused.map(({ fileKey }) => fileKey) };
  }).then(async ({ message, fileKeys }) => {
    await Promise.allSettled(fileKeys.map(removeStoredAttachment));
    return message;
  });
}

export async function deleteMessage(messageId: number, userId: number, chatId: number) {
  const result = await prisma.$transaction(async (transaction) => {
    const message = await transaction.message.findFirst({
      where: { id: messageId, chatId, fromId: userId },
      select: {
        id: true,
        chatId: true,
        text: true,
        isSystem: true,
        attachments: { select: { id: true, fileName: true, fileSize: true, mimeType: true } },
      },
    });
    if (!message || message.isSystem) return null;

    await transaction.message.delete({ where: { id: messageId } });

    const attachmentIds = message.attachments.map((attachment) => attachment.id);
    const unusedAttachments = attachmentIds.length
      ? await transaction.attachment.findMany({
        where: {
          id: { in: attachmentIds },
          messages: { none: {} },
          chats: { none: {} },
          avatarFor: { is: null },
        },
        select: { id: true, fileKey: true },
      })
      : [];

    if (unusedAttachments.length) {
      await transaction.attachment.deleteMany({ where: { id: { in: unusedAttachments.map((item) => item.id) } } });
    }

    return { message, fileKeys: unusedAttachments.map((item) => item.fileKey) };
  });

  if (!result) throw new Error("Сообщение не найдено или принадлежит другому пользователю");
  await Promise.allSettled(result.fileKeys.map(removeStoredAttachment));
  return result.message;
}

export async function toggleMessageReaction(
  messageId: number,
  chatId: number,
  userId: number,
  emoji: string,
) {
  const normalizedEmoji = emoji.trim();
  if (!normalizedEmoji || Array.from(normalizedEmoji).length > 8) {
    throw new Error("Некорректная реакция");
  }

  return prisma.$transaction(async (transaction) => {
    const message = await transaction.message.findFirst({
      where: { id: messageId, chatId },
      select: { id: true, isSystem: true },
    });
    if (!message || message.isSystem) throw new Error("Сообщение не найдено");

    const uniqueKey = {
      messageId_userId_emoji: {
        messageId,
        userId,
        emoji: normalizedEmoji,
      },
    };
    const existing = await transaction.messageReaction.findUnique({ where: uniqueKey });
    const added = !existing;

    if (existing) {
      await transaction.messageReaction.delete({ where: uniqueKey });
    } else {
      await transaction.messageReaction.create({
        data: { messageId, userId, emoji: normalizedEmoji },
      });
    }

    const reactions = await transaction.messageReaction.findMany({
      where: { messageId },
      select: { emoji: true, userId: true },
      orderBy: { createdAt: "asc" },
    });

    return { reactions, added, emoji: normalizedEmoji };
  });
}

export async function markMessagesRead(chatId: number, userId: number) {
  const unseen = await prisma.message.findMany({
    where: { chatId, fromId: { not: userId }, seenBy: { none: { id: userId } } },
    select: { id: true },
  });
  if (!unseen.length) return { count: 0, messageIds: [] as number[] };

  await prisma.$transaction(unseen.map((message) =>
    prisma.message.update({
      where: { id: message.id },
      data: { seenBy: { connect: { id: userId } } },
    }),
  ));

  return { count: unseen.length, messageIds: unseen.map((message) => message.id) };
}
