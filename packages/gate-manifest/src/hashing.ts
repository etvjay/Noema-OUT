// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Hashing rules for the Phase 3 PARTIAL (criterion 16). One parameterized implementation covers the rule the vendored code
// runs (VENDORED_RULE) and the rule HASHING_SPEC.md lists (SPEC_LISTED_RULE). The options differ only where the code and the
// spec differ, so each difference can be tested on its own. Phase 4 never writes these roots back anywhere.
import canonicalize from "canonicalize";
import { keccak256, stringToHex, type Hex } from "viem";

export const HASHING_VERSION = "noema-hashing-v1";
export const OBJECT_DOMAIN = "noema:economic-object:v1";
export const LEAF_DOMAIN = "noema:evidence-leaf:v1";
export const MERKLE_DOMAIN = "noema:evidence-merkle:v1";
export const CAPSULE_DOMAIN = "phase3:evidence-capsule-v3:v1";

/** Top-level object fields that HASHING_SPEC.md lists in its object projection (the verification fields are handled apart). */
export const SPEC_OBJECT_FIELDS = [
  "id",
  "version",
  "classification",
  "identifiers",
  "representations",
  "relationships",
  "parties",
  "rights",
  "obligations",
  "restrictions",
  "economics",
  "claims",
  "evidence",
  "attestations",
  "exceptions",
  "provenance",
  "status"
] as const;

export type Json = Record<string, unknown>;

export interface HashRule {
  name: string;
  /** The object payload carries a "domain" key. */
  objectDomain: boolean;
  objectHashingVersion: boolean;
  leafHashingVersion: boolean;
  pairHashingVersion: boolean;
  emptySetHashingVersion: boolean;
  /** An absent evidence locator is hashed as null (vendored) or left out. */
  absentLocator: "null" | "omit";
  /** An absent freshness is hashed as "UNKNOWN" (vendored) or left out. */
  absentFreshness: "UNKNOWN" | "omit";
  /** Each Merkle layer is sorted before pairing (vendored) or kept in construction order. */
  sortLayers: boolean;
}

/** The rule the vendored @noema/canonicalization code runs, exactly as shipped. */
export const VENDORED_RULE: HashRule = {
  name: "vendored: @noema/canonicalization (noema-hashing-v1), as shipped",
  objectDomain: true,
  objectHashingVersion: true,
  leafHashingVersion: true,
  pairHashingVersion: true,
  emptySetHashingVersion: true,
  absentLocator: "null",
  absentFreshness: "UNKNOWN",
  sortLayers: true
};

/** The rule HASHING_SPEC.md lists: its field lists, with no hashingVersion and no object domain key. Spec-silent details match the vendored code. */
export const SPEC_LISTED_RULE: HashRule = {
  name: "spec-listed: HASHING_SPEC.md field lists, without hashingVersion and without an object domain key",
  objectDomain: false,
  objectHashingVersion: false,
  leafHashingVersion: false,
  pairHashingVersion: false,
  emptySetHashingVersion: false,
  absentLocator: "null",
  absentFreshness: "UNKNOWN",
  sortLayers: true
};

/** Keccak-256 of the RFC 8785 canonical JSON text, as lowercase 0x hex. Throws on values JSON cannot represent. */
export function canonicalHash(value: unknown): Hex {
  const text = canonicalize(value);
  if (text === undefined) {
    throw new Error("value cannot be represented as canonical JSON");
  }
  return keccak256(stringToHex(text));
}

/** Check fields that the vendored code hashes. Any other field of a check, such as timestamp, is dropped. */
function checkPayload(check: Json): Json {
  return {
    id: check.id,
    type: check.type,
    subject: check.subject,
    result: check.result,
    evidence: check.evidence,
    ruleVersion: check.ruleVersion,
    ...(check.reason === undefined ? {} : { reason: check.reason })
  };
}

