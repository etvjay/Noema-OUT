// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { RECEIPT_RELATIVE } from "../src/paths";
import { describeDemoPath, combineExitCode, type LiveStatus } from "../src/demo-path";
import { runPhase5Demo } from "../src/phase5-demo";
import { writeReceipt } from "../src/receipt-file";
import { XLAYER_ENDPOINTS } from "../src/recorded";
import { renderLiveSection } from "../src/render";
import { createReadOnlyRpc } from "../src/rpc";
import { runReadOnlyCheck } from "../src/xlayer-readonly";

const USAGE = [
  "Usage: tsx cli/demo.ts [--offline]",
  "  (no flag)  the phase 5 Economic Object demo, then the live read-only X Layer check",
  "  --offline  only the phase 5 Economic Object demo (no network)"
].join("\n");

const BANNER = [
  "Noema on TapeOut: demo path",
  "Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS)."
].join("\n");

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--offline")) {
    console.error(USAGE);
    return 3;
  }
  const offlineOnly = args.includes("--offline");
  console.log(BANNER);
  console.log("");

  console.log(offlineOnly ? "Economic Object demo (phase 5, offline)" : "1/2 Economic Object demo (phase 5, offline)");
  const offline = runPhase5Demo();
  if (offline.exitCode === 0) {
    console.log(`    exit 0. ${offline.overallLine ?? "OVERALL line not found"}`);
  } else {
    console.log(`    exit ${offline.exitCode}. Last lines of output:`);
    console.log(offline.stdout.split("\n").slice(-20).join("\n"));
    if (offline.stderr.trim() !== "") {
      console.log(offline.stderr.trim());
    }
  }

  if (offlineOnly) {
    const code = combineExitCode(offline.exitCode, "SKIPPED");
    console.log("");
    console.log(
      `Demo path: ${code === 0 ? "PASS for the offline part. The live check was skipped (--offline)." : "FAIL"} (exit ${code})`
    );
    return code;
  }

  console.log("");
  console.log("2/2 Live read-only X Layer check (phase 6; needs network; no signing, no spending)");
  const receipt = await runReadOnlyCheck({
    rpc: createReadOnlyRpc({ endpoints: XLAYER_ENDPOINTS }),
    now: new Date()
  });
  writeReceipt(receipt);
  console.log(renderLiveSection(receipt));
  console.log(`    receipt: ${RECEIPT_RELATIVE}`);

  const live: LiveStatus = receipt.overall;
  const code = combineExitCode(offline.exitCode, live);
  console.log("");
  console.log(`Demo path: ${describeDemoPath(offline.exitCode, live)} (exit ${code})`);
  return code;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(`demo failed: ${error instanceof Error ? error.name : "unknown error"}`);
    process.exitCode = 1;
  }
);
