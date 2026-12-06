import "../lib/env-loader.mjs";
import { createServer } from "http";
import { Server, Socket } from "socket.io";
import { Status } from "../generated/prisma/enums";
import { verifyToken } from "../lib/auth/auth";
import { getUserById, getUserSessionById, updateUserPresence } from "../lib/services/user";
import { getChatMemberIds, isChatMember } from "../lib/services/chat";
import { createMessage, markMessagesRead } from "../lib/services/message";
import { writeAuditLog } from "../lib/services/audit";
import { prisma } from "../lib/db/prisma";
import type { ChatActivityKind, SocketChatActivity } from "../lib/contracts";

const port = Number(process.env.SOCKET_PORT || 8080);
const allowedOrigins = (process.env.SOCKET_ALLOWED_ORIGINS || process.env.DOMAIN || process.env.domain || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const internalSecret = process.env.SOCKET_INTERNAL_SECRET;
const userSockets = new Map<number, Set<string>>();
const socketActivities = new Map<string, Map<number, ChatActivityKind>>();
const presenceTimers = new Map<number, NodeJS.Timeout>();
const presenceStates = new Map<number, Status>();
const AWAY_AFTER_MS = 5 * 60 * 1000;

function schedulePresenceAway(userId: number) {
  const previous = presenceTimers.get(userId);
  if (previous) clearTimeout(previous);
  const timer = setTimeout(async () => {
    if (presenceTimers.get(userId) !== timer) return;
    presenceTimers.delete(userId);
    if (!userSockets.has(userId) || presenceStates.get(userId) === Status.AWAY) return;
    try {
      await updateUserPresence(userId, Status.AWAY);

      if (!userSockets.has(userId)) {
        await updateUserPresence(userId, Status.OFFLINE);
        presenceStates.delete(userId);
        io.emit("presence:changed", { userId, status: Status.OFFLINE });
        return;
      }
      if (presenceTimers.has(userId)) {
        await updateUserPresence(userId, Status.ONLINE);
        presenceStates.set(userId, Status.ONLINE);
        io.emit("presence:changed", { userId, status: Status.ONLINE });
        return;
      }

      presenceStates.set(userId, Status.AWAY);
      io.emit("presence:changed", { userId, status: Status.AWAY });
    } catch (error) {
      console.error("Could not update away presence:", error);
    }
  }, AWAY_AFTER_MS);
  timer.unref?.();
  presenceTimers.set(userId, timer);
}

async function markUserActive(userId: number) {
  if (!userSockets.has(userId)) return;
  schedulePresenceAway(userId);
  if (presenceStates.get(userId) === Status.AWAY) {
    await updateUserPresence(userId, Status.ONLINE);
    presenceStates.set(userId, Status.ONLINE);
    io.emit("presence:changed", { userId, status: Status.ONLINE });
  }
}

async function safeAuditLog(input: Parameters<typeof writeAuditLog>[0]) {
  try {
    await writeAuditLog(input);
  } catch {
    return;
  }
}

const httpServer = createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/health") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ status: "ok" }));
    return;
  }

  const internalPaths = [
    "/internal/kick",
    "/internal/member-added",
    "/internal/member-removed",
    "/internal/message-created",
    "/internal/message-updated",
    "/internal/message-deleted",
    "/internal/message-reactions",
    "/internal/chat-read",
    "/internal/disconnect-user",
    "/internal/logout-user",
    "/internal/refresh-user",
    "/internal/user-profile-updated",
    "/internal/chat-updated",
  ];
  if (request.method !== "POST" || !internalPaths.includes(request.url || "")) {
    response.writeHead(404);
    response.end();
    return;
  }
  if (!internalSecret || request.headers["x-internal-secret"] !== internalSecret) {
    response.writeHead(403);
    response.end();
    return;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));

  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
      chatId?: number;
      userId?: number;
      message?: { chatId?: number };
      payload?: { chatId?: number; messageIds?: number[]; reader?: { id: number; name: string } };
      user?: { id?: number; name?: string; email?: string; status?: string; role?: string; avatarId?: number | null; avatar?: unknown };
      reason?: "left" | "removed";
    };

    if (request.url === "/internal/user-profile-updated") {
      const profile = body.user;
      const userId = Number(profile?.id);
      if (!Number.isInteger(userId) || userId <= 0 || typeof profile?.name !== "string") {
        response.writeHead(400);
        response.end();
        return;
      }
      const [friendships, memberships] = await Promise.all([
        prisma.friendship.findMany({ where: { userId }, select: { friendId: true } }),
        prisma.chatMember.findMany({ where: { userId }, select: { chatId: true } }),
      ]);
      const chatIds = [...new Set(memberships.map((membership) => membership.chatId))];
      const groupMembers = chatIds.length
        ? await prisma.chatMember.findMany({ where: { chatId: { in: chatIds } }, select: { userId: true } })
        : [];
      const recipients = new Set([userId, ...friendships.map((friendship) => friendship.friendId), ...groupMembers.map((member) => member.userId)]);
      emitToUsers([...recipients], "user:updated", profile);
    } else if (request.url === "/internal/disconnect-user" || request.url === "/internal/logout-user" || request.url === "/internal/refresh-user") {
      const userId = Number(body.userId);
      if (!Number.isInteger(userId) || userId <= 0) {
        response.writeHead(400);
        response.end();
        return;
      }
      const sockets = await io.in(`user:${userId}`).fetchSockets();
      for (const socket of sockets) {
        if (request.url === "/internal/disconnect-user") {
          socket.emit("session:revoked");
          socket.disconnect(true);
        } else if (request.url === "/internal/logout-user") {
          socket.disconnect(true);
        } else {
          socket.emit("sidebar:refresh");
        }
      }
    } else {
      const chatId = Number(body.chatId);
      if (!Number.isInteger(chatId) || chatId <= 0) {
        response.writeHead(400);
        response.end();
        return;
      }

      if (request.url === "/internal/chat-updated") {
        const memberIds = await getChatMemberIds(chatId);
        emitToUsers(memberIds, "chat:updated", { chatId });
        emitSidebarRefresh(memberIds);
      } else if (request.url === "/internal/chat-read") {
        const userId = Number(body.userId);
        const messageIds = Array.isArray(body.payload?.messageIds)
          ? body.payload.messageIds.map(Number).filter((id) => Number.isInteger(id) && id > 0)
          : [];
        const reader = body.payload?.reader;
        if (!Number.isInteger(userId) || userId <= 0 || !reader || reader.id !== userId || !messageIds.length) {
          response.writeHead(400);
          response.end();
          return;
        }
        await emitToChatMembers(chatId, "chat:read", { chatId, userId, reader, messageIds }, userId);
      } else {
        const messageEvents: Record<string, string> = {
          "/internal/message-created": "message:new",
          "/internal/message-updated": "message:updated",
          "/internal/message-deleted": "message:deleted",
          "/internal/message-reactions": "message:reactions",
        };
        const messageEvent = messageEvents[request.url || ""];

        if (messageEvent) {
          const isMessage = request.url === "/internal/message-created" || request.url === "/internal/message-updated";
          const payload = isMessage ? body.message : body.payload;
          if (!payload || Number(payload.chatId) !== chatId) {
            response.writeHead(400);
            response.end();
            return;
          }
          const memberIds = await emitToChatMembers(chatId, messageEvent, payload);
          emitSidebarRefresh(memberIds);
        } else {
          const userId = Number(body.userId);
          if (!Number.isInteger(userId) || userId <= 0) {
            response.writeHead(400);
            response.end();
            return;
          }

          if (request.url === "/internal/member-added") {
            if (!await isChatMember(chatId, userId) || (body.message && Number(body.message.chatId) !== chatId)) {
              response.writeHead(400);
              response.end();
              return;
            }
            const memberIds = await getChatMemberIds(chatId);
            if (body.message) emitToUsers(memberIds, "message:new", body.message);
            emitToUsers(memberIds, "chat:member-added", { chatId, userId });
            emitSidebarRefresh(memberIds);
          } else if (request.url === "/internal/member-removed") {
            if (body.message && Number(body.message.chatId) !== chatId) {
              response.writeHead(400);
              response.end();
              return;
            }
            const memberIds = await getChatMemberIds(chatId);
            if (body.message) emitToUsers(memberIds, "message:new", body.message);
            clearUserChatActivity(userId, chatId);
            emitToUsers(memberIds, "chat:activity", { chatId, userId, activity: "idle" });
            emitToUsers(memberIds, "chat:member-removed", { chatId, userId });
            emitSidebarRefresh(memberIds);

            const sockets = await io.in(`user:${userId}`).fetchSockets();
            for (const socket of sockets) {
              socket.emit(body.reason === "left" ? "chat:left" : "chat:kicked", { chatId });
              socket.emit("sidebar:refresh");
            }
          } else if (request.url === "/internal/kick") {
            const sockets = await io.in(`user:${userId}`).fetchSockets();
            for (const socket of sockets) {
              socket.emit("chat:kicked", { chatId });
              socket.emit("sidebar:refresh");
            }
          }
        }
      }
    }

    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ success: true }));
  } catch {
    response.writeHead(400);
    response.end();
  }
});

