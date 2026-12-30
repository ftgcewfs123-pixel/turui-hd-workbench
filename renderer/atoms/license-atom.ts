import { atom } from "jotai";
import type { LicenseStatus } from "@common/license/types";

export const licenseDialogOpenAtom = atom(false);
export const licenseStatusAtom = atom(null as LicenseStatus | null);
