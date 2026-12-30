"use client";
import { useEffect, useState } from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import {
  batchModeAtom,
  compressionAtom,
  dontShowCloudModalAtom,
  noImageProcessingAtom,
  savedOutputPathAtom,
  overwriteAtom,
  progressAtom,
  scaleAtom,
  customWidthAtom,
  useCustomWidthAtom,
  tileSizeAtom,
  showSidebarAtom,
  selectedModelIdAtom,
  doubleUpscaylAtom,
  gpuIdAtom,
  saveImageAsAtom,
  userStatsAtom,
  ttaModeAtom,
} from "../../atoms/user-settings-atom";
import useLogger from "../hooks/use-logger";
import {
  BatchUpscaylPayload,
  DoubleUpscaylPayload,
  ImageUpscaylPayload,
} from "@common/types/types";
import { useToast } from "@/components/ui/use-toast";
import UpscaylSteps from "./upscayl-tab/upscayl-steps";
import SettingsTab from "./settings-tab";
import Footer from "../footer";
import { NewsModal } from "../news-modal";
import Header from "../header";
import { ChevronLeftIcon, HomeIcon, KeyRoundIcon, SettingsIcon } from "lucide-react";
import { BRAND_NAME } from "@/lib/brand";
import { logAtom } from "@/atoms/log-atom";
import { ELECTRON_COMMANDS } from "@common/electron-commands";
import useUpscaylVersion from "../hooks/use-upscayl-version";
import useTranslation from "../hooks/use-translation";
import UpscaylSVGLogo from "@/components/icons/upscayl-logo-svg";
import UpscaylLogo from "./upscayl-logo";
import SidebarToggleButton from "./sidebar-button";
import {
  licenseDialogOpenAtom,
  licenseStatusAtom,
} from "@/atoms/license-atom";
import { statusLabel } from "@/components/license/activation-dialog";
import { invokeLicenseStatus } from "@/lib/license-ipc";

