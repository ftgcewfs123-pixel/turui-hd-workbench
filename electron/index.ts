import prepareNext from "electron-next";
import { autoUpdater } from "electron-updater";
import log from "electron-log";
import { app, ipcMain, protocol } from "electron";
import { ELECTRON_COMMANDS } from "../common/electron-commands";
import logit from "./utils/logit";
import openFolder from "./commands/open-folder";
import stop from "./commands/stop";
import selectFolder from "./commands/select-folder";
import selectFile from "./commands/select-file";
import getModelsList from "./commands/get-models-list";
import customModelsSelect from "./commands/custom-models-select";
import imageUpscayl from "./commands/image-upscayl";
import { createMainWindow } from "./main-window";
import electronIsDev from "electron-is-dev";
import { execPath, modelsPath } from "./utils/get-resource-paths";
import batchUpscayl from "./commands/batch-upscayl";
import doubleUpscayl from "./commands/double-upscayl";
import autoUpdate from "./commands/auto-update";
import { FEATURE_FLAGS } from "../common/feature-flags";
import settings from "electron-settings";
import pasteImage from "./commands/paste-image";
import path from "path";
import { getMainWindow } from "./main-window";
import {
  activateLicense,
  getLicenseStatus,
  isLicenseAllowed,
} from "./license/service";
import { getMachineIdentity } from "./license/hardware";

// INITIALIZATION
log.initialize({ preload: true });

app.on("ready", async () => {
  await prepareNext("./renderer");

  app.whenReady().then(() => {
    protocol.registerFileProtocol("file", (request, callback) => {
      const pathname = decodeURI(request.url.replace("file:///", ""));
      callback(pathname);
    });
    protocol.registerFileProtocol("public", (request, callback) => {
      const filePath = decodeURI(request.url.replace("public:///", ""));
      const asarPath = path.join(
        app.getAppPath(),
        "renderer",
        process.env.NODE_ENV === "development" ? "public" : "out",
        filePath,
      );
      callback(asarPath);
    });
    logit("🚃 App Path: ", app.getAppPath());
  });

  createMainWindow();
  log.info("License: prefetching machine identity in background");
  void getMachineIdentity()
    .then((identity) => {
      log.info("License: machine identity ready", identity.machineCode);
    })
    .catch((error) => {
      log.error("License: machine identity prefetch failed", error);
    });

  log.info(
    "🆙 Upscayl version:",
    app.getVersion(),
    FEATURE_FLAGS.APP_STORE_BUILD ? "MAC-APP-STORE" : "FOSS",
  );
  log.info("🚀 UPSCAYL EXEC PATH: ", execPath);
  log.info("🚀 MODELS PATH: ", modelsPath);

  let closeAccess;
  const folderBookmarks = await settings.get("folder-bookmarks");
  if (FEATURE_FLAGS.APP_STORE_BUILD && folderBookmarks) {
    logit("🚨 Folder Bookmarks: ", folderBookmarks);
    try {
      closeAccess = app.startAccessingSecurityScopedResource(
        folderBookmarks as string,
      );
    } catch (error) {
      logit("📁 Folder Bookmarks Error: ", error);
    }
  }
});

// Quit the app once all windows are closed
app.on("window-all-closed", () => {
  app.quit();
});

// ! ENABLE THIS FOR MACOS APP STORE BUILD
if (FEATURE_FLAGS.APP_STORE_BUILD) {
  logit("🚀 APP STORE BUILD ENABLED");
  app.commandLine.appendSwitch("in-process-gpu");
}

ipcMain.on(ELECTRON_COMMANDS.STOP, stop);

ipcMain.on(ELECTRON_COMMANDS.OPEN_FOLDER, openFolder);

ipcMain.handle(ELECTRON_COMMANDS.SELECT_FOLDER, selectFolder);

ipcMain.handle(ELECTRON_COMMANDS.SELECT_FILE, selectFile);

ipcMain.on(ELECTRON_COMMANDS.GET_MODELS_LIST, getModelsList);

ipcMain.handle(
  ELECTRON_COMMANDS.SELECT_CUSTOM_MODEL_FOLDER,
  customModelsSelect,
);

async function rejectIfUnlicensed(): Promise<boolean> {
  if (await isLicenseAllowed()) return false;
  const mainWindow = getMainWindow();
  mainWindow?.webContents.send(ELECTRON_COMMANDS.LICENSE_REQUIRED);
  logit("License required: upscale IPC blocked");
  return true;
}

ipcMain.on(ELECTRON_COMMANDS.UPSCAYL, async (event, payload) => {
  if (await rejectIfUnlicensed()) return;
  return imageUpscayl(event, payload);
});

ipcMain.on(ELECTRON_COMMANDS.FOLDER_UPSCAYL, async (event, payload) => {
  if (await rejectIfUnlicensed()) return;
  return batchUpscayl(event, payload);
});

ipcMain.on(ELECTRON_COMMANDS.DOUBLE_UPSCAYL, async (event, payload) => {
  if (await rejectIfUnlicensed()) return;
  return doubleUpscayl(event, payload);
});

ipcMain.handle(ELECTRON_COMMANDS.LICENSE_GET_STATUS, async () => {
  try {
    return await getLicenseStatus();
  } catch (error) {
    log.error("License: GET_STATUS IPC failed", error);
    return {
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
  }
});

ipcMain.handle(ELECTRON_COMMANDS.LICENSE_ACTIVATE, async (_event, token) => {
  try {
    return await activateLicense(String(token ?? ""));
  } catch (error) {
    log.error("License: ACTIVATE IPC failed", error);
    return {
      state: "invalid",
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
  }
});

ipcMain.on(ELECTRON_COMMANDS.PASTE_IMAGE, pasteImage);

ipcMain.handle("get-gpu-info", async () => {
  try {
    return await app.getGPUInfo("complete");
  } catch (error) {
    console.error("Failed to get GPU info:", error);
    return null;
  }
});

ipcMain.handle("get-app-version", () => {
  return `${app.getVersion()} ${
    FEATURE_FLAGS.APP_STORE_BUILD ? "MAC-APP-STORE" : "FOSS"
  }`;
});

if (!FEATURE_FLAGS.APP_STORE_BUILD) {
  autoUpdater.on("update-downloaded", autoUpdate);
}
