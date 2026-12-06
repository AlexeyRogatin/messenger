import { NextRequest, NextResponse } from "next/server";
import { isChatMember } from "@/lib/services/chat";
import { prisma } from "@/lib/db/prisma";
import { getRequestUserId } from "@/lib/server/request";
import { messageInclude, toMessageDto } from "@/lib/services/message";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const chatId = Number(id);
  if (!await isChatMember(chatId, userId)) return NextResponse.json({ error: "Нет доступа к чату" }, { status: 403 });
  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) return NextResponse.json({ messages: [] });
  const messages = await prisma.message.findMany({
    where: { chatId, OR: [
      { text: { contains: query, mode: "insensitive" } },
      { attachments: { some: { fileName: { contains: query, mode: "insensitive" } } } },
    ] },
    take: 30,
    orderBy: { createdAt: "desc" },
    include: messageInclude,
  });
  return NextResponse.json({ messages: messages.reverse().map(toMessageDto) });
}
