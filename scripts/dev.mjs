import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:net";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFile = path.join(projectRoot, ".env.test");

execFileSync(process.execPath, [path.join(projectRoot, "scripts", "ensure-env.mjs"), "test"], {
  cwd: projectRoot,
  stdio: "inherit",
});

process.env.MESSENGER_ENV = "test";
await import("../lib/env-loader.mjs");

const databaseUrl = new URL(process.env.DATABASE_URL || "postgresql://postgres:messenger_test_password@localhost:15432/messenger_test");
const preferredPostgresPort = Number(process.env.POSTGRES_HOST_PORT || databaseUrl.port || "15432");
const preferredS3Port = Number(process.env.S3_HOST_PORT || "9002");
const appPort = process.env.LOCAL_APP_PORT || "3000";
const socketPort = process.env.LOCAL_SOCKET_PORT || "8080";
const localOrigins = [`http://localhost:${appPort}`, `http://127.0.0.1:${appPort}`];
const dockerAppPort = process.env.APP_HOST_PORT || "3001";
const storageCorsOrigins = [...localOrigins, `http://localhost:${dockerAppPort}`, `http://127.0.0.1:${dockerAppPort}`];

const composeArgs = ["compose", "--env-file", envFile, "--project-name", "messenger-test", "--file", "docker-compose.yml"];

function getRunningServices() {
  try {
    const output = execFileSync("docker", [...composeArgs, "ps", "--services", "--filter", "status=running"], {
      cwd: projectRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return new Set(output.split(/\r?\n/).map((value) => value.trim()).filter(Boolean));
  } catch {
    return new Set();
  }
}

function canBind(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen({ host: "127.0.0.1", port, exclusive: true }, () => {
      server.close(() => resolve(true));
    });
  });
}

function getEphemeralPort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen({ host: "127.0.0.1", port: 0, exclusive: true }, () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Не удалось определить свободный TCP-порт"));
        return;
      }
      server.close((error) => error ? reject(error) : resolve(address.port));
    });
  });
}

async function resolveHostPort(service, preferredPort, runningServices, runningService = service) {
  if (runningServices.has(runningService)) return preferredPort;
  if (await canBind(preferredPort)) return preferredPort;
  const selectedPort = await getEphemeralPort();
  process.stdout.write(`Порт ${preferredPort} недоступен для ${service}; автоматически выбран ${selectedPort}.\n`);
  return selectedPort;
}

function updateTestEnv(values) {
  let content = readFileSync(envFile, "utf8");
  for (const [key, value] of Object.entries(values)) {
    const lines = content.split(/\r?\n/);
    const pattern = new RegExp(`^\\s*${key}\\s*=`);
    const index = lines.findIndex((line) => pattern.test(line));
    if (index >= 0) lines[index] = `${key}=${value}`;
    else lines.push(`${key}=${value}`);
    content = lines.join("\n");
  }
  writeFileSync(envFile, content.replace(/\n*$/, "\n"));
}

const runningServices = getRunningServices();
const postgresHostPort = String(await resolveHostPort("postgres", preferredPostgresPort, runningServices));
const s3Port = String(await resolveHostPort("object-storage", preferredS3Port, runningServices));
const preferredSiloConsolePort = process.env.SILO_CONSOLE_HOST_PORT || "9003";
const siloConsolePort = String(await resolveHostPort("Silo Console", preferredSiloConsolePort, runningServices, "object-storage"));
databaseUrl.hostname = "127.0.0.1";
databaseUrl.port = postgresHostPort;
const localDatabaseUrl = databaseUrl.toString();
const publicS3Endpoint = `http://localhost:${s3Port}`;
updateTestEnv({
  POSTGRES_HOST_PORT: postgresHostPort,
  DATABASE_URL: localDatabaseUrl,
  S3_HOST_PORT: s3Port,
  SILO_CONSOLE_HOST_PORT: siloConsolePort,
  S3_PUBLIC_ENDPOINT: publicS3Endpoint,
  S3_CORS_ORIGIN: localOrigins[0],
  S3_CORS_ORIGINS: storageCorsOrigins.join(","),
});

const env = {
  ...process.env,
  MESSENGER_ENV: "test",
  POSTGRES_HOST_PORT: postgresHostPort,
  DATABASE_URL: localDatabaseUrl,
  DOMAIN: localOrigins[0],
  SOCKET_ALLOWED_ORIGINS: localOrigins.join(","),
  SOCKET_PORT: socketPort,
  SOCKET_INTERNAL_URL: `http://127.0.0.1:${socketPort}`,
  NEXT_PUBLIC_SOCKET_URL: `http://localhost:${socketPort}`,
  S3_HOST_PORT: s3Port,
  SILO_CONSOLE_HOST_PORT: siloConsolePort,
  S3_ENDPOINT: publicS3Endpoint,
  S3_PUBLIC_ENDPOINT: publicS3Endpoint,
  S3_CORS_ORIGIN: localOrigins[0],
  S3_CORS_ORIGINS: storageCorsOrigins.join(","),
  STORAGE_DRIVER: "s3",
};

function runDocker(args) {
  execFileSync("docker", [...composeArgs, ...args], {
    cwd: projectRoot,
    env,
    stdio: "inherit",
  });
}

process.stdout.write("Поднимаются PostgreSQL и Silo для локальной разработки...\n");
runDocker(["up", "--detach", "--wait", "postgres", "object-storage"]);
runDocker(["build", "storage-init"]);
runDocker(["run", "--rm", "storage-init"]);

const tsxCli = path.join(projectRoot, "node_modules", "tsx", "dist", "cli.mjs");
const nextRunner = path.join(projectRoot, "scripts", "run-next.mjs");
const children = [];
let stopping = false;

function stopChildren(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.killed) child.kill();
  }
  process.exitCode = exitCode;
}

function startChild(args, label) {
  const child = spawn(process.execPath, args, {
    cwd: projectRoot,
    env,
    stdio: "inherit",
  });
  children.push(child);
  child.on("error", (error) => {
    process.stderr.write(`[${label}] ${error.message}\n`);
    stopChildren(1);
  });
  child.on("exit", (code, signal) => {
    if (!stopping) {
      process.stderr.write(`[${label}] завершился (${signal || (code ?? 1)})\n`);
      stopChildren(code && code > 0 ? code : 1);
    }
  });
}

process.stdout.write(`Messenger: http://localhost:${appPort}\n`);
process.stdout.write(`Socket.IO: http://localhost:${socketPort}\n`);
process.stdout.write(`PostgreSQL: 127.0.0.1:${postgresHostPort}\n`);
process.stdout.write(`S3: ${publicS3Endpoint}\n`);
process.stdout.write(`Silo Console: http://localhost:${siloConsolePort}\n`);
startChild([tsxCli, "watch", "socket/server.ts"], "Socket.IO");
startChild([nextRunner, "dev", "-H", "0.0.0.0", "-p", appPort], "Next.js");

process.on("SIGINT", () => stopChildren(0));
process.on("SIGTERM", () => stopChildren(0));
