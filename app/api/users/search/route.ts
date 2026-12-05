import { NextRequest, NextResponse } from "next/server";
import { searchUsers } from "@/lib/services/user";
import { getRequestUserId } from "@/lib/server/request";

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const query = request.nextUrl.searchParams.get("q") ?? "";
  const users = await searchUsers(query, userId);
  return NextResponse.json({ users });
}
