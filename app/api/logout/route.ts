import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";
import { revokeUserSessions } from "@/lib/services/user";
import { notifySocketUserLogout } from "@/lib/server/socket-admin";

export async function POST(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (userId) {
    await writeAuditLog({ actorId: userId, source: "USER", action: "auth.logout", entity: "User", entityId: userId });
    await revokeUserSessions(userId);
    await notifySocketUserLogout(userId);
  }
  const response = NextResponse.json({ success: true });
  response.cookies.delete("token");
  return response;
}
