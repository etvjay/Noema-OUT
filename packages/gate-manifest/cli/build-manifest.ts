// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Writes phase4/DEPLOYMENT-MANIFEST.json for Phases 0 to 3 from the files as they stand and the Phase 4 receipts. Read-only apart
// from that one file. It makes no network call and signs, broadcasts, deploys, opens, or spends nothing. The file is written only
// when verifyManifest passes on the manifest just built. Usage: npm run manifest:build. Exit 0 when written; exit 1 when a check
// fails (nothing written); exit 2 when the manifest cannot be built.
import { OUTPUT } from "../src/constants";
import { buildManifest, verifyManifest } from "../src/manifest";
import { writeJson } from "../src/io";
import { repoPath } from "../src/paths";

function main(): number {
  const manifest = buildManifest();
  const outcome = verifyManifest(manifest);
  if (outcome.failures.length > 0) {
    console.error(`manifest not written: ${outcome.failures.length} of ${outcome.checks.length} checks FAIL`);
    for (const failure of outcome.failures) {
      console.error(`FAIL ${failure.id}: ${failure.detail}`);
    }
    return 1;
  }
  writeJson(repoPath(OUTPUT.manifest), manifest);
  console.log("Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).");
  console.log(`files listed ${manifest.files.length}; artifacts ${JSON.stringify(manifest.counts.artifacts)}; blocks ${manifest.counts.blocks}`);
  console.log(`findings ${manifest.findings.length}; publication blockers ${manifest.publicationBlockers.map((item) => item.id).join(", ")}`);
  console.log(`checks ${outcome.checks.length - outcome.failures.length} PASS, ${outcome.failures.length} FAIL`);
  console.log(`wrote ${OUTPUT.manifest}`);
  return 0;
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(`manifest build stopped: ${(error as Error).message}`);
  process.exitCode = 2;
}
