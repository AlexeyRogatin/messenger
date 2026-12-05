import { NextRequest } from "next/server";

export function getRequestUserId(request: Request | NextRequest) {
  const userId = Number(request.headers.get("x-user-id"));
  return Number.isInteger(userId) && userId > 0 ? userId : null;
}

export function getRequestIp(request: Request | NextRequest) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? request.headers.get("x-real-ip")
    ?? null;
}

