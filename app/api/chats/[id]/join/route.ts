import { NextRequest, NextResponse } from "next/server";
import { requestToJoinChat } from "@/lib/services/chat";
import { getRequestUserId } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";
import { notifySocketMemberAdded, notifySocketSidebarRefresh, notifySocketChatUpdated } from "@/lib/server/socket-admin";
import { prisma } from "@/lib/db/prisma";
import { createChatMembershipMessage } from "@/lib/services/message";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  try {
    const chatId = Number(id);
    const result = await requestToJoinChat(chatId, userId);
    if (result.joined && result.membership) {
      if (!result.alreadyMember) {
        const systemMessage = await createChatMembershipMessage(chatId, userId, userId, "ADDED");
        await notifySocketMemberAdded(chatId, userId, systemMessage);
        await writeAuditLog({ actorId: userId, source: "USER", action: "chat.joined_public", entity: "Chat", entityId: id });
      }
    } else {
      const chat = await prisma.chat.findUnique({ where: { id: chatId }, select: { creatorId: true } });
      if (chat) await notifySocketSidebarRefresh(chat.creatorId);
      await notifySocketChatUpdated(chatId);
      await writeAuditLog({ actorId: userId, source: "USER", action: "chat.join_requested", entity: "Chat", entityId: id });
    }
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось вступить в чат" }, { status: 400 });
  }
}
