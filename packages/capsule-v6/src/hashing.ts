// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import canonicalize from "canonicalize";
import { keccak256, stringToHex } from "viem";
import type { EconomicObject, Evidence } from "@noema/economic-kernel";

export const HASHING_VERSION = "noema-hashing-v1";
const OBJECT_DOMAIN = "noema:economic-object:v1";
const LEAF_DOMAIN = "noema:evidence-leaf:v1";
const MERKLE_DOMAIN = "noema:evidence-merkle:v1";
export const CAPSULE_DOMAIN = "phase9:evidence-capsule-v3:v1";

export function jcs(value: unknown): string {
  const text = canonicalize(value);
  if (text === undefined) throw new Error("value is not representable as canonical JSON");
  return text;
}

export function keccakOfJcs(value: unknown): string {
  return keccak256(stringToHex(jcs(value)));
}

function objectProjection(object: EconomicObject): Record<string, unknown> {
  const verification = object.verification;
  return {
    domain: OBJECT_DOMAIN,
    hashingVersion: HASHING_VERSION,
    id: object.id,
    version: object.version,
    classification: object.classification,
    identifiers: object.identifiers,
    representations: object.representations,
    relationships: object.relationships,
    parties: object.parties,
    rights: object.rights,
    obligations: object.obligations,
    restrictions: object.restrictions,
    economics: object.economics,
    claims: object.claims,
    evidence: object.evidence,
    attestations: object.attestations,
    exceptions: object.exceptions,
    provenance: object.provenance,
    status: object.status,
    verification: {
      status: verification.status,
      verifierVersion: verification.verifierVersion,
      checks: verification.checks.map((check) => ({
        id: check.id,
        type: check.type,
        subject: check.subject,
        result: check.result,
        evidence: check.evidence,
        ruleVersion: check.ruleVersion,
        ...(check.reason === undefined ? {} : { reason: check.reason })
      }))
    }
  };
}

export function objectRootOf(object: EconomicObject): string {
  return keccakOfJcs(objectProjection(object));
}

function leafPayload(e: Evidence): Record<string, unknown> {
  return {
    domain: LEAF_DOMAIN,
    hashingVersion: HASHING_VERSION,
    id: e.id,
    type: e.type,
    source: e.source,
    contentHash: e.contentHash,
    locator: e.locator ?? null,
    observedAt: e.observedAt,
    fetchedAt: e.fetchedAt,
    authority: e.authority,
    freshness: e.freshness ?? "UNKNOWN",
    metadata: e.metadata
  };
}

export function evidenceRootOf(evidence: readonly Evidence[]): string {
  let layer = evidence.map((e) => keccakOfJcs(leafPayload(e))).sort();
  if (layer.length === 0) {
    return keccakOfJcs({ domain: MERKLE_DOMAIN, hashingVersion: HASHING_VERSION, leaves: [] });
  }
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const left = layer[i];
      const right = layer[i + 1] ?? left;
      if (left === undefined || right === undefined) throw new Error("empty Merkle node");
      const pair: [string, string] = left <= right ? [left, right] : [right, left];
      next.push(keccakOfJcs({ domain: MERKLE_DOMAIN, hashingVersion: HASHING_VERSION, left: pair[0], right: pair[1] }));
    }
    layer = next.sort();
  }
  const root = layer[0];
  if (root === undefined) throw new Error("Merkle root missing");
  return root;
}

export function sealCapsuleBody(body: object): string {
  return keccakOfJcs({ domain: CAPSULE_DOMAIN, hashingVersion: HASHING_VERSION, body });
}
