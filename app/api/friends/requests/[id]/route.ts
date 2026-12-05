import { NextRequest, NextResponse } from "next/server";
import { acceptFriendRequest, declineFriendRequest, getFriendRequestById } from "@/lib/services/friends";
import { getRequestUserId } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";
import { notifySocketSidebarRefresh } from "@/lib/server/socket-admin";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json();
  const requestRecord = await getFriendRequestById(Number(id));
  try {
    const result = body.action === "accept"
      ? await acceptFriendRequest(Number(id), userId)
      : body.action === "decline"
        ? await declineFriendRequest(Number(id), userId)
        : null;
    if (!result) return NextResponse.json({ error: "Неизвестное действие" }, { status: 400 });
    if (requestRecord) await Promise.all([notifySocketSidebarRefresh(requestRecord.senderId), notifySocketSidebarRefresh(requestRecord.receiverId)]);
    await writeAuditLog({ actorId: userId, source: "USER", action: body.action === "accept" ? "friend.request_accepted" : "friend.request_declined", entity: "FriendRequest", entityId: id });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось обработать заявку" }, { status: 400 });
  }
}