export function objectPayload(object: Json, rule: HashRule): Json {
  const verification = object.verification as Json;
  const payload: Json = {};
  if (rule.objectDomain) {
    payload.domain = OBJECT_DOMAIN;
  }
  if (rule.objectHashingVersion) {
    payload.hashingVersion = HASHING_VERSION;
  }
  for (const field of SPEC_OBJECT_FIELDS) {
    payload[field] = object[field];
  }
  payload.verification = {
    status: verification.status,
    verifierVersion: verification.verifierVersion,
    checks: (verification.checks as Json[]).map(checkPayload)
  };
  return payload;
}

export function leafPayload(evidence: Json, rule: HashRule): Json {
  const payload: Json = { domain: LEAF_DOMAIN };
  if (rule.leafHashingVersion) {
    payload.hashingVersion = HASHING_VERSION;
  }
  payload.id = evidence.id;
  payload.type = evidence.type;
  payload.source = evidence.source;
  payload.contentHash = evidence.contentHash;
  if (evidence.locator !== undefined && evidence.locator !== null) {
    payload.locator = evidence.locator;
  } else if (rule.absentLocator === "null") {
    payload.locator = null;
  }
  payload.observedAt = evidence.observedAt;
  payload.fetchedAt = evidence.fetchedAt;
  payload.authority = evidence.authority;
  if (evidence.freshness !== undefined && evidence.freshness !== null) {
    payload.freshness = evidence.freshness;
  } else if (rule.absentFreshness === "UNKNOWN") {
    payload.freshness = "UNKNOWN";
  }
  payload.metadata = evidence.metadata;
  return payload;
}

/** Payload of a Merkle node: a pair of child digests, or the empty evidence set. */
export function merkleNodePayload(body: Json, withHashingVersion: boolean): Json {
  return {
    domain: MERKLE_DOMAIN,
    ...(withHashingVersion ? { hashingVersion: HASHING_VERSION } : {}),
    ...body
  };
}

export interface EvidenceTree {
  root: Hex;
  leaves: Hex[];
}

export function evidenceTree(evidence: readonly Json[], rule: HashRule): EvidenceTree {
  const leaves = evidence.map((item) => canonicalHash(leafPayload(item, rule))).sort();
  if (leaves.length === 0) {
    return { root: canonicalHash(merkleNodePayload({ leaves: [] }, rule.emptySetHashingVersion)), leaves };
  }
  let layer: Hex[] = leaves;
  while (layer.length > 1) {
    const next: Hex[] = [];
    for (let index = 0; index < layer.length; index += 2) {
      const left = layer[index];
      const right = layer[index + 1] ?? left;
      if (left === undefined || right === undefined) {
        throw new Error("Merkle layer contained an empty node");
      }
      const ordered = [left, right].sort();
      next.push(canonicalHash(merkleNodePayload({ left: ordered[0], right: ordered[1] }, rule.pairHashingVersion)));
    }
    layer = rule.sortLayers ? next.sort() : next;
  }
  const root = layer[0];
  if (root === undefined) {
    throw new Error("Merkle root missing");
  }
  return { root, leaves };
}

export interface RootSet {
  objectRoot: Hex;
  evidenceRoot: Hex;
  evidenceLeaves: Hex[];
}

export function rootsWith(object: Json, evidence: readonly Json[], rule: HashRule): RootSet {
  const tree = evidenceTree(evidence, rule);
  return { objectRoot: canonicalHash(objectPayload(object, rule)), evidenceRoot: tree.root, evidenceLeaves: tree.leaves };
}

/** Capsule root: keccak256 of JCS({ domain, hashingVersion, body }), where body is every top-level field except integrity. */
export function capsuleRootOf(capsule: Json): Hex {
  const body: Json = { ...capsule };
  delete body.integrity;
  return canonicalHash({ domain: CAPSULE_DOMAIN, hashingVersion: HASHING_VERSION, body });
}
