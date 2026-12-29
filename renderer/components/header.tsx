import { FEATURE_FLAGS } from "@common/feature-flags";
import React from "react";
import { useAtomValue } from "jotai";
import { translationAtom } from "@/atoms/translations-atom";
import { BRAND_NAME, BRAND_NAME_EN, UPSTREAM_VERSION } from "@/lib/brand";

export default function Header({ version }: { version: string }) {
  const t = useAtomValue(translationAtom);
  const shownVersion = version || UPSTREAM_VERSION;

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
            {BRAND_NAME_EN} {shownVersion}
            {FEATURE_FLAGS.APP_STORE_BUILD ? " Mac" : ""}
          </span>
        </p>
      </div>
      <span className="turui-version-badge shrink-0">v{shownVersion}</span>
    </header>
  );
}
