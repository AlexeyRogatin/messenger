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
      visibility: { in: [ChatVisibility.PUBLIC, ChatVisibility.REQUEST] },
      kind: ChatKind.GROUP,
      members: { none: { userId } },
      ...(query.trim() ? { name: { contains: query.trim(), mode: "insensitive" as const } } : {}),
    },
    include: {
      icon: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } },
      _count: { select: { members: true, messages: true } },
      createdBy: { select: { id: true, name: true } },
      joinRequests: { where: { userId }, select: { status: true }, take: 1 },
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
      inviteCode: randomBytes(18).toString("base64url"),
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
  const inviteCode = current.kind === ChatKind.GROUP
    ? current.inviteCode ?? randomBytes(18).toString("base64url")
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

export async function requestToJoinChat(chatId: number, userId: number) {
  const chat = await prisma.chat.findUnique({
    where: { id: chatId },
    select: { id: true, kind: true, visibility: true, creatorId: true },
  });
  if (!chat || chat.kind !== ChatKind.GROUP || chat.visibility === ChatVisibility.PRIVATE) {
    throw new Error("Чат не найден или доступен только по приглашению");
  }

  const currentMembership = await prisma.chatMember.findUnique({
    where: { chatId_userId: { chatId, userId } },
  });
  if (currentMembership) return { joined: true as const, alreadyMember: true, membership: currentMembership, request: null };

  if (chat.visibility === ChatVisibility.PUBLIC) {
    const membership = await prisma.chatMember.upsert({
      where: { chatId_userId: { chatId, userId } },
      create: { chatId, userId, addedById: userId },
      update: {},
    });
    return { joined: true as const, alreadyMember: false, membership, request: null };
  }

  const request = await prisma.chatJoinRequest.upsert({
    where: { chatId_userId: { chatId, userId } },
    create: { chatId, userId, status: RequestStatus.PENDING },
    update: { status: RequestStatus.PENDING, createdAt: new Date() },
    include: { user: { select: { id: true, name: true, email: true, status: true, avatarId: true, avatar: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } } } } },
  });
  return { joined: false as const, alreadyMember: false, membership: null, request };
}

export async function joinChatByCode(code: string, userId: number) {
  const chat = await prisma.chat.findUnique({ where: { inviteCode: code } });
  if (!chat || chat.kind !== ChatKind.GROUP) throw new Error("Ссылка-приглашение недействительна");

  if (chat.visibility === ChatVisibility.REQUEST) {
    return requestToJoinChat(chat.id, userId);
  }

  const existingMembership = await prisma.chatMember.findUnique({
    where: { chatId_userId: { chatId: chat.id, userId } },
  });
  if (existingMembership) {
    return { joined: true as const, alreadyMember: true, membership: existingMembership, request: null };
  }
  const membership = await prisma.chatMember.upsert({
    where: { chatId_userId: { chatId: chat.id, userId } },
    create: { chatId: chat.id, userId, addedById: userId },
    update: {},
  });
  return { joined: true as const, alreadyMember: false, membership, request: null };
}

