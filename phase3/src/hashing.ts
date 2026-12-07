// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { computeRoots, HASHING_VERSION, hashCanonical } from "@noema/canonicalization";
import type { EconomicObject, Hex } from "@noema/economic-kernel";
import { CAPSULE_DOMAIN } from "./constants";

export interface ObjectRoots {
  objectRoot: Hex;
  evidenceRoot: Hex;
}

/** Object and evidence roots, from the vendored Noema canonicalization (RFC 8785 JCS + Keccak-256). */
export function deriveObjectRoots(object: EconomicObject): ObjectRoots {
  const bundle = computeRoots(object);
  return { objectRoot: bundle.objectRoot, evidenceRoot: bundle.evidenceRoot };
}

/** Hash of any JSON-shaped record (RFC 8785 JCS + Keccak-256). */
export function hashRecord(value: object): Hex {
  return hashCanonical(value as Record<string, unknown>);
}

/** Capsule root: hash of the capsule body (every field except `integrity`) under the capsule domain. */
export function sealCapsuleBody(body: object): Hex {
  return hashCanonical({ domain: CAPSULE_DOMAIN, hashingVersion: HASHING_VERSION, body } as Record<string, unknown>);
}

export { HASHING_VERSION };
