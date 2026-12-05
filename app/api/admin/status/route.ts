import { NextRequest, NextResponse } from "next/server";
import { getUserStats } from "@/lib/services/user";
import { getRequestUserId } from "@/lib/server/request";
import { getUserById } from "@/lib/services/user";

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const user = await getUserById(userId);
  if (user?.role !== "ADMIN") return NextResponse.json({ error: "Недостаточно прав" }, { status: 403 });
  const stats = await getUserStats();
  return NextResponse.json({ stats, uptime: process.uptime(), memory: process.memoryUsage(), nodeVersion: process.version });
}
