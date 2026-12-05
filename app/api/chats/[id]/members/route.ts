import { NextRequest, NextResponse } from "next/server";
import { getChatMember, getChat, removeChatMember, setChatMemberRole } from "@/lib/services/chat";
import { getRequestUserId } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";
import { notifySocketMemberRemoved } from "@/lib/server/socket-admin";
import { createChatMembershipMessage } from "@/lib/services/message";
import { prisma } from "@/lib/db/prisma";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const chat = await getChat(Number(id));
  const isMember = chat?.members.some((member) => member.userId === userId);
  if (!chat || !isMember) return NextResponse.json({ error: "Нет доступа к чату" }, { status: 403 });
  return NextResponse.json({ members: chat.members });
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const chatId = Number(id);
  const body = await request.json();
  const targetId = Number(body.userId);
  const actor = await getChatMember(chatId, userId);
  const target = await getChatMember(chatId, targetId);
  if (!actor || !target) return NextResponse.json({ error: "Участник не найден" }, { status: 404 });
  if (targetId === userId) {
    if (actor.role === "OWNER") return NextResponse.json({ error: "Создатель не может покинуть чат, не передав права" }, { status: 400 });
  } else if (actor.role !== "OWNER" && actor.role !== "ADMIN") {
    return NextResponse.json({ error: "Недостаточно прав" }, { status: 403 });
  } else if (target.role === "OWNER") {
    return NextResponse.json({ error: "Нельзя исключить создателя чата" }, { status: 400 });
  }
  const targetUser = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true, name: true, email: true } });
  await removeChatMember(chatId, targetId);
  const membershipEvent = targetId === userId ? "LEFT" : "REMOVED";
  const systemMessage = await createChatMembershipMessage(chatId, userId, targetId, membershipEvent);
  await notifySocketMemberRemoved(chatId, targetId, systemMessage, targetId === userId ? "left" : "removed");
  await writeAuditLog({ actorId: userId, source: actor.role === "OWNER" || actor.role === "ADMIN" ? "ADMIN" : "USER", action: targetId === userId ? "chat.left" : "chat.member_removed", entity: "Chat", entityId: chatId, metadata: { targetId, removedMember: targetUser ? { ...targetUser, role: target.role } : null } });
  return NextResponse.json({ success: true });
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const chatId = Number(id);
  const body = await request.json();
  const actor = await getChatMember(chatId, userId);
  if (!actor || actor.role !== "OWNER") return NextResponse.json({ error: "Только создатель может менять роли" }, { status: 403 });
  const targetId = Number(body.userId);
  if (targetId === userId || !["ADMIN", "MEMBER"].includes(body.role)) return NextResponse.json({ error: "Некорректная роль" }, { status: 400 });
  const previous = await getChatMember(chatId, targetId);
  const member = await setChatMemberRole(chatId, targetId, body.role);
  const targetUser = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true, name: true, email: true } });
  await writeAuditLog({ actorId: userId, source: "ADMIN", action: "chat.member_role_changed", entity: "Chat", entityId: chatId, metadata: { targetId, targetUser, changes: { role: { old: previous?.role ?? null, new: body.role } } } });
  return NextResponse.json({ member });
}
