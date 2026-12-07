// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SRC_DIR = dirname(fileURLToPath(import.meta.url));

/** The verification demo package root. */
export const DEMO_DIR = resolve(SRC_DIR, "..");

/** The repository root, which holds tapeout/, packages/, docs/, and verification/. */
export const WORKSPACE_DIR = resolve(DEMO_DIR, "../..");

export const REPLAY_DEMO_DIR = resolve(WORKSPACE_DIR, "packages/replay-demo");

export const RECEIPT_RELATIVE = "receipts/xlayer-readonly-latest.json";
export const RECEIPT_PATH = resolve(DEMO_DIR, RECEIPT_RELATIVE);
