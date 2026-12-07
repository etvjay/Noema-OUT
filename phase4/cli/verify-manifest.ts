// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Read-only. Re-checks phase4/DEPLOYMENT-MANIFEST.json against the files as they are now: each listed file's digest, each cited text
// at its recorded line, file counts, scan and phase-exit counts, node_modules host files, and the Phase 4 results. Usage:
// npm run manifest:verify, or with -- --verbose to list every check. Exit 0 when every check passes; exit 1 when any check fails;
// exit 2 when the manifest cannot be read or checked.
import { OUTPUT } from "../src/constants";
import { verifyManifest, type DeploymentManifest } from "../src/manifest";
import { readJson } from "../src/io";
import { repoPath } from "../src/paths";

function main(): number {
  const verbose = process.argv.includes("--verbose");
  const manifest = readJson<DeploymentManifest>(repoPath(OUTPUT.manifest));
  const outcome = verifyManifest(manifest);
  console.log("Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).");
  for (const check of outcome.checks) {
    if (verbose || check.result === "FAIL") {
      console.log(`${check.result} ${check.id}: ${check.detail}`);
    }
  }
  console.log(`checks ${outcome.checks.length - outcome.failures.length} PASS, ${outcome.failures.length} FAIL`);
  return outcome.failures.length === 0 ? 0 : 1;
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(`manifest verification could not run: ${(error as Error).message}`);
  process.exitCode = 2;
}
