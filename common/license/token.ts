import {
  createPrivateKey,
  createPublicKey,
  randomUUID,
  sign,
  verify,
  KeyObject,
} from "crypto";
import { LICENSE_PUBLIC_KEY_PEM } from "./public-key";
import {
  machineMatches,
  normalizeMachineCode,
} from "./machine-code";
import { LicensePayload } from "./types";

export const CLOCK_ROLLBACK_TOLERANCE_MS = 10 * 60 * 1000;

function toBase64Url(buffer: Buffer): string {
  return buffer
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(value: string): Buffer {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  return Buffer.from(padded + pad, "base64");
}

export function canonicalPayload(payload: LicensePayload): string {
  return JSON.stringify({
    v: payload.v,
    machine: normalizeMachineCode(payload.machine),
    components: payload.components,
    tier: payload.tier,
    iat: payload.iat,
    exp: payload.exp,
    jti: payload.jti,
  });
}

export function encodeToken(payloadJson: string, signature: Buffer): string {
  return `${toBase64Url(Buffer.from(payloadJson, "utf8"))}.${toBase64Url(signature)}`;
}

export function decodeToken(token: string): {
  payloadJson: string;
  payload: LicensePayload;
  signature: Buffer;
} {
  const trimmed = token.trim().replace(/\s+/g, "");
  const parts = trimmed.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error("malformed");
  }
  const payloadJson = fromBase64Url(parts[0]).toString("utf8");
  const payload = JSON.parse(payloadJson) as LicensePayload;
  return {
    payloadJson,
    payload,
    signature: fromBase64Url(parts[1]),
  };
}

export function signLicensePayload(
  payload: LicensePayload,
  privateKeyPem: string,
): string {
  const key = createPrivateKey(privateKeyPem);
  const payloadJson = canonicalPayload(payload);
  const signature = sign(null, Buffer.from(payloadJson, "utf8"), key);
  return encodeToken(payloadJson, signature);
}

export function createLicensePayload(input: {
  machine: string;
  components: [string, string, string];
  tier: string;
  days: number;
  nowSeconds?: number;
  tokenId?: string;
}): LicensePayload {
  const iat = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const days = Math.max(1, Math.floor(input.days));
  return {
    v: 1,
    machine: normalizeMachineCode(input.machine),
    components: input.components,
    tier: input.tier || "monthly",
    iat,
    exp: iat + days * 24 * 60 * 60,
    jti: input.tokenId ?? randomUUID(),
  };
}

export type VerifyResult =
  | { ok: true; payload: LicensePayload }
  | { ok: false; reason: string };

export function verifyLicenseToken(
  token: string,
  options: {
    publicKeyPem?: string;
    machineCode: string;
    components: [string, string, string];
    nowMs?: number;
    lastSeenAtMs?: number | null;
  },
): VerifyResult {
  const nowMs = options.nowMs ?? Date.now();

  if (
    typeof options.lastSeenAtMs === "number" &&
    nowMs + CLOCK_ROLLBACK_TOLERANCE_MS < options.lastSeenAtMs
  ) {
    return { ok: false, reason: "clock_rollback" };
  }

  let decoded: ReturnType<typeof decodeToken>;
  try {
    decoded = decodeToken(token);
  } catch {
    return { ok: false, reason: "invalid" };
  }

  const { payload, payloadJson, signature } = decoded;
  if (
    !payload ||
    payload.v !== 1 ||
    !payload.machine ||
    !payload.tier ||
    !payload.jti ||
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number"
  ) {
    return { ok: false, reason: "invalid" };
  }

  let publicKey: KeyObject;
  try {
    publicKey = createPublicKey(options.publicKeyPem ?? LICENSE_PUBLIC_KEY_PEM);
  } catch {
    return { ok: false, reason: "invalid" };
  }

  const valid = verify(
    null,
    Buffer.from(payloadJson, "utf8"),
    publicKey,
    signature,
  );
  if (!valid) {
    return { ok: false, reason: "invalid" };
  }

  // Re-canonicalize so a semantically equivalent but reordered payload still
  // has to match the signed bytes. Tampering fails the signature check above.
  if (canonicalPayload(payload) !== payloadJson) {
    return { ok: false, reason: "invalid" };
  }

  const nowSeconds = Math.floor(nowMs / 1000);
  if (payload.exp <= nowSeconds) {
    return { ok: false, reason: "expired" };
  }
  if (payload.iat > nowSeconds + 24 * 60 * 60) {
    return { ok: false, reason: "invalid" };
  }

  if (
    !machineMatches(
      payload.machine,
      payload.components,
      options.machineCode,
      options.components,
    )
  ) {
    return { ok: false, reason: "wrong_machine" };
  }

  return { ok: true, payload };
}

export function daysLeft(expiresAtSeconds: number, nowMs = Date.now()): number {
  const remainingMs = expiresAtSeconds * 1000 - nowMs;
  return Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}
