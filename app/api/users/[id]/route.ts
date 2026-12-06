import { NextRequest, NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import { getRequestUserId } from "@/lib/server/request";
import { prisma } from "@/lib/db/prisma";
import { getUserById, updateUserProfile } from "@/lib/services/user";

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function getTargetId(context: RouteContext) {
  const { id } = await context.params;
  const targetId = Number(id);
  return Number.isSafeInteger(targetId) && targetId > 0 ? targetId : null;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const targetId = await getTargetId(context);
  if (targetId === null) {
    return NextResponse.json({ error: "Некорректный идентификатор пользователя" }, { status: 400 });
  }

  try {
    const user = await getUserById(targetId);
    if (!user) return NextResponse.json({ error: "Пользователь не найден" }, { status: 404 });
    return NextResponse.json(user);
  } catch (error) {
    console.error("Error getting user:", error);
    return NextResponse.json({ error: "Внутренняя ошибка сервера" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const targetId = await getTargetId(context);
  if (targetId === null) {
    return NextResponse.json({ error: "Некорректный идентификатор пользователя" }, { status: 400 });
  }

  const userId = getRequestUserId(request);
  if (!userId || userId !== targetId) {
    return NextResponse.json({ error: "Нет доступа к пользователю" }, { status: 403 });
  }

  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Некорректные данные пользователя" }, { status: 400 });
    }

    const name = "name" in body && typeof body.name === "string" ? body.name.trim() : undefined;
    if (name === undefined || !name || name.length > 50) {
      return NextResponse.json({ error: "Имя должно содержать от 1 до 50 символов" }, { status: 400 });
    }

    const user = await updateUserProfile(userId, { name });
    return NextResponse.json({ user });
  } catch (error) {
    console.error("Error updating user:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Не удалось обновить пользователя" },
      { status: 400 },
    );
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const targetId = await getTargetId(context);
  if (targetId === null) {
    return NextResponse.json({ error: "Некорректный идентификатор пользователя" }, { status: 400 });
  }

  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });

  try {
    const actor = await getUserById(userId);
    if (!actor || actor.role !== Role.ADMIN) {
      return NextResponse.json({ error: "Недостаточно прав" }, { status: 403 });
    }

    if (targetId === userId) {
      return NextResponse.json({ error: "Нельзя удалить собственную учётную запись" }, { status: 400 });
    }

    await prisma.user.delete({ where: { id: targetId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting user:", error);
    return NextResponse.json({ error: "Не удалось удалить пользователя" }, { status: 400 });
  }
}
