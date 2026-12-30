"use strict";

const { describe, it, before } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const path = require("path");

const machine = require("../export/common/license/machine-code");
const token = require("../export/common/license/token");

function makeKeys() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  return {
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }),
    privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }),
  };
}

function identityFrom(cpu, board, disk) {
  return machine.deriveMachineIdentity({
    cpu,
    board,
    disk,
    source: "windows-cim",
  });
}

describe("machine code", () => {
  it("normalizes placeholders and groups base32", () => {
    assert.equal(machine.normalizeHardwareValue("To be filled by O.E.M."), null);
    assert.equal(machine.normalizeHardwareValue("00000000"), null);
    assert.equal(machine.normalizeHardwareValue("  "), null);
    const id = identityFrom("CPU-1", "BOARD-1", "DISK-1");
    assert.match(id.machineCode, /^[A-Z2-7]{5}(?:-[A-Z2-7]{5}){4}$/);
  });

  it("tolerates one hardware change when 2 of 3 hashes match", () => {
    const original = identityFrom("CPU-1", "BOARD-1", "DISK-1");
    const diskChanged = identityFrom("CPU-1", "BOARD-1", "DISK-2");
    const twoChanged = identityFrom("CPU-1", "BOARD-2", "DISK-2");

    assert.equal(
      machine.machineMatches(
        original.machineCode,
        original.components,
        diskChanged.machineCode,
        diskChanged.components,
      ),
      true,
    );
    assert.equal(
      machine.machineMatches(
        original.machineCode,
        original.components,
        twoChanged.machineCode,
        twoChanged.components,
      ),
      false,
    );
  });
});

describe("activation token", () => {
  let keys;
  let id;

  before(() => {
    keys = makeKeys();
    id = identityFrom("CPU-A", "BOARD-A", "DISK-A");
  });

  function issue(overrides = {}) {
    const payload = token.createLicensePayload({
      machine: id.machineCode,
      components: id.components,
      tier: "monthly",
      days: 30,
      nowSeconds: 1_700_000_000,
      tokenId: "test-token-id",
      ...overrides,
    });
    return {
      payload,
      signed: token.signLicensePayload(payload, keys.privateKeyPem),
    };
  }

  it("signs and verifies a valid token", () => {
    const { signed } = issue();
    const result = token.verifyLicenseToken(signed, {
      publicKeyPem: keys.publicKeyPem,
      machineCode: id.machineCode,
      components: id.components,
      nowMs: 1_700_000_000 * 1000,
    });
    assert.equal(result.ok, true);
    assert.equal(result.payload.tier, "monthly");
  });

  it("rejects an expired token", () => {
    const { signed } = issue();
    const result = token.verifyLicenseToken(signed, {
      publicKeyPem: keys.publicKeyPem,
      machineCode: id.machineCode,
      components: id.components,
      nowMs: (1_700_000_000 + 31 * 24 * 60 * 60) * 1000,
    });
    assert.equal(result.ok, false);
    assert.equal(result.reason, "expired");
  });

  it("rejects a token for the wrong machine", () => {
    const { signed } = issue();
    const other = identityFrom("CPU-B", "BOARD-B", "DISK-B");
    const result = token.verifyLicenseToken(signed, {
      publicKeyPem: keys.publicKeyPem,
      machineCode: other.machineCode,
      components: other.components,
      nowMs: 1_700_000_000 * 1000,
    });
    assert.equal(result.ok, false);
    assert.equal(result.reason, "wrong_machine");
  });

  it("rejects a tampered payload", () => {
    const { signed } = issue();
    const [payloadPart, signaturePart] = signed.split(".");
    const json = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8"));
    json.tier = "yearly";
    const tampered =
      Buffer.from(JSON.stringify(json), "utf8").toString("base64url") +
      "." +
      signaturePart;
    const result = token.verifyLicenseToken(tampered, {
      publicKeyPem: keys.publicKeyPem,
      machineCode: id.machineCode,
      components: id.components,
      nowMs: 1_700_000_000 * 1000,
    });
    assert.equal(result.ok, false);
    assert.equal(result.reason, "invalid");
  });

  it("accepts a token after one component changes", () => {
    const { signed } = issue();
    const changed = identityFrom("CPU-A", "BOARD-A", "DISK-CHANGED");
    const result = token.verifyLicenseToken(signed, {
      publicKeyPem: keys.publicKeyPem,
      machineCode: changed.machineCode,
      components: changed.components,
      nowMs: 1_700_000_000 * 1000,
    });
    assert.equal(result.ok, true);
  });

  it("detects significant clock rollback", () => {
    const { signed } = issue();
    const nowMs = 1_700_000_000 * 1000;
    const result = token.verifyLicenseToken(signed, {
      publicKeyPem: keys.publicKeyPem,
      machineCode: id.machineCode,
      components: id.components,
      nowMs,
      lastSeenAtMs: nowMs + 60 * 60 * 1000,
    });
    assert.equal(result.ok, false);
    assert.equal(result.reason, "clock_rollback");
  });
});
