// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Reader and verifier for evidence-capsule/v3-noema-proposed, the shape Phase 9 seals for obj:nvdax-2026.
// This is a separate reader path: v3 is not evidence-capsule/v2, so it never passes the v2 schema and the v2
// schema is never widened to accept it. Verification recomputes the roots with the vendored Noema hashing
// (RFC 8785 JCS + Keccak-256, noema-hashing-v1), the same rules the Phase 9 replay uses.
import { evidenceMerkleRoot, hashCanonical, objectRoot } from "@noema/canonicalization";
import type { EconomicObject } from "@noema/economic-kernel";
import { z } from "zod";
import { parseEconomicObjectSnapshot } from "./object-snapshot.js";
import { formatZodIssues, jsonValueSchema } from "./schema.js";

export const NOEMA_V3_SCHEMA_VERSION = "evidence-capsule/v3-noema-proposed";
export const NOEMA_V3_CAPSULE_DOMAIN = "phase9:evidence-capsule-v3:v1";
export const NOEMA_V3_HASHING_VERSION = "noema-hashing-v1";
export const NOEMA_V3_STATUS = "PROPOSED_NOEMA_ARTIFACT_NOT_TAPEOUT_STANDARD";

// The v2 capsule this chain supersedes. A predecessor is accepted only when it is honestly null
// (first capsule) or exactly one of the superseded capsule roots in this chain — the same rule
// the Phase 9 replay enforces. The USDY v1 root is the same rule on the USDY chain: the v2
// schema re-seal (phase8d/PHASE8D.md §v2) supersedes it, nothing else.
export const SUPERSEDED_V2_CAPSULE_ROOT = "0x8bd61a4db9634c6a2a9ed35cd7733b5eab0be198f26233538b3bcfe788a73e95";
export const SUPERSEDED_V3_CAPSULE_ROOT = "0x9dea74a2d220e99b5a14315880ff894dbdc66e7b9d75bf987721b58453d11d7f";
export const SUPERSEDED_V4_CAPSULE_ROOT = "0x7ad5870a0b3dfd164b75c8aa955e48682c3e36831c04f75a6ccd67aaa988b49f";
export const SUPERSEDED_V5_CAPSULE_ROOT = "0x4898ebca4289462f915af4ccfbf6e369dbfd08eb7ac9a7f9a5d295f45724dabc";
export const SUPERSEDED_USDY_V1_CAPSULE_ROOT = "0xd23f1f3c8656aeb5ae70db8122ce58d3c168db4559b46f388d1fb4dec4c08a81";

const hex32Schema = z.string().regex(/^0x[0-9a-f]{64}$/, "expected 32 bytes of lowercase hex");

// Shape vs semantics: the schema below checks shape only. Any value a verification check enforces
// (schemaVersion, status, fixture flag, provenance state, integrity domain) is deliberately a plain
// string/boolean in the schema, never a literal — so the check's FAIL side is reachable and tested.
// A literal here would make the corresponding check vacuous. Fields no check reads keep their literals.
const v3EvidenceItemSchema = z
  .object({
    id: z.string().min(1),
    type: z.string().min(1),
    source: z.string().min(1),
    contentHash: z.string().min(1),
    locator: z.string().min(1).optional(),
    observedAt: z.number().int().nonnegative(),
    fetchedAt: z.number().int().nonnegative(),
    authority: z.string().min(1),
    freshness: z.string().min(1).optional()
  })
  .strict();

const v3EvidenceClaimSchema = z
  .object({
    id: z.string().min(1),
    property: z.string().min(1),
    value: jsonValueSchema,
    state: z.string().min(1),
    evidenceRefs: z.array(z.string().min(1)),
    displayStatus: z.string().min(1),
    // G9 data half (v6): every sealed claim carries its observedAt.
    observedAt: z.number().int().nonnegative()
  })
  .strict();

