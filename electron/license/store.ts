import fs from "fs";
import path from "path";
import { app } from "electron";

export type LicenseStoreData = {
  token: string | null;
  lastSeenAt: number | null;
};

export type MachineIdentityCache = {
  machineCode: string;
  components: [string, string, string];
  activationRequest: string;
  source: string;
  cachedAt: number;
};

const FILE_NAME = "turui-license.json";
const MACHINE_FILE_NAME = "turui-machine.json";

function storePath(): string {
  return path.join(app.getPath("userData"), FILE_NAME);
}

function machineCachePath(): string {
  return path.join(app.getPath("userData"), MACHINE_FILE_NAME);
}

export function readMachineCache(): MachineIdentityCache | null {
  try {
    const parsed = JSON.parse(
      fs.readFileSync(machineCachePath(), "utf8"),
    ) as MachineIdentityCache;
    if (
      typeof parsed.machineCode === "string" &&
      Array.isArray(parsed.components) &&
      parsed.components.length === 3 &&
      typeof parsed.activationRequest === "string"
    ) {
      return parsed;
    }
  } catch {
    // no cache yet
  }
  return null;
}

export function writeMachineCache(data: MachineIdentityCache): void {
  const target = machineCachePath();
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(data, null, 2), "utf8");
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
