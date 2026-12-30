"use strict";

/**
 * Launch the packaged Windows app, wait for the renderer, and capture a screenshot.
 * Used by the GitHub Actions windows job.
 */

const { spawn } = require("child_process");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const UNPACKED = path.join(ROOT, "dist", "win-unpacked");
const OUT_DIR = path.join(ROOT, "dist", "launch-verify");
const DEBUG_PORT = 9223;

function findExe() {
  const entries = fs.readdirSync(UNPACKED);
  const exe = entries.find((name) => name.toLowerCase().endsWith(".exe"));
  if (!exe) throw new Error("No exe found in dist/win-unpacked");
  return path.join(UNPACKED, exe);
}

function waitForDebugPort(timeoutMs) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const req = http.get(
        `http://127.0.0.1:${DEBUG_PORT}/json/version`,
        (res) => {
          res.resume();
          resolve();
        },
      );
      req.on("error", () => {
        if (Date.now() - started > timeoutMs) {
          reject(new Error("Timed out waiting for Electron debug port"));
          return;
        }
        setTimeout(tick, 500);
      });
    };
    tick();
  });
}

function readMainLog() {
  const appData = process.env.APPDATA;
  if (!appData) return "";
  const logPath = path.join(appData, "TuRui HD Workbench", "logs", "main.log");
  if (!fs.existsSync(logPath)) return `MISSING ${logPath}`;
  return fs.readFileSync(logPath, "utf8");
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const exe = findExe();
  console.log("LAUNCH_EXE", exe);

  const child = spawn(
    exe,
    [`--remote-debugging-port=${DEBUG_PORT}`],
    {
      cwd: UNPACKED,
      detached: false,
      stdio: "ignore",
    },
  );

  try {
    await waitForDebugPort(30000);
    const browser = await chromium.connectOverCDP(
      `http://127.0.0.1:${DEBUG_PORT}`,
    );
    const context = browser.contexts()[0];
    const page = context.pages()[0] || (await context.waitForEvent("page"));
    await page.waitForTimeout(4000);

    const html = await page.content();
    const hasSidebar = html.includes("turui-sidebar") || html.includes("turui-shell");
    const hasBrand = html.includes("图锐高清工作台");
    const screenshotPath = path.join(OUT_DIR, "windows-launch.png");
    await page.screenshot({ path: screenshotPath, fullWindow: true });

    const logText = readMainLog();
    fs.writeFileSync(path.join(OUT_DIR, "main.log.txt"), logText);
    fs.writeFileSync(
      path.join(OUT_DIR, "dom-check.txt"),
      JSON.stringify(
        {
          hasSidebar,
          hasBrand,
          title: await page.title(),
          url: page.url(),
          htmlLength: html.length,
        },
        null,
        2,
      ),
    );

    console.log("SCREENSHOT", screenshotPath);
    console.log("HAS_SIDEBAR", hasSidebar);
    console.log("HAS_BRAND", hasBrand);
    console.log("MAIN_LOG_BYTES", logText.length);

    await browser.close().catch(() => undefined);
    if (!hasSidebar || !hasBrand) {
      throw new Error("Renderer DOM did not contain the workbench shell");
    }
  } finally {
    try {
      child.kill();
    } catch {
      // ignore
    }
    spawn("taskkill", ["/IM", path.basename(exe), "/F"], { stdio: "ignore" });
  }
}

main().catch((error) => {
  console.error("LAUNCH_VERIFY_FAILED", error);
  process.exit(1);
});
