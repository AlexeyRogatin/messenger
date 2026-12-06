import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { execFileSync } from "node:child_process";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envPath = path.join(projectRoot, ".env.home");
const examplePath = path.join(projectRoot, ".env.home.example");
const command = String(process.argv[2] || "init").toLowerCase();

function readValues() {
  return parseEnv(readFileSync(envPath, "utf8"));
}

function setValue(key, value) {
  const lines = readFileSync(envPath, "utf8").split(/\r?\n/);
  const pattern = new RegExp(`^\\s*${key}\\s*=`);
  const index = lines.findIndex((line) => pattern.test(line));
  if (index >= 0) lines[index] = `${key}=${value}`;
  else lines.push(`${key}=${value}`);
  writeFileSync(envPath, `${lines.join("\n").replace(/\n+$/, "")}\n`);
}

function ensureFile() {
  if (!existsSync(envPath)) {
    copyFileSync(examplePath, envPath);
    process.stdout.write("Создан .env.home из .env.home.example.\n");
  }
}

function generateSecrets() {
  const values = readValues();
  const secretKeys = [
    "POSTGRES_PASSWORD",
    "JWT_SECRET",
    "SOCKET_INTERNAL_SECRET",
    "MINIO_ROOT_PASSWORD",
    "S3_SECRET_KEY",
  ];
  for (const key of secretKeys) {
    const value = values[key] || "";
    if (!value || value.startsWith("REPLACE_WITH_")) setValue(key, randomBytes(32).toString("hex"));
  }
}

function normalizeSubdomain(value) {
  return value.trim().toLowerCase().replace(/\.duckdns\.org$/i, "");
}

function syncPublicUrls() {
  const values = readValues();
  const subdomain = normalizeSubdomain(values.DUCKDNS_SUBDOMAIN || "");
  if (!subdomain) return;
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(subdomain)) {
    throw new Error("DUCKDNS_SUBDOMAIN должен содержать только латинские буквы, цифры и дефисы без .duckdns.org");
  }
  const domain = `${subdomain}.duckdns.org`;
  const origin = `https://${domain}`;
  const derived = {
    DUCKDNS_SUBDOMAIN: subdomain,
    CHAT_DOMAIN: domain,
    DOMAIN: origin,
    NEXT_PUBLIC_SOCKET_URL: origin,
    SOCKET_ALLOWED_ORIGINS: origin,
    S3_ENDPOINT: "http://object-storage:9000",
    S3_PUBLIC_ENDPOINT: origin,
    S3_CORS_ORIGIN: origin,
    S3_CORS_ORIGINS: origin,
    S3_FORCE_PATH_STYLE: "true",
    STORAGE_DRIVER: "s3",
  };
  for (const [key, value] of Object.entries(derived)) setValue(key, value);
}

function validate() {
  const values = readValues();
  const missing = [];
  if (!values.DUCKDNS_SUBDOMAIN?.trim()) missing.push("DUCKDNS_SUBDOMAIN");
  if (!values.DUCKDNS_TOKEN?.trim()) missing.push("DUCKDNS_TOKEN");
  if (!values.ACME_EMAIL?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.ACME_EMAIL)) missing.push("ACME_EMAIL");
  for (const key of ["POSTGRES_PASSWORD", "JWT_SECRET", "SOCKET_INTERNAL_SECRET", "MINIO_ROOT_PASSWORD", "S3_SECRET_KEY"]) {
    if (!values[key] || values[key].startsWith("REPLACE_WITH_") || values[key].length < 32) missing.push(key);
  }
  if (missing.length) {
    throw new Error(`Заполни обязательные поля в .env.home: ${[...new Set(missing)].join(", ")}`);
  }
  if (values.S3_ACCESS_KEY === values.MINIO_ROOT_USER || values.S3_SECRET_KEY === values.MINIO_ROOT_PASSWORD) {
    throw new Error("Credentials приложения S3 должны отличаться от root credentials Silo");
  }
}

const composeArgs = [
  "compose",
  "--env-file",
  envPath,
  "--project-name",
  "messenger-home",
  "--file",
  "docker-compose.home.yml",
];

function runCompose(args) {
  execFileSync("docker", [...composeArgs, ...args], { cwd: projectRoot, stdio: "inherit" });
}

ensureFile();
generateSecrets();
syncPublicUrls();

if (command === "init") {
  const values = readValues();
  process.stdout.write("Секреты PostgreSQL, JWT, Socket.IO и Silo созданы автоматически и сохранены в .env.home.\n");
  if (!values.DUCKDNS_SUBDOMAIN || !values.DUCKDNS_TOKEN) {
    process.stdout.write("Создай бесплатный адрес на https://www.duckdns.org, затем укажи DUCKDNS_SUBDOMAIN и DUCKDNS_TOKEN в .env.home.\n");
  }
  if (!values.ACME_EMAIL) process.stdout.write("Укажи ACME_EMAIL — действующий email для регистрации сертификата HTTPS.\n");
  process.stdout.write("После заполнения выполни npm run home:up.\n");
  process.exit(0);
}

if (command !== "down") validate();

if (command === "up") {
  runCompose(["up", "--build", "-d"]);
  const values = readValues();
  process.stdout.write(`Messenger: https://${values.CHAT_DOMAIN}\n`);
  process.stdout.write(`Внешние порты роутера: TCP 80 и 443\n`);
  process.stdout.write(`Порты Windows для Virtual Server: TCP ${values.HOME_HTTP_HOST_PORT || "18080"} и ${values.HOME_HTTPS_HOST_PORT || "18443"}\n`);
} else if (command === "down") {
  runCompose(["down"]);
} else if (command === "logs") {
  runCompose(["logs", "-f"]);
} else if (command === "ps" || command === "status") {
  runCompose(["ps"]);
} else if (command === "restart") {
  runCompose(["up", "--build", "-d", "--force-recreate"]);
} else {
  throw new Error("Поддерживаемые команды: init, up, down, logs, ps, restart");
}
