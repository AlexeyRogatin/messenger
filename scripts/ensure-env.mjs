import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requestedMode = String(process.argv[2] || process.env.MESSENGER_ENV || "").toLowerCase();
const production = requestedMode === "prod" || requestedMode === "production" || (!requestedMode && process.env.NODE_ENV === "production");
const local = requestedMode === "local" || requestedMode === "development" || (!requestedMode && process.env.NODE_ENV !== "production" && !existsSync(path.join(projectRoot, ".env.test")) && existsSync(path.join(projectRoot, ".env")));
const envFile = production ? ".env.prod" : local ? ".env" : ".env.test";
const exampleFile = production ? ".env.prod.example" : local ? ".env.example" : ".env.test.example";
const targetPath = path.join(projectRoot, envFile);
const examplePath = path.join(projectRoot, exampleFile);

function setEnvValue(content, key, value) {
  const lines = content.split(/\r?\n/);
  const expression = new RegExp(`^\\s*${key}\\s*=`);
  const index = lines.findIndex((line) => expression.test(line));
  if (index >= 0) lines[index] = `${key}=${value}`;
  else lines.push(`${key}=${value}`);
  return lines.join("\n").replace(/\n+$/, "") + "\n";
}

function normalizeTestDatabasePort() {
  if (production || local) return;

  let content = readFileSync(targetPath, "utf8");
  const values = parseEnv(content);
  const databasePort = values.POSTGRES_HOST_PORT || "15432";

  if (!/^\d+$/.test(databasePort) || Number(databasePort) < 1 || Number(databasePort) > 65535) {
    throw new Error("POSTGRES_HOST_PORT должен быть TCP-портом от 1 до 65535");
  }

  content = setEnvValue(content, "POSTGRES_HOST_PORT", databasePort);
  try {
    const databaseUrl = new URL(values.DATABASE_URL || "");
    if (["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname)) {
      databaseUrl.port = databasePort;
      content = setEnvValue(content, "DATABASE_URL", databaseUrl.toString());
    }
  } catch {
    throw new Error("DATABASE_URL в .env.test имеет некорректный формат");
  }

  const appPort = values.APP_HOST_PORT || "3001";
  const socketPort = values.SOCKET_HOST_PORT || "8081";
  const s3Port = values.S3_HOST_PORT || "9002";
  const localUrls = [
    ["DOMAIN", appPort],
    ["S3_CORS_ORIGIN", appPort],
    ["NEXT_PUBLIC_SOCKET_URL", socketPort],
    ["S3_PUBLIC_ENDPOINT", s3Port],
  ];

  for (const [key, port] of localUrls) {
    const currentValue = parseEnv(content)[key];
    try {
      const url = new URL(currentValue || "");
      if (["localhost", "127.0.0.1"].includes(url.hostname)) {
        url.port = port;
        content = setEnvValue(content, key, url.toString().replace(/\/$/, ""));
      }
    } catch {
      throw new Error(`${key} в .env.test имеет некорректный URL`);
    }
  }

  for (const [key, value] of [["APP_HOST_PORT", appPort], ["SOCKET_HOST_PORT", socketPort], ["S3_HOST_PORT", s3Port], ["SILO_CONSOLE_HOST_PORT", values.SILO_CONSOLE_HOST_PORT || "9003"]]) {
    content = setEnvValue(content, key, value);
  }

  writeFileSync(targetPath, content);
}

if (!existsSync(targetPath)) {
  if (!existsSync(examplePath)) {
    throw new Error(`Не найден файл ${exampleFile}, из которого можно создать ${envFile}`);
  }
  copyFileSync(examplePath, targetPath);
  process.stdout.write(`Создан ${envFile} из ${exampleFile}. Проверьте значения перед запуском.\n`);
} else {
  process.stdout.write(`Используется конфигурация ${envFile}.\n`);
}

normalizeTestDatabasePort();

if (production) {
  const content = readFileSync(targetPath, "utf8");
  if (content.includes("REPLACE_WITH_")) {
    throw new Error(`Перед запуском production замените все REPLACE_WITH_* значения в ${envFile}`);
  }
  process.stdout.write("Production-конфигурация загружена. Проверьте публичные HTTPS-адреса.\n");
}
