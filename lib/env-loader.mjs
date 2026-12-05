import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requestedMode = String(process.env.MESSENGER_ENV || "").toLowerCase();
const isProduction = requestedMode === "prod" || requestedMode === "production" || (!requestedMode && process.env.NODE_ENV === "production");
const isTest = requestedMode === "test" || (!requestedMode && process.env.NODE_ENV === "test");
const isLocal = requestedMode === "local" || requestedMode === "development";
const envFiles = isProduction
  ? [".env.prod"]
  : isTest
    ? [".env.test"]
    : isLocal
      ? [".env"]
      : [".env.test", ".env"];

for (const envFile of envFiles) {
  const filePath = path.join(projectRoot, envFile);
  if (!existsSync(filePath)) continue;

  const values = parseEnv(readFileSync(filePath, "utf8"));
  for (const [key, value] of Object.entries(values)) {
    if (process.env[key] === undefined || process.env[key] === "") {
      process.env[key] = value;
    }
  }

  if (process.env.DATABASE_URL?.trim()) break;
}

if (!process.env.DATABASE_URL?.trim() && !isProduction) {
  const user = process.env.POSTGRES_USER || "postgres";
  const password = process.env.POSTGRES_PASSWORD || "messenger_test_password";
  const host = process.env.POSTGRES_HOST || "localhost";
  const port = process.env.POSTGRES_PORT || "5432";
  const database = process.env.POSTGRES_DB || "messenger_test";
  process.env.DATABASE_URL = `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${encodeURIComponent(database)}`;
}
