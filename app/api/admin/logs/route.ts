import { NextRequest, NextResponse } from "next/server";
import { getAuditLogs } from "@/lib/services/audit";
import { getRequestUserId } from "@/lib/server/request";
import { getUserById } from "@/lib/services/user";

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const user = await getUserById(userId);
  if (user?.role !== "ADMIN") return NextResponse.json({ error: "Недостаточно прав" }, { status: 403 });
  const take = Number(request.nextUrl.searchParams.get("take") ?? 100);
  const logs = await getAuditLogs(take);
  return NextResponse.json({ logs });
}
