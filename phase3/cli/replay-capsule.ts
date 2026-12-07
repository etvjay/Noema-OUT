// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { replayCapsule, type ReplayOptions } from "../replay/verify";

function argValue(args: string[], name: string): string | undefined {
  const hit = args.find((arg) => arg.startsWith(`--${name}=`));
  return hit === undefined ? undefined : hit.slice(name.length + 3);
}

/**
 * Usage: tsx cli/replay-capsule.ts [capsule.json] [--expect-object-root=0x...] [--expect-capsule-root=0x...]
 * Exit 0 = every check PASS. Exit 1 = any check FAIL. Exit 2 = file could not be read.
 */
function main(): number {
  const args = process.argv.slice(2);
  const file = args.find((arg) => !arg.startsWith("--")) ?? "phase3-capsule.json";
  const options: ReplayOptions = {};
  const pinnedObject = argValue(args, "expect-object-root");
  const pinnedCapsule = argValue(args, "expect-capsule-root");
  if (pinnedObject !== undefined) options.expectedObjectRoot = pinnedObject;
  if (pinnedCapsule !== undefined) options.expectedCapsuleRoot = pinnedCapsule;

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(resolve(file), "utf8"));
  } catch (error) {
    console.error(`cannot read ${file}: ${(error as Error).message}`);
    return 2;
  }
  console.log("Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).");
  const report = replayCapsule(parsed, options);
  for (const check of report.checks) {
    console.log(`${check.result}  ${check.id}  ${check.detail}`);
  }
  console.log("");
  console.log("Not re-checked by replay:");
  for (const item of report.notRechecked) {
    console.log(`  - ${item}`);
  }
  const passed = report.checks.filter((check) => check.result === "PASS").length;
  console.log(`\nOVERALL ${report.overall} (${passed}/${report.checks.length} checks passed)`);
  return report.overall === "PASS" ? 0 : 1;
}

process.exitCode = main();
