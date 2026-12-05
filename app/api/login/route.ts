import { NextRequest, NextResponse } from "next/server";
import { comparePassword, generateToken } from "@/lib/auth/auth";
import { getUserById, getUserWithPassword } from "@/lib/services/user";
import { getRequestIp } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!email || !password) return NextResponse.json({ error: "Укажите email и пароль" }, { status: 400 });

    const user = await getUserWithPassword(email);
    const valid = user ? await comparePassword(password, user.password) : false;

    if (!user || !valid) {
      await writeAuditLog({
        source: "SYSTEM",
        action: "auth.login_failed",
        metadata: { email },
        ipAddress: getRequestIp(request),
      });
      return NextResponse.json({ error: "Неверный email или пароль" }, { status: 401 });
    }

    if (user.isBanned) {
      await writeAuditLog({
        actorId: user.id,
        source: "SYSTEM",
        action: "auth.login_blocked",
        entity: "User",
        entityId: user.id,
        ipAddress: getRequestIp(request),
      });
      return NextResponse.json({ error: "Аккаунт заблокирован. Обратитесь к администратору." }, { status: 403 });
    }

    const profile = await getUserById(user.id);
    if (!profile) return NextResponse.json({ error: "Пользователь не найден" }, { status: 404 });

    const token = await generateToken(user.id, user.sessionVersion);
    await writeAuditLog({
      actorId: user.id,
      source: user.role === "ADMIN" ? "ADMIN" : "USER",
      action: "auth.login_success",
      entity: "User",
      entityId: user.id,
      ipAddress: getRequestIp(request),
    });

    const response = NextResponse.json({ user: profile });
    response.cookies.set("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24,
      path: "/",
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Не удалось выполнить вход" }, { status: 500 });
  }
}
