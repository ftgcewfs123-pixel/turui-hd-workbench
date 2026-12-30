import { ELECTRON_COMMANDS } from "@common/electron-commands";
import type { LicenseStatus } from "@common/license/types";

const IPC_TIMEOUT_MS = 12000;

export async function invokeLicenseStatus(): Promise<LicenseStatus | null> {
  try {
    if (!window.electron?.invoke) return null;
    const status = (await Promise.race([
      window.electron.invoke(ELECTRON_COMMANDS.LICENSE_GET_STATUS),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("license status timeout")), IPC_TIMEOUT_MS),
      ),
    ])) as LicenseStatus;
    return status ?? null;
  } catch (error) {
    console.error("License status IPC failed", error);
    return null;
  }
}

export async function invokeLicenseActivate(
  token: string,
): Promise<LicenseStatus | null> {
  try {
    if (!window.electron?.invoke) return null;
    const status = (await Promise.race([
      window.electron.invoke(ELECTRON_COMMANDS.LICENSE_ACTIVATE, token),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("license activate timeout")), IPC_TIMEOUT_MS),
      ),
    ])) as LicenseStatus;
    return status ?? null;
  } catch (error) {
    console.error("License activate IPC failed", error);
    return null;
  }
}
