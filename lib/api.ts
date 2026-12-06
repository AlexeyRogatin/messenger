import {
  AdminUserDto,
  AttachmentDto,
  AuditLogDto,
  ChatDto,
  ChatInviteDto,
  ChatJoinRequestDto,
  ChatVisibility,
  FriendDto,
  FriendRequestDto,
  LoginPayload,
  MessageDto,
  RegisterPayload,
  UserDto,
} from "@/lib/contracts";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const message = typeof body === "object" && body && "error" in body
      ? String((body as { error: unknown }).error)
      : "Не удалось выполнить запрос";
    throw new ApiError(response.status, message);
  }
  return body as T;
}

function jsonBody(value: unknown): RequestInit {
  return { method: "POST", body: JSON.stringify(value) };
}

export function apiLogin(payload: LoginPayload) {
  return apiRequest<{ user: UserDto }>("/api/login", jsonBody(payload));
}

export function apiRegister(payload: RegisterPayload) {
  return apiRequest<{ user: UserDto }>("/api/register", jsonBody(payload));
}

export function apiLogout() {
  return apiRequest<{ success: boolean }>("/api/logout", jsonBody({}));
}

export function apiWhoami() {
  return apiRequest<UserDto>("/api/whoami");
}

export function apiGetChats() {
  return apiRequest<{ chats: ChatDto[] }>("/api/chats");
}

export function apiGetChat(chatId: number) {
  return apiRequest<{ chat: ChatDto }>(`/api/chats/${chatId}`);
}

export function apiCreateChat(payload: { name: string; description?: string; visibility: ChatVisibility }) {
  return apiRequest<{ chat: ChatDto }>("/api/chats", jsonBody(payload));
}

export function apiCreateDirectChat(friendId: number) {
  return apiRequest<{ chat: ChatDto }>("/api/chats/direct", jsonBody({ friendId }));
}

export function apiDeleteChat(chatId: number) {
  return apiRequest<{ success: boolean }>(`/api/chats/${chatId}`, { method: "DELETE" });
}

export function apiGetMessages(chatId: number) {
  return apiRequest<{ messages: ChatDto["messages"] }>(`/api/chats/${chatId}/messages`);
}

export function apiUpdateMessage(chatId: number, messageId: number, text: string, attachments: number[]) {
  return apiRequest<{ message: MessageDto }>(`/api/chats/${chatId}/messages/${messageId}`, {
    method: "PATCH",
    body: JSON.stringify({ text, attachments }),
  });
}

export function apiDeleteMessage(chatId: number, messageId: number) {
  return apiRequest<{ success: boolean }>(`/api/chats/${chatId}/messages/${messageId}`, { method: "DELETE" });
}

export function apiToggleMessageReaction(chatId: number, messageId: number, emoji: string) {
  return apiRequest<{ reactions: MessageDto["reactions"]; added: boolean }>(
    `/api/chats/${chatId}/messages/${messageId}/reactions`,
    jsonBody({ emoji }),
  );
}

export function apiGetFriends() {
  return apiRequest<{ friends: FriendDto[] }>("/api/friends");
}

export function apiRemoveFriend(friendId: number) {
  return apiRequest<{ success: boolean }>(`/api/friends/${friendId}`, { method: "DELETE" });
}

export function apiGetFriendRequests() {
  return apiRequest<{ requests: FriendRequestDto[] }>("/api/friends/requests");
}

export function apiSendFriendRequest(userId: number) {
  return apiRequest<{ request: FriendRequestDto }>("/api/friends/requests", jsonBody({ userId }));
}

export function apiRespondFriendRequest(requestId: number, action: "accept" | "decline") {
  return apiRequest<{ success: boolean }>(`/api/friends/requests/${requestId}`, {
    method: "PATCH",
    body: JSON.stringify({ action }),
  });
}

export function apiSearchUsers(query: string) {
  return apiRequest<{ users: UserDto[] }>(`/api/users/search?q=${encodeURIComponent(query)}`);
}

export function apiGetChatInvites() {
  return apiRequest<{ invites: ChatInviteDto[] }>("/api/chat-invites");
}

export function apiRespondChatInvite(inviteId: number, action: "accept" | "decline") {
  return apiRequest<{ success: boolean; joined: boolean; requested: boolean }>(`/api/chat-invites/${inviteId}`, {
    method: "PATCH",
    body: JSON.stringify({ action }),
  });
}

export function apiDiscoverChats(query = "") {
  return apiRequest<{ chats: Array<{ id: number; name: string | null; description: string | null; visibility: ChatVisibility; icon: AttachmentDto | null; _count: { members: number; messages: number }; createdBy: { id: number; name: string }; joinRequests: Array<{ status: "PENDING" | "ACCEPTED" | "DECLINED" }> }> }>(`/api/chats/discover?q=${encodeURIComponent(query)}`);
}

export function apiJoinPublicChat(chatId: number) {
  return apiRequest<{ joined: boolean; alreadyMember: boolean; membership: unknown | null; request: ChatJoinRequestDto | null }>(`/api/chats/${chatId}/join`, jsonBody({}));
}

export function apiGetChatJoinRequests(chatId: number) {
  return apiRequest<{ requests: ChatJoinRequestDto[] }>(`/api/chats/${chatId}/requests`);
}

