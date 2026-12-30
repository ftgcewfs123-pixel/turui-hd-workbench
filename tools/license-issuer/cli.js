#!/usr/bin/env node
"use strict";

/**
 * Offline activation-code issuer for 图锐高清工作台.
 * The private key must stay off this public repository.
 *
 *   node tools/license-issuer/cli.js keygen --out ./license-private.pem --pub ./license-public.pem
 *   node tools/license-issuer/cli.js issue --machine XXXXX-XXXXX-XXXXX-XXXXX-XXXXX --days 30 --tier monthly --key ./license-private.pem
 *   node tools/license-issuer/cli.js issue --machine "TR1|...." --days 30 --tier monthly
 *
 * Private key path: --key or env TURUI_LICENSE_PRIVATE_KEY
 */

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

function usage(exitCode = 1) {
  const text = `Usage:
  node cli.js keygen [--out private.pem] [--pub public.pem]
  node cli.js issue --machine <code-or-TR1-request> --days 30 --tier monthly [--key private.pem]

Environment:
  TURUI_LICENSE_PRIVATE_KEY   Path to the Ed25519 private key PEM
`;
  process.stderr.write(text);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        args[key] = true;
      } else {
        args[key] = next;
        i += 1;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function groupMachineCode(raw) {
  const compact = String(raw)
    .replace(/[^A-Z2-7]/gi, "")
    .toUpperCase()
    .slice(0, 25)
    .padEnd(25, "A");
  return compact.match(/.{1,5}/g).join("-");
}

function parseMachineInput(input) {
  const trimmed = String(input || "").trim();
  if (!trimmed) {
    throw new Error("Missing --machine");
  }
  if (trimmed.toUpperCase().startsWith("TR1|")) {
    const parts = trimmed.split("|");
    if (parts.length !== 5) {
      throw new Error("Invalid TR1 activation request");
    }
    const components = [parts[2], parts[3], parts[4]];
    if (components.some((part) => !/^[0-9a-f]{64}$/i.test(part))) {
      throw new Error("Invalid component hashes in activation request");
    }
    return {
      machine: groupMachineCode(parts[1]),
      components: components.map((part) => part.toLowerCase()),
    };
  }
  return {
    machine: groupMachineCode(trimmed),
    components: ["", "", ""],
  };
}

function canonicalPayload(payload) {
  return JSON.stringify({
    v: payload.v,
    machine: payload.machine,
    components: payload.components,
    tier: payload.tier,
    iat: payload.iat,
    exp: payload.exp,
    jti: payload.jti,
  });
}

function toBase64Url(buffer) {
  return buffer
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function loadPrivateKey(args) {
  const keyPath = args.key || process.env.TURUI_LICENSE_PRIVATE_KEY;
  if (!keyPath) {
    throw new Error(
      "Private key path required: pass --key <file> or set TURUI_LICENSE_PRIVATE_KEY",
    );
  }
  const resolved = path.resolve(String(keyPath));
  return fs.readFileSync(resolved, "utf8");
}

function cmdKeygen(args) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const privPem = privateKey.export({ type: "pkcs8", format: "pem" });
  const pubPem = publicKey.export({ type: "spki", format: "pem" });
  const outPath = path.resolve(String(args.out || "license-private.pem"));
  const pubPath = path.resolve(String(args.pub || "license-public.pem"));
  fs.writeFileSync(outPath, privPem, { mode: 0o600 });
  fs.writeFileSync(pubPath, pubPem);
  process.stdout.write(`Wrote private key to ${outPath}\n`);
  process.stdout.write(`Wrote public key to ${pubPath}\n`);
  process.stdout.write(
    "Keep the private key offline. Do not commit it to the public repository.\n",
  );
}

function cmdIssue(args) {
  const parsed = parseMachineInput(args.machine);
  const days = Number(args.days || 30);
  if (!Number.isFinite(days) || days < 1) {
    throw new Error("--days must be a positive number");
  }
  const tier = String(args.tier || "monthly");
  const privateKeyPem = loadPrivateKey(args);
  const iat = Math.floor(Date.now() / 1000);
  const payload = {
    v: 1,
    machine: parsed.machine,
    components: parsed.components,
    tier,
    iat,
    exp: iat + Math.floor(days) * 24 * 60 * 60,
    jti: crypto.randomUUID(),
  };
  const payloadJson = canonicalPayload(payload);
  const signature = crypto.sign(
    null,
    Buffer.from(payloadJson, "utf8"),
    crypto.createPrivateKey(privateKeyPem),
  );
  const token = `${toBase64Url(Buffer.from(payloadJson, "utf8"))}.${toBase64Url(signature)}`;
  process.stdout.write(`${token}\n`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0];
  try {
    if (command === "keygen") {
      cmdKeygen(args);
      return;
    }
    if (command === "issue") {
      cmdIssue(args);
      return;
    }
    usage(command ? 1 : 0);
  } catch (error) {
    process.stderr.write(`${error.message || error}\n`);
    process.exit(1);
  }
}

main();
