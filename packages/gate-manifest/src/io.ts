// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { repoPath } from "./paths";

export interface FileDigest {
  sha256: string;
  bytes: number;
}

/** A file named by its repository-relative path, with the digest of the bytes that were read. */
export interface FileRef extends FileDigest {
  path: string;
}

export function digestBytes(data: Uint8Array): FileDigest {
  return { sha256: createHash("sha256").update(data).digest("hex"), bytes: data.byteLength };
}

export function digestFile(absolutePath: string): FileDigest {
  return digestBytes(readFileSync(absolutePath));
}

/** Digest of a file under the repository root. The returned path stays repository-relative. */
export function fileRef(repoRelativePath: string): FileRef {
  return { path: repoRelativePath, ...digestFile(repoPath(repoRelativePath)) };
}

export function readText(absolutePath: string): string {
  return readFileSync(absolutePath, "utf8");
}

export function readJson<T = unknown>(absolutePath: string): T {
  return JSON.parse(readFileSync(absolutePath, "utf8")) as T;
}

/** Writes JSON with two-space indentation and a final newline. Key order is the insertion order. */
export function writeJson(absolutePath: string, value: unknown): void {
  mkdirSync(dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, `${JSON.stringify(value, null, 2)}\n`);
}
