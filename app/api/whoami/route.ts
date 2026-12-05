import { NextRequest, NextResponse } from "next/server";
import { getUserById } from "@/lib/services/user";
import { getRequestUserId } from "@/lib/server/request";

export async function GET(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const user = await getUserById(userId);
  if (!user) return NextResponse.json({ error: "Пользователь не найден" }, { status: 404 });
  return NextResponse.json(user);
}
