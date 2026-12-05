import { NextRequest, NextResponse } from "next/server";
import { createDirectChat } from "@/lib/services/chat";
import { getRequestUserId } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";
import { notifySocketSidebarRefresh } from "@/lib/server/socket-admin";

export async function POST(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const body = await request.json();
  const friendId = Number(body.friendId);
  if (!Number.isInteger(friendId) || friendId <= 0) return NextResponse.json({ error: "Укажите пользователя" }, { status: 400 });
  try {
    const record = await createDirectChat(userId, friendId);
    const chat = { ...record, messages: [...record.messages].reverse(), memberCount: record._count.members };
    await Promise.all([notifySocketSidebarRefresh(userId), notifySocketSidebarRefresh(friendId)]);
    await writeAuditLog({ actorId: userId, source: "USER", action: "chat.direct_opened", entity: "Chat", entityId: chat.id });
    return NextResponse.json({ chat });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось открыть диалог" }, { status: 400 });
  }
}
