import { ChatKind, ChatMemberRole, ChatVisibility, RequestStatus } from "../../generated/prisma/enums";
import { randomBytes } from "crypto";
import { prisma } from "../db/prisma";
import { messageInclude, toMessageDto } from "./message";

const memberInclude = {
  members: {
    include: {
      user: {
        select: {
          id: true, name: true, status: true, role: true, avatarId: true,
          avatar: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } },
        },
      },
    },
    orderBy: { joinedAt: "asc" as const },
  },
};

export async function getChat(id: number) {
  const chat = await prisma.chat.findUnique({
    where: { id },
    include: {
      ...memberInclude,
      icon: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } },
      messages: {
        take: 100,
        orderBy: { createdAt: "desc" },
        include: messageInclude,
      },
      _count: { select: { members: true } },
    },
  });

  return chat ? { ...chat, messages: chat.messages.map(toMessageDto) } : null;
}

export async function getUserChats(userId: number) {
  const chats = await prisma.chat.findMany({
    where: { members: { some: { userId } } },
    include: {
      ...memberInclude,
      icon: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } },
      messages: {
        take: 1,
        orderBy: { createdAt: "desc" },
        include: messageInclude,
      },
      _count: { select: { members: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return chats.map((chat) => ({ ...chat, messages: chat.messages.map(toMessageDto) }));
}

export async function discoverPublicChats(userId: number, query = "") {
  return prisma.chat.findMany({
    where: {
      visibility: ChatVisibility.PUBLIC,
      kind: ChatKind.GROUP,
      members: { none: { userId } },
      ...(query.trim() ? { name: { contains: query.trim(), mode: "insensitive" as const } } : {}),
    },
    include: {
      icon: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } },
      _count: { select: { members: true, messages: true } },
      createdBy: { select: { id: true, name: true } },
    },
    take: 50,
    orderBy: { updatedAt: "desc" },
  });
}

export async function createChat(
  userId: number,
  input: { name: string; description?: string; visibility: ChatVisibility },
) {
  const visibility = input.visibility ?? ChatVisibility.PRIVATE;
  return prisma.chat.create({
    data: {
      name: input.name.trim(),
      description: input.description?.trim() || null,
      visibility,
      kind: ChatKind.GROUP,
      inviteCode: visibility === ChatVisibility.PUBLIC ? randomBytes(9).toString("base64url") : null,
      creatorId: userId,
      members: {
        create: { userId, role: ChatMemberRole.OWNER },
      },
    },
    include: {
      ...memberInclude,
      icon: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } },
    },
  });
}

export async function createDirectChat(userId: number, friendId: number) {
  if (userId === friendId) throw new Error("Нельзя создать диалог с самим собой");
  const friendship = await prisma.friendship.findUnique({
    where: { userId_friendId: { userId, friendId } },
    include: { friend: { select: { name: true } } },
  });
  if (!friendship) throw new Error("Личные диалоги доступны только между друзьями");
  const directKey = [userId, friendId].sort((a, b) => a - b).join(":");
  const chat = await prisma.chat.upsert({
    where: { directKey },
    create: {
      name: friendship.friend.name,
      creatorId: userId,
      visibility: ChatVisibility.PRIVATE,
      kind: ChatKind.DIRECT,
      directKey,
      members: {
        create: [
          { userId, role: ChatMemberRole.OWNER },
          { userId: friendId, role: ChatMemberRole.MEMBER, addedById: userId },
        ],
      },
    },
    update: {},
    include: {
      ...memberInclude,
      icon: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } },
      messages: { take: 100, orderBy: { createdAt: "desc" }, include: messageInclude },
      _count: { select: { members: true } },
    },
  });

  return { ...chat, messages: chat.messages.map(toMessageDto) };
}

export async function updateChat(
  chatId: number,
  input: { name?: string; description?: string | null; visibility?: ChatVisibility },
) {
  const current = await prisma.chat.findUnique({ where: { id: chatId }, select: { inviteCode: true, kind: true } });
  if (!current) throw new Error("Чат не найден");
  if (current.kind === ChatKind.DIRECT && input.visibility !== undefined) throw new Error("Тип доступа личного диалога нельзя изменить");
  const inviteCode = input.visibility === ChatVisibility.PUBLIC
    ? current.inviteCode ?? randomBytes(9).toString("base64url")
    : input.visibility === ChatVisibility.PRIVATE
      ? null
      : undefined;
  return prisma.chat.update({
    where: { id: chatId },
    data: {
      name: input.name?.trim(),
      description: input.description === undefined ? undefined : input.description?.trim() || null,
      visibility: input.visibility,
      inviteCode,
    },
    include: {
      ...memberInclude,
      icon: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } },
    },
  });
}

