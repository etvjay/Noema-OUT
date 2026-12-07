// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { CheckStatus } from "./xlayer-readonly";

/** SKIPPED means the live check was not requested (--offline). */
export type LiveStatus = CheckStatus | "SKIPPED";

/**
 * Exit codes for the demo path.
 *   0  the offline demo passed, and the live check is PASS, DIFFERS, or skipped.
 *   1  the offline demo failed, or the live check FAILed (chain id differs, no code at a recorded contract, or a
 *      malformed result).
 *   2  the live check could not run (UNAVAILABLE). The offline demo still ran.
 */
export function combineExitCode(offlineExitCode: number, live: LiveStatus): number {
  if (offlineExitCode !== 0 || live === "FAIL") {
    return 1;
  }
  if (live === "UNAVAILABLE") {
    return 2;
  }
  return 0;
}

export function describeDemoPath(offlineExitCode: number, live: LiveStatus): string {
  const code = combineExitCode(offlineExitCode, live);
  if (code === 1) {
    return "FAIL";
  }
  if (code === 2) {
    return "OFFLINE PART PASS. LIVE CHECK NOT RUN (no endpoint answered). Re-run with network access.";
  }
  return live === "DIFFERS"
    ? "PASS. The live check found values that differ from the recorded state (see the check lines above)."
    : "PASS";
}
