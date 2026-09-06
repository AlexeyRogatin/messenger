import { Attachment } from "@prisma/client";
import { prisma } from "../db/prisma";
import { AttachementDraft } from "./dto/attachment";

export async function getAttachment(id: number): Promise<Attachment> {
  try {
    return await prisma.attachment.findUniqueOrThrow({ where: { id } });
  } catch (error) {
    throw new Error(`Error getting chat: ${error}`);
  }
}

export async function createAttachmentDraft(
  userId: number,
  draft: AttachementDraft,
): Promise<Attachment> {
  try {
    return await prisma.attachment.create({
      data: { ...draft, uploaderId: userId, fileSize: 0 },
    });
  } catch (error) {
    throw new Error(`Error getting chat: ${error}`);
  }
}

export async function finalizeAttachment(
  attachmentId: number,
  fileSize: number,
): Promise<Attachment> {
  try {
    return await prisma.attachment.update({
      where: { id: attachmentId },
      data: { fileSize },
    });
  } catch (error) {
    throw new Error(`Error getting chat: ${error}`);
  }
}

export async function deleteAttachment(id: number) {
  try {
    return await prisma.attachment.delete({ where: { id } });
  } catch (error) {
    throw new Error(`Error getting chat: ${error}`);
  }
}
