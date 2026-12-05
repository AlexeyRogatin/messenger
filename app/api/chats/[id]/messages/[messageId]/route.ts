import { NextRequest, NextResponse } from "next/server";
import { getRequestIp, getRequestUserId } from "@/lib/server/request";
import { notifySocketMessageDeleted, notifySocketMessageUpdated } from "@/lib/server/socket-admin";
import { writeAuditLog } from "@/lib/services/audit";
import { isChatMember } from "@/lib/services/chat";
import { prisma } from "@/lib/db/prisma";
import { deleteMessage, updateMessage } from "@/lib/services/message";

interface RouteContext {
  params: Promise<{ id: string; messageId: string }>;
}

async function getRouteIds(context: RouteContext) {
  const { id, messageId } = await context.params;
  const chatId = Number(id);
  const parsedMessageId = Number(messageId);
  if (!Number.isInteger(chatId) || chatId <= 0 || !Number.isInteger(parsedMessageId) || parsedMessageId <= 0) {
    return null;
  }
  return { chatId, messageId: parsedMessageId };
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const ids = await getRouteIds(context);
  if (!ids) return NextResponse.json({ error: "Сообщение не найдено" }, { status: 404 });
  if (!await isChatMember(ids.chatId, userId)) return NextResponse.json({ error: "Нет доступа к чату" }, { status: 403 });

  try {
    const body = await request.json();
    const previous = await prisma.message.findFirst({ where: { id: ids.messageId, chatId: ids.chatId }, include: { attachments: { select: { id: true, fileName: true } } } });
    const attachmentIds = body.attachments === undefined ? undefined : Array.isArray(body.attachments) ? body.attachments.map(Number) : null;
    if (attachmentIds === null) return NextResponse.json({ error: "Некорректный список вложений" }, { status: 400 });
    const message = await updateMessage(ids.messageId, userId, ids.chatId, { text: String(body.text ?? ""), attachments: attachmentIds });
    await writeAuditLog({
      actorId: userId,
      source: "USER",
      action: "message.edited",
      entity: "Message",
      entityId: message.id,
      ipAddress: getRequestIp(request),
      metadata: {
        chatId: ids.chatId,
        fromId: message.fromId,
        textLength: message.text.length,
        textPreview: message.text.slice(0, 200),
        changes: { text: { old: previous?.text ?? "", new: message.text }, attachments: { old: previous?.attachments.map((item) => ({ id: item.id, fileName: item.fileName })) ?? [], new: message.attachments.map((item) => ({ id: item.id, fileName: item.fileName })) } },
      },
    });
    await notifySocketMessageUpdated(ids.chatId, message);
    return NextResponse.json({ message });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось изменить сообщение" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const ids = await getRouteIds(context);
  if (!ids) return NextResponse.json({ error: "Сообщение не найдено" }, { status: 404 });
  if (!await isChatMember(ids.chatId, userId)) return NextResponse.json({ error: "Нет доступа к чату" }, { status: 403 });

  try {
    const message = await deleteMessage(ids.messageId, userId, ids.chatId);
    await writeAuditLog({
      actorId: userId,
      source: "USER",
      action: "message.deleted",
      entity: "Message",
      entityId: message.id,
      ipAddress: getRequestIp(request),
      metadata: {
        chatId: ids.chatId,
        fromId: userId,
        textLength: message.text.length,
        textPreview: message.text.slice(0, 200),
        attachmentCount: message.attachments.length,
        attachments: message.attachments.map(({ id, fileName, fileSize, mimeType }) => ({ id, fileName, fileSize, mimeType })),
      },
    });
    await notifySocketMessageDeleted(ids.chatId, message.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось удалить сообщение" }, { status: 400 });
  }
}
