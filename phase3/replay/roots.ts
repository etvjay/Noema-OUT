// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { EconomicObject, Evidence } from "@noema/economic-kernel";
import { keccakOfJcs } from "./canonical";

/*
 * Independent re-implementation of the object and evidence roots (Noema HASHING_SPEC, implementation
 * noema-hashing-v1). It does not import @noema/canonicalization. Constants are copied as literals.
 */
const HASHING_VERSION = "noema-hashing-v1";
const OBJECT_DOMAIN = "noema:economic-object:v1";
const LEAF_DOMAIN = "noema:evidence-leaf:v1";
const MERKLE_DOMAIN = "noema:evidence-merkle:v1";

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

/** Sorted-pair Merkle root over sorted leaf hashes. An odd node is paired with itself. */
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
      if (left === undefined || right === undefined) {
        throw new Error("empty Merkle node");
      }
      const pair: [string, string] = left <= right ? [left, right] : [right, left];
      next.push(keccakOfJcs({ domain: MERKLE_DOMAIN, hashingVersion: HASHING_VERSION, left: pair[0], right: pair[1] }));
    }
    layer = next.sort();
  }
  const root = layer[0];
  if (root === undefined) {
    throw new Error("Merkle root missing");
  }
  return root;
}

const DISPLAY_RULE =
  "VERIFIED only when the claim state is VERIFIED and no referenced evidence is declared STALE. " +
  "INFERRED claims are never VERIFIED. Other claims show their state with the suffix _NOT_VERIFIED.";

/** Re-derives the capsule's evidence section from the subject object. Same fields as src/evidence.ts. */
export function evidenceViewOf(object: EconomicObject, asOfMs: number): Record<string, unknown> {
  const byId = new Map(object.evidence.map((e) => [e.id, e] as const));
  const displayStatus = (state: string, refs: readonly string[]): string => {
    if (state === "INFERRED") return "INFERRED_NOT_VERIFIED";
    if (refs.some((id) => byId.get(id)?.freshness === "STALE")) return "STALE_NOT_VERIFIED";
    if (state === "VERIFIED") return "VERIFIED";
    return `${state}_NOT_VERIFIED`;
  };
  const claims = object.claims.map((c) => ({
    id: c.id,
    property: c.property,
    value: c.value,
    state: c.state,
    evidenceRefs: [...c.evidenceRefs],
    displayStatus: displayStatus(c.state, c.evidenceRefs)
  }));
  return {
    effectiveTimeBasis: "evidence.observedAt",
    observationTimeBasis: "evidence.fetchedAt",
    asOfMs,
    items: object.evidence.map((e) => ({
      id: e.id,
      type: e.type,
      source: e.source,
      contentHash: e.contentHash,
      observedAt: e.observedAt,
      fetchedAt: e.fetchedAt,
      authority: e.authority,
      declaredFreshness: e.freshness ?? "UNKNOWN",
      ageAtAsOfMs: asOfMs - e.observedAt,
      referencedBy: object.claims.filter((c) => c.evidenceRefs.includes(e.id)).map((c) => c.id)
    })),
    claims,
    verifiedClaimIds: claims.filter((c) => c.displayStatus === "VERIFIED").map((c) => c.id),
    notVerifiedClaimIds: claims.filter((c) => c.displayStatus !== "VERIFIED").map((c) => c.id),
    inferredClaimIds: claims.filter((c) => c.state === "INFERRED").map((c) => c.id),
    exceptions: object.exceptions.map((x) => ({ id: x.id, type: x.type, severity: x.severity, status: x.status })),
    openExceptionIds: object.exceptions.filter((x) => x.status === "OPEN").map((x) => x.id),
    displayRule: DISPLAY_RULE
  };
}
