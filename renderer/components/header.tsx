import { FEATURE_FLAGS } from "@common/feature-flags";
import React from "react";
import { useAtomValue } from "jotai";
import { translationAtom } from "@/atoms/translations-atom";
import { BRAND_NAME, BRAND_NAME_EN } from "@/lib/brand";

export default function Header({ version }: { version: string }) {
  const t = useAtomValue(translationAtom);

  return (
    <header className="turui-header">
      <div className="min-w-0">
        <h1 className="turui-title truncate text-[1.65rem] font-bold leading-tight tracking-tight">
          {BRAND_NAME}
        </h1>
        <p className="turui-subtitle mt-1 text-sm">
          {t("HEADER.DESCRIPTION")}
          <span className="mx-2 text-slate-300">·</span>
          <span className="text-slate-400">
            {BRAND_NAME_EN} {version}
            {FEATURE_FLAGS.APP_STORE_BUILD ? " Mac" : ""}
          </span>
        </p>
      </div>
      <a
        href="https://github.com/upscayl/upscayl"
        target="_blank"
        className="turui-header-link shrink-0"
        data-tooltip-id="tooltip"
        data-tooltip-content={t("HEADER.GITHUB_BUTTON_TITLE")}
      >
        {t("HEADER.GITHUB_BUTTON_TITLE")}
      </a>
    </header>
  );
}
