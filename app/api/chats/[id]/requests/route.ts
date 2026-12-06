import { NextRequest, NextResponse } from "next/server";
import { getChatJoinRequests } from "@/lib/services/chat";
import { getRequestUserId } from "@/lib/server/request";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const chatId = Number(id);
  if (!Number.isSafeInteger(chatId) || chatId <= 0) return NextResponse.json({ error: "Чат не найден" }, { status: 404 });
  try {
    const requests = await getChatJoinRequests(chatId, userId);
    return NextResponse.json({ requests });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось получить заявки" }, { status: 403 });
  }
}
