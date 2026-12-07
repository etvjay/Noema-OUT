// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The phase5 directory. */
export const ROOT = fileURLToPath(new URL("..", import.meta.url));

const TSX = resolve(ROOT, "node_modules/tsx/dist/cli.mjs");

export interface CliRun {
  status: number | null;
  stdout: string;
  stderr: string;
}

/** Runs one phase5 CLI through tsx, the same runner npm run uses. The CLIs write nothing. */
export function runCli(script: string, args: readonly string[] = []): CliRun {
  const result = spawnSync(process.execPath, [TSX, script, ...args], { cwd: ROOT, encoding: "utf8" });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}
