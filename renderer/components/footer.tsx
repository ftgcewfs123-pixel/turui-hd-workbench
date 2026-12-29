import { newsAtom, showNewsModalAtom } from "@/atoms/news-atom";
import { translationAtom } from "@/atoms/translations-atom";
import { BRAND_NAME, UPSTREAM_VERSION } from "@/lib/brand";
import { useAtomValue, useSetAtom } from "jotai";
import React from "react";

function Footer() {
  const setShowNewsModal = useSetAtom(showNewsModalAtom);
  const news = useAtomValue(newsAtom);
  const t = useAtomValue(translationAtom);

  return (
    <div className="turui-footer">
      {news && !news?.data?.dontShow && (
        <button
          className="mb-2 rounded-full bg-white/15 px-2 py-0.5 text-[11px] text-white"
          onClick={() => setShowNewsModal(true)}
        >
          {t("FOOTER.NEWS_TITLE")}
        </button>
      )}
      <p className="leading-relaxed">
        {BRAND_NAME} · modified UI of Upscayl v{UPSTREAM_VERSION}
      </p>
      <p className="leading-relaxed">
        {t("FOOTER.COPYRIGHT")} {new Date().getFullYear()}{" "}
        <a
          className="font-semibold text-white underline-offset-2 hover:underline"
          href="https://github.com/upscayl/upscayl"
          target="_blank"
        >
          Upscayl
        </a>
        {" · "}
        {t("FOOTER.TITLE")}
        <a
          href="https://github.com/upscayl"
          className="font-semibold text-white underline-offset-2 hover:underline"
          target="_blank"
        >
          {t("FOOTER.LINK_TITLE")}
        </a>
      </p>
      <p className="mt-1 text-[10px] text-white/70">AGPL-3.0</p>
    </div>
  );
}

export default Footer;