export async function createChatInvite(chatId: number, inviterId: number, inviteeId: number) {
  if (inviterId === inviteeId) throw new Error("Нельзя пригласить самого себя");
  const chat = await prisma.chat.findUnique({
    where: { id: chatId },
    select: { kind: true, visibility: true },
  });
  if (!chat) throw new Error("Чат не найден");
  if (chat.kind === ChatKind.DIRECT) throw new Error("Для группового общения создайте отдельный чат");

  const [membership, friendship, alreadyMember, existingInvite] = await Promise.all([
    prisma.chatMember.findUnique({ where: { chatId_userId: { chatId, userId: inviterId } } }),
    prisma.friendship.findUnique({ where: { userId_friendId: { userId: inviterId, friendId: inviteeId } } }),
    prisma.chatMember.findUnique({ where: { chatId_userId: { chatId, userId: inviteeId } } }),
    prisma.chatInvite.findUnique({ where: { chatId_inviteeId: { chatId, inviteeId } } }),
  ]);
  if (!membership) throw new Error("Приглашать могут только участники чата");
  if (alreadyMember) throw new Error("Пользователь уже состоит в чате");

  const instantJoin = chat.visibility !== ChatVisibility.REQUEST && (
    Boolean(friendship) ||
    chat.visibility === ChatVisibility.PUBLIC ||
    existingInvite?.status === RequestStatus.PENDING ||
    existingInvite?.status === RequestStatus.ACCEPTED
  );

  if (instantJoin) {
    const added = await prisma.$transaction(async (transaction) => {
      const member = await transaction.chatMember.upsert({
        where: { chatId_userId: { chatId, userId: inviteeId } },
        create: { chatId, userId: inviteeId, addedById: inviterId },
        update: {},
      });
      if (existingInvite?.status === RequestStatus.PENDING) {
        await transaction.chatInvite.update({
          where: { id: existingInvite.id },
          data: { status: RequestStatus.ACCEPTED },
        });
      }
      return member;
    });
    return { added: true, membership: added, invite: null };
  }

  const invite = await prisma.chatInvite.upsert({
    where: { chatId_inviteeId: { chatId, inviteeId } },
    create: { chatId, inviterId, inviteeId },
    update: { inviterId, status: RequestStatus.PENDING, createdAt: new Date() },
    include: {
      chat: { select: { id: true, name: true, visibility: true, icon: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } } } },
      inviter: { select: { id: true, name: true } },
    },
  });
  return { added: false, membership: null, invite };
}

export async function getChatJoinRequests(chatId: number, creatorId: number) {
  const chat = await prisma.chat.findUnique({
    where: { id: chatId },
    select: { creatorId: true, kind: true, visibility: true },
  });
  if (!chat || chat.creatorId !== creatorId || chat.kind !== ChatKind.GROUP || chat.visibility !== ChatVisibility.REQUEST) {
    throw new Error("Нет доступа к заявкам этого чата");
  }
  return prisma.chatJoinRequest.findMany({
    where: { chatId, status: RequestStatus.PENDING },
    include: {
      user: { select: { id: true, name: true, email: true, status: true, avatarId: true, avatar: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } } } },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function resolveChatJoinRequest(requestId: number, creatorId: number, accepted: boolean) {
  const request = await prisma.chatJoinRequest.findUnique({
    where: { id: requestId },
    include: { chat: { select: { id: true, creatorId: true, visibility: true } } },
  });
  if (!request || request.chat.creatorId !== creatorId || request.chat.visibility !== ChatVisibility.REQUEST || request.status !== RequestStatus.PENDING) {
    throw new Error("Заявка не найдена или уже обработана");
  }

  return prisma.$transaction(async (transaction) => {
    await transaction.chatJoinRequest.update({
      where: { id: requestId },
      data: { status: accepted ? RequestStatus.ACCEPTED : RequestStatus.DECLINED },
    });
    if (accepted) {
      return transaction.chatMember.upsert({
        where: { chatId_userId: { chatId: request.chatId, userId: request.userId } },
        create: { chatId: request.chatId, userId: request.userId, addedById: creatorId },
        update: {},
      });
    }
    return null;
  });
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
  const invite = await prisma.chatInvite.findUnique({
    where: { id: inviteId },
    include: { chat: { select: { visibility: true } } },
  });
  if (!invite || invite.inviteeId !== userId || invite.status !== RequestStatus.PENDING) {
    throw new Error("Приглашение не найдено");
  }

  const requiresApproval = accepted && invite.chat.visibility === ChatVisibility.REQUEST;
  await prisma.$transaction(async (transaction) => {
    await transaction.chatInvite.update({
      where: { id: inviteId },
      data: { status: accepted ? RequestStatus.ACCEPTED : RequestStatus.DECLINED },
    });
    if (accepted && requiresApproval) {
      await transaction.chatJoinRequest.upsert({
        where: { chatId_userId: { chatId: invite.chatId, userId } },
        create: { chatId: invite.chatId, userId, status: RequestStatus.PENDING },
        update: { status: RequestStatus.PENDING, createdAt: new Date() },
      });
    } else if (accepted) {
      await transaction.chatMember.upsert({
        where: { chatId_userId: { chatId: invite.chatId, userId } },
        create: { chatId: invite.chatId, userId, addedById: invite.inviterId },
        update: {},
      });
    }
  });
  return { success: true, joined: accepted && !requiresApproval, requested: requiresApproval };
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
