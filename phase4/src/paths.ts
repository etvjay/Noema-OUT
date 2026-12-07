// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const PHASE4_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const REPO_ROOT = resolve(PHASE4_ROOT, "..");

/** Absolute path of a file under phase4/. */
export function phase4Path(...parts: string[]): string {
  return resolve(PHASE4_ROOT, ...parts);
}

/** Absolute path of a file under the repository root (the folder that holds phase0 to phase4). */
export function repoPath(...parts: string[]): string {
  return resolve(REPO_ROOT, ...parts);
}

/** Repository-relative path with forward slashes, as written into receipts and manifests. */
export function repoRelative(absolutePath: string): string {
  return relative(REPO_ROOT, absolutePath).split(sep).join("/");
}
