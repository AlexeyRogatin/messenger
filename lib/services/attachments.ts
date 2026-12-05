import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, extname } from "node:path";
import { prisma } from "../db/prisma";
import {
  createStorageDownloadUrl,
  createStorageUploadUrl,
  deleteStorageObject,
  getLocalStorageFilePath,
  isS3Storage,
  verifyStorageUpload,
} from "../storage";

const MAX_ATTACHMENT_SIZE = 50 * 1024 * 1024;
const UPLOAD_SESSION_LIFETIME_MS = 60 * 60 * 1000;
const blockedMimeTypes = new Set([
  "text/html",
  "image/svg+xml",
  "application/javascript",
  "text/javascript",
  "application/x-msdownload",
  "application/x-sh",
]);

export function sanitizeAttachmentMetadata(input: { fileName: unknown; fileSize: unknown; mimeType: unknown }) {
  const fileSize = Number(input.fileSize);
  if (!Number.isSafeInteger(fileSize) || fileSize < 1 || fileSize > MAX_ATTACHMENT_SIZE) {
    throw new Error("Размер файла должен быть от 1 байта до 50 МБ");
  }

  const fileName = basename(String(input.fileName ?? "file").replaceAll("\\", "/"))
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[\\/:*?"<>|]/g, "_")
    .slice(0, 180) || "file";
  const mimeType = String(input.mimeType || "application/octet-stream")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (blockedMimeTypes.has(mimeType)) throw new Error("Этот тип файла нельзя загружать");

  return { fileName, fileSize, mimeType };
}

function getFileExtension(fileName: string) {
  return extname(fileName).toLowerCase().replace(/[^a-z0-9.]/g, "").slice(0, 12);
}

export async function cleanupExpiredAttachmentUploads() {
  const expired = await prisma.attachment.findMany({
    where: { isUploaded: false, uploadExpiresAt: { lt: new Date() } },
    select: { id: true, fileKey: true },
  });
  if (!expired.length) return;

  await Promise.all(expired.map(async ({ id, fileKey }) => {
    try {
      await removeStoredAttachment(fileKey);
      await prisma.attachment.delete({ where: { id } });
    } catch {
      return;
    }
  }));
}

export async function createAttachmentUpload(userId: number, input: { fileName: unknown; fileSize: unknown; mimeType: unknown }) {
  const metadata = sanitizeAttachmentMetadata(input);
  await cleanupExpiredAttachmentUploads();

  const fileKey = `${randomUUID()}${getFileExtension(metadata.fileName)}`;
  const attachment = await prisma.attachment.create({
    data: {
      ...metadata,
      fileKey,
      uploaderId: userId,
      isUploaded: false,
      uploadExpiresAt: new Date(Date.now() + UPLOAD_SESSION_LIFETIME_MS),
    },
    select: {
      id: true,
      fileName: true,
      fileSize: true,
      mimeType: true,
      uploadedAt: true,
    },
  });

  try {
    const upload = await createStorageUploadUrl(fileKey, metadata.mimeType, attachment.id);
    return {
      attachment,
      uploadUrl: upload.url,
      uploadMethod: upload.method,
      uploadHeaders: upload.headers,
      uploadFields: upload.fields,
    };
  } catch (error) {
    await prisma.attachment.delete({ where: { id: attachment.id } });
    throw error;
  }
}

export async function writeLocalAttachmentUpload(id: number, userId: number, data: Uint8Array, contentType: string) {
  if (isS3Storage()) throw new Error("Прямая загрузка на сервер отключена для S3-хранилища");

  const attachment = await prisma.attachment.findFirst({
    where: { id, uploaderId: userId, isUploaded: false, uploadExpiresAt: { gt: new Date() } },
    select: { fileKey: true, fileSize: true, mimeType: true },
  });
  if (!attachment) throw new Error("Сессия загрузки не найдена или истекла");
  if (data.byteLength !== attachment.fileSize) throw new Error("Размер файла не совпадает с заявленным");
  if (contentType.split(";")[0].trim().toLowerCase() !== attachment.mimeType) {
    throw new Error("Тип файла не совпадает с заявленным");
  }

  const filePath = getLocalStorageFilePath(attachment.fileKey);
  await mkdir(process.env.UPLOADS_DIR || `${process.cwd()}/uploads`, { recursive: true });
  await writeFile(filePath, data, { flag: "wx" });
  return { success: true };
}

export async function completeAttachmentUpload(id: number, userId: number) {
  const attachment = await prisma.attachment.findFirst({
    where: { id, uploaderId: userId },
  });
  if (!attachment) throw new Error("Вложение не найдено");
  if (attachment.isUploaded) {
    return {
      id: attachment.id,
      fileName: attachment.fileName,
      fileSize: attachment.fileSize,
      mimeType: attachment.mimeType,
      uploadedAt: attachment.uploadedAt,
    };
  }
  if (!attachment.uploadExpiresAt || attachment.uploadExpiresAt < new Date()) {
    throw new Error("Время загрузки истекло. Попробуйте выбрать файл ещё раз");
  }

  await verifyStorageUpload(
    attachment.fileKey,
    getLocalStorageFilePath(attachment.fileKey),
    attachment.fileSize,
    attachment.mimeType,
  );

  const completed = await prisma.attachment.update({
    where: { id },
    data: { isUploaded: true, uploadedAt: new Date(), uploadExpiresAt: null },
    select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true },
  });
  return completed;
}

