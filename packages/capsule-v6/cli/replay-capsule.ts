// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { readFileSync } from "node:fs";
import { replayCapsule } from "../replay/verify";
import type { Capsule } from "../src/capsule";

const path = process.argv[2] ?? new URL("../../verification/phase9-capsule.json", import.meta.url).pathname;
const capsule = JSON.parse(readFileSync(path, "utf8")) as Capsule;
const expectedObjectRoot = process.argv[3];
const expectedCapsuleRoot = process.argv[4];
const report = replayCapsule(capsule, {
  ...(expectedObjectRoot === undefined ? {} : { expectedObjectRoot }),
  ...(expectedCapsuleRoot === undefined ? {} : { expectedCapsuleRoot })
});
for (const check of report.checks) console.log(`${check.result} ${check.id} — ${check.detail}`);
console.log(`overall=${report.overall} checks=${report.checks.length}`);
for (const line of report.notRechecked) console.log(`NOT_RECHECKED: ${line}`);
process.exit(report.overall === "PASS" ? 0 : 1);
