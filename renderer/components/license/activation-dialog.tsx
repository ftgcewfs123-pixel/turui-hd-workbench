"use client";

import { useEffect, useState } from "react";
import { useAtom } from "jotai";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import useTranslation from "@/components/hooks/use-translation";
import { ELECTRON_COMMANDS } from "@common/electron-commands";
import type { LicenseStatus } from "@common/license/types";
import {
  licenseDialogOpenAtom,
  licenseStatusAtom,
} from "@/atoms/license-atom";
import { CopyIcon, KeyRoundIcon } from "lucide-react";

function formatExpiry(expiresAt: number | null): string {
  if (!expiresAt) return "";
  return new Date(expiresAt * 1000).toLocaleString();
}

export function statusLabel(
  t: ReturnType<typeof useTranslation>,
  status: LicenseStatus | null,
): string {
  if (!status) return t("LICENSE.STATUS.UNKNOWN");
  switch (status.state) {
    case "activated":
      return t("LICENSE.STATUS.ACTIVATED");
    case "expired":
      return t("LICENSE.STATUS.EXPIRED");
    case "invalid":
      return t("LICENSE.STATUS.INVALID");
    case "clock_rollback":
      return t("LICENSE.STATUS.CLOCK");
    default:
      return t("LICENSE.STATUS.NOT_ACTIVATED");
  }
}

export default function ActivationDialog() {
  const t = useTranslation();
  const [open, setOpen] = useAtom(licenseDialogOpenAtom);
  const [status, setStatus] = useAtom(licenseStatusAtom);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<"code" | "request" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    const next = (await window.electron.invoke(
      ELECTRON_COMMANDS.LICENSE_GET_STATUS,
    )) as LicenseStatus;
    setStatus(next);
    return next;
  };

  useEffect(() => {
    refresh().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (open) {
      refresh().catch(() => undefined);
      setError(null);
    }
  }, [open]);

  const copyText = async (value: string, kind: "code" | "request") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setError(t("LICENSE.COPY_FAILED"));
    }
  };

  const activate = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = (await window.electron.invoke(
        ELECTRON_COMMANDS.LICENSE_ACTIVATE,
        token,
      )) as LicenseStatus;
      setStatus(next);
      if (!next.allowed) {
        if (next.reason === "wrong_machine") {
          setError(t("LICENSE.ERROR.WRONG_MACHINE"));
        } else if (next.state === "expired") {
          setError(t("LICENSE.ERROR.EXPIRED"));
        } else if (next.state === "clock_rollback") {
          setError(t("LICENSE.ERROR.CLOCK"));
        } else {
          setError(t("LICENSE.ERROR.INVALID"));
        }
      } else {
        setToken("");
      }
    } catch {
      setError(t("LICENSE.ERROR.INVALID"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-xl border-slate-200 bg-white text-slate-900">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900">
            <KeyRoundIcon className="h-5 w-5 text-blue-700" />
            {t("LICENSE.TITLE")}
          </DialogTitle>
          <DialogDescription>{t("LICENSE.DESCRIPTION")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-xl border border-blue-100 bg-blue-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">
              {t("LICENSE.STATUS_LABEL")}
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {statusLabel(t, status)}
            </p>
            {status?.state === "activated" && (
              <p className="mt-1 text-sm text-slate-600">
                {t("LICENSE.EXPIRES_ON", {
                  date: formatExpiry(status.expiresAt),
                })}
                {" · "}
                {t("LICENSE.DAYS_LEFT", {
                  days: String(status.daysLeft ?? 0),
                })}
                {status.tier ? ` · ${status.tier}` : ""}
              </p>
            )}
            {status?.state === "expired" && (
              <p className="mt-1 text-sm text-slate-600">
                {t("LICENSE.STATUS.EXPIRED")}
              </p>
            )}
          </div>

          <div>
            <p className="mb-1 text-sm font-medium text-slate-800">
              {t("LICENSE.MACHINE_CODE")}
            </p>
            <div className="flex gap-2">
              <Input
                readOnly
                value={status?.machineCode ?? ""}
                className="font-mono tracking-wide"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  status?.machineCode && copyText(status.machineCode, "code")
                }
              >
                <CopyIcon className="mr-1 h-4 w-4" />
                {copied === "code" ? t("LICENSE.COPIED") : t("LICENSE.COPY")}
              </Button>
            </div>
            <button
              type="button"
              className="mt-2 text-xs text-blue-700 underline"
              onClick={() =>
                status?.activationRequest &&
                copyText(status.activationRequest, "request")
              }
            >
              {copied === "request"
                ? t("LICENSE.COPIED")
                : t("LICENSE.COPY_REQUEST")}
            </button>
          </div>

          <div>
            <p className="mb-1 text-sm font-medium text-slate-800">
              {t("LICENSE.ACTIVATION_CODE")}
            </p>
            <textarea
              className="min-h-[96px] w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              onPaste={(event) => event.stopPropagation()}
              placeholder={t("LICENSE.ACTIVATION_PLACEHOLDER")}
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <DialogFooter>
          <Button
            type="button"
            className="bg-blue-700 text-white hover:bg-blue-800"
            disabled={busy || token.trim().length === 0}
            onClick={activate}
          >
            {busy ? t("LICENSE.ACTIVATING") : t("LICENSE.ACTIVATE")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
