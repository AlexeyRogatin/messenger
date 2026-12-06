import { NextRequest, NextResponse } from "next/server";
import { resolveChatInvite } from "@/lib/services/chat";
import { getRequestUserId } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";
import { notifySocketMemberAdded, notifySocketSidebarRefresh, notifySocketChatUpdated } from "@/lib/server/socket-admin";
import { prisma } from "@/lib/db/prisma";
import { createChatMembershipMessage } from "@/lib/services/message";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json();
  if (body.action !== "accept" && body.action !== "decline") return NextResponse.json({ error: "Неизвестное действие" }, { status: 400 });
  try {
    const invite = await prisma.chatInvite.findUnique({ where: { id: Number(id) }, select: { chatId: true, inviteeId: true, chat: { select: { creatorId: true } } } });
    const wasMember = invite
      ? Boolean(await prisma.chatMember.findUnique({ where: { chatId_userId: { chatId: invite.chatId, userId } }, select: { id: true } }))
      : false;
    const result = await resolveChatInvite(Number(id), userId, body.action === "accept");
    if (body.action === "accept" && invite) {
      if (result.joined && !wasMember) {
        const systemMessage = await createChatMembershipMessage(invite.chatId, userId, userId, "ADDED");
        await notifySocketMemberAdded(invite.chatId, userId, systemMessage);
      } else {
        await notifySocketSidebarRefresh(userId);
      }
      if (result.requested) {
        await notifySocketSidebarRefresh(invite.chat.creatorId);
        await notifySocketChatUpdated(invite.chatId);
      }
    } else if (invite) {
      await notifySocketSidebarRefresh(invite.inviteeId);
    }
    await writeAuditLog({ actorId: userId, source: "USER", action: `chat.invite_${body.action}ed`, entity: "ChatInvite", entityId: id });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось обработать приглашение" }, { status: 400 });
  }
}
