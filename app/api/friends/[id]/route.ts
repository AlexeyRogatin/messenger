import { NextRequest, NextResponse } from "next/server";
import { removeFriend } from "@/lib/services/friends";
import { getRequestUserId } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";
import { notifySocketSidebarRefresh } from "@/lib/server/socket-admin";

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const friendId = Number(id);
  await removeFriend(userId, friendId);
  await notifySocketSidebarRefresh(friendId);
  await writeAuditLog({ actorId: userId, source: "USER", action: "friend.removed", entity: "User", entityId: friendId });
  return NextResponse.json({ success: true });
}
