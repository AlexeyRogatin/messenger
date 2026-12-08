export type AdminStats = { users: number; online: number; chats: number; messages: number };

export type AdminRuntime = { uptime: number; memory: { rss: number; heapUsed: number; heapTotal: number } };

export type AdminChat = { id: number; name: string | null; visibility: string; members: Array<{ userId: number; role: string; user: { name: string; email: string; status: string } }> };

export type LogSource = "ALL" | "ADMIN" | "USER" | "SYSTEM";
