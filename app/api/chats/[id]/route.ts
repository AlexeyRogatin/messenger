import { NextRequest, NextResponse } from "next/server";
import { deleteChat, getChat, getChatMember, setChatAvatar, updateChat } from "@/lib/services/chat";
import { getRequestUserId, getRequestIp } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";
import { prisma } from "@/lib/db/prisma";
import { notifySocketKick, notifySocketChatUpdated } from "@/lib/server/socket-admin";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const chatId = Number(id);
  if (!Number.isInteger(chatId)) return NextResponse.json({ error: "Чат не найден" }, { status: 404 });
  const membership = await getChatMember(chatId, userId);
  const chat = await getChat(chatId);
  if (!chat || !membership) return NextResponse.json({ error: "Чат не найден" }, { status: 404 });
  return NextResponse.json({ chat: { ...chat, messages: [...chat.messages].reverse(), memberCount: chat._count.members } });
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const chatId = Number(id);
  const membership = await getChatMember(chatId, userId);
  if (!membership || (membership.role !== "OWNER" && membership.role !== "ADMIN")) return NextResponse.json({ error: "Недостаточно прав" }, { status: 403 });
  const body = await request.json();
  const hasIconUpdate = Object.prototype.hasOwnProperty.call(body, "iconAttachmentId");
  const iconAttachmentId = hasIconUpdate ? body.iconAttachmentId === null ? null : Number(body.iconAttachmentId) : undefined;
  if (hasIconUpdate && iconAttachmentId !== undefined && iconAttachmentId !== null && (!Number.isSafeInteger(iconAttachmentId) || iconAttachmentId <= 0)) {
    return NextResponse.json({ error: "Некорректный идентификатор аватара" }, { status: 400 });
  }
  if (hasIconUpdate) {
    const currentChat = await prisma.chat.findUnique({ where: { id: chatId }, select: { creatorId: true, kind: true, iconId: true } });
    if (!currentChat || currentChat.kind !== "GROUP") return NextResponse.json({ error: "Групповой чат не найден" }, { status: 404 });
    if (currentChat.creatorId !== userId) return NextResponse.json({ error: "Менять аватар чата может только его создатель" }, { status: 403 });
    if (iconAttachmentId !== null && iconAttachmentId !== undefined && iconAttachmentId !== currentChat.iconId) {
      const attachment = await prisma.attachment.findFirst({
        where: {
          id: iconAttachmentId,
          uploaderId: userId,
          isUploaded: true,
          mimeType: { in: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"] },
          messages: { none: {} },
          chats: { none: {} },
          avatarFor: { is: null },
        },
        select: { id: true },
      });
      if (!attachment) return NextResponse.json({ error: "Аватар должен быть загруженным изображением, принадлежащим вам" }, { status: 400 });
    }
  }
  const input: { name?: string; description?: string | null; visibility?: "PUBLIC" | "PRIVATE" | "REQUEST" } = {};
  if (typeof body.name === "string") {
    const name = body.name.trim();
    if (!name || name.length > 80) return NextResponse.json({ error: "Название должно содержать от 1 до 80 символов" }, { status: 400 });
    input.name = name;
  }
  if (typeof body.description === "string" || body.description === null) input.description = body.description;
  if (body.visibility === "PUBLIC" || body.visibility === "PRIVATE" || body.visibility === "REQUEST") input.visibility = body.visibility;
  const previous = await prisma.chat.findUnique({ where: { id: chatId }, select: { name: true, description: true, visibility: true, icon: { select: { id: true, fileName: true, mimeType: true, fileSize: true } } } });
  if (Object.keys(input).length) await updateChat(chatId, input);
  if (hasIconUpdate) await setChatAvatar(chatId, userId, iconAttachmentId ?? null);
  const updatedChat = await getChat(chatId);
  if (!updatedChat) return NextResponse.json({ error: "Чат не найден" }, { status: 404 });
  const chat = {
    ...updatedChat,
    messages: [...updatedChat.messages].reverse(),
    memberCount: updatedChat._count.members,
  };
  const changes: Record<string, unknown> = Object.fromEntries(Object.entries(input).filter(([key, value]) => previous && value !== previous[key as keyof typeof previous]).map(([key, value]) => [key, { old: previous?.[key as keyof typeof previous] ?? null, new: value }]));
  if (hasIconUpdate && previous?.icon?.id !== (iconAttachmentId ?? null)) {
    changes.icon = {
      old: previous?.icon ? { id: previous.icon.id, fileName: previous.icon.fileName, mimeType: previous.icon.mimeType, fileSize: previous.icon.fileSize } : null,
      new: chat.icon ? { id: chat.icon.id, fileName: chat.icon.fileName, mimeType: chat.icon.mimeType, fileSize: chat.icon.fileSize } : null,
    };
  }
  await Promise.allSettled([
    writeAuditLog({ actorId: userId, source: "USER", action: "chat.updated", entity: "Chat", entityId: chatId, metadata: JSON.parse(JSON.stringify({ changes })), ipAddress: getRequestIp(request) }),
    notifySocketChatUpdated(chatId),
  ]);
  return NextResponse.json({ chat });
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const chatId = Number(id);
  const membership = await getChatMember(chatId, userId);
  if (!membership || membership.role !== "OWNER") return NextResponse.json({ error: "Только создатель может удалить чат" }, { status: 403 });
  const [memberIds, chatBeforeDelete] = await Promise.all([prisma.chatMember.findMany({ where: { chatId }, select: { userId: true } }), getChat(chatId)]);
  await deleteChat(chatId);
  await Promise.all(memberIds.map((member) => notifySocketKick(chatId, member.userId)));
  await writeAuditLog({ actorId: userId, source: "ADMIN", action: "chat.deleted", entity: "Chat", entityId: chatId, metadata: { deletedEntity: chatBeforeDelete ? { id: chatBeforeDelete.id, name: chatBeforeDelete.name, description: chatBeforeDelete.description, visibility: chatBeforeDelete.visibility, kind: chatBeforeDelete.kind, creatorId: chatBeforeDelete.creatorId, members: chatBeforeDelete.members.map((member) => ({ userId: member.userId, name: member.user.name, role: member.role })) } : null } });
  return NextResponse.json({ success: true });
}
