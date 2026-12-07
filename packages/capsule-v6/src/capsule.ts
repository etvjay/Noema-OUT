// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { EconomicObject } from "@noema/economic-kernel";
import { REAL_OBJECT, SUPERSEDED_FIXTURE_CAPSULE_ROOT, SUPERSEDED_V5_CAPSULE_ROOT } from "./real-object";
import { CAPSULE_DOMAIN, HASHING_VERSION, evidenceRootOf, objectRootOf, sealCapsuleBody } from "./hashing";

export const CAPSULE_SCHEMA_VERSION = "evidence-capsule/v3-noema-proposed" as const;
export const CAPSULE_STATUS = "PROPOSED_NOEMA_ARTIFACT_NOT_TAPEOUT_STANDARD" as const;

/**
 * Staleness is computed at view time, never stored. No threshold exists in
 * PRODUCT_TRUTH, so this is the Phase 9 definition, recorded in PHASE9.md §6:
 * FRESH while age <= 24h, STALE while age <= 7 days, EXPIRED after that.
 * One threshold for every evidence type is a first approximation — a document
 * (Base Prospectus, Final Terms) does not age like an onchain supply read.
 * Per-type thresholds are an open refinement, not silently assumed here.
 * The stored freshness label on an evidence item is never rewritten; the
 * computed status is shown alongside it.
 */
export const STALENESS_FRESH_MS = 24 * 60 * 60 * 1000;
export const STALENESS_EXPIRED_MS = 7 * 24 * 60 * 60 * 1000;
export type ComputedStaleness = "FRESH" | "STALE" | "EXPIRED";

/** Pure view-time staleness for one observed time. A future observedAt reads as age 0, FRESH. */
export function computeStaleness(observedAtMs: number, nowMs: number): { status: ComputedStaleness; ageMs: number } {
  const ageMs = Math.max(0, nowMs - observedAtMs);
  if (ageMs > STALENESS_EXPIRED_MS) return { status: "EXPIRED", ageMs };
  if (ageMs > STALENESS_FRESH_MS) return { status: "STALE", ageMs };
  return { status: "FRESH", ageMs };
}
export const CAPSULE_LABEL =
  "Proposed Noema artifact. NOT an official TapeOut standard. The subject is the REAL Phase 8 v6 object obj:nvdax-2026 (38 claims, 27 evidence items, 13 exceptions, 7 open). Conflicts are sealed in, not hidden.";

export interface CapsuleBody {
  schemaVersion: typeof CAPSULE_SCHEMA_VERSION;
  status: typeof CAPSULE_STATUS;
  label: string;
  provenance: { subject: string; implementation: string; state: string; verified: boolean; scope: string; note: string };
  fixture: { fixture: boolean; text: string; supersedes: string | null; replacesWhen: string | null };
  subject: {
    objectId: string;
    objectVersion: number;
    classificationPrimary: string;
    objectStatus: string;
    objectRoot: string;
    evidenceRoot: string;
    rootMethod: string;
    object: EconomicObject;
  };
  snapshot: { snapshotId: string; version: number; immutable: boolean; asOfMs: number; asOfIso: string };
  predecessor: { capsuleRoot: string | null; objectId: string | null; note: string };
  evidence: {
    asOfMs: number;
    items: Array<{ id: string; type: string; source: string; contentHash: string; locator: string | undefined; observedAt: number; fetchedAt: number; authority: string; freshness: string }>;
    claims: Array<{ id: string; property: string; value: unknown; state: string; evidenceRefs: string[]; displayStatus: string; observedAt: number }>;
    representations: Array<{
      id: string;
      network: string;
      status: string;
      evidence: string[];
      read: string;
      // G6: the representation itself carries its supply + as-of block, not only
      // the claims/receipts. The kernel Representation type has no such fields
      // (vendored upstream type, not forked), so they live here, in the sealed
      // capsule view, derived from the supply claim + onchain evidence row.
      // block is the chain-native block/slot/seqno; null where the receipt has none.
      supply: number | null;
      supplyRaw: string | null;
      block: number | null;
      decimals: number | null;
      codeBytes: number | null;
      observedAt: number | null;
    }>;
  };
  fourDimensionalView: {
    identity: { identifiers: number; classification: string; issuer: string };
    representation: { total: number; verifiedReads: number; notRead: number };
    rightsObligations: { rights: number; obligations: number; restrictions: number };
    evidenceTime: { evidenceItems: number; claims: number; openExceptions: number; asOfIso: string };
  };
}

export interface Capsule extends CapsuleBody {
  integrity: { hashingVersion: string; capsuleDomain: string; sealedScope: string; capsuleRoot: string };
}

function displayStatus(state: string, refs: readonly string[], byId: Map<string, EconomicObject["evidence"][number]>): string {
  if (state === "INFERRED") return "INFERRED_NOT_VERIFIED";
  if (refs.some((id) => byId.get(id)?.freshness === "STALE")) return "STALE_NOT_VERIFIED";
  if (state === "VERIFIED") return "VERIFIED";
  return `${state}_NOT_VERIFIED`;
}

/** G6: per-representation supply + block for the sealed capsule view. */
function representationRead(
  object: EconomicObject,
  rep: EconomicObject["representations"][number]
): { supply: number | null; supplyRaw: string | null; block: number | null; decimals: number | null; codeBytes: number | null; observedAt: number | null } {
  const supplyClaim = object.claims.find((c) => c.subject === rep.id && c.property === "representation.totalSupply");
  const row = rep.evidence
    .map((id) => object.evidence.find((e) => e.id === id))
    .find((e) => e?.type === "ONCHAIN_STATE");
  const meta = (row?.metadata ?? {}) as Record<string, unknown>;
  const num = (v: unknown): number | null => (typeof v === "number" ? v : null);
  const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
  return {
    supply: typeof supplyClaim?.value === "number" ? supplyClaim.value : null,
    supplyRaw: str(meta["totalSupplyRaw"]),
    block: num(meta["block"]) ?? num(meta["slot"]) ?? num(meta["seqno"]),
    decimals: num(meta["decimals"]),
    codeBytes: num(meta["codeBytes"]),
    observedAt: row?.observedAt ?? null
  };
}

