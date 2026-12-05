import { NextRequest, NextResponse } from "next/server";
import { discoverPublicChats } from "@/lib/services/chat";
import { getRequestUserId } from "@/lib/server/request";

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const query = request.nextUrl.searchParams.get("q") ?? "";
  const chats = await discoverPublicChats(userId, query);
  return NextResponse.json({ chats });
}
