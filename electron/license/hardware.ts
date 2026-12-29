import { execFile } from "child_process";
import fs from "fs";
import os from "os";
import { promisify } from "util";
import {
  deriveMachineIdentity,
  linuxFallbackComponents,
  normalizeHardwareValue,
} from "../../common/license/machine-code";
import { HardwareComponents } from "../../common/license/types";
import logit from "../utils/logit";

const execFileAsync = promisify(execFile);

const WINDOWS_CIM_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
$cpu = (Get-CimInstance -ClassName Win32_Processor | Select-Object -First 1).ProcessorId
$board = (Get-CimInstance -ClassName Win32_BaseBoard | Select-Object -First 1).SerialNumber
$disk = (Get-CimInstance -ClassName Win32_DiskDrive | Sort-Object Index | Select-Object -First 1).SerialNumber
$guid = $null
try {
  $guid = (Get-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Cryptography' -Name MachineGuid).MachineGuid
} catch {}
@{ cpu = [string]$cpu; board = [string]$board; disk = [string]$disk; guid = [string]$guid } | ConvertTo-Json -Compress
`.trim();

let cached: ReturnType<typeof deriveMachineIdentity> | null = null;

async function readWindowsHardware(): Promise<HardwareComponents> {
  const { stdout } = await execFileAsync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-Command",
      WINDOWS_CIM_SCRIPT,
    ],
    { timeout: 20000, windowsHide: true, maxBuffer: 1024 * 1024 },
  );

  const parsed = JSON.parse(stdout.toString().replace(/^\uFEFF/, "").trim());
  const guid = normalizeHardwareValue(parsed.guid);
  const cpu = normalizeHardwareValue(parsed.cpu) ?? guid;
  const board = normalizeHardwareValue(parsed.board) ?? guid;
  const disk = normalizeHardwareValue(parsed.disk) ?? guid;

  if (!cpu && !board && !disk) {
    throw new Error("No usable Windows hardware identifiers");
  }

  return {
    cpu: cpu ?? "MISSING-CPU",
    board: board ?? "MISSING-BOARD",
    disk: disk ?? "MISSING-DISK",
    source: "windows-cim",
  };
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
      if (normalizeHardwareValue(value)) return value;
    } catch {
      // try next path
    }
  }
  return null;
}

async function readMacPlatformUuid(): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(
      "ioreg",
      ["-rd1", "-c", "IOPlatformExpertDevice"],
      { timeout: 10000 },
    );
    const match = stdout.toString().match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

async function collectHardware(): Promise<HardwareComponents> {
  if (process.platform === "win32") {
    try {
      return await readWindowsHardware();
    } catch (error) {
      logit("License hardware CIM read failed, using fallback: ", error);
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
  return {
    cpu: `fallback-cpu:${fallback}`,
    board: `fallback-board:${fallback}`,
    disk: `fallback-disk:${fallback}`,
    source: "fallback",
  };
}

export async function getMachineIdentity() {
  if (cached) return cached;
  const hardware = await collectHardware();
  cached = deriveMachineIdentity(hardware);
  logit("License machine code ready");
  return cached;
}

export function resetMachineIdentityCache() {
  cached = null;
}
