import { NextRequest, NextResponse } from "next/server";
import { getRequestIp, getRequestUserId } from "@/lib/server/request";
import { getUserById, getUserModerationById, setUserBannedStatus } from "@/lib/services/user";
import { notifySocketUserDisconnected } from "@/lib/server/socket-admin";
import { writeAuditLog } from "@/lib/services/audit";

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function getTarget(request: NextRequest, context: RouteContext) {
  const actorId = getRequestUserId(request);
  if (!actorId) return { response: NextResponse.json({ error: "Необходима авторизация" }, { status: 401 }) };
  const actor = await getUserById(actorId);
  if (actor?.role !== "ADMIN") return { response: NextResponse.json({ error: "Недостаточно прав" }, { status: 403 }) };

  const { id } = await context.params;
  const targetId = Number(id);
  if (!Number.isInteger(targetId) || targetId <= 0 || targetId === actorId) {
    return { response: NextResponse.json({ error: "Нельзя блокировать собственную учётную запись" }, { status: 400 }) };
  }

  const target = await getUserModerationById(targetId);
  if (!target) return { response: NextResponse.json({ error: "Пользователь не найден" }, { status: 404 }) };
  if (target.role === "ADMIN") return { response: NextResponse.json({ error: "Нельзя блокировать учётную запись администратора" }, { status: 403 }) };
  return { actorId, targetId, target };
}

export async function POST(request: NextRequest, context: RouteContext) {
  const access = await getTarget(request, context);
  if ("response" in access) return access.response;

  const body = await request.json().catch(() => ({}));
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 250) : "";
  await setUserBannedStatus(access.targetId, true, reason);
  await notifySocketUserDisconnected(access.targetId);
  await writeAuditLog({
    actorId: access.actorId,
    source: "ADMIN",
    action: "admin.user_blocked",
    entity: "User",
    entityId: access.targetId,
    metadata: { reason, changes: { isBanned: { old: access.target.isBanned, new: true }, bannedReason: { old: access.target.bannedReason, new: reason || null } } },
    ipAddress: getRequestIp(request),
  });
  return NextResponse.json({ success: true });
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const access = await getTarget(request, context);
  if ("response" in access) return access.response;

  await setUserBannedStatus(access.targetId, false);
  await writeAuditLog({
    actorId: access.actorId,
    source: "ADMIN",
    action: "admin.user_unblocked",
    entity: "User",
    entityId: access.targetId,
    metadata: { changes: { isBanned: { old: access.target.isBanned, new: false }, bannedReason: { old: access.target.bannedReason, new: null } } },
    ipAddress: getRequestIp(request),
  });
  return NextResponse.json({ success: true });
}