const v3EvidenceRepresentationSchema = z
  .object({
    id: z.string().min(1),
    network: z.string().min(1).optional(),
    status: z.string().min(1),
    evidence: z.array(z.string().min(1)),
    read: z.string().min(1),
    // G6 (v6): the representation itself carries its supply + as-of block.
    // block is the chain-native block/slot/seqno; null where the receipt has none.
    supply: z.number().nullable(),
    supplyRaw: z.string().nullable(),
    block: z.number().int().nullable(),
    decimals: z.number().int().nullable(),
    codeBytes: z.number().int().nullable(),
    observedAt: z.number().int().nonnegative().nullable()
  })
  .strict();

const v3ProvenanceSchema = z
  .object({
    subject: z.literal("X Layer TapeOut factory implementation"),
    implementation: z.string().regex(/^0x[0-9a-f]{40}$/, "expected a 20-byte lowercase hex address"),
    state: z.string().min(1),
    verified: z.boolean(),
    scope: z.literal("factory provenance only"),
    note: z.string().min(1)
  })
  .strict();

const v3FixtureSchema = z
  .object({
    fixture: z.boolean(),
    text: z.string().min(1),
    // Nullable since 2026-12-07 (Phase 8b): the first capsule for an object
    // honestly records null — no fixture capsule exists to supersede.
    supersedes: z.string().min(1).nullable(),
    replacesWhen: z.null()
  })
  .strict();

const v3SubjectSchema = z
  .object({
    objectId: z.string().min(1),
    objectVersion: z.number().int().positive(),
    classificationPrimary: z.string().min(1),
    objectStatus: z.string().min(1),
    objectRoot: hex32Schema,
    evidenceRoot: hex32Schema,
    rootMethod: z.string().min(1),
    object: z.unknown()
  })
  .strict();

const v3SnapshotSchema = z
  .object({
    snapshotId: z.string().min(1),
    version: z.number().int().positive(),
    immutable: z.literal(true),
    asOfMs: z.number().int().nonnegative(),
    asOfIso: z.string().min(1)
  })
  .strict();

const v3PredecessorSchema = z
  .object({
    capsuleRoot: hex32Schema.nullable(),
    objectId: z.string().min(1).nullable(),
    note: z.string().min(1)
  })
  .strict();

const v3FourDimensionalViewSchema = z
  .object({
    identity: z
      .object({
        identifiers: z.number().int().nonnegative(),
        classification: z.string().min(1),
        issuer: z.string().min(1)
      })
      .strict(),
    representation: z
      .object({
        total: z.number().int().nonnegative(),
        verifiedReads: z.number().int().nonnegative(),
        notRead: z.number().int().nonnegative()
      })
      .strict(),
    rightsObligations: z
      .object({
        rights: z.number().int().nonnegative(),
        obligations: z.number().int().nonnegative(),
        restrictions: z.number().int().nonnegative()
      })
      .strict(),
    evidenceTime: z
      .object({
        evidenceItems: z.number().int().nonnegative(),
        claims: z.number().int().nonnegative(),
        openExceptions: z.number().int().nonnegative(),
        asOfIso: z.string().min(1)
      })
      .strict()
  })
  .strict();

const v3EvidenceSchema = z
  .object({
    asOfMs: z.number().int().nonnegative(),
    items: z.array(v3EvidenceItemSchema),
    claims: z.array(v3EvidenceClaimSchema),
    representations: z.array(v3EvidenceRepresentationSchema)
  })
  .strict();

const v3IntegritySchema = z
  .object({
    hashingVersion: z.string().min(1),
    capsuleDomain: z.string().min(1),
    sealedScope: z.string().min(1),
    capsuleRoot: hex32Schema
  })
  .strict();

