// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SRC_DIR = dirname(fileURLToPath(import.meta.url));

/** The phase6 package root. */
export const PHASE6_DIR = resolve(SRC_DIR, "..");

/** The workspace folder that holds tapeout/, noema-private/, okx-tapeout-docs/, and phase0 to phase6. */
export const WORKSPACE_DIR = resolve(PHASE6_DIR, "..");

export const PHASE5_DIR = resolve(WORKSPACE_DIR, "phase5");

export const RECEIPT_RELATIVE = "receipts/xlayer-readonly-latest.json";
export const RECEIPT_PATH = resolve(PHASE6_DIR, RECEIPT_RELATIVE);
