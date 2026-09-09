import { getChat } from "../lib/services/chat";
import { CreateMessageDto, UpdateMessageDto } from "../lib/services/dto/message";
import {
  createMessage,
  deleteMessage,
  getMessage,
  updateMessage,
} from "../lib/services/message";
import { getOnlineAcquaintedUsersIds, updateUser } from "../lib/services/user";
import { Status } from "@prisma/client";
import { Server } from "socket.io";

async function emitAquaintances(
  userId: number,
  message: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any,
  io: Server,
  userMap: Map<number, string>,
) {
  const acquaintances = await getOnlineAcquaintedUsersIds(userId);
  const users = Array.from(new Set([...userMap.keys(), ...acquaintances]));
  const userSockets = users
    .map((user) => userMap.get(user) as string)
    .filter((user) => !!user);
  io.to(userSockets).emit(message, data);
}

export async function changeStatus(
  userId: number,
  status: Status,
  io: Server,
  userMap: Map<number, string>,
) {
  await updateUser(userId, { status });
  await emitAquaintances(
    userId,
    "StatusChanged",
    { userId, status },
    io,
    userMap,
  );
}

export async function sendMessage(
  chatId: number,
  userId: number,
  message: CreateMessageDto,
  io: Server,
  userMap: Map<number, string>,
) {
  const chat = await getChat(Number(chatId));
  if (chat.users.every((user) => user.id !== userId)) {
    throw new Error("Unauthorized");
  }
  await createMessage(chatId, userId, message);
  await emitAquaintances(
    userId,
    "MessageCreated",
    {
      chatId,
      userId,
      message,
    },
    io,
    userMap,
  );
}

export async function editMessage(
  messageId: number,
  chatId: number,
  userId: number,
  messageDto: UpdateMessageDto,
  io: Server,
  userMap: Map<number, string>,
) {
  const chat = await getChat(Number(chatId));
  if (chat.users.every((user) => user.id !== userId)) {
    throw new Error("Unauthorized");
  }
  const message = await getMessage(messageId);
  if (message.fromId !== userId || message.chatId !== Number(chatId)) {
    throw new Error("Unauthorized");
  }
  await updateMessage(messageId, messageDto);
  await emitAquaintances(
    userId,
    "MessageUpdated",
    {
      chatId,
      userId,
      message,
    },
    io,
    userMap,
  );
}

export async function removeMessage(
  messageId: number,
  chatId: number,
  userId: number,
  io: Server,
  userMap: Map<number, string>,
) {
  const chat = await getChat(Number(chatId));
  if (chat.users.every((user) => user.id !== userId)) {
    throw new Error("Unauthorized");
  }
  const message = await getMessage(messageId);
  if (message.fromId !== userId || message.chatId !== Number(chatId)) {
    throw new Error("Unauthorized");
  }
  await deleteMessage(messageId);
  await emitAquaintances(
    userId,
    "MessageRemoved",
    {
      chatId,
      userId,
      message,
    },
    io,
    userMap,
  );
}

export async function sendUserTyping(
  chatId: number,
  userId: number,
  io: Server,
  userMap: Map<number, string>,
) {
  await emitAquaintances(userId, "UserTyping", { chatId, userId }, io, userMap);
}

export async function sendUserAttaching(
  chatId: number,
  userId: number,
  io: Server,
  userMap: Map<number, string>,
) {
  await emitAquaintances(
    userId,
    "UserAttaching",
    { chatId, userId },
    io,
    userMap,
  );
}