export const noemaV3CapsuleSchema = z
  .object({
    schemaVersion: z.string().min(1),
    status: z.string().min(1),
    label: z.string().min(1),
    provenance: v3ProvenanceSchema,
    fixture: v3FixtureSchema,
    subject: v3SubjectSchema,
    snapshot: v3SnapshotSchema,
    predecessor: v3PredecessorSchema,
    evidence: v3EvidenceSchema,
    fourDimensionalView: v3FourDimensionalViewSchema,
    integrity: v3IntegritySchema
  })
  .strict();

export type NoemaV3Capsule = Omit<z.infer<typeof noemaV3CapsuleSchema>, "subject"> & {
  subject: Omit<z.infer<typeof v3SubjectSchema>, "object"> & { object: EconomicObject };
};

export interface NoemaV3Check {
  id: string;
  result: "PASS" | "FAIL";
  detail: string;
}

export interface NoemaV3Verification {
  overall: "PASS" | "FAIL";
  checks: NoemaV3Check[];
  recomputedObjectRoot: string;
  recomputedEvidenceRoot: string;
  recomputedCapsuleRoot: string;
  issues: string[];
  capsule: NoemaV3Capsule | null;
}

export interface NoemaV3VerifyOptions {
  expectedCapsuleRoot?: string;
  expectedObjectRoot?: string;
}

export const NOEMA_V3_NOT_RECHECKED = [
  "provenance: the WAIVED label is checked, but factory provenance itself is not verified.",
  "evidence contentHashes: replay checks they are present and well-formed, not that the bytes at the locator still hash to them (that is a live re-fetch).",
  "onchain reads: replay checks the recorded receipts, not the chain (a live re-read is a separate step)."
];

function failedVerification(issues: string[]): NoemaV3Verification {
  return {
    overall: "FAIL",
    checks: [{ id: "schema.parse", result: "FAIL", detail: issues.join("; ") }],
    recomputedObjectRoot: "",
    recomputedEvidenceRoot: "",
    recomputedCapsuleRoot: "",
    issues,
    capsule: null
  };
}

function sealCapsuleBody(body: object): string {
  return hashCanonical({ domain: NOEMA_V3_CAPSULE_DOMAIN, hashingVersion: NOEMA_V3_HASHING_VERSION, body });
}

function displayStatus(
  state: string,
  refs: readonly string[],
  byId: ReadonlyMap<string, { freshness?: string }>
): string {
  if (state === "INFERRED") return "INFERRED_NOT_VERIFIED";
  if (refs.some((id) => byId.get(id)?.freshness === "STALE")) return "STALE_NOT_VERIFIED";
  if (state === "VERIFIED") return "VERIFIED";
  return `${state}_NOT_VERIFIED`;
}

/** G6: per-representation supply + block, mirroring phase9/src/capsule.ts. */
function representationRead(
  object: EconomicObject,
  representation: EconomicObject["representations"][number]
): {
  supply: number | null;
  supplyRaw: string | null;
  block: number | null;
  decimals: number | null;
  codeBytes: number | null;
  observedAt: number | null;
} {
  const supplyClaim = object.claims.find(
    (claim) => claim.subject === representation.id && claim.property === "representation.totalSupply"
  );
  const row = representation.evidence
    .map((id) => object.evidence.find((item) => item.id === id))
    .find((item) => item?.type === "ONCHAIN_STATE");
  const meta = (row?.metadata ?? {}) as Record<string, unknown>;
  const num = (value: unknown): number | null => (typeof value === "number" ? value : null);
  const str = (value: unknown): string | null => (typeof value === "string" ? value : null);
  return {
    supply: typeof supplyClaim?.value === "number" ? supplyClaim.value : null,
    supplyRaw: str(meta["totalSupplyRaw"]),
    block: num(meta["block"]) ?? num(meta["slot"]) ?? num(meta["seqno"]),
    decimals: num(meta["decimals"]),
    codeBytes: num(meta["codeBytes"]),
    observedAt: row?.observedAt ?? null
  };
}

