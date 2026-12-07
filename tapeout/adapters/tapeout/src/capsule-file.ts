import { canonicalJson } from "@noema/canonicalization";
import type { EvidenceCapsule } from "@tapeout/evidence-capsules";
import { bytesToHex, encodeFunctionData, sha256, type Address, type Hex } from "viem";
import { SITE_REGISTRY_ABI } from "./abi.js";

// The site store takes at most 24,000 bytes per chunk and 350 chunks per file (TapeKit SPEC §B.5 and kernel config).
const CAPSULE_CONTENT_TYPE = "application/json; charset=utf-8";
const CHUNK_MAX_BYTES = 24_000;
const MAX_CHUNKS = 350;
const MAX_FILE_BYTES = CHUNK_MAX_BYTES * MAX_CHUNKS;

// The file a capsule publishes: its canonical JSON, at a path named by its root, hashed over exactly those bytes.
export interface CapsuleFile {
  readonly path: string;
  readonly contentType: string;
  readonly bytes: Uint8Array;
  readonly sha256: Hex;
}

export function capsuleFile(capsule: EvidenceCapsule): CapsuleFile {
  const bytes = new TextEncoder().encode(canonicalJson(capsule));
  return {
    path: `capsules/${capsule.capsuleRoot}.json`,
    contentType: CAPSULE_CONTENT_TYPE,
    bytes,
    sha256: sha256(bytes)
  };
}

export function fitsSiteFile(size: number): boolean {
  return Number.isSafeInteger(size) && size > 0 && size <= MAX_FILE_BYTES;
}

// Splits file bytes into the chunks the site store takes, in order. Every chunk but the last is full.
export function splitIntoChunks(bytes: Uint8Array): Uint8Array[] {
  const chunks: Uint8Array[] = [];
  for (let offset = 0; offset < bytes.length; offset += CHUNK_MAX_BYTES) {
    chunks.push(bytes.subarray(offset, offset + CHUNK_MAX_BYTES));
  }
  return chunks;
}

// The first `chunks` chunks of file bytes. Every chunk but the last is full, so this is exactly what the site store
// holds once that many chunks are stored.
export function chunkPrefix(bytes: Uint8Array, chunks: number): Uint8Array {
  return bytes.subarray(0, chunks * CHUNK_MAX_BYTES);
}

// The first chunk of a file. putFile replaces the whole file at the path when one exists.
export function encodePutFile(args: {
  container: Address;
  path: string;
  contentType: string;
  sha256: Hex;
  chunk: Uint8Array;
}): Hex {
  return encodeFunctionData({
    abi: SITE_REGISTRY_ABI,
    functionName: "putFile",
    args: [args.container, args.path, args.contentType, args.sha256, bytesToHex(args.chunk)]
  });
}

// A later chunk. The registry takes it only when expectIndex equals the chunks already stored, so a repeated call
// cannot append the same chunk twice.
export function encodeAppendChunk(args: {
  container: Address;
  path: string;
  expectIndex: number;
  chunk: Uint8Array;
}): Hex {
  return encodeFunctionData({
    abi: SITE_REGISTRY_ABI,
    functionName: "appendChunk",
    args: [args.container, args.path, BigInt(args.expectIndex), bytesToHex(args.chunk)]
  });
}
