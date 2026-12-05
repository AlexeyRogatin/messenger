import { NextRequest, NextResponse } from "next/server";
import { isChatMember, joinPublicChat } from "@/lib/services/chat";
import { getRequestUserId } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";
import { notifySocketMemberAdded } from "@/lib/server/socket-admin";
import { createChatMembershipMessage } from "@/lib/services/message";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  try {
    const chatId = Number(id);
    const alreadyMember = await isChatMember(chatId, userId);
    const membership = await joinPublicChat(chatId, userId);
    if (!alreadyMember) {
      const systemMessage = await createChatMembershipMessage(chatId, userId, userId, "ADDED");
      await notifySocketMemberAdded(chatId, userId, systemMessage);
    }
    await writeAuditLog({ actorId: userId, source: "USER", action: "chat.joined_public", entity: "Chat", entityId: id });
    return NextResponse.json({ membership });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось вступить в чат" }, { status: 400 });
  }
}
