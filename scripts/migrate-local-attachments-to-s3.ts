import "../lib/env-loader.mjs";
import { prisma } from "../lib/db/prisma";
import { getLocalStorageFilePath, migrateLocalStorageFileToS3, isS3Storage } from "../lib/storage";

async function main() {
  if (!isS3Storage()) throw new Error("Установите STORAGE_DRIVER=s3 перед переносом файлов");

  const attachments = await prisma.attachment.findMany({
    where: { isUploaded: true },
    select: { id: true, fileKey: true, fileName: true, fileSize: true, mimeType: true },
    orderBy: { id: "asc" },
  });

  let uploaded = 0;
  let alreadyPresent = 0;
  const failures: string[] = [];

  for (const attachment of attachments) {
    try {
      const created = await migrateLocalStorageFileToS3(
        attachment.fileKey,
        getLocalStorageFilePath(attachment.fileKey),
        attachment.fileSize,
        attachment.mimeType,
      );
      if (created) uploaded += 1;
      else alreadyPresent += 1;
      process.stdout.write(`${created ? "Перенесено" : "Уже существует"}: ${attachment.fileName} (#${attachment.id})\n`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Неизвестная ошибка";
      failures.push(`${attachment.id}: ${attachment.fileName}: ${message}`);
      process.stderr.write(`Ошибка: ${attachment.fileName} (#${attachment.id}): ${message}\n`);
    }
  }

  process.stdout.write(`Готово. Перенесено: ${uploaded}; уже было в S3: ${alreadyPresent}; ошибок: ${failures.length}\n`);
  if (failures.length) process.exitCode = 1;
}

main()
  .catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