const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
    credentials: true,
  },
});

function emitToUsers(userIds: number[], event: string, payload: unknown) {
  for (const userId of userIds) io.to(`user:${userId}`).emit(event, payload);
}

function emitSidebarRefresh(userIds: number[]) {
  emitToUsers(userIds, "sidebar:refresh", {});
}

async function emitToChatMembers(chatId: number, event: string, payload: unknown, excludeUserId?: number) {
  const memberIds = await getChatMemberIds(chatId);
  emitToUsers(memberIds.filter((memberId) => memberId !== excludeUserId), event, payload);
  return memberIds;
}

function clearUserChatActivity(userId: number, chatId: number) {
  for (const socketId of userSockets.get(userId) ?? []) {
    const activities = socketActivities.get(socketId);
    activities?.delete(chatId);
    if (activities?.size === 0) socketActivities.delete(socketId);
  }
}

function hasOtherSocketActivity(userId: number, socketId: string, chatId: number) {
  return [...(userSockets.get(userId) ?? [])].some((otherSocketId) =>
    otherSocketId !== socketId && socketActivities.get(otherSocketId)?.has(chatId),
  );
}

function getToken(socket: Socket) {
  const cookies = socket.handshake.headers.cookie ?? "";
  const match = cookies.match(/(?:^|;\s*)token=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

function addUserSocket(userId: number, socketId: string) {
  const sockets = userSockets.get(userId) ?? new Set<string>();
  sockets.add(socketId);
  userSockets.set(userId, sockets);
}

function removeUserSocket(userId: number, socketId: string) {
  const sockets = userSockets.get(userId);
  if (!sockets) return false;
  sockets.delete(socketId);
  if (sockets.size) return false;
  userSockets.delete(userId);
  return true;
}

io.use(async (socket, next) => {
  const token = getToken(socket);
  if (!token) return next(new Error("Требуется авторизация"));
  try {
    const decoded = await verifyToken(token);
    const user = await getUserSessionById(decoded.userId);
    if (!user || user.isBanned || user.sessionVersion !== decoded.sessionVersion) {
      return next(new Error(user?.isBanned ? "Аккаунт заблокирован" : "Сессия завершена"));
    }
    socket.data.userId = decoded.userId;
    socket.data.userName = user.name;
    next();
  } catch {
    next(new Error("Недействительная сессия"));
  }
});

io.on("connection", async (socket) => {
  const userId = Number(socket.data.userId);
  addUserSocket(userId, socket.id);
  socketActivities.set(socket.id, new Map());

  socket.on("disconnect", async () => {
    const activities = socketActivities.get(socket.id);
    const activeChatIds = [...(activities?.keys() ?? [])];
    const becameOffline = removeUserSocket(userId, socket.id);
    socketActivities.delete(socket.id);

    for (const chatId of activeChatIds) {
      if (!hasOtherSocketActivity(userId, socket.id, chatId)) {
        await emitToChatMembers(chatId, "chat:activity", {
          chatId,
          userId,
          userName: socket.data.userName,
          activity: "idle",
        }, userId);
      }
    }

    await safeAuditLog({ actorId: userId, source: "USER", action: "socket.disconnected", entity: "User", entityId: userId });
    if (becameOffline) {
      const timer = presenceTimers.get(userId);
      if (timer) clearTimeout(timer);
      presenceTimers.delete(userId);
      presenceStates.delete(userId);
      await updateUserPresence(userId, Status.OFFLINE);
      io.emit("presence:changed", { userId, status: Status.OFFLINE });
    }
  });

  await socket.join(`user:${userId}`);
  if (!socket.connected) return;
  await updateUserPresence(userId, Status.ONLINE);
  presenceStates.set(userId, Status.ONLINE);
  schedulePresenceAway(userId);
  if (!socket.connected) {
    if (!userSockets.has(userId)) {
      const timer = presenceTimers.get(userId);
      if (timer) clearTimeout(timer);
      presenceTimers.delete(userId);
      presenceStates.delete(userId);
      await updateUserPresence(userId, Status.OFFLINE);
      io.emit("presence:changed", { userId, status: Status.OFFLINE });
    }
    return;
  }
  io.emit("presence:changed", { userId, status: Status.ONLINE });
  await safeAuditLog({ actorId: userId, source: "USER", action: "socket.connected", entity: "User", entityId: userId });

  socket.on("message:send", async (payload: { chatId?: number; text?: string; attachments?: number[] }, acknowledge?: (result: unknown) => void) => {
    try {
      const chatId = Number(payload?.chatId);
      if (!Number.isInteger(chatId) || chatId <= 0 || !await isChatMember(chatId, userId)) {
        acknowledge?.({ success: false, error: "Нет доступа к чату" });
        return;
      }
      const message = await createMessage(chatId, userId, {
        text: String(payload.text ?? ""),
        attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
      });
      const memberIds = await emitToChatMembers(chatId, "message:new", message);
      emitSidebarRefresh(memberIds);
      await safeAuditLog({
        actorId: userId,
        source: "USER",
        action: "message.sent_socket",
        entity: "Message",
        entityId: message.id,
        metadata: {
          chatId,
          fromId: userId,
          textLength: message.text.length,
          textPreview: message.text.slice(0, 200),
          attachmentCount: message.attachments.length,
          attachments: message.attachments.map(({ id, fileName, mimeType, fileSize }) => ({ id, fileName, mimeType, fileSize })),
        },
      });
      acknowledge?.({ success: true, message });
    } catch (error) {
      acknowledge?.({ success: false, error: error instanceof Error ? error.message : "Не удалось отправить сообщение" });
    }
  });

  socket.on("chat:activity", async (payload: { chatId?: number; activity?: ChatActivityKind }) => {
    const chatId = Number(payload?.chatId);
    const activity = payload?.activity;
    const allowed: ChatActivityKind[] = ["idle", "typing", "choosing_emoji", "choosing_attachment"];
    if (!Number.isInteger(chatId) || chatId <= 0 || !allowed.includes(activity as ChatActivityKind) || !await isChatMember(chatId, userId)) return;

    const activities = socketActivities.get(socket.id) ?? new Map<number, ChatActivityKind>();
    if (activity === "idle") {
      activities.delete(chatId);
      if (activities.size) socketActivities.set(socket.id, activities);
      else socketActivities.delete(socket.id);
      if (hasOtherSocketActivity(userId, socket.id, chatId)) return;
    } else {
      activities.set(chatId, activity as ChatActivityKind);
      socketActivities.set(socket.id, activities);
    }

    const state: SocketChatActivity = {
      chatId,
      userId,
      userName: socket.data.userName,
      activity: activity as ChatActivityKind,
    };
    await emitToChatMembers(chatId, "chat:activity", state, userId);
  });

  socket.on("chat:read", async (payload: { chatId?: number }) => {
    const chatId = Number(payload?.chatId);
    if (!Number.isInteger(chatId) || chatId <= 0 || !await isChatMember(chatId, userId)) return;
    const result = await markMessagesRead(chatId, userId);
    if (!result.count) return;

    const reader = await getUserById(userId);
    if (reader) {
      await emitToChatMembers(chatId, "chat:read", {
        chatId,
        userId,
        reader: { id: reader.id, name: reader.name },
        messageIds: result.messageIds,
      }, userId);
    }
    await safeAuditLog({ actorId: userId, source: "USER", action: "message.read", entity: "Chat", entityId: chatId, metadata: { count: result.count } });
  });

  socket.on("presence:activity", async () => {
    await markUserActive(userId);
  });
});

httpServer.listen(port, "0.0.0.0", () => {
  process.stdout.write(`Socket.IO server is listening on ${port}\n`);
});
