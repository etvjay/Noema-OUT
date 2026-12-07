// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Read-only: no network calls. Builds phase4/receipts/proof-availability.json from the recorded RPC evidence.
// Usage: npm run proof:check   (exit 0 when the receipt is written, 2 when an input cannot be read)
import type { Hex } from "viem";
import { ADDRESS, ERC1967_IMPLEMENTATION_SLOT, INPUT, OUTPUT } from "../src/constants";
import { fileRef, writeJson } from "../src/io";
import { repoPath } from "../src/paths";
import { buildProofAvailability } from "../src/proof";
import { loadProofLatest, loadRecheck } from "../src/rpc-evidence";

function main(): number {
  const receipt = buildProofAvailability({
    recheck: loadRecheck(repoPath(INPUT.rpcRecheck)),
    latest: loadProofLatest(repoPath(INPUT.proofLatest)),
    files: { rpcRecheck: fileRef(INPUT.rpcRecheck), proofLatest: fileRef(INPUT.proofLatest) },
    target: { address: ADDRESS.factoryProxy, slot: ERC1967_IMPLEMENTATION_SLOT as Hex, what: "factory EIP-1967 implementation slot" }
  });
  writeJson(repoPath(OUTPUT.proofAvailability), receipt);
  console.log("Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).");
  const pinned = receipt.pinnedBlock;
  console.log(`pinned block ${pinned.number}: ${pinned.proofsServed} of ${pinned.proofAttempts} proof attempts served, ${pinned.proofsVerified} verified`);
  const factory = pinned.targets.find((item) => item.target === "factory-implementation-slot");
  console.log(`factory implementation slot at pinned block: ${factory?.observation ?? "not recorded"} (TAP-21 outcome: ${factory?.tap21Outcome ?? "not recorded"})`);
  console.log(`latest tag: ${receipt.latestObservation.observation} (${receipt.latestObservation.detail})`);
  console.log(`wrote ${OUTPUT.proofAvailability}`);
  return 0;
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(`proof check stopped: ${(error as Error).message}`);
  process.exitCode = 2;
}
