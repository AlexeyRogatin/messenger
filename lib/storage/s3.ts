import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";

let internalClient: S3Client | null = null;
let publicClient: S3Client | null = null;

function getConfig() {
  const bucket = process.env.S3_BUCKET;
  const accessKeyId = process.env.S3_ACCESS_KEY || process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_KEY || process.env.AWS_SECRET_ACCESS_KEY;

  if (!bucket) throw new Error("Не задан S3_BUCKET");
  if (Boolean(accessKeyId) !== Boolean(secretAccessKey)) {
    throw new Error("Нужно одновременно задать S3_ACCESS_KEY и S3_SECRET_KEY");
  }

  return {
    bucket,
    region: process.env.S3_REGION || "us-east-1",
    credentials: accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
  };
}

function createClient(endpoint: string | undefined) {
  const config = getConfig();
  const forcePathStyle = process.env.S3_FORCE_PATH_STYLE === undefined
    ? Boolean(endpoint)
    : process.env.S3_FORCE_PATH_STYLE === "true";
  return new S3Client({
    region: config.region,
    credentials: config.credentials,
    endpoint,
    forcePathStyle,
  });
}

function getInternalClient() {
  if (!internalClient) internalClient = createClient(process.env.S3_ENDPOINT || undefined);
  return internalClient;
}

function getPublicClient() {
  if (!publicClient) {
    publicClient = createClient(process.env.S3_PUBLIC_ENDPOINT || process.env.S3_ENDPOINT || undefined);
  }
  return publicClient;
}

function uploadUrlTtl() {
  const value = Number(process.env.S3_UPLOAD_URL_TTL_SECONDS || 600);
  return Number.isInteger(value) ? Math.min(Math.max(value, 60), 3600) : 600;
}

function downloadUrlTtl() {
  const value = Number(process.env.S3_DOWNLOAD_URL_TTL_SECONDS || 300);
  return Number.isInteger(value) ? Math.min(Math.max(value, 60), 3600) : 300;
}

export async function createS3UploadUrl(fileKey: string, mimeType: string) {
  const { bucket } = getConfig();
  const upload = await createPresignedPost(getPublicClient(), {
    Bucket: bucket,
    Key: fileKey,
    Fields: { "Content-Type": mimeType },
    Conditions: [
      ["content-length-range", 1, 50 * 1024 * 1024],
      ["eq", "$Content-Type", mimeType],
    ],
    Expires: uploadUrlTtl(),
  });
  return { url: upload.url, fields: upload.fields };
}

export async function verifyS3Upload(fileKey: string, fileSize: number, mimeType: string) {
  const { bucket } = getConfig();
  const result = await getInternalClient().send(new HeadObjectCommand({ Bucket: bucket, Key: fileKey }));
  if (result.ContentLength !== fileSize) throw new Error("Размер загруженного файла не совпадает с заявленным");
  const uploadedMimeType = result.ContentType?.split(";")[0].trim().toLowerCase();
  if (uploadedMimeType !== mimeType) {
    throw new Error("Тип загруженного файла не совпадает с заявленным");
  }
}

export async function createS3DownloadUrl(fileKey: string, fileName: string, mimeType: string) {
  const { bucket } = getConfig();
  const previewable = mimeType.startsWith("image/") || mimeType.startsWith("video/") || mimeType.startsWith("audio/");
  const disposition = `${previewable ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(fileName)}`;
  return getSignedUrl(
    getPublicClient(),
    new GetObjectCommand({
      Bucket: bucket,
      Key: fileKey,
      ResponseContentType: mimeType || "application/octet-stream",
      ResponseContentDisposition: disposition,
    }),
    { expiresIn: downloadUrlTtl() },
  );
}

export async function deleteS3Object(fileKey: string) {
  const { bucket } = getConfig();
  await getInternalClient().send(new DeleteObjectCommand({ Bucket: bucket, Key: fileKey }));
}


export async function migrateLocalFileToS3(fileKey: string, filePath: string, fileSize: number, mimeType: string) {
  const { bucket } = getConfig();
  try {
    const existing = await getInternalClient().send(new HeadObjectCommand({ Bucket: bucket, Key: fileKey }));
    if (existing.ContentLength === fileSize && (!existing.ContentType || existing.ContentType.split(";")[0].trim().toLowerCase() === mimeType)) {
      return false;
    }
    throw new Error(`В S3 уже существует объект ${fileKey} с другими параметрами`);
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    const name = (error as { name?: string })?.name;
    if (status !== 403 && status !== 404 && name !== "NotFound" && name !== "NoSuchKey") throw error;
  }

  const info = await stat(filePath);
  if (!info.isFile() || info.size !== fileSize) {
    throw new Error(`Локальный файл ${filePath} отсутствует или имеет неожиданный размер`);
  }

  await getInternalClient().send(new PutObjectCommand({
    Bucket: bucket,
    Key: fileKey,
    Body: createReadStream(filePath),
    ContentLength: fileSize,
    ContentType: mimeType,
  }));
  await verifyS3Upload(fileKey, fileSize, mimeType);
  return true;
}
