// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { spawnSync } from "node:child_process";
import { REPLAY_DEMO_DIR } from "./paths";

export interface OfflineDemoResult {
  readonly exitCode: number;
  readonly overallLine: string | null;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * Runs the replay-demo Economic Object demo as its own process, so replay-demo stays unchanged. The demo reads recorded files
 * and runs local code. It makes no network call.
 */
export function runPhase5Demo(): OfflineDemoResult {
  const run = spawnSync("npm", ["run", "--silent", "demo"], {
    cwd: REPLAY_DEMO_DIR,
    encoding: "utf8",
    timeout: 180_000,
    maxBuffer: 32 * 1024 * 1024
  });
  const stdout = run.stdout ?? "";
  const overall = /^OVERALL [A-Z]+ \(.*\)$/m.exec(stdout);
  return {
    exitCode: run.status ?? 1,
    overallLine: overall?.[0] ?? null,
    stdout,
    stderr: run.error === undefined ? (run.stderr ?? "") : `spawn failed: ${run.error.name}`
  };
}