export async function setChatAvatar(chatId: number, userId: number, attachmentId: number | null) {
  const current = await prisma.chat.findUnique({
    where: { id: chatId },
    select: { creatorId: true, kind: true, iconId: true },
  });
  if (!current || current.kind !== ChatKind.GROUP) throw new Error("Групповой чат не найден");
  if (current.creatorId !== userId) throw new Error("Только создатель чата может менять его аватар");

  if (attachmentId !== null && attachmentId !== current.iconId) {
    const attachment = await prisma.attachment.findFirst({
      where: {
        id: attachmentId,
        uploaderId: userId,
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

  const chat = await prisma.chat.update({
    where: { id: chatId },
    data: { iconId: attachmentId },
    include: {
      ...memberInclude,
      icon: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } },
    },
  });

  if (current.iconId && current.iconId !== attachmentId) {
    const oldAttachment = await prisma.attachment.findUnique({
      where: { id: current.iconId },
      include: { _count: { select: { messages: true, chats: true } }, avatarFor: { select: { id: true } } },
    });
    if (oldAttachment && !oldAttachment._count.messages && !oldAttachment._count.chats && !oldAttachment.avatarFor) {
      const { removeStoredAttachment } = await import("./attachments");
      await prisma.attachment.delete({ where: { id: current.iconId } }).catch(() => undefined);
      await removeStoredAttachment(oldAttachment.fileKey).catch(() => undefined);
    }
  }

  return chat;
}

export async function joinPublicChat(chatId: number, userId: number) {
  const chat = await prisma.chat.findUnique({ where: { id: chatId } });
  if (!chat || chat.kind !== ChatKind.GROUP || chat.visibility !== ChatVisibility.PUBLIC) throw new Error("Открытый чат не найден");
  return prisma.chatMember.upsert({
    where: { chatId_userId: { chatId, userId } },
    create: { chatId, userId, addedById: userId },
    update: {},
  });
}

export async function joinChatByCode(code: string, userId: number) {
  const chat = await prisma.chat.findUnique({ where: { inviteCode: code } });
  if (!chat || chat.kind !== ChatKind.GROUP || chat.visibility !== ChatVisibility.PUBLIC) throw new Error("Ссылка-приглашение недействительна");
  return prisma.chatMember.upsert({
    where: { chatId_userId: { chatId: chat.id, userId } },
    create: { chatId: chat.id, userId, addedById: userId },
    update: {},
  });
}

export async function createChatInvite(chatId: number, inviterId: number, inviteeId: number) {
  if (inviterId === inviteeId) throw new Error("Нельзя пригласить самого себя");
  const chat = await prisma.chat.findUnique({ where: { id: chatId }, select: { kind: true } });
  if (!chat) throw new Error("Чат не найден");
  if (chat.kind === ChatKind.DIRECT) throw new Error("Для группового общения создайте отдельный чат");
  const [membership, friendship, alreadyMember] = await Promise.all([
    prisma.chatMember.findUnique({ where: { chatId_userId: { chatId, userId: inviterId } } }),
    prisma.friendship.findUnique({ where: { userId_friendId: { userId: inviterId, friendId: inviteeId } } }),
    prisma.chatMember.findUnique({ where: { chatId_userId: { chatId, userId: inviteeId } } }),
  ]);
  if (!membership) throw new Error("Приглашать могут только участники чата");
  if (alreadyMember) throw new Error("Пользователь уже состоит в чате");

  if (friendship) {
    await prisma.chatMember.create({ data: { chatId, userId: inviteeId, addedById: inviterId } });
    return { added: true, invite: null };
  }

  const invite = await prisma.chatInvite.upsert({
    where: { chatId_inviteeId: { chatId, inviteeId } },
    create: { chatId, inviterId, inviteeId },
    update: { inviterId, status: RequestStatus.PENDING },
    include: {
      chat: { select: { id: true, name: true, visibility: true, icon: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } } } },
      inviter: { select: { id: true, name: true } },
    },
  });
  return { added: false, invite };
}

export async function getChatInvites(userId: number) {
  return prisma.chatInvite.findMany({
    where: { inviteeId: userId, status: RequestStatus.PENDING },
    include: {
      chat: { select: { id: true, name: true, visibility: true, icon: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } } } },
      inviter: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function resolveChatInvite(inviteId: number, userId: number, accepted: boolean) {
  const invite = await prisma.chatInvite.findUnique({ where: { id: inviteId } });
  if (!invite || invite.inviteeId !== userId || invite.status !== RequestStatus.PENDING) {
    throw new Error("Приглашение не найдено");
  }
  await prisma.$transaction(async (transaction) => {
    await transaction.chatInvite.update({
      where: { id: inviteId },
      data: { status: accepted ? RequestStatus.ACCEPTED : RequestStatus.DECLINED },
    });
    if (accepted) {
      await transaction.chatMember.upsert({
        where: { chatId_userId: { chatId: invite.chatId, userId } },
        create: { chatId: invite.chatId, userId, addedById: invite.inviterId },
        update: {},
      });
    }
  });
  return { success: true };
}

export async function removeChatMember(chatId: number, userId: number) {
  return prisma.chatMember.deleteMany({ where: { chatId, userId } });
}

export async function setChatMemberRole(chatId: number, userId: number, role: ChatMemberRole) {
  return prisma.chatMember.update({
    where: { chatId_userId: { chatId, userId } },
    data: { role },
  });
}

export async function deleteChat(chatId: number) {
  return prisma.chat.delete({ where: { id: chatId } });
}

export async function isChatMember(chatId: number, userId: number) {
  return Boolean(await prisma.chatMember.findUnique({ where: { chatId_userId: { chatId, userId } } }));
}

export async function getChatMember(chatId: number, userId: number) {
  return prisma.chatMember.findUnique({ where: { chatId_userId: { chatId, userId } } });
}

export async function getChatMessages(chatId: number, take = 50, cursor?: number) {
  const messages = await prisma.message.findMany({
    where: { chatId },
    take: Number.isFinite(take) ? Math.min(Math.max(Math.trunc(take), 1), 100) : 50,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: { createdAt: "desc" },
    include: messageInclude,
  });
  return messages.reverse().map(toMessageDto);
}


export async function getChatMemberIds(chatId: number) {
  const members = await prisma.chatMember.findMany({
    where: { chatId },
    select: { userId: true },
  });
  return members.map((member) => member.userId);
}
