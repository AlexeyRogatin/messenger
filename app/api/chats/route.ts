import { NextRequest, NextResponse } from "next/server";
import { createChat, getChat, getUserChats } from "@/lib/services/chat";
import { getRequestUserId, getRequestIp } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const chats = await getUserChats(userId);
  return NextResponse.json({
    chats: chats.map(({ _count, ...chat }) => ({ ...chat, memberCount: _count.members })),
  });
}

export async function POST(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  try {
    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const visibility = body.visibility === "PUBLIC" || body.visibility === "REQUEST" ? body.visibility : "PRIVATE";
    if (!name || name.length > 80) return NextResponse.json({ error: "Название чата должно содержать от 1 до 80 символов" }, { status: 400 });
    const created = await createChat(userId, { name, description: body.description, visibility });
    const record = await getChat(created.id);
    const chat = record ? { ...record, messages: [...record.messages].reverse(), memberCount: record._count.members } : created;
    await writeAuditLog({ actorId: userId, source: "USER", action: "chat.created", entity: "Chat", entityId: chat.id, metadata: { visibility }, ipAddress: getRequestIp(request) });
    return NextResponse.json({ chat }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Не удалось создать чат" }, { status: 400 });
  }
}
