// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Read-only. Checks phase4/receipts/phase3-capsule-receipt.json against the Phase 3 capsule file. Optional pins, supplied
// by a second party from values it records elsewhere (Phase 7: the word "external" is not used here, because the
// pins in this workspace are recorded in-repo, not yet published outside the repository — Phase 4 item 46):
//   --expect-object-root=0x...  --expect-capsule-root=0x...  --expect-commitment=0x...
// Without pins the run checks internal consistency only. Exit 0 VERIFIED, 1 FAILED, 2 the check could not run.
import { verifyCapsuleReceipt, type Pins } from "../src/capsule-receipt";
import { INPUT, OUTPUT } from "../src/constants";
import { digestFile, readJson } from "../src/io";
import { repoPath } from "../src/paths";

const HEX32 = /^0x[0-9a-fA-F]{64}$/;

function pinArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.slice(2).find((arg) => arg.startsWith(prefix));
  if (found === undefined) {
    return undefined;
  }
  const value = found.slice(prefix.length).toLowerCase();
  if (!HEX32.test(value)) {
    throw new Error(`--${name} must be a 32-byte 0x hex value`);
  }
  return value;
}

function main(): number {
  const objectRoot = pinArg("expect-object-root");
  const capsuleRoot = pinArg("expect-capsule-root");
  const commitmentDigest = pinArg("expect-commitment");
  const pins: Pins = {
    ...(objectRoot !== undefined ? { objectRoot } : {}),
    ...(capsuleRoot !== undefined ? { capsuleRoot } : {}),
    ...(commitmentDigest !== undefined ? { commitmentDigest } : {})
  };
  const outcome = verifyCapsuleReceipt({
    receipt: readJson<unknown>(repoPath(OUTPUT.capsuleReceipt)),
    capsule: readJson<Record<string, unknown>>(repoPath(INPUT.phase3Capsule)),
    capsuleFile: digestFile(repoPath(INPUT.phase3Capsule)),
    pins
  });
  console.log("Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).");
  for (const check of outcome.checks) {
    console.log(`${check.result.padEnd(4)} ${check.id}: ${check.detail}`);
  }
  if (outcome.verdict === "FAILED") {
    console.log("FAILED");
    return 1;
  }
  console.log(
    outcome.externalPins.length > 0
      ? `VERIFIED against supplied pins: ${outcome.externalPins.join(", ")} (recorded in-repo, not yet published outside the repository — Phase 4 item 46)`
      : "VERIFIED for internal consistency only: no pin supplied"
  );
  return 0;
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(`receipt verification could not run: ${(error as Error).message}`);
  process.exitCode = 2;
}
