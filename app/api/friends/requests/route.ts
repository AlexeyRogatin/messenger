import { NextRequest, NextResponse } from "next/server";
import { getFriendRequests, sendFriendRequest } from "@/lib/services/friends";
import { getRequestUserId } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";
import { notifySocketSidebarRefresh } from "@/lib/server/socket-admin";

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const requests = await getFriendRequests(userId);
  return NextResponse.json({ requests });
}

export async function POST(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const body = await request.json();
  const receiverId = Number(body.userId);
  if (!Number.isInteger(receiverId) || receiverId <= 0) return NextResponse.json({ error: "Укажите пользователя" }, { status: 400 });
  try {
    const result = await sendFriendRequest(userId, receiverId);
    await Promise.all([notifySocketSidebarRefresh(userId), notifySocketSidebarRefresh(receiverId)]);
    await writeAuditLog({ actorId: userId, source: "USER", action: result.status === "ACCEPTED" ? "friend.request_auto_accepted" : "friend.request_sent", entity: "FriendRequest", entityId: result.id, metadata: { receiverId } });
    return NextResponse.json({ request: result }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось отправить заявку" }, { status: 400 });
  }
}
