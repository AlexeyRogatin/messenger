import { resolve } from "node:path";
import { createS3DownloadUrl, createS3UploadUrl, deleteS3Object, migrateLocalFileToS3, verifyS3Upload } from "./s3";

export function isS3Storage() {
  return (process.env.STORAGE_DRIVER || "local").toLowerCase() === "s3";
}

export async function createStorageUploadUrl(fileKey: string, mimeType: string, attachmentId: number) {
  if (isS3Storage()) {
    const upload = await createS3UploadUrl(fileKey, mimeType);
    return { ...upload, method: "POST" as const, headers: {}, fields: upload.fields };
  }
  return {
    url: `/api/attachments/${attachmentId}/content`,
    method: "PUT" as const,
    headers: { "Content-Type": mimeType },
    fields: null,
  };
}

export function getLocalStorageFilePath(fileKey: string) {
  if (!/^[a-f0-9-]+(?:\.[a-z0-9.]+)?$/i.test(fileKey)) {
    throw new Error("Некорректный ключ файла");
  }
  return resolve(process.env.UPLOADS_DIR || `${process.cwd()}/uploads`, fileKey);
}

export async function verifyStorageUpload(fileKey: string, filePath: string, fileSize: number, mimeType: string) {
  if (isS3Storage()) return verifyS3Upload(fileKey, fileSize, mimeType);

  const { stat } = await import("node:fs/promises");
  const info = await stat(filePath).catch(() => null);
  if (!info?.isFile() || info.size !== fileSize) throw new Error("Файл не был загружен полностью");
}

export async function createStorageDownloadUrl(fileKey: string, fileName: string, mimeType: string) {
  if (!isS3Storage()) return null;
  return createS3DownloadUrl(fileKey, fileName, mimeType);
}

export async function deleteStorageObject(fileKey: string) {
  if (isS3Storage()) return deleteS3Object(fileKey);
  const { rm } = await import("node:fs/promises");
  await rm(getLocalStorageFilePath(fileKey), { force: true });
}


export async function migrateLocalStorageFileToS3(fileKey: string, filePath: string, fileSize: number, mimeType: string) {
  if (!isS3Storage()) throw new Error("Для переноса необходимо установить STORAGE_DRIVER=s3");
  return migrateLocalFileToS3(fileKey, filePath, fileSize, mimeType);
}
