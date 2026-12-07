// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Read-only on the capsule. Writes phase4/receipts/phase3-capsule-receipt.json: the commitment for the Phase 3 capsule and the
// replay result at build time. Usage: npm run receipt:build. Exit 0 when written; exit 2 when a recorded root does not recompute,
// replay does not pass, or an input cannot be read.
import { buildCapsuleReceipt } from "../src/capsule-receipt";
import { INPUT, OUTPUT } from "../src/constants";
import { fileRef, readJson, writeJson } from "../src/io";
import { repoPath } from "../src/paths";

function main(): number {
  const capsule = readJson<Record<string, unknown>>(repoPath(INPUT.phase3Capsule));
  const receipt = buildCapsuleReceipt(capsule, fileRef(INPUT.phase3Capsule));
  if (receipt.replay.overall !== "PASS") {
    console.error(`replay at build did not pass: ${receipt.replay.failed} check(s) failed; nothing written`);
    return 2;
  }
  writeJson(repoPath(OUTPUT.capsuleReceipt), receipt);
  console.log("Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).");
  console.log(`commitment objectRoot ${receipt.commitment.objectRoot}`);
  console.log(`           capsuleRoot ${receipt.commitment.capsuleRoot}`);
  console.log(`           as of ${receipt.commitment.asOfIso}, decision ${receipt.commitment.decision}`);
  console.log(`           commitmentDigest ${receipt.commitment.commitmentDigest}`);
  console.log(`replay at build: ${receipt.replay.overall}, ${receipt.replay.passed} of ${receipt.replay.checks} checks PASS`);
  console.log(`wrote ${OUTPUT.capsuleReceipt}`);
  return 0;
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(`receipt build stopped: ${(error as Error).message}`);
  process.exitCode = 2;
}
