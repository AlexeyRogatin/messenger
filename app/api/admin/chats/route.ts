import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getRequestUserId } from "@/lib/server/request";
import { getUserById } from "@/lib/services/user";

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const user = await getUserById(userId);
  if (user?.role !== "ADMIN") return NextResponse.json({ error: "Недостаточно прав" }, { status: 403 });
  const chats = await prisma.chat.findMany({
    select: {
      id: true,
      name: true,
      visibility: true,
      members: {
        select: {
          userId: true,
          role: true,
          user: { select: { name: true, email: true, status: true } },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
  });
  return NextResponse.json({ chats });
}
