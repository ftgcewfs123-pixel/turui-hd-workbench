import { createHash } from "crypto";
import { HardwareComponents } from "./types";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

const PLACEHOLDER_VALUES = new Set(
  [
    "",
    "NONE",
    "N/A",
    "NA",
    "NULL",
    "UNKNOWN",
    "INVALID",
    "NOT APPLICABLE",
    "NOT SPECIFIED",
    "SYSTEM SERIAL NUMBER",
    "TO BE FILLED BY O.E.M.",
    "TO BE FILLED BY OEM",
    "DEFAULT STRING",
    "OEM",
    "O.E.M.",
    "123456789",
    "0123456789",
  ].map((value) => value.toUpperCase()),
);

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function normalizeHardwareValue(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).replace(/\s+/g, " ").trim();
  if (!trimmed) return null;

  const upper = trimmed.toUpperCase();
  if (PLACEHOLDER_VALUES.has(upper)) return null;
  if (/^0+$/.test(upper.replace(/[^0-9A-Z]/g, ""))) return null;
  if (/^F+$/.test(upper.replace(/[^0-9A-Z]/g, ""))) return null;
  if (/^TO BE FILLED BY O\.?E\.?M\.?$/i.test(trimmed)) return null;

  return upper;
}

export function hashComponent(kind: "cpu" | "board" | "disk", value: string): string {
  return sha256Hex(`turui-hw-v1|${kind}|${value}`);
}

export function encodeBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i];
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function groupMachineCode(raw: string): string {
  const compact = raw.replace(/[^A-Z2-7]/gi, "").toUpperCase().slice(0, 25);
  const padded = compact.padEnd(25, "A");
  return padded.match(/.{1,5}/g)!.join("-");
}

export function normalizeMachineCode(code: string): string {
  return groupMachineCode(code);
}

export function deriveComponentHashes(
  components: HardwareComponents,
): [string, string, string] {
  const cpu = normalizeHardwareValue(components.cpu) ?? "MISSING-CPU";
  const board = normalizeHardwareValue(components.board) ?? "MISSING-BOARD";
  const disk = normalizeHardwareValue(components.disk) ?? "MISSING-DISK";
  return [
    hashComponent("cpu", cpu),
    hashComponent("board", board),
    hashComponent("disk", disk),
  ];
}

export function machineCodeFromHashes(
  hashes: [string, string, string],
): string {
  const digest = createHash("sha256")
    .update(`turui-machine-v1|${hashes[0]}|${hashes[1]}|${hashes[2]}`, "utf8")
    .digest();
  return groupMachineCode(encodeBase32(digest.subarray(0, 16)));
}

export function deriveMachineIdentity(components: HardwareComponents): {
  machineCode: string;
  components: [string, string, string];
  activationRequest: string;
} {
  const hashes = deriveComponentHashes(components);
  const machineCode = machineCodeFromHashes(hashes);
  return {
    machineCode,
    components: hashes,
    activationRequest: formatActivationRequest(machineCode, hashes),
  };
}

export function formatActivationRequest(
  machineCode: string,
  hashes: [string, string, string],
): string {
  return `TR1|${normalizeMachineCode(machineCode)}|${hashes[0]}|${hashes[1]}|${hashes[2]}`;
}

export function parseActivationRequest(input: string): {
  machineCode: string;
  components: [string, string, string] | null;
} {
  const trimmed = input.trim();
  if (trimmed.toUpperCase().startsWith("TR1|")) {
    const parts = trimmed.split("|");
    if (parts.length !== 5) {
      throw new Error("Invalid activation request");
    }
    const components = [parts[2], parts[3], parts[4]] as [
      string,
      string,
      string,
    ];
    if (components.some((part) => !/^[0-9a-f]{64}$/i.test(part))) {
      throw new Error("Invalid component hashes in activation request");
    }
    return {
      machineCode: normalizeMachineCode(parts[1]),
      components: components.map((part) => part.toLowerCase()) as [
        string,
        string,
        string,
      ],
    };
  }

  return {
    machineCode: normalizeMachineCode(trimmed),
    components: null,
  };
}

export function countMatchingComponents(
  expected: [string, string, string] | string[] | null | undefined,
  actual: [string, string, string],
): number {
  if (!expected || expected.length < 3) return 0;
  let matches = 0;
  for (let i = 0; i < 3; i++) {
    if (
      expected[i] &&
      actual[i] &&
      expected[i].toLowerCase() === actual[i].toLowerCase()
    ) {
      matches += 1;
    }
  }
  return matches;
}

/**
 * Exact machine-code match, or at least 2 of 3 stored component hashes.
 */
export function machineMatches(
  tokenMachine: string,
  tokenComponents: [string, string, string] | string[] | null | undefined,
  currentMachine: string,
  currentComponents: [string, string, string],
): boolean {
  if (
    normalizeMachineCode(tokenMachine) === normalizeMachineCode(currentMachine)
  ) {
    return true;
  }
  return countMatchingComponents(tokenComponents, currentComponents) >= 2;
}

export function linuxFallbackComponents(machineId: string): HardwareComponents {
  const seed = normalizeHardwareValue(machineId) ?? "UNKNOWN-MACHINE";
  return {
    cpu: `linux-cpu:${seed}`,
    board: `linux-board:${seed}`,
    disk: `linux-disk:${seed}`,
    source: "machine-id",
  };
}
