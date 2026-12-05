import { NextRequest, NextResponse } from "next/server";
import { getFriends } from "@/lib/services/friends";
import { getRequestUserId } from "@/lib/server/request";

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const friends = await getFriends(userId);
  return NextResponse.json({ friends });
}
