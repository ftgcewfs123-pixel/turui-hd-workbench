import log from "electron-log";
import { daysLeft, verifyLicenseToken } from "../../common/license/token";
import { LicenseStatus } from "../../common/license/types";
import { getMachineIdentity } from "./hardware";
import { readLicenseStore, touchLastSeen, writeLicenseStore } from "./store";

const FALLBACK_STATUS: LicenseStatus = {
  state: "not_activated",
  allowed: false,
  machineCode: "",
  activationRequest: "",
  components: ["", "", ""],
  tier: null,
  issuedAt: null,
  expiresAt: null,
  daysLeft: null,
  tokenId: null,
  reason: "unavailable",
};

function emptyStatus(
  machine: Awaited<ReturnType<typeof getMachineIdentity>>,
  state: LicenseStatus["state"],
  reason: string | null,
): LicenseStatus {
  return {
    state,
    allowed: false,
    machineCode: machine.machineCode,
    activationRequest: machine.activationRequest,
    components: machine.components,
    tier: null,
    issuedAt: null,
    expiresAt: null,
    daysLeft: null,
    tokenId: null,
    reason,
  };
}

export async function getLicenseStatus(
  nowMs = Date.now(),
): Promise<LicenseStatus> {
  try {
    return await readLicenseStatus(nowMs);
  } catch (error) {
    log.error("License: status lookup failed", error);
    return FALLBACK_STATUS;
  }
}

async function readLicenseStatus(nowMs: number): Promise<LicenseStatus> {
  log.info("License: reading status");
  const machine = await getMachineIdentity();
  const store = readLicenseStore();

  if (!store.token) {
    touchLastSeen(nowMs);
    return emptyStatus(machine, "not_activated", null);
  }

  const verified = verifyLicenseToken(store.token, {
    machineCode: machine.machineCode,
    components: machine.components,
    nowMs,
    lastSeenAtMs: store.lastSeenAt,
  });

  if (verified.ok === false) {
    if (verified.reason !== "clock_rollback") {
      touchLastSeen(nowMs);
    }
    const state =
      verified.reason === "expired"
        ? "expired"
        : verified.reason === "clock_rollback"
          ? "clock_rollback"
          : "invalid";
    return emptyStatus(machine, state, verified.reason);
  }

  touchLastSeen(nowMs);
  return {
    state: "activated",
    allowed: true,
    machineCode: machine.machineCode,
    activationRequest: machine.activationRequest,
    components: machine.components,
    tier: verified.payload.tier,
    issuedAt: verified.payload.iat,
    expiresAt: verified.payload.exp,
    daysLeft: daysLeft(verified.payload.exp, nowMs),
    tokenId: verified.payload.jti,
    reason: null,
  };
}

export async function activateLicense(token: string): Promise<LicenseStatus> {
  try {
    return await applyActivation(token);
  } catch (error) {
    log.error("License: activation failed", error);
    return FALLBACK_STATUS;
  }
}

async function applyActivation(token: string): Promise<LicenseStatus> {
  log.info("License: activation requested");
  const machine = await getMachineIdentity();
  const store = readLicenseStore();
  const verified = verifyLicenseToken(token, {
    machineCode: machine.machineCode,
    components: machine.components,
    lastSeenAtMs: store.lastSeenAt,
  });

  if (verified.ok === false) {
    const state =
      verified.reason === "expired"
        ? "expired"
        : verified.reason === "clock_rollback"
          ? "clock_rollback"
          : verified.reason === "wrong_machine"
            ? "invalid"
            : "invalid";
    return emptyStatus(machine, state, verified.reason);
  }

  writeLicenseStore({
    token: token.trim().replace(/\s+/g, ""),
    lastSeenAt: Date.now(),
  });
  return getLicenseStatus();
}

export async function isLicenseAllowed(): Promise<boolean> {
  const status = await getLicenseStatus();
  return status.allowed;
}
