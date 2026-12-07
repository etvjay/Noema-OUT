// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import canonicalize from "canonicalize";
import { keccak256, stringToHex } from "viem";

/** RFC 8785 canonical JSON, via the canonicalize package. Throws if the value cannot be represented. */
export function jcs(value: unknown): string {
  const text = canonicalize(value);
  if (text === undefined) {
    throw new Error("value is not representable as canonical JSON");
  }
  return text;
}

/** Keccak-256 of the canonical JSON text, as 0x-prefixed hex. */
export function keccakOfJcs(value: unknown): string {
  return keccak256(stringToHex(jcs(value)));
}
