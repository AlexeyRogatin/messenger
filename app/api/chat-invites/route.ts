import { NextRequest, NextResponse } from "next/server";
import { getChatInvites } from "@/lib/services/chat";
import { getRequestUserId } from "@/lib/server/request";

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const invites = await getChatInvites(userId);
  return NextResponse.json({ invites });
}
