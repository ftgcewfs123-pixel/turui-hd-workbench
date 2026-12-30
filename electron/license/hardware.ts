import { execFile } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { promisify } from "util";
import log from "electron-log";
import {
  deriveMachineIdentity,
  linuxFallbackComponents,
  normalizeHardwareValue,
} from "../../common/license/machine-code";
import { HardwareComponents } from "../../common/license/types";
import {
  MachineIdentityCache,
  readMachineCache,
  writeMachineCache,
} from "./store";

const execFileAsync = promisify(execFile);
const PROBE_TIMEOUT_MS = 8000;

const WINDOWS_CIM_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$OutputEncoding = [Console]::OutputEncoding
$cpu = (Get-CimInstance -ClassName Win32_Processor | Select-Object -First 1).ProcessorId
$board = (Get-CimInstance -ClassName Win32_BaseBoard | Select-Object -First 1).SerialNumber
$disk = (Get-CimInstance -ClassName Win32_DiskDrive | Sort-Object Index | Select-Object -First 1).SerialNumber
$guid = $null
try {
  $guid = (Get-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Cryptography' -Name MachineGuid).MachineGuid
} catch {}
@{ cpu = [string]$cpu; board = [string]$board; disk = [string]$disk; guid = [string]$guid } | ConvertTo-Json -Compress
`.trim();

let cached: MachineIdentityCache | null = null;
let refreshInFlight: Promise<MachineIdentityCache> | null = null;

function powershellPath(): string {
  const root = process.env.SystemRoot || process.env.windir || "C:\\Windows";
  const explicit = path.join(
    root,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  return fs.existsSync(explicit) ? explicit : "powershell.exe";
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function identityFromHardware(
  hardware: HardwareComponents,
): MachineIdentityCache {
  return {
    ...deriveMachineIdentity(hardware),
    source: hardware.source,
    cachedAt: Date.now(),
  };
}

function fallbackHardware(seed: string, source: HardwareComponents["source"]): HardwareComponents {
  return {
    cpu: `fallback-cpu:${seed}`,
    board: `fallback-board:${seed}`,
    disk: `fallback-disk:${seed}`,
    source,
  };
}

async function readWindowsCim(): Promise<HardwareComponents> {
  const exe = powershellPath();
  log.info("License: starting CIM probe", exe);
  const { stdout, stderr } = await withTimeout(
    execFileAsync(
      exe,
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        WINDOWS_CIM_SCRIPT,
      ],
      {
        timeout: PROBE_TIMEOUT_MS,
        windowsHide: true,
        maxBuffer: 1024 * 1024,
        encoding: "utf8",
      },
    ),
    PROBE_TIMEOUT_MS,
    "CIM probe",
  );

  if (stderr && String(stderr).trim()) {
    log.warn("License: CIM probe stderr", String(stderr).slice(0, 500));
  }

  const text = String(stdout).replace(/^\uFEFF/, "").trim();
  log.info("License: CIM probe returned", text.length, "chars");
  const parsed = JSON.parse(text);
  const guid = normalizeHardwareValue(parsed.guid);
  const cpu = normalizeHardwareValue(parsed.cpu) ?? guid;
  const board = normalizeHardwareValue(parsed.board) ?? guid;
  const disk = normalizeHardwareValue(parsed.disk) ?? guid;

  if (!cpu && !board && !disk) {
    throw new Error("No usable Windows hardware identifiers from CIM");
  }

  return {
    cpu: cpu ?? "MISSING-CPU",
    board: board ?? "MISSING-BOARD",
    disk: disk ?? "MISSING-DISK",
    source: "windows-cim",
  };
}

async function readMachineGuidFromReg(): Promise<string | null> {
  log.info("License: starting MachineGuid reg query");
  const { stdout } = await withTimeout(
    execFileAsync(
      "reg.exe",
      [
        "query",
        "HKLM\\SOFTWARE\\Microsoft\\Cryptography",
        "/v",
        "MachineGuid",
      ],
      {
        timeout: PROBE_TIMEOUT_MS,
        windowsHide: true,
        encoding: "utf8",
      },
    ),
    PROBE_TIMEOUT_MS,
    "MachineGuid reg query",
  );
  const match = String(stdout).match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
  const guid = normalizeHardwareValue(match?.[1] ?? "");
  log.info("License: MachineGuid usable", Boolean(guid));
  return guid;
}

function readMachineIdFile(): string | null {
  const candidates = [
    "/etc/machine-id",
    "/var/lib/dbus/machine-id",
    "/etc/hostid",
  ];
  for (const file of candidates) {
    try {
      const value = fs.readFileSync(file, "utf8").trim();
      if (normalizeHardwareValue(value)) {
        log.info("License: read machine-id from", file);
        return value;
      }
    } catch {
      // try next path
    }
  }
  return null;
}

async function readMacPlatformUuid(): Promise<string | null> {
  try {
    log.info("License: starting macOS IOPlatformUUID probe");
    const { stdout } = await withTimeout(
      execFileAsync("ioreg", ["-rd1", "-c", "IOPlatformExpertDevice"], {
        timeout: PROBE_TIMEOUT_MS,
        encoding: "utf8",
      }),
      PROBE_TIMEOUT_MS,
      "ioreg",
    );
    const match = String(stdout).match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/);
    return match?.[1] ?? null;
  } catch (error) {
    log.warn("License: macOS UUID probe failed", error);
    return null;
  }
}

async function collectHardware(): Promise<HardwareComponents> {
  if (process.platform === "win32") {
    try {
      return await readWindowsCim();
    } catch (error) {
      log.warn("License: CIM probe failed, trying MachineGuid", error);
    }

    try {
      const guid = await readMachineGuidFromReg();
      if (guid) {
        return {
          cpu: guid,
          board: guid,
          disk: guid,
          source: "fallback",
        };
      }
    } catch (error) {
      log.warn("License: MachineGuid reg query failed", error);
    }
  }

  if (process.platform === "darwin") {
    const uuid = await readMacPlatformUuid();
    if (uuid) {
      return {
        cpu: `mac-cpu:${uuid}`,
        board: `mac-board:${uuid}`,
        disk: `mac-disk:${uuid}`,
        source: "machine-id",
      };
    }
  }

  const machineId = readMachineIdFile();
  if (machineId) {
    return linuxFallbackComponents(machineId);
  }

  const fallback = [
    os.hostname(),
    os.platform(),
    os.arch(),
    os.cpus()[0]?.model ?? "cpu",
  ].join("|");
  log.warn("License: using hostname fallback identity");
  return fallbackHardware(fallback, "fallback");
}

async function computeAndCache(): Promise<MachineIdentityCache> {
  log.info("License: computing machine identity");
  const hardware = await collectHardware();
  const identity = identityFromHardware(hardware);
  cached = identity;
  try {
    writeMachineCache(identity);
    log.info("License: cached machine code", identity.machineCode);
  } catch (error) {
    log.warn("License: failed to write machine cache", error);
  }
  return identity;
}

export async function getMachineIdentity(): Promise<MachineIdentityCache> {
  if (cached) return cached;

  const diskCache = readMachineCache();
  if (diskCache) {
    cached = diskCache;
    log.info("License: using cached machine code", diskCache.machineCode);
    if (!refreshInFlight) {
      refreshInFlight = computeAndCache()
        .catch((error) => {
          log.warn("License: background identity refresh failed", error);
          return diskCache;
        })
        .finally(() => {
          refreshInFlight = null;
        });
    }
    return diskCache;
  }

  if (!refreshInFlight) {
    refreshInFlight = computeAndCache().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

export function resetMachineIdentityCache() {
  cached = null;
}
