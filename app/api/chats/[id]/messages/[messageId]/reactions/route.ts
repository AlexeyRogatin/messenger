import { NextRequest, NextResponse } from "next/server";
import { getRequestIp, getRequestUserId } from "@/lib/server/request";
import { notifySocketMessageReactions } from "@/lib/server/socket-admin";
import { writeAuditLog } from "@/lib/services/audit";
import { isChatMember } from "@/lib/services/chat";
import { toggleMessageReaction } from "@/lib/services/message";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; messageId: string }> },
) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });

  const { id, messageId } = await context.params;
  const chatId = Number(id);
  const parsedMessageId = Number(messageId);
  if (!Number.isInteger(chatId) || chatId <= 0 || !Number.isInteger(parsedMessageId) || parsedMessageId <= 0) {
    return NextResponse.json({ error: "Сообщение не найдено" }, { status: 404 });
  }
  if (!await isChatMember(chatId, userId)) return NextResponse.json({ error: "Нет доступа к чату" }, { status: 403 });

  try {
    const body = await request.json();
    const result = await toggleMessageReaction(parsedMessageId, chatId, userId, String(body.emoji ?? ""));
    await writeAuditLog({
      actorId: userId,
      source: "USER",
      action: result.added ? "message.reaction_added" : "message.reaction_removed",
      entity: "Message",
      entityId: parsedMessageId,
      ipAddress: getRequestIp(request),
      metadata: { chatId, emoji: result.emoji, added: result.added },
    });
    await notifySocketMessageReactions(chatId, parsedMessageId, result.reactions);
    return NextResponse.json({ reactions: result.reactions, added: result.added });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось изменить реакцию" }, { status: 400 });
  }
}
