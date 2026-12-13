import { translationAtom } from "@/atoms/translations-atom";
import { BRAND_NAME } from "@/lib/brand";
import { useAtomValue } from "jotai";
import React from "react";

function InstructionsCard({ version, batchMode }) {
  const t = useAtomValue(translationAtom);

  return (
    <div className="turui-dropzone">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
        <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2l1.2 1.6h8.6A2.5 2.5 0 0 1 21 9.1v7.4a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9Z"
          />
        </svg>
      </div>
      <p className="text-lg font-semibold text-base-content">
        {batchMode
          ? t("APP.RIGHT_PANE_INFO.SELECT_FOLDER")
          : t("APP.RIGHT_PANE_INFO.SELECT_IMAGE")}
      </p>
      {batchMode ? (
        <p className="mt-2 max-w-md text-center text-sm leading-relaxed text-base-content/70">
          {t("APP.RIGHT_PANE_INFO.SELECT_FOLDER_DESCRIPTION")}
        </p>
      ) : (
        <div className="mt-2 flex flex-col gap-1 text-center text-sm leading-relaxed text-base-content/70">
          <p>{t("APP.RIGHT_PANE_INFO.SELECT_IMAGES_DESCRIPTION")}</p>
          <p>{t("APP.RIGHT_PANE_INFO.PASTE_IMAGE_DESCRIPTION")}</p>
        </div>
      )}
      <p className="mt-4 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
        {BRAND_NAME} v{version}
      </p>
    </div>
  );
}

export default InstructionsCard;
