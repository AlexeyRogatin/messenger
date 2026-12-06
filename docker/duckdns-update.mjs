
import { writeFile } from "node:fs/promises";

const subdomain = process.env.DUCKDNS_SUBDOMAIN?.trim();
const token = process.env.DUCKDNS_TOKEN?.trim();
const intervalSeconds = Number.parseInt(
  process.env.DUCKDNS_INTERVAL_SECONDS ?? "300",
  10,
);

const publicIpUrl = "https://myipv4.p1.opendns.com/get_my_ip";

if (!subdomain) {
  throw new Error("DUCKDNS_SUBDOMAIN is required");
}

if (!token) {
  throw new Error("DUCKDNS_TOKEN is required");
}

if (!Number.isInteger(intervalSeconds) || intervalSeconds < 60) {
  throw new Error("DUCKDNS_INTERVAL_SECONDS must be an integer of at least 60");
}

const delay = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

function isValidIPv4(value) {
  const parts = value.split(".");

  return (
    parts.length === 4 &&
    parts.every((part) => {
      if (!/^\d{1,3}$/.test(part)) return false;
      const number = Number(part);
      return number >= 0 && number <= 255;
    })
  );
}

async function getPublicIPv4() {
  const response = await fetch(publicIpUrl, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(`IP detection returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const ip = typeof data?.ip === "string" ? data.ip.trim() : "";

  if (!isValidIPv4(ip)) {
    throw new Error(`Invalid public IPv4 returned by OpenDNS: ${ip}`);
  }

  return ip;
}

async function updateRecord() {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const publicIp = await getPublicIPv4();

      const url = new URL("https://www.duckdns.org/update");
      url.search = new URLSearchParams({
        domains: subdomain,
        token,
        ip: publicIp,
        verbose: "true",
      }).toString();

      const response = await fetch(url, {
        signal: AbortSignal.timeout(15_000),
      });

      const body = (await response.text()).trim();

      if (!response.ok) {
        throw new Error(`DuckDNS returned HTTP ${response.status}: ${body}`);
      }

      if (!body.startsWith("OK")) {
        throw new Error(`DuckDNS rejected the update: ${body || "empty response"}`);
      }

      await writeFile(
        "/tmp/duckdns-ready",
        new Date().toISOString(),
        "utf8",
      );

      console.log(
        `DuckDNS record ${subdomain}.duckdns.org updated successfully; WAN IPv4: ${publicIp}`,
      );

      return true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);

      console.error(
        `DuckDNS update attempt ${attempt}/3 failed: ${message}`,
      );

      if (attempt < 3) {
        await delay(attempt * 2_000);
      }
    }
  }

  return false;
}

await updateRecord();

while (true) {
  await delay(intervalSeconds * 1_000);
  await updateRecord();
}
