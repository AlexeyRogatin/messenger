import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyToken } from "@/lib/auth/auth";
import { prisma } from "@/lib/db/prisma";

export async function proxy(request: NextRequest) {
  const publicPaths = new Set(["/api/login", "/api/register", "/api/health"]);
  if (publicPaths.has(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  if (request.nextUrl.pathname.startsWith("/api/")) {
    const token = request.cookies.get("token")?.value;
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
      const decoded = await verifyToken(token);
      const account = await prisma.user.findUnique({ where: { id: decoded.userId }, select: { sessionVersion: true, isBanned: true } });
      if (!account || account.isBanned || account.sessionVersion !== decoded.sessionVersion) {
        return NextResponse.json({ error: account?.isBanned ? "Аккаунт заблокирован" : "Сессия завершена" }, { status: 401 });
      }
      const requestHeaders = new Headers(request.headers);
      requestHeaders.set("x-user-id", String(decoded.userId));
      return NextResponse.next({
        request: { headers: requestHeaders },
      });
    } catch {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: "/api/:path*",
};
