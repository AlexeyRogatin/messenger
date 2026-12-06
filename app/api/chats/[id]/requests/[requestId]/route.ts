import { NextRequest, NextResponse } from "next/server";
import { resolveChatJoinRequest } from "@/lib/services/chat";
import { getRequestUserId } from "@/lib/server/request";
import { prisma } from "@/lib/db/prisma";
import { createChatMembershipMessage } from "@/lib/services/message";
import { notifySocketMemberAdded, notifySocketSidebarRefresh, notifySocketChatUpdated } from "@/lib/server/socket-admin";
import { writeAuditLog } from "@/lib/services/audit";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string; requestId: string }> }) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id, requestId } = await context.params;
  const chatId = Number(id);
  const joinRequestId = Number(requestId);
  if (!Number.isSafeInteger(chatId) || chatId <= 0 || !Number.isSafeInteger(joinRequestId) || joinRequestId <= 0) {
    return NextResponse.json({ error: "Некорректный идентификатор" }, { status: 400 });
  }
  const body = await request.json().catch(() => null);
  if (body?.action !== "accept" && body?.action !== "decline") {
    return NextResponse.json({ error: "Неизвестное действие" }, { status: 400 });
  }

  try {
    const pending = await prisma.chatJoinRequest.findUnique({
      where: { id: joinRequestId },
      select: { chatId: true, userId: true },
    });
    if (!pending || pending.chatId !== chatId) throw new Error("Заявка не найдена");
    await resolveChatJoinRequest(joinRequestId, userId, body.action === "accept");

    if (body.action === "accept") {
      const message = await createChatMembershipMessage(chatId, userId, pending.userId, "ADDED");
      await notifySocketMemberAdded(chatId, pending.userId, message);
    } else {
      await notifySocketSidebarRefresh(pending.userId);
    }
    await notifySocketChatUpdated(chatId);

    await writeAuditLog({
      actorId: userId,
      source: "USER",
      action: `chat.join_request_${body.action}ed`,
      entity: "ChatJoinRequest",
      entityId: joinRequestId,
      metadata: { chatId, userId: pending.userId },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось обработать заявку" }, { status: 400 });
  }
}
