import { NextRequest, NextResponse } from "next/server";
import { createChatInvite } from "@/lib/services/chat";
import { getRequestUserId } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";
import { notifySocketMemberAdded, notifySocketSidebarRefresh } from "@/lib/server/socket-admin";
import { createChatMembershipMessage } from "@/lib/services/message";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json();
  const inviteeId = Number(body.userId);
  if (!Number.isInteger(inviteeId) || inviteeId <= 0) return NextResponse.json({ error: "Укажите пользователя" }, { status: 400 });
  try {
    const result = await createChatInvite(Number(id), userId, inviteeId);
    if (result.added) {
      const systemMessage = await createChatMembershipMessage(Number(id), userId, inviteeId, "ADDED");
      await notifySocketMemberAdded(Number(id), inviteeId, systemMessage);
    } else await notifySocketSidebarRefresh(inviteeId);
    await writeAuditLog({ actorId: userId, source: "USER", action: result.added ? "chat.member_added" : "chat.invite_created", entity: "Chat", entityId: id, metadata: { inviteeId } });
    return NextResponse.json(result, { status: result.added ? 200 : 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось пригласить пользователя" }, { status: 400 });
  }
}