export async function getAttachmentForUser(id: number, userId: number) {
  const attachment = await prisma.attachment.findFirst({
    where: { id, isUploaded: true },
    include: {
      messages: {
        select: {
          chat: {
            select: {
              members: {
                where: { userId },
                select: { id: true },
              },
            },
          },
        },
      },
      chats: {
        where: {
          OR: [
            { members: { some: { userId } } },
            { visibility: "PUBLIC" },
            { invites: { some: { inviteeId: userId, status: "PENDING" } } },
          ],
        },
        select: { id: true, visibility: true },
      },
      avatarFor: { select: { id: true } },
    },
  });

  if (!attachment) return null;
  const isMessageMember = attachment.messages.some((message) => message.chat.members.length > 0);
  const isChatMember = attachment.chats.length > 0;
  const isPublicProfileAvatar = Boolean(attachment.avatarFor);
  if (!isPublicProfileAvatar && !isChatMember && (attachment.messages.length ? !isMessageMember : attachment.uploaderId !== userId)) return null;

  return {
    attachment: {
      id: attachment.id,
      fileName: attachment.fileName,
      fileSize: attachment.fileSize,
      mimeType: attachment.mimeType,
      uploadedAt: attachment.uploadedAt,
    },
    fileKey: attachment.fileKey,
    filePath: getLocalStorageFilePath(attachment.fileKey),
  };
}

export async function createAttachmentDownloadUrl(fileKey: string, fileName: string, mimeType: string) {
  return createStorageDownloadUrl(fileKey, fileName, mimeType);
}

export async function deleteAttachmentForUser(id: number, userId: number) {
  const attachment = await prisma.attachment.findUnique({
    where: { id },
    include: {
      _count: { select: { messages: true, chats: true } },
      avatarFor: { select: { id: true } },
    },
  });

  if (!attachment || attachment.uploaderId !== userId) throw new Error("Вложение не найдено");
  if (attachment._count.messages || attachment._count.chats || attachment.avatarFor) throw new Error("Вложение уже используется");

  await prisma.attachment.delete({ where: { id } });
  await removeStoredAttachment(attachment.fileKey);
  return { success: true };
}

export async function removeStoredAttachment(fileKey: string) {
  await deleteStorageObject(fileKey);
}

export async function readAttachmentFile(filePath: string) {
  return readFile(filePath);
}

export const MAX_ATTACHMENT_SIZE_BYTES = MAX_ATTACHMENT_SIZE;
