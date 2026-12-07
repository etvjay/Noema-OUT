// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Read-only: no network calls. Evaluates the factory provenance gate from recorded evidence and writes
// phase4/receipts/factory-provenance-gate.json. Exit 0 when the gate ran and every cited phase text was found (the result is
// WAIVED or BLOCKED); exit 2 when an input cannot be read or a cited text is missing.
import { OUTPUT } from "../src/constants";
import { evaluateFactoryGate } from "../src/gate";
import { loadGateInputs } from "../src/gate-inputs";
import { writeJson } from "../src/io";
import { repoPath } from "../src/paths";

function main(): number {
  const report = evaluateFactoryGate(loadGateInputs());
  writeJson(repoPath(OUTPUT.gate), report);
  console.log("Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).");
  console.log(`factory provenance gate: ${report.result} (never PASS)`);
  for (const check of report.checks.filter((item) => item.result !== "PASS" && item.result !== "INFO")) {
    console.log(`  ${check.result.padEnd(12)} ${check.id} block ${check.block ?? "-"} covered by ${check.coveredBy ?? "nothing"}`);
  }
  const missing = report.phaseEvidence.filter((item) => !item.found).map((item) => item.needle);
  console.log(`cited phase text found: ${report.phaseEvidence.length - missing.length} of ${report.phaseEvidence.length}`);
  console.log(`wrote ${OUTPUT.gate}`);
  if (missing.length > 0) {
    console.error(`cited text not found: ${missing.join(" | ")}`);
    return 2;
  }
  return 0;
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(`gate stopped: ${(error as Error).message}`);
  process.exitCode = 2;
}
