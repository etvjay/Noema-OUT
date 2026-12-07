// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { RECEIPT_PATH } from "./paths";
import type { ReadOnlyReceipt } from "./xlayer-readonly";

/** Writes the latest live receipt. Each run overwrites it, so the file always shows the most recent attempt. */
export function writeReceipt(receipt: ReadOnlyReceipt, path: string = RECEIPT_PATH): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(receipt, null, 2)}\n`);
}
