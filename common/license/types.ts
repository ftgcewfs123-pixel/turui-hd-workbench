export type LicenseTier = "monthly" | "yearly" | "perpetual" | string;

export type LicensePayload = {
  v: 1;
  /** Grouped machine code, e.g. XXXXX-XXXXX-XXXXX-XXXXX-XXXXX */
  machine: string;
  /** Per-component SHA-256 hex hashes: [cpu, board, disk] */
  components: [string, string, string];
  tier: LicenseTier;
  /** Issued-at unix seconds */
  iat: number;
  /** Expiry unix seconds */
  exp: number;
  /** Token id */
  jti: string;
};

export type LicenseState =
  | "not_activated"
  | "activated"
  | "expired"
  | "invalid"
  | "clock_rollback";

export type LicenseStatus = {
  state: LicenseState;
  allowed: boolean;
  machineCode: string;
  activationRequest: string;
  components: [string, string, string];
  tier: string | null;
  issuedAt: number | null;
  expiresAt: number | null;
  daysLeft: number | null;
  tokenId: string | null;
  reason: string | null;
};

export type HardwareComponents = {
  cpu: string;
  board: string;
  disk: string;
  source: "windows-cim" | "machine-id" | "fallback";
};
