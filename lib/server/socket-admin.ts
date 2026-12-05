import type { MessageDto, MessageReactionDto, SocketChatRead } from "../contracts";

async function sendSocketCommand(path: string, payload: object) {
  const socketUrl = process.env.SOCKET_INTERNAL_URL || "http://127.0.0.1:8080";
  const secret = process.env.SOCKET_INTERNAL_SECRET;
  if (!secret) return;

  try {
    await fetch(`${socketUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": secret,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    return;
  }
}

export function notifySocketKick(chatId: number, userId: number) {
  return sendSocketCommand("/internal/kick", { chatId, userId });
}

export function notifySocketMemberAdded(chatId: number, userId: number, message?: MessageDto | null) {
  return sendSocketCommand("/internal/member-added", { chatId, userId, message: message ?? undefined });
}

export function notifySocketMemberRemoved(chatId: number, userId: number, message?: MessageDto | null, reason: "left" | "removed" = "removed") {
  return sendSocketCommand("/internal/member-removed", { chatId, userId, message: message ?? undefined, reason });
}

export function notifySocketMessage(chatId: number, message: MessageDto) {
  return sendSocketCommand("/internal/message-created", { chatId, message });
}

export function notifySocketUserDisconnected(userId: number) {
  return sendSocketCommand("/internal/disconnect-user", { userId });
}

export function notifySocketSidebarRefresh(userId: number) {
  return sendSocketCommand("/internal/refresh-user", { userId });
}

export function notifySocketUserLogout(userId: number) {
  return sendSocketCommand("/internal/logout-user", { userId });
}

export function notifySocketMessageUpdated(chatId: number, message: MessageDto) {
  return sendSocketCommand("/internal/message-updated", { chatId, message });
}

export function notifySocketMessageDeleted(chatId: number, messageId: number) {
  return sendSocketCommand("/internal/message-deleted", { chatId, payload: { chatId, id: messageId } });
}

export function notifySocketMessageReactions(chatId: number, messageId: number, reactions: MessageReactionDto[]) {
  return sendSocketCommand("/internal/message-reactions", { chatId, payload: { chatId, messageId, reactions } });
}

export function notifySocketChatRead(payload: SocketChatRead) {
  return sendSocketCommand("/internal/chat-read", {
    chatId: payload.chatId,
    userId: payload.userId,
    payload: { messageIds: payload.messageIds, reader: payload.reader },
  });
}

export function notifySocketUserProfileUpdated(user: { id: number; name: string; email: string; status: string; role: string; avatarId: number | null; avatar: { id: number; fileName: string; fileSize: number; mimeType: string; uploadedAt: Date } | null }) {
  return sendSocketCommand("/internal/user-profile-updated", { user });
}

export function notifySocketChatUpdated(chatId: number) {
  return sendSocketCommand("/internal/chat-updated", { chatId });
}
