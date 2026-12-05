import { NextRequest, NextResponse } from "next/server";
import { getChatMessages, isChatMember } from "@/lib/services/chat";
import { createMessage, markMessagesRead } from "@/lib/services/message";
import { getRequestUserId } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";
import { notifySocketChatRead, notifySocketMessage } from "@/lib/server/socket-admin";
import { getUserById } from "@/lib/services/user";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const chatId = Number(id);
  if (!await isChatMember(chatId, userId)) return NextResponse.json({ error: "Нет доступа к чату" }, { status: 403 });
  const take = Number(request.nextUrl.searchParams.get("take") ?? 50);
  const cursor = Number(request.nextUrl.searchParams.get("before") ?? 0) || undefined;
  const messages = await getChatMessages(chatId, take, cursor);
  const readResult = await markMessagesRead(chatId, userId);
  if (readResult.count) {
    const reader = await getUserById(userId);
    if (reader) await notifySocketChatRead({ chatId, userId, reader: { id: reader.id, name: reader.name }, messageIds: readResult.messageIds });
    await writeAuditLog({ actorId: userId, source: "USER", action: "message.read", entity: "Chat", entityId: chatId, metadata: { count: readResult.count } });
  }
  return NextResponse.json({ messages });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const chatId = Number(id);
  if (!await isChatMember(chatId, userId)) return NextResponse.json({ error: "Нет доступа к чату" }, { status: 403 });
  try {
    const body = await request.json();
    const message = await createMessage(chatId, userId, { text: String(body.text ?? ""), attachments: Array.isArray(body.attachments) ? body.attachments : [] });
    await writeAuditLog({
      actorId: userId,
      source: "USER",
      action: "message.sent",
      entity: "Message",
      entityId: message.id,
      metadata: {
        chatId,
        fromId: userId,
        textLength: message.text.length,
        textPreview: message.text.slice(0, 200),
        attachmentCount: message.attachments.length,
        attachments: message.attachments.map(({ id, fileName, mimeType, fileSize }) => ({ id, fileName, mimeType, fileSize })),
      },
    });
    await notifySocketMessage(chatId, message);
    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось отправить сообщение" }, { status: 400 });
  }
}