export function apiRespondChatJoinRequest(chatId: number, requestId: number, action: "accept" | "decline") {
  return apiRequest<{ success: boolean }>(`/api/chats/${chatId}/requests/${requestId}`, {
    method: "PATCH",
    body: JSON.stringify({ action }),
  });
}

export function apiJoinByCode(code: string) {
  return apiRequest<{ joined: boolean; alreadyMember: boolean; membership: unknown | null; request: ChatJoinRequestDto | null }>(`/api/invites/${encodeURIComponent(code)}`, jsonBody({}));
}

export function apiInviteToChat(chatId: number, userId: number) {
  return apiRequest<{ added: boolean; invite: ChatInviteDto | null }>(`/api/chats/${chatId}/invites`, jsonBody({ userId }));
}

export function apiRemoveChatMember(chatId: number, userId: number) {
  return apiRequest<{ success: boolean }>(`/api/chats/${chatId}/members`, {
    method: "DELETE",
    body: JSON.stringify({ userId }),
  });
}

export function apiUpdateChat(chatId: number, payload: { name?: string; description?: string; visibility?: ChatVisibility; iconAttachmentId?: number | null }) {
  return apiRequest<{ chat: ChatDto }>(`/api/chats/${chatId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function apiSearchMessages(chatId: number, query: string) {
  return apiRequest<{ messages: ChatDto["messages"] }>(`/api/chats/${chatId}/messages/search?q=${encodeURIComponent(query)}`);
}

export function apiAdminStatus() {
  return apiRequest<{ stats: { users: number; online: number; chats: number; messages: number }; uptime: number; memory: { rss: number; heapTotal: number; heapUsed: number; external: number; arrayBuffers: number }; nodeVersion: string }>("/api/admin/status");
}

export function apiAdminLogs() {
  return apiRequest<{ logs: AuditLogDto[] }>("/api/admin/logs");
}

export function apiAdminDisconnect(userId: number) {
  return apiRequest<{ success: boolean }>(`/api/admin/users/${userId}/disconnect`, jsonBody({}));
}

export function apiAdminKick(chatId: number, userId: number) {
  return apiRequest<{ success: boolean }>(`/api/admin/chats/${chatId}/kick`, jsonBody({ userId }));
}

export function apiUpdateProfile(payload: { name?: string; avatarAttachmentId?: number | null }) {
  return apiRequest<{ user: UserDto }>("/api/users/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}


export function apiAdminChats() {
  return apiRequest<{ chats: Array<{ id: number; name: string | null; visibility: ChatVisibility; members: Array<{ userId: number; role: string; user: { name: string; email: string; status: string } }> }> }>("/api/admin/chats");
}


async function uploadFile(file: File, purpose: "message" | "user_avatar" | "chat_avatar", chatId?: number) {
  const session = await apiRequest<{
    attachment: AttachmentDto;
    uploadUrl: string;
    uploadMethod: "PUT" | "POST";
    uploadHeaders: Record<string, string>;
    uploadFields: Record<string, string> | null;
  }>("/api/attachments", jsonBody({
    ...(chatId !== undefined ? { chatId } : {}),
    purpose,
    fileName: file.name,
    fileSize: file.size,
    mimeType: file.type || "application/octet-stream",
  }));

  try {
    let uploadBody: BodyInit = file;
    let uploadHeaders: Record<string, string> = session.uploadHeaders;
    if (session.uploadMethod === "POST") {
      const formData = new FormData();
      Object.entries(session.uploadFields ?? {}).forEach(([key, value]) => formData.append(key, value));
      formData.append("file", file);
      uploadBody = formData;
      uploadHeaders = {};
    }

    const uploadResponse = await fetch(session.uploadUrl, {
      method: session.uploadMethod,
      headers: uploadHeaders,
      body: uploadBody,
      mode: "cors",
      credentials: /^https?:\/\//i.test(session.uploadUrl) ? "omit" : "same-origin",
    });
    if (!uploadResponse.ok) {
      throw new ApiError(uploadResponse.status, "Хранилище не приняло файл. Проверьте настройки S3 и CORS.");
    }

    return await apiRequest<{ attachment: AttachmentDto }>(
      `/api/attachments/${session.attachment.id}/complete`,
      jsonBody({}),
    );
  } catch (error) {
    await apiDeleteAttachment(session.attachment.id).catch(() => undefined);
    throw error;
  }
}

export function apiUploadAttachment(chatId: number, file: File) {
  return uploadFile(file, "message", chatId);
}

export function apiUploadAvatar(file: File, purpose: "user_avatar" | "chat_avatar", chatId?: number) {
  return uploadFile(file, purpose, chatId);
}

export function apiDeleteAttachment(attachmentId: number) {
  return apiRequest<{ success: boolean }>(`/api/attachments/${attachmentId}`, { method: "DELETE" });
}

export function apiAdminUsers(query = "") {
  return apiRequest<{ users: AdminUserDto[] }>(`/api/admin/users?q=${encodeURIComponent(query)}`);
}

export function apiAdminBlockUser(userId: number, reason = "") {
  return apiRequest<{ success: boolean }>(`/api/admin/users/${userId}/block`, jsonBody({ reason }));
}

export function apiAdminUnblockUser(userId: number) {
  return apiRequest<{ success: boolean }>(`/api/admin/users/${userId}/block`, { method: "DELETE" });
}
