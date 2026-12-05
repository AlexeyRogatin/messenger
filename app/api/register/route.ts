import { NextRequest, NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth/auth";
import { createUser, getUserWithPassword } from "@/lib/services/user";
import { getRequestIp } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!name || !email || !password) {
      return NextResponse.json({ error: "Заполните все поля" }, { status: 400 });
    }
    if (name.length > 50 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Проверьте имя и email" }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ error: "Пароль должен содержать минимум 8 символов" }, { status: 400 });
    }
    if (await getUserWithPassword(email)) {
      return NextResponse.json({ error: "Этот email уже зарегистрирован" }, { status: 409 });
    }

    const user = await createUser({ email, name, password: await hashPassword(password) });
    await writeAuditLog({
      actorId: user.id,
      source: "USER",
      action: "auth.register",
      entity: "User",
      entityId: user.id,
      ipAddress: getRequestIp(request),
    });
    return NextResponse.json({ user }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Не удалось создать аккаунт" }, { status: 500 });
  }
}
