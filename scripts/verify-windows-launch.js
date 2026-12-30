"use strict";

/**
 * Launch the packaged Windows app with Playwright Electron, wait for the
 * renderer shell, and capture a screenshot plus main.log.
 */

const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { _electron: electron } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const UNPACKED = path.join(ROOT, "dist", "win-unpacked");
const OUT_DIR = path.join(ROOT, "dist", "launch-verify");

function findExe() {
  const entries = fs.readdirSync(UNPACKED);
  const exe = entries.find((name) => name.toLowerCase().endsWith(".exe"));
  if (!exe) throw new Error("No exe found in dist/win-unpacked");
  return path.join(UNPACKED, exe);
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

  const app = await electron.launch({
    executablePath: exe,
    cwd: UNPACKED,
    timeout: 45000,
  });

  try {
    const page = await app.firstWindow({ timeout: 30000 });
    await page.waitForSelector(".turui-sidebar, .turui-shell", {
      timeout: 20000,
    });
    const html = await page.content();
    const hasSidebar =
      html.includes("turui-sidebar") || html.includes("turui-shell");
    const hasBrand = html.includes("图锐高清工作台");
    const screenshotPath = path.join(OUT_DIR, "windows-launch.png");
    await page.screenshot({ path: screenshotPath });

    // Give license prefetch a moment so main.log includes those lines.
    await page.waitForTimeout(3000);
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
    console.log("TITLE", await page.title());

    if (!hasSidebar || !hasBrand) {
      throw new Error("Renderer DOM did not contain the workbench shell");
    }
  } finally {
    await app.close().catch(() => undefined);
    spawn("taskkill", ["/IM", path.basename(exe), "/F"], { stdio: "ignore" });
  }
}

main().catch((error) => {
  console.error("LAUNCH_VERIFY_FAILED", error);
  process.exit(1);
});