function evidenceView(object: EconomicObject, asOfMs: number): NoemaV3Capsule["evidence"] {
  const byId = new Map(object.evidence.map((item) => [item.id, item] as const));
  return {
    asOfMs,
    items: object.evidence.map((item) => ({
      id: item.id,
      type: item.type,
      source: item.source,
      contentHash: item.contentHash,
      locator: item.locator,
      observedAt: item.observedAt,
      fetchedAt: item.fetchedAt,
      authority: item.authority,
      freshness: item.freshness ?? "UNKNOWN"
    })),
    // G9 data half (v6): every sealed claim carries its observedAt, falling
    // back to createdAt where the claim has no own observedAt. Mirrors
    // phase9/src/capsule.ts — the two derivations must stay identical.
    claims: object.claims.map((claim) => ({
      id: claim.id,
      property: claim.property,
      value: claim.value,
      state: claim.state,
      evidenceRefs: [...claim.evidenceRefs],
      displayStatus: displayStatus(claim.state, claim.evidenceRefs, byId),
      observedAt: claim.observedAt ?? claim.createdAt
    })),
    representations: object.representations.map((representation) => ({
      id: representation.id,
      network: representation.network ?? "unknown",
      status: representation.status,
      evidence: [...representation.evidence],
      read: representation.status === "ACTIVE" ? "VERIFIED_READ" : "UNVERIFIED_READ",
      ...representationRead(object, representation)
    }))
  };
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * First capsule for its object: no predecessor capsule exists. The chain is a
 * chain of capsule roots, so what matters is that predecessor.capsuleRoot is
 * null — a null root cannot point anywhere. The predecessor may name its own
 * object (the USDY v1 capsule names obj:usdy-2026) or record null (OUSG,
 * NVDAON, XAUT). An objectId naming a different object is still not a first
 * capsule: the predecessor would be pointing at another object's chain.
 * Amended 2026-12-07 (merge lane, first USDY capsule).
 */
function isFirstCapsule(capsule: NoemaV3Capsule): boolean {
  return (
    capsule.predecessor.capsuleRoot === null &&
    (capsule.predecessor.objectId === null || capsule.predecessor.objectId === capsule.subject.objectId)
  );
}

/**
 * fixture.supersedes rule (amended 2026-12-07, Phase 8b): a real capsule names
 * the superseded fixture capsule root — or, exactly when it is the first capsule
 * for its object (predecessor honestly null), it honestly records null because
 * no fixture capsule exists to supersede. A null supersedes with a non-null
 * predecessor still fails.
 */
function supersedesIsHonest(capsule: NoemaV3Capsule): boolean {
  if (capsule.fixture.supersedes !== null) {
    return /^0x[0-9a-fA-F]{64}$/.test(capsule.fixture.supersedes);
  }
  return isFirstCapsule(capsule);
}

function envelopeChecks(capsule: NoemaV3Capsule, checks: NoemaV3Check[]): void {
  // No "sections present" check here: the zod parse above already enforces every section's presence,
  // so such a check could never fail. The checks below are the semantic gates the schema leaves open.
  checks.push({
    id: "envelope.schemaVersion",
    result: capsule.schemaVersion === NOEMA_V3_SCHEMA_VERSION ? "PASS" : "FAIL",
    detail: `schemaVersion=${capsule.schemaVersion}`
  });
  checks.push({
    id: "envelope.status",
    result: capsule.status === NOEMA_V3_STATUS ? "PASS" : "FAIL",
    detail: `status=${capsule.status}`
  });
  checks.push({
    id: "fixture.labelled",
    result: capsule.fixture.fixture === false && capsule.label.includes("REAL") ? "PASS" : "FAIL",
    detail: "real capsule: fixture.fixture must be false and the label must say REAL"
  });
  checks.push({
    id: "fixture.supersedes",
    result: supersedesIsHonest(capsule) ? "PASS" : "FAIL",
    detail:
      "real capsule must name the superseded fixture capsule root, or honestly record null supersedes as the first capsule for its object"
  });
  checks.push({
    id: "provenance.waived",
    result: capsule.provenance.state === "WAIVED" && capsule.provenance.verified === false ? "PASS" : "FAIL",
    detail: "factory provenance is WAIVED, not PASS"
  });
}

function rootChecks(capsule: NoemaV3Capsule, checks: NoemaV3Check[]): { objectRoot: string; evidenceRoot: string } {
  const object = capsule.subject.object;
  let objectRootValue = "";
  let evidenceRootValue = "";
  try {
    objectRootValue = objectRoot(object);
    evidenceRootValue = evidenceMerkleRoot(object.evidence);
    checks.push({
      id: "roots.objectRoot",
      result: objectRootValue === capsule.subject.objectRoot ? "PASS" : "FAIL",
      detail: `recomputed=${objectRootValue}`
    });
    checks.push({
      id: "roots.evidenceRoot",
      result: evidenceRootValue === capsule.subject.evidenceRoot ? "PASS" : "FAIL",
      detail: `recomputed=${evidenceRootValue}`
    });
  } catch (error) {
    const detail = `recompute threw: ${String(error)}`;
    checks.push({ id: "roots.objectRoot", result: "FAIL", detail });
    checks.push({ id: "roots.evidenceRoot", result: "FAIL", detail });
  }
  checks.push({
    id: "subject.objectId",
    result: capsule.subject.objectId === object.id ? "PASS" : "FAIL",
    detail: `subject.objectId=${capsule.subject.objectId}`
  });
  checks.push({
    id: "subject.objectVersion",
    result: capsule.subject.objectVersion === object.version ? "PASS" : "FAIL",
    detail: `version=${object.version}`
  });
  return { objectRoot: objectRootValue, evidenceRoot: evidenceRootValue };
}

function evidenceViewChecks(capsule: NoemaV3Capsule, checks: NoemaV3Check[]): void {
  const object = capsule.subject.object;
  checks.push({
    id: "evidence.view",
    result: sameJson(evidenceView(object, capsule.snapshot.asOfMs), capsule.evidence) ? "PASS" : "FAIL",
    detail: "re-derived evidence section must equal the sealed one field for field"
  });
  checks.push({
    id: "evidence.everyClaimHasEvidence",
    result: object.claims.every(
      (claim) =>
        claim.evidenceRefs.length > 0 &&
        claim.evidenceRefs.every((id) => object.evidence.some((item) => item.id === id))
    )
      ? "PASS"
      : "FAIL",
    detail: "every claim must reference at least one evidence item present in the object"
  });
  // The sealed evidence section's hashes: the subject object's hashes are already hex-enforced by the
  // vendored object schema, so this check reads the sealed section, where the schema leaves hashes open.
  checks.push({
    id: "evidence.hashesWellFormed",
    result: capsule.evidence.items.every((item) => /^0x[0-9a-fA-F]{64}$/.test(item.contentHash)) ? "PASS" : "FAIL",
    detail: "every evidence contentHash in the sealed evidence section must be 0x + 64 hex chars"
  });
}

function predecessorCheck(capsule: NoemaV3Capsule, checks: NoemaV3Check[]): void {
  const firstCapsule = isFirstCapsule(capsule);
  const supersedesKnown =
    capsule.predecessor.capsuleRoot === SUPERSEDED_V2_CAPSULE_ROOT ||
    capsule.predecessor.capsuleRoot === SUPERSEDED_V3_CAPSULE_ROOT ||
    capsule.predecessor.capsuleRoot === SUPERSEDED_V4_CAPSULE_ROOT ||
    capsule.predecessor.capsuleRoot === SUPERSEDED_V5_CAPSULE_ROOT ||
    capsule.predecessor.capsuleRoot === SUPERSEDED_USDY_V1_CAPSULE_ROOT;
  checks.push({
    id: "predecessor.chain",
    result: firstCapsule || supersedesKnown ? "PASS" : "FAIL",
    detail:
      "predecessor is honestly null (first capsule) or a superseded capsule root in this chain (v2, v3, v4 or v5, or the USDY v1 capsule superseded by the v2 schema re-seal) — no other predecessor is accepted"
  });
}

function fourDChecks(capsule: NoemaV3Capsule, checks: NoemaV3Check[]): void {
  const object = capsule.subject.object;
  const view = capsule.fourDimensionalView;
  checks.push({
    id: "fourD.identity",
    result: view.identity.identifiers === object.identifiers.length ? "PASS" : "FAIL",
    detail: `identifiers=${object.identifiers.length}`
  });
  checks.push({
    id: "fourD.representation",
    result:
      view.representation.total === object.representations.length &&
      view.representation.verifiedReads === object.representations.filter((r) => r.status === "ACTIVE").length &&
      view.representation.notRead === object.representations.filter((r) => r.status === "UNKNOWN").length
        ? "PASS"
        : "FAIL",
    detail: `total=${object.representations.length}`
  });
  checks.push({
    id: "fourD.rightsObligations",
    result:
      view.rightsObligations.rights === object.rights.length &&
      view.rightsObligations.obligations === object.obligations.length
        ? "PASS"
        : "FAIL",
    detail: `rights=${object.rights.length} obligations=${object.obligations.length}`
  });
  checks.push({
    id: "fourD.exceptionsOpen",
    result:
      view.evidenceTime.openExceptions === object.exceptions.filter((e) => e.status === "OPEN").length
        ? "PASS"
        : "FAIL",
    detail: `open=${object.exceptions.filter((e) => e.status === "OPEN").length}`
  });
  predecessorCheck(capsule, checks);
}

function evidenceChecks(capsule: NoemaV3Capsule, checks: NoemaV3Check[]): void {
  evidenceViewChecks(capsule, checks);
  fourDChecks(capsule, checks);
}

function integrityChecks(capsule: NoemaV3Capsule, checks: NoemaV3Check[], options: NoemaV3VerifyOptions): string {
  const { integrity, ...body } = capsule;
  let recomputed = "";
  try {
    recomputed = sealCapsuleBody(body);
    checks.push({
      id: "integrity.capsuleRoot",
      result: recomputed === integrity.capsuleRoot ? "PASS" : "FAIL",
      detail: `recomputed=${recomputed}`
    });
  } catch (error) {
    checks.push({ id: "integrity.capsuleRoot", result: "FAIL", detail: `recompute threw: ${String(error)}` });
  }
  checks.push({
    id: "integrity.domain",
    result: integrity.capsuleDomain === NOEMA_V3_CAPSULE_DOMAIN ? "PASS" : "FAIL",
    detail: `domain=${integrity.capsuleDomain}`
  });
  checks.push({
    id: "integrity.hashingVersion",
    result: integrity.hashingVersion === NOEMA_V3_HASHING_VERSION ? "PASS" : "FAIL",
    detail: `hashingVersion=${integrity.hashingVersion}`
  });
  checks.push({
    id: "integrity.sealedScope",
    result: integrity.sealedScope === "every top-level field except integrity" ? "PASS" : "FAIL",
    detail: `sealedScope=${integrity.sealedScope}`
  });
  if (options.expectedObjectRoot !== undefined) {
    checks.push({
      id: "pins.objectRoot",
      result: capsule.subject.objectRoot === options.expectedObjectRoot ? "PASS" : "FAIL",
      detail: "pinned objectRoot must match the sealed root"
    });
  }
  if (options.expectedCapsuleRoot !== undefined) {
    checks.push({
      id: "pins.capsuleRoot",
      result: recomputed === options.expectedCapsuleRoot ? "PASS" : "FAIL",
      detail: "pinned capsuleRoot must match the recomputed root"
    });
  }
  return recomputed;
}

export interface BuildNoemaV3CapsuleOptions {
  /** Capsule root of the capsule this one supersedes. Omit or null for the first capsule of an object. */
  predecessorCapsuleRoot?: string | null;
  predecessorNote?: string;
  /** Full label. Defaults to the REAL-object label naming this object. Must contain "REAL" for the verifier's fixture.labelled check. */
  label?: string;
  /** Fixture text. Defaults to `REAL. Sealed from <id> v<version>.` */
  fixtureText?: string;
  /** Fixture capsule root this capsule supersedes. Defaults to the predecessor root (null for a first capsule). */
  fixtureSupersedes?: string | null;
}

/** Predecessor roots the v3 verifier accepts as a chain link (see predecessorCheck). */
export const KNOWN_PREDECESSOR_ROOTS: readonly string[] = [
  SUPERSEDED_V2_CAPSULE_ROOT,
  SUPERSEDED_V3_CAPSULE_ROOT,
  SUPERSEDED_V4_CAPSULE_ROOT,
  SUPERSEDED_V5_CAPSULE_ROOT,
  SUPERSEDED_USDY_V1_CAPSULE_ROOT
];

export function isKnownPredecessorRoot(root: string | null): boolean {
  return root !== null && KNOWN_PREDECESSOR_ROOTS.includes(root);
}

function capsuleLabel(object: EconomicObject, options: BuildNoemaV3CapsuleOptions): string {
  if (options.label !== undefined) return options.label;
  const openExceptions = object.exceptions.filter((exception) => exception.status === "OPEN").length;
  return `Proposed Noema artifact. NOT an official TapeOut standard. The subject is the REAL ${object.id} v${object.version} object (${object.claims.length} claims, ${object.evidence.length} evidence items, ${object.exceptions.length} exceptions, ${openExceptions} open). Conflicts are sealed in, not hidden.`;
}

function capsuleFixture(
  object: EconomicObject,
  options: BuildNoemaV3CapsuleOptions,
  predecessorRoot: string | null
): {
  fixture: boolean;
  text: string;
  supersedes: string | null;
  replacesWhen: null;
} {
  return {
    fixture: false,
    text: options.fixtureText ?? `REAL. Sealed from ${object.id} v${object.version}.`,
    supersedes: options.fixtureSupersedes ?? predecessorRoot,
    replacesWhen: null
  };
}

function capsulePredecessor(
  object: EconomicObject,
  options: BuildNoemaV3CapsuleOptions,
  predecessorRoot: string | null
): {
  capsuleRoot: string | null;
  objectId: string;
  note: string;
} {
  return {
    capsuleRoot: predecessorRoot,
    objectId: object.id,
    note:
      options.predecessorNote ??
      (predecessorRoot === null
        ? `First capsule for ${object.id}; no predecessor capsule exists.`
        : `Supersedes the capsule ${predecessorRoot}.`)
  };
}

function fourDimensionalViewOf(object: EconomicObject, asOfMs: number): NoemaV3Capsule["fourDimensionalView"] {
  return {
    identity: {
      identifiers: object.identifiers.length,
      classification: object.classification.primary,
      issuer: object.parties.find((party) => party.role === "issuer")?.name ?? "unknown"
    },
    representation: {
      total: object.representations.length,
      verifiedReads: object.representations.filter((rep) => rep.status === "ACTIVE").length,
      notRead: object.representations.filter((rep) => rep.status === "UNKNOWN").length
    },
    rightsObligations: {
      rights: object.rights.length,
      obligations: object.obligations.length,
      restrictions: object.restrictions.length
    },
    evidenceTime: {
      evidenceItems: object.evidence.length,
      claims: object.claims.length,
      openExceptions: object.exceptions.filter((exception) => exception.status === "OPEN").length,
      asOfIso: new Date(asOfMs).toISOString()
    }
  };
}

/**
 * Builds a v3-noema-proposed capsule for ANY EconomicObject — the generic
 * builder the Phase 9 capsule builder (phase9/src/capsule.ts) is a
 * NVDAX-hardcoded instance of. Same derivation (evidenceView, 4D counts,
 * roots, sealCapsuleBody), so a capsule built here replays identically.
 * A first capsule (no predecessor) verifies PASS; a re-seal whose
 * predecessor root is not yet in KNOWN_PREDECESSOR_ROOTS builds fine but
 * the verifier's predecessor.chain check FAILs until that root is added
 * to the known list — the caller must surface that, not hide it.
 */
export function buildNoemaV3Capsule(object: EconomicObject, options: BuildNoemaV3CapsuleOptions = {}): NoemaV3Capsule {
  const predecessorRoot = options.predecessorCapsuleRoot ?? null;
  const asOfMs = object.updatedAt;
  const body = {
    schemaVersion: NOEMA_V3_SCHEMA_VERSION,
    status: NOEMA_V3_STATUS,
    label: capsuleLabel(object, options),
    provenance: {
      subject: "X Layer TapeOut factory implementation",
      implementation: "0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a",
      state: "WAIVED",
      verified: false,
      scope: "factory provenance only",
      note: "WAIVED is not PASS. This capsule does not verify the factory."
    },
    fixture: capsuleFixture(object, options, predecessorRoot),
    subject: {
      objectId: object.id,
      objectVersion: object.version,
      classificationPrimary: object.classification.primary,
      objectStatus: object.status,
      objectRoot: objectRoot(object),
      evidenceRoot: evidenceMerkleRoot(object.evidence),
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
    predecessor: capsulePredecessor(object, options, predecessorRoot),
    evidence: evidenceView(object, asOfMs),
    fourDimensionalView: fourDimensionalViewOf(object, asOfMs)
  };
  const capsule = {
    ...body,
    integrity: {
      hashingVersion: NOEMA_V3_HASHING_VERSION,
      capsuleDomain: NOEMA_V3_CAPSULE_DOMAIN,
      sealedScope: "every top-level field except integrity",
      capsuleRoot: sealCapsuleBody(body)
    }
  };
  const parsed = noemaV3CapsuleSchema.safeParse(capsule);
  if (!parsed.success) {
    throw new Error(`built capsule failed its own schema: ${formatZodIssues(parsed.error)}`);
  }
  return { ...parsed.data, subject: { ...parsed.data.subject, object } };
}
export function verifyNoemaV3Capsule(raw: unknown, options: NoemaV3VerifyOptions = {}): NoemaV3Verification {
  const parsed = noemaV3CapsuleSchema.safeParse(raw);
  if (!parsed.success) {
    return failedVerification([formatZodIssues(parsed.error)]);
  }
  let object: EconomicObject;
  try {
    object = parseEconomicObjectSnapshot(parsed.data.subject.object);
  } catch (error) {
    return failedVerification([`subject.object: ${error instanceof Error ? error.message : String(error)}`]);
  }
  const capsule: NoemaV3Capsule = { ...parsed.data, subject: { ...parsed.data.subject, object } };
  const checks: NoemaV3Check[] = [];
  envelopeChecks(capsule, checks);
  const roots = rootChecks(capsule, checks);
  evidenceChecks(capsule, checks);
  const recomputedCapsuleRoot = integrityChecks(capsule, checks, options);
  const failed = checks.filter((check) => check.result === "FAIL");
  return {
    overall: failed.length === 0 ? "PASS" : "FAIL",
    checks,
    recomputedObjectRoot: roots.objectRoot,
    recomputedEvidenceRoot: roots.evidenceRoot,
    recomputedCapsuleRoot,
    issues: failed.map((check) => `${check.id}: ${check.detail}`),
    capsule
  };
}
