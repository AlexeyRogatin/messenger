import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";
import { CreateMessageDto, UpdateMessageDto } from "./dto/message";

export async function getMessage(id: number) {
  try {
    return await prisma.message.findUniqueOrThrow({ where: { id } });
  } catch (error) {
    throw new Error(`Error getting message: ${error}`);
  }
}

export async function createMessage(
  chatId: number,
  userId: number,
  message: CreateMessageDto,
) {
  try {
    return await prisma.message.create({
      data: {
        ...message,
        chatId,
        fromId: userId,
        attachments: { connect: message.attachments.map((id) => ({ id })) },
      },
    });
  } catch (error) {
    throw new Error(`Error creating message: ${error}`);
  }
}

export async function updateMessage(id: number, dto: UpdateMessageDto) {
  try {
    const { attachments, ...scalarData } = dto;

    const data: Prisma.MessageUpdateInput = { ...scalarData };

    if (attachments !== undefined) {
      data.attachments = {
        set: attachments.map((id) => ({ id })),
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

export async function deleteMessage(id: number) {
  try {
    return await prisma.message.delete({
      where: { id },
    });
  } catch (error) {
    throw new Error(`Error deleting message: ${error}`);
  }
}