const Sidebar = ({
  setUpscaledImagePath,
  batchFolderPath,
  setUpscaledBatchFolderPath,
  dimensions,
  imagePath,
  selectImageHandler,
  selectFolderHandler,
}: {
  setUpscaledImagePath: React.Dispatch<React.SetStateAction<string>>;
  batchFolderPath: string;
  setUpscaledBatchFolderPath: React.Dispatch<React.SetStateAction<string>>;
  dimensions: {
    width: number | null;
    height: number | null;
  };
  imagePath: string;
  selectImageHandler: () => Promise<void>;
  selectFolderHandler: () => Promise<void>;
}) => {
  const t = useTranslation();
  const logit = useLogger();
  const { toast } = useToast();
  const version = useUpscaylVersion();

  // LOCAL STATES
  // TODO: Add electron handler for os
  const [selectedModelId, setSelectedModelId] = useAtom(selectedModelIdAtom);
  const [doubleUpscayl, setDoubleUpscayl] = useAtom(doubleUpscaylAtom);
  const [gpuId, setGpuId] = useAtom(gpuIdAtom);
  const [saveImageAs, setSaveImageAs] = useAtom(saveImageAsAtom);

  const [showCloudModal, setShowCloudModal] = useState(false);

  // ATOMIC STATES
  const overwrite = useAtomValue(overwriteAtom);
  const outputPath = useAtomValue(savedOutputPathAtom);
  const [compression, setCompression] = useAtom(compressionAtom);
  const setProgress = useSetAtom(progressAtom);
  const progress = useAtomValue(progressAtom);
  const [batchMode, setBatchMode] = useAtom(batchModeAtom);
  const logData = useAtomValue(logAtom);
  const [scale] = useAtom(scaleAtom);
  const setDontShowCloudModal = useSetAtom(dontShowCloudModalAtom);
  const noImageProcessing = useAtomValue(noImageProcessingAtom);
  const customWidth = useAtomValue(customWidthAtom);
  const useCustomWidth = useAtomValue(useCustomWidthAtom);
  const tileSize = useAtomValue(tileSizeAtom);
  const [showSidebar, setShowSidebar] = useAtom(showSidebarAtom);
  const setUserStats = useSetAtom(userStatsAtom);
  const ttaMode = useAtomValue(ttaModeAtom);
  const [licenseStatus, setLicenseStatus] = useAtom(licenseStatusAtom);
  const setLicenseDialogOpen = useSetAtom(licenseDialogOpenAtom);

  const refreshLicense = async () => {
    const status = await invokeLicenseStatus();
    if (status) setLicenseStatus(status);
    return status;
  };

  useEffect(() => {
    refreshLicense().catch(() => undefined);
  }, []);

  const upscaylHandler = async () => {
    const status = await refreshLicense();
    if (!status?.allowed) {
      setLicenseDialogOpen(true);
      logit("🔒 Upscale blocked: license required");
      return;
    }
    if (!outputPath) {
      toast({
        description: t("APP.SCALE_SELECTION.NO_OUTPUT_FOLDER_ALERT"),
      });
      return;
    }
    logit("🔄 Resetting Upscaled Image Path");
    setUpscaledImagePath("");
    setUpscaledBatchFolderPath("");
    if (imagePath !== "" || batchFolderPath !== "") {
      setProgress(t("APP.PROGRESS.WAIT_TITLE"));
      // Double Upscayl
      if (doubleUpscayl) {
        window.electron.send<DoubleUpscaylPayload>(
          ELECTRON_COMMANDS.DOUBLE_UPSCAYL,
          {
            imagePath,
            outputPath,
            model: selectedModelId,
            gpuId: gpuId.length === 0 ? null : gpuId,
            saveImageAs,
            scale,
            noImageProcessing,
            compression: compression.toString(),
            customWidth: customWidth > 0 ? customWidth.toString() : null,
            useCustomWidth,
            tileSize,
            ttaMode,
          },
        );
        setUserStats((prev) => ({
          ...prev,
          totalUpscayls: prev.totalUpscayls + 1,
          lastUsedAt: new Date().getTime(),
          doubleUpscayls: prev.doubleUpscayls + 1,
          imageUpscayls: prev.imageUpscayls + 1,
        }));
        logit("🏁 DOUBLE_UPSCAYL");
      } else if (batchMode) {
        // Batch Upscayl
        setDoubleUpscayl(false);
        window.electron.send<BatchUpscaylPayload>(
          ELECTRON_COMMANDS.FOLDER_UPSCAYL,
          {
            batchFolderPath,
            outputPath,
            model: selectedModelId,
            gpuId: gpuId.length === 0 ? null : gpuId,
            saveImageAs,
            scale,
            noImageProcessing,
            compression: compression.toString(),
            customWidth: customWidth > 0 ? customWidth.toString() : null,
            useCustomWidth,
            tileSize,
            ttaMode,
          },
        );
        setUserStats((prev) => ({
          ...prev,
          totalUpscayls: prev.totalUpscayls + 1,
          lastUsedAt: new Date().getTime(),
          batchUpscayls: prev.doubleUpscayls + 1,
        }));
        logit("🏁 FOLDER_UPSCAYL");
      } else {
        // Single Image Upscayl
        window.electron.send<ImageUpscaylPayload>(ELECTRON_COMMANDS.UPSCAYL, {
          imagePath,
          outputPath,
          model: selectedModelId,
          gpuId: gpuId.length === 0 ? null : gpuId,
          saveImageAs,
          scale,
          overwrite,
          noImageProcessing,
          compression: compression.toString(),
          customWidth: customWidth > 0 ? customWidth.toString() : null,
          useCustomWidth,
          tileSize,
          ttaMode,
        });
        setUserStats((prev) => ({
          ...prev,
          totalUpscayls: prev.totalUpscayls + 1,
          lastUsedAt: new Date().getTime(),
          imageUpscayls: prev.imageUpscayls + 1,
        }));
        logit("🏁 UPSCAYL");
      }
    } else {
      toast({
        title: t("ERRORS.NO_IMAGE_ERROR.TITLE"),
        description: t("ERRORS.NO_IMAGE_ERROR.DESCRIPTION"),
      });
      logit("🚫 No valid image selected");
    }
  };

  const selectedLabel = batchMode ? batchFolderPath : imagePath;
  const selectedName = selectedLabel
    ? selectedLabel.split(/[/\\]/).pop()
    : "";
  const statusText =
    progress && progress.length > 0 ? progress : t("APP.STATUS.READY");

  return (
    <>
      <div className="turui-overlay-slot">
        {!showSidebar && <UpscaylLogo />}
        <SidebarToggleButton
          showSidebar={showSidebar}
          setShowSidebar={setShowSidebar}
        />
      </div>

      <aside
        className={`turui-sidebar ${showSidebar ? "" : "hidden"}`}
      >
        <button
          className="turui-collapse"
          onClick={() => setShowSidebar((prev) => !prev)}
        >
          <ChevronLeftIcon />
        </button>

        {window.electron?.platform === "mac" && (
          <div className="mac-titlebar pt-8"></div>
        )}

        <div className="flex items-center gap-3 px-4 pb-2 pt-4">
          <UpscaylSVGLogo className="h-11 w-11 shrink-0 rounded-xl shadow-sm" />
          <div className="min-w-0">
            <p className="truncate text-base font-semibold leading-tight">
              {BRAND_NAME}
            </p>
            <p className="truncate text-xs text-white/70">{version}</p>
          </div>
        </div>

        <div className="mx-3 mb-1 mt-2 flex flex-col gap-1">
          <div className="turui-nav-item is-active">
            <HomeIcon className="h-4 w-4" />
            <span>{t("APP.TITLE")}</span>
          </div>
          <div className="turui-nav-item">
            <SettingsIcon className="h-4 w-4" />
            <span>{t("SETTINGS.TITLE")}</span>
          </div>
          <button
            type="button"
            className="turui-nav-item w-full text-left"
            onClick={() => setLicenseDialogOpen(true)}
          >
            <KeyRoundIcon className="h-4 w-4" />
            <span>{t("LICENSE.NAV")}</span>
            <span className="ml-auto truncate text-[11px] font-medium text-white/70">
              {statusLabel(t, licenseStatus)}
            </span>
          </button>
        </div>

        <NewsModal />

        <div className="min-h-0 flex-1 overflow-hidden">
          <UpscaylSteps
            selectImageHandler={selectImageHandler}
            selectFolderHandler={selectFolderHandler}
            upscaylHandler={upscaylHandler}
            batchMode={batchMode}
            setBatchMode={setBatchMode}
            imagePath={imagePath}
            doubleUpscayl={doubleUpscayl}
            setDoubleUpscayl={setDoubleUpscayl}
            dimensions={dimensions}
            setGpuId={setGpuId}
            setSaveImageAs={setSaveImageAs}
          />
        </div>
        <Footer />
      </aside>

      <Header version={version} />

      <aside className="turui-settings">
        <div className="turui-settings-title">{t("SETTINGS.TITLE")}</div>
        <SettingsTab
          batchMode={batchMode}
          compression={compression}
          setCompression={setCompression}
          gpuId={gpuId}
          setGpuId={setGpuId}
          saveImageAs={saveImageAs}
          setSaveImageAs={setSaveImageAs}
          logData={logData}
          show={showCloudModal}
          setShow={setShowCloudModal}
          setDontShowCloudModal={setDontShowCloudModal}
        />
      </aside>

      <footer className="turui-status">
        <span
          className={`turui-status-dot ${progress && progress.length > 0 ? "is-busy" : "is-ready"}`}
        />
        <span className="truncate">{statusText}</span>
        {selectedName ? (
          <span className="truncate text-slate-400">· {selectedName}</span>
        ) : null}
        <button
          type="button"
          className="ml-auto shrink-0 text-slate-500 underline-offset-2 hover:underline"
          onClick={() => setLicenseDialogOpen(true)}
        >
          {statusLabel(t, licenseStatus)}
        </button>
        <span className="shrink-0 text-slate-400">{version}</span>
      </footer>
    </>
  );
};

export default Sidebar;
