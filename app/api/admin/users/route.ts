import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/server/request";
import { getAdminUsers, getUserById } from "@/lib/services/user";

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const actor = await getUserById(userId);
  if (actor?.role !== "ADMIN") return NextResponse.json({ error: "Недостаточно прав" }, { status: 403 });

  const query = request.nextUrl.searchParams.get("q") ?? "";
  const users = await getAdminUsers(query);
  return NextResponse.json({ users });
}
