import { NextRequest, NextResponse } from "next/server";
import { joinChatByCode } from "@/lib/services/chat";
import { prisma } from "@/lib/db/prisma";
import { createChatMembershipMessage } from "@/lib/services/message";
import { getRequestUserId } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";
import {
  notifySocketMemberAdded,
  notifySocketSidebarRefresh,
  notifySocketChatUpdated,
} from "@/lib/server/socket-admin";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  const userId = getRequestUserId(request);
  if (!userId)
    return NextResponse.json(
      { error: "Необходима авторизация" },
      { status: 401 },
    );
  const { code } = await context.params;
  try {
    const chat = await prisma.chat.findUnique({
      where: { inviteCode: code },
      select: { id: true, creatorId: true },
    });
    if (!chat) throw new Error("Ссылка недействительна");
    const alreadyMember = Boolean(
      await prisma.chatMember.findUnique({
        where: { chatId_userId: { chatId: chat.id, userId } },
        select: { id: true },
      }),
    );
    const result = await joinChatByCode(code, userId);
    if (result.joined && result.membership) {
      if (!alreadyMember) {
        const systemMessage = await createChatMembershipMessage(
          result.membership.chatId,
          userId,
          userId,
          "ADDED",
        );
        await notifySocketMemberAdded(
          result.membership.chatId,
          userId,
          systemMessage,
        );
      }
      await writeAuditLog({
        actorId: userId,
        source: "USER",
        action: "chat.joined_by_link",
        entity: "Chat",
        entityId: chat.id,
      });
    } else {
      await notifySocketSidebarRefresh(chat.creatorId);
      await notifySocketChatUpdated(chat.id);
      await writeAuditLog({
        actorId: userId,
        source: "USER",
        action: "chat.join_requested_by_link",
        entity: "Chat",
        entityId: chat.id,
      });
    }
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Ссылка недействительна",
      },
      { status: 400 },
    );
  }
}