/**
 * The sealed evidence view, shared by the builder and the replay verifier.
 * Both must derive it identically — replay re-derives it from the subject
 * object and compares field for field, so this is the single definition.
 */
export function evidenceViewOf(object: EconomicObject, asOfMs: number): CapsuleBody["evidence"] {
  const byId = new Map(object.evidence.map((e) => [e.id, e] as const));
  return {
    asOfMs,
    items: object.evidence.map((e) => ({
      id: e.id,
      type: e.type,
      source: e.source,
      contentHash: e.contentHash,
      locator: e.locator,
      observedAt: e.observedAt,
      fetchedAt: e.fetchedAt,
      authority: e.authority,
      freshness: e.freshness ?? "UNKNOWN"
    })),
    // G9 data half: every sealed claim carries its observedAt. Claims that
    // have no own observedAt fall back to createdAt (the issuer-API fetch
    // time they were created from) — the fallback is explicit, not silent.
    claims: object.claims.map((c) => ({
      id: c.id,
      property: c.property,
      value: c.value,
      state: c.state,
      evidenceRefs: [...c.evidenceRefs],
      displayStatus: displayStatus(c.state, c.evidenceRefs, byId),
      observedAt: c.observedAt ?? c.createdAt
    })),
    representations: object.representations.map((r) => ({
      id: r.id,
      network: r.network ?? "unknown",
      status: r.status,
      evidence: [...r.evidence],
      read: r.status === "ACTIVE" ? "VERIFIED_READ" : "UNVERIFIED_READ",
      ...representationRead(object, r)
    }))
  };
}

export function buildCapsuleBody(object: EconomicObject = REAL_OBJECT): CapsuleBody {
  const objectRoot = objectRootOf(object);
  const evidenceRoot = evidenceRootOf(object.evidence);
  const verifiedReads = object.representations.filter((r) => r.status === "ACTIVE").length;
  const notRead = object.representations.filter((r) => r.status === "UNKNOWN").length;
  const asOfMs = object.updatedAt;
  return {
    schemaVersion: CAPSULE_SCHEMA_VERSION,
    status: CAPSULE_STATUS,
    label: CAPSULE_LABEL,
    provenance: {
      subject: "X Layer TapeOut factory implementation",
      implementation: "0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a",
      state: "WAIVED",
      verified: false,
      scope: "factory provenance only",
      note: "WAIVED is not PASS. This capsule does not verify the factory."
    },
    fixture: {
      fixture: false,
      text: "REAL. Sealed from the Phase 8 v6 object (objects/obj-nvdax-2026.json). Supersedes the v5 capsule (see predecessor); the fixture roots are recorded in PHASE9.md §2 and are not edited.",
      supersedes: SUPERSEDED_FIXTURE_CAPSULE_ROOT,
      replacesWhen: null
    },
    subject: {
      objectId: object.id,
      objectVersion: object.version,
      classificationPrimary: object.classification.primary,
      objectStatus: object.status,
      objectRoot,
      evidenceRoot,
      rootMethod:
        "RFC 8785 JCS + Keccak-256 (noema-hashing-v1). objectRoot domain noema:economic-object:v1. evidenceRoot is a sorted Merkle root, domain noema:evidence-merkle:v1.",
      object
    },
    snapshot: {
      snapshotId: `snap:${object.id}@v${object.version}`,
      version: object.version,
      immutable: true,
      asOfMs,
      asOfIso: new Date(asOfMs).toISOString()
    },
    predecessor: {
      capsuleRoot: SUPERSEDED_V5_CAPSULE_ROOT,
      objectId: object.id,
      note: "Supersedes the v5 capsule (first capsule for this object was v2; v5 superseded v4). The v5 capsule root is the predecessor; the v4, v3, v2 and fixture capsules it superseded are recorded in PHASE9.md §2."
    },
    evidence: evidenceViewOf(object, asOfMs),
    fourDimensionalView: {
      identity: {
        identifiers: object.identifiers.length,
        classification: object.classification.primary,
        issuer: object.parties.find((p) => p.role === "issuer")?.name ?? "unknown"
      },
      representation: { total: object.representations.length, verifiedReads, notRead },
      rightsObligations: { rights: object.rights.length, obligations: object.obligations.length, restrictions: object.restrictions.length },
      evidenceTime: {
        evidenceItems: object.evidence.length,
        claims: object.claims.length,
        openExceptions: object.exceptions.filter((e) => e.status === "OPEN").length,
        asOfIso: new Date(asOfMs).toISOString()
      }
    }
  };
}

export function sealCapsule(body: CapsuleBody): Capsule {
  return {
    ...body,
    integrity: {
      hashingVersion: HASHING_VERSION,
      capsuleDomain: CAPSULE_DOMAIN,
      sealedScope: "every top-level field except integrity",
      capsuleRoot: sealCapsuleBody(body)
    }
  };
}

/** Deterministic build of the Phase 9 fixture capsule. No clock, no network. */
export function buildCapsule(object: EconomicObject = REAL_OBJECT): Capsule {
  return sealCapsule(buildCapsuleBody(object));
}
