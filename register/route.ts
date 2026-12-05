import { NextRequest, NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth/auth";
import { createUser, getUserWithPassword } from "@/lib/services/user";
import { getRequestIp } from "@/lib/server/request";
import { writeAuditLog } from "@/lib/services/audit";

function getErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  return typeof error.code === "string" ? error.code : undefined;
}

function logRegistrationError(stage: string, error: unknown) {
  const details = error instanceof Error
    ? { name: error.name, message: error.message, code: getErrorCode(error) }
    : { error: String(error) };
  console.error(`[register] ${stage} failed`, details);
}

export async function POST(request: NextRequest) {
  let stage = "request";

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

    stage = "user lookup";
    if (await getUserWithPassword(email)) {
      return NextResponse.json({ error: "Этот email уже зарегистрирован" }, { status: 409 });
    }

    stage = "password hashing";
    const passwordHash = await hashPassword(password);

    stage = "user creation";
    let user;
    try {
      user = await createUser({ email, name, password: passwordHash });
    } catch (error) {
      if (getErrorCode(error) === "P2002") {
        return NextResponse.json({ error: "Этот email уже зарегистрирован" }, { status: 409 });
      }
      throw error;
    }

    try {
      await writeAuditLog({
        actorId: user.id,
        source: "USER",
        action: "auth.register",
        entity: "User",
        entityId: user.id,
        ipAddress: getRequestIp(request),
      });
    } catch (error) {
      logRegistrationError(`audit logging for created user ${user.id}`, error);
    }

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    logRegistrationError(stage, error);
    return NextResponse.json({ error: "Не удалось создать аккаунт" }, { status: 500 });
  }
}
