import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/server/request";
import { getUserById, revokeUserSessions } from "@/lib/services/user";
import { notifySocketUserDisconnected } from "@/lib/server/socket-admin";
import { writeAuditLog } from "@/lib/services/audit";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const actorId = getRequestUserId(request);
  if (!actorId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const actor = await getUserById(actorId);
  if (actor?.role !== "ADMIN") return NextResponse.json({ error: "Недостаточно прав" }, { status: 403 });
  const { id } = await context.params;
  const targetId = Number(id);
  if (!Number.isInteger(targetId) || targetId <= 0 || targetId === actorId) {
    return NextResponse.json({ error: "Укажите другого пользователя" }, { status: 400 });
  }
  const target = await getUserById(targetId);
  if (!target) return NextResponse.json({ error: "Пользователь не найден" }, { status: 404 });
  await revokeUserSessions(targetId);
  await notifySocketUserDisconnected(targetId);
  await writeAuditLog({ actorId, source: "ADMIN", action: "admin.user_session_revoked", entity: "User", entityId: targetId });
  return NextResponse.json({ success: true });
}
