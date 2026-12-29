import fs from "fs";
import path from "path";
import { app } from "electron";

export type LicenseStoreData = {
  token: string | null;
  lastSeenAt: number | null;
};

const FILE_NAME = "turui-license.json";

function storePath(): string {
  return path.join(app.getPath("userData"), FILE_NAME);
}

export function readLicenseStore(): LicenseStoreData {
  try {
    const raw = fs.readFileSync(storePath(), "utf8");
    const parsed = JSON.parse(raw) as LicenseStoreData;
    return {
      token: typeof parsed.token === "string" ? parsed.token : null,
      lastSeenAt:
        typeof parsed.lastSeenAt === "number" ? parsed.lastSeenAt : null,
    };
  } catch {
    return { token: null, lastSeenAt: null };
  }
}

export function writeLicenseStore(data: LicenseStoreData): void {
  const target = storePath();
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(data, null, 2), "utf8");
}

export function touchLastSeen(nowMs = Date.now()): LicenseStoreData {
  const current = readLicenseStore();
  const lastSeenAt =
    current.lastSeenAt && current.lastSeenAt > nowMs
      ? current.lastSeenAt
      : nowMs;
  const next = { ...current, lastSeenAt };
  writeLicenseStore(next);
  return next;
}
