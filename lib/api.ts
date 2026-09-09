export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  name: string;
}

export interface UserDto {
  id: number;
  name: string;
  status: "OFFLINE" | "ONLINE" | "AWAY";
  role: "USER" | "ADMIN";
  createdAt: string;
  updatedAt: string;
}

async function apiRequest<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });

  let body: { error?: string } | null = null;
  try {
    body = await res.json();
  } catch {
    // ответ не JSON — оставляем null
  }

  if (!res.ok) {
    throw new ApiError(res.status, body?.error ?? "Что-то пошло не так");
  }

  return body as T;
}

export function apiLogin(payload: LoginPayload) {
  return apiRequest<{ user: UserDto }>("/api/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function apiRegister(payload: RegisterPayload) {
  return apiRequest<{ user: UserDto }>("/api/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function apiLogout() {
  return apiRequest<{ success: boolean }>("/api/logout", {
    method: "POST",
  });
}

export function apiWhoami() {
  return apiRequest<UserDto>("/api/whoami");
}