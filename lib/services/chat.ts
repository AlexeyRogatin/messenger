import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";
import { ChatDto, CreateChatDto, UpdateChatDto } from "./dto/chat";
import { MessageDto } from "./dto/message";

export async function getChat(id: number): Promise<ChatDto> {
  try {
    const chat = await prisma.chat.findUniqueOrThrow({
      where: { id },
      include: {
        users: true,
      },
    });
    return chat;
  } catch (error) {
    throw new Error(`Error getting chat: ${error}`);
  }
}

export async function getChatMessages(
  id: number,
  show: number = 50,
  page: number = 0,
): Promise<MessageDto[]> {
  try {
    const messages = await prisma.message.findMany({
      where: { chatId: id },
      include: {
        from: true,
        seenBy: true,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: show,
      skip: show * page,
    });
    return messages;
  } catch (error) {
    throw new Error(`Error getting messages: ${error}`);
  }
}

export async function createChat(userId: number, chat: CreateChatDto) {
  const allUserIds = Array.from([...new Set([userId, ...chat.users])]);

  try {
    prisma.chat.create({
      data: {
        ...chat,
        users: { connect: allUserIds.map((id) => ({ id })) },
        creatorId: userId,
      },
    });
  } catch (error) {
    throw new Error(`Error creating chat: ${error}`);
  }
}

export async function updateChat(id: number, dto: UpdateChatDto) {
  try {
    const { users, ...scalarData } = dto;

    const data: Prisma.ChatUpdateInput = { ...scalarData };

    if (users !== undefined) {
      data.users = {
        set: users.map((id) => ({ id })),
      };
    }

    return await prisma.message.update({
      where: { id },
      data,
    });
  } catch (error) {
    console.error(`Error updating message ${id}:`, error);
    throw new Error("Failed to update message");
  }
}

export async function setChatUsers(id: number, userIds: number[]) {
  try {
    prisma.chat.update({
      where: { id },
      data: { users: { set: userIds.map((id) => ({ id })) } },
    });
  } catch (error) {
    throw new Error(`Error setting chat users: ${error}`);
  }
}

export async function addUsersToChat(id: number, userIds: number[]) {
  try {
    prisma.chat.update({
      where: { id },
      data: { users: { connect: userIds.map((id) => ({ id })) } },
    });
  } catch (error) {
    throw new Error(`Error adding users to chat: ${error}`);
  }
}

export async function removeUsersFromChat(id: number, userIds: number[]) {
  try {
    prisma.chat.update({
      where: { id },
      data: { users: { disconnect: userIds.map((id) => ({ id })) } },
    });
  } catch (error) {
    throw new Error(`Error removing users from chat: ${error}`);
  }
}

export async function deleteChat(id: number) {
  try {
    prisma.chat.delete({ where: { id } });
  } catch (error) {
    throw new Error(`Error deleting chat: ${error}`);
  }
}
