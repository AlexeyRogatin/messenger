import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/server/request";
import { getUserById } from "@/lib/services/user";
import { getChatMember, removeChatMember } from "@/lib/services/chat";
import { notifySocketMemberRemoved } from "@/lib/server/socket-admin";
import { createChatMembershipMessage } from "@/lib/services/message";
import { writeAuditLog } from "@/lib/services/audit";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const user = await getUserById(userId);
  if (user?.role !== "ADMIN") return NextResponse.json({ error: "Недостаточно прав" }, { status: 403 });
  const { id } = await context.params;
  const chatId = Number(id);
  const body = await request.json();
  const targetId = Number(body.userId);
  if (!Number.isInteger(chatId) || chatId <= 0 || !Number.isInteger(targetId) || targetId <= 0) return NextResponse.json({ error: "Укажите корректный чат и пользователя" }, { status: 400 });
  const target = await getChatMember(chatId, targetId);
  if (!target) return NextResponse.json({ error: "Участник не найден" }, { status: 404 });
  if (target.role === "OWNER") return NextResponse.json({ error: "Нельзя исключить создателя чата" }, { status: 400 });
  await removeChatMember(chatId, targetId);
  const systemMessage = await createChatMembershipMessage(chatId, userId, targetId, "REMOVED");
  await notifySocketMemberRemoved(chatId, targetId, systemMessage, "removed");
  await writeAuditLog({ actorId: userId, source: "ADMIN", action: "admin.chat_member_kicked", entity: "Chat", entityId: id, metadata: { targetId }, ipAddress: request.headers.get("x-forwarded-for") });
  return NextResponse.json({ success: true });
}
