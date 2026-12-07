// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildCapsule } from "../src/capsule";
import { exportCapsule } from "../src/exchange";
import { replayCapsule } from "../replay/verify";

/**
 * Usage: tsx cli/build-capsule.ts [out.json]   (default: phase3-capsule.json in the current directory)
 * Builds the capsule, writes it as JSON, then replays the written file as a self-check.
 */
function main(): number {
  const outFile = resolve(process.argv[2] ?? "phase3-capsule.json");
  const capsule = buildCapsule();
  const text = exportCapsule(capsule);
  writeFileSync(outFile, text, "utf8");
  const report = replayCapsule(JSON.parse(text));
  const passed = report.checks.filter((check) => check.result === "PASS").length;
  console.log("Proposed Noema artifact, NOT an official TapeOut standard. Demo case is synthetic.");
  console.log("Factory provenance: WAIVED (not PASS), scope: factory provenance only.");
  console.log(`wrote ${outFile}`);
  console.log(`objectRoot    ${capsule.subject.objectRoot}`);
  console.log(`evidenceRoot  ${capsule.subject.evidenceRoot}`);
  console.log(`capsuleRoot   ${capsule.integrity.capsuleRoot}`);
  console.log(
    `decision      ${capsule.policy.decision} (mandate input ${capsule.execution.localEval.input}, local output ${capsule.execution.localEval.output})`
  );
  console.log(`self-check replay: ${report.overall} (${passed}/${report.checks.length} checks passed)`);
  return report.overall === "PASS" ? 0 : 1;
}

process.exitCode = main();
