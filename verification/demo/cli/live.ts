// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { combineExitCode } from "../src/demo-path";
import { RECEIPT_RELATIVE } from "../src/paths";
import { writeReceipt } from "../src/receipt-file";
import { XLAYER_ENDPOINTS } from "../src/recorded";
import { renderLiveSection } from "../src/render";
import { createReadOnlyRpc } from "../src/rpc";
import { runReadOnlyCheck } from "../src/xlayer-readonly";

/** Live read-only check alone. Exit 0: PASS or DIFFERS. Exit 1: FAIL. Exit 2: UNAVAILABLE. */
async function main(): Promise<number> {
  if (process.argv.length > 2) {
    console.error("Usage: tsx cli/live.ts (takes no arguments)");
    return 3;
  }
  const receipt = await runReadOnlyCheck({
    rpc: createReadOnlyRpc({ endpoints: XLAYER_ENDPOINTS }),
    now: new Date()
  });
  writeReceipt(receipt);
  console.log("Live read-only X Layer check (phase 6). Proposed Noema artifact. Factory provenance: WAIVED (not PASS).");
  console.log(renderLiveSection(receipt));
  console.log(`    receipt: ${RECEIPT_RELATIVE}`);
  return combineExitCode(0, receipt.overall);
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(`live check failed: ${error instanceof Error ? error.name : "unknown error"}`);
    process.exitCode = 1;
  }
);
