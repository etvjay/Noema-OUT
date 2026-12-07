import type { EconomicObject } from "@noema/economic-kernel";
import { verifyEvidenceCapsule, type EvidenceCapsule } from "@tapeout/evidence-capsules";
import { bytesToHex, hexToBytes, type Address } from "viem";
import { capsuleFile, chunkPrefix, fitsSiteFile, splitIntoChunks, type CapsuleFile } from "./capsule-file.js";
import { Refusal, type TapeOutReadClient } from "./client.js";
import { readCapsuleIdentity } from "./identity.js";
import { asAddress, readSiteFileBytes, readSiteFileInfo, readSiteRegistry } from "./site-registry.js";

// PASS: the chain holds what the capsule says. BLOCKED: the answer is not known yet. FAIL: the chain contradicts it.
export interface PublicationCheck {
  readonly state: "PASS" | "FAIL" | "BLOCKED";
  readonly reason: string;
  readonly issues: string[];
}

export interface CapsuleCheckRequest {
  client: TapeOutReadClient;
  capsule: EvidenceCapsule;
  object: EconomicObject;
  predecessor?: EvidenceCapsule;
}

// A capsule must verify on its own before any read. An unresolved link is BLOCKED, never a pass.
export function checkCapsule(
  capsule: EvidenceCapsule,
  object: EconomicObject,
  predecessor?: EvidenceCapsule
): PublicationCheck | undefined {
  const verification = verifyEvidenceCapsule(capsule, predecessor === undefined ? { object } : { object, predecessor });
  if (verification.state === "FAIL") {
    return check("FAIL", "CAPSULE_INVALID", verification.issues);
  }
  if (verification.state === "INDETERMINATE") {
    return check("BLOCKED", "LINKS_UNRESOLVED", verification.issues);
  }
  return undefined;
}

// Compares the registry's file at the capsule's path with the capsule file. The declared fields come first, then the
// bytes are read back and compared, because SPEC §5 requires both. A file with fewer chunks than the capsule needs is
// still uploading, so it is BLOCKED rather than FAIL.
export async function compareStoredFile(
  client: TapeOutReadClient,
  container: Address,
  expected: CapsuleFile
): Promise<PublicationCheck> {
  const info = await readSiteFileInfo(client, container, expected.path);
  if (info.chunkCount === 0n) {
    return check("BLOCKED", "FILE_NOT_FOUND", []);
  }
  const expectedChunks = splitIntoChunks(expected.bytes).length;
  if (info.chunkCount < BigInt(expectedChunks)) {
    return check("BLOCKED", "FILE_INCOMPLETE", [`${info.chunkCount} of ${expectedChunks} chunks are stored`]);
  }
  if (info.size !== expected.bytes.length) {
    return check("FAIL", "FILE_SIZE_MISMATCH", [
      `size: declared ${info.size} bytes, the capsule file is ${expected.bytes.length} bytes`
    ]);
  }
  if (info.contentType !== expected.contentType) {
    return check("FAIL", "FILE_CONTENT_TYPE_MISMATCH", [
      `contentType: declared ${info.contentType}, the capsule file is ${expected.contentType}`
    ]);
  }
  if (info.sha256 !== expected.sha256) {
    return check("FAIL", "FILE_HASH_MISMATCH", [
      `sha256Hash: declared ${info.sha256}, the capsule file hashes to ${expected.sha256}`
    ]);
  }
  const stored = await readSiteFileBytes(client, container, expected.path, info.size);
  if (stored !== bytesToHex(expected.bytes)) {
    return check("FAIL", "FILE_BYTES_MISMATCH", ["the stored bytes differ from the capsule file"]);
  }
  return check("PASS", "PUBLISHED", []);
}

// Whether a partly stored file may continue, and from which chunk. Only the capsule's own file so far qualifies: its
// declared content type and hash are the capsule's, and its stored bytes equal the first chunks of the capsule file.
// The declared size is not compared, because a partly stored file holds fewer bytes than the whole file. Called only
// for a file that compareStoredFile reports as incomplete.
export type ResumeCheck =
  { readonly resumes: true; readonly fromChunk: number } | { readonly resumes: false; readonly issues: string[] };

export async function checkResume(
  client: TapeOutReadClient,
  container: Address,
  expected: CapsuleFile
): Promise<ResumeCheck> {
  const info = await readSiteFileInfo(client, container, expected.path);
  const fromChunk = Number(info.chunkCount);
  if (info.contentType !== expected.contentType) {
    return notResumable([`contentType: declared ${info.contentType}, the capsule file is ${expected.contentType}`]);
  }
  if (info.sha256 !== expected.sha256) {
    return notResumable([`sha256Hash: declared ${info.sha256}, the capsule file hashes to ${expected.sha256}`]);
  }
  const prefix = chunkPrefix(expected.bytes, fromChunk);
  const stored = hexToBytes(await readSiteFileBytes(client, container, expected.path, prefix.length));
  if (stored.length !== prefix.length) {
    return notResumable([
      `the registry reports ${fromChunk} chunks, which need ${prefix.length} bytes, but returns ${stored.length} bytes`
    ]);
  }
  const differs = firstDifference(stored, prefix);
  if (differs !== undefined) {
    return notResumable([`the stored bytes first differ from the capsule file at byte ${differs} (counting from 0)`]);
  }
  return { resumes: true, fromChunk };
}

// Read-only check that the chain holds this capsule's file. Each step must pass before the next read starts.
export async function verifyCapsulePublication(request: CapsuleCheckRequest): Promise<PublicationCheck> {
  const { client, capsule, object, predecessor } = request;
  const capsuleCheck = checkCapsule(capsule, object, predecessor);
  if (capsuleCheck !== undefined) {
    return capsuleCheck;
  }
  try {
    const identity = await readCapsuleIdentity(client, capsule.tapeout);
    if (identity.state !== "PASS") {
      return check(identity.state, identity.reason, []);
    }
    const file = capsuleFile(capsule);
    if (!fitsSiteFile(file.bytes.length)) {
      return check("FAIL", "CAPSULE_TOO_LARGE", []);
    }
    await readSiteRegistry(client);
    return await compareStoredFile(client, asAddress(identity.identity.containerAddress), file);
  } catch (error) {
    if (error instanceof Refusal) {
      return check(error.state, error.reason, []);
    }
    throw error;
  }
}

function check(state: PublicationCheck["state"], reason: string, issues: string[]): PublicationCheck {
  return { state, reason, issues };
}

function notResumable(issues: string[]): ResumeCheck {
  return { resumes: false, issues };
}

// The first byte where two equal-length byte arrays differ, counting from 0, or undefined when they are equal.
function firstDifference(stored: Uint8Array, expected: Uint8Array): number | undefined {
  const index = expected.findIndex((byte, position) => stored[position] !== byte);
  return index === -1 ? undefined : index;
}
