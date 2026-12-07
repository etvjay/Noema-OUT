// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { EconomicObject } from "@noema/economic-kernel";
import type { Capsule } from "../src/capsule";
import { evidenceViewOf } from "../src/capsule";
import {
  SUPERSEDED_V2_CAPSULE_ROOT,
  SUPERSEDED_V3_CAPSULE_ROOT,
  SUPERSEDED_V4_CAPSULE_ROOT,
  SUPERSEDED_V5_CAPSULE_ROOT,
  SUPERSEDED_USDY_V1_CAPSULE_ROOT,
} from "../src/real-object";
import {
  CAPSULE_DOMAIN,
  HASHING_VERSION,
  evidenceRootOf,
  objectRootOf,
  sealCapsuleBody,
} from "../src/hashing";

export const EXPECTED = {
  schemaVersion: "evidence-capsule/v3-noema-proposed",
  status: "PROPOSED_NOEMA_ARTIFACT_NOT_TAPEOUT_STANDARD",
  capsuleDomain: CAPSULE_DOMAIN,
  hashingVersion: HASHING_VERSION,
  sealedScope: "every top-level field except integrity",
  sections: [
    "subject",
    "snapshot",
    "predecessor",
    "evidence",
    "fourDimensionalView",
    "fixture",
    "provenance",
    "integrity",
  ],
} as const;

export interface ReplayCheck {
  id: string;
  result: "PASS" | "FAIL";
  detail: string;
}

export interface ReplayReport {
  overall: "PASS" | "FAIL";
  checks: ReplayCheck[];
  notRechecked: string[];
}

export interface ReplayOptions {
  expectedObjectRoot?: string;
  expectedCapsuleRoot?: string;
}

export const NOT_RECHECKED = [
  "provenance: the WAIVED label is checked, but factory provenance itself is not verified.",
  "subject.object raw inputs: only a pinned objectRoot or capsuleRoot detects a replaced input.",
  "evidence contentHashes: replay checks they are present and well-formed, not that the bytes at the locator still hash to them (that is a live re-fetch).",
  "onchain reads: replay checks the recorded receipts, not the chain (a live re-read is a separate step).",
];

/** Re-derives the sealed evidence view from the subject object. Single definition
 * lives in src/capsule.ts (evidenceViewOf) — replay must derive it identically,
 * so it imports it rather than duplicating the mapping. */
function evidenceView(
  object: EconomicObject,
  asOfMs: number,
): Capsule["evidence"] {
  return evidenceViewOf(object, asOfMs);
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Replays a Phase 9 capsule against its subject object. Deterministic, offline. */
export function replayCapsule(
  capsule: Capsule,
  options: ReplayOptions = {},
): ReplayReport {
  const checks: ReplayCheck[] = [];
  const emit = (id: string, pass: boolean, detail: string): void => {
    checks.push({ id, result: pass ? "PASS" : "FAIL", detail });
  };
  const c = capsule as unknown as Record<string, unknown>;

  emit(
    "envelope.schemaVersion",
    c["schemaVersion"] === EXPECTED.schemaVersion,
    `schemaVersion=${String(c["schemaVersion"])}`,
  );
  emit(
    "envelope.status",
    c["status"] === EXPECTED.status,
    `status=${String(c["status"])}`,
  );
  emit(
    "envelope.sections",
    EXPECTED.sections.every((s) => typeof c[s] === "object" && c[s] !== null),
    `missing=${EXPECTED.sections.filter((s) => typeof c[s] !== "object" || c[s] === null).join(",") || "none"}`,
  );
  emit(
    "fixture.labelled",
    capsule.fixture.fixture === false && capsule.label.includes("REAL"),
    "real capsule: fixture.fixture must be false and the label must say REAL",
  );
  // Amended 2026-12-07 (Phase 8b, first OUSG capsule): supersedes may be null
  // exactly when the predecessor is null — the first capsule for an object has
  // no fixture capsule to supersede (no OUSG fixture ever existed). A null
  // supersedes with a non-null predecessor is still a FAIL: a later capsule
  // must name what it supersedes. The NVDAX capsule still names its fixture
  // root, so its behaviour is unchanged.
  // Amended 2026-12-07 (merge lane, first USDY capsule): a first capsule is
  // one with no predecessor capsule root. The predecessor may name its own
  // object (USDY names obj:usdy-2026) — the chain is a chain of capsule
  // roots, and a null root cannot point anywhere. An objectId naming a
  // different object is still not a first capsule.
  const isFirstCapsule =
    capsule.predecessor.capsuleRoot === null &&
    (capsule.predecessor.objectId === null ||
      capsule.predecessor.objectId === capsule.subject.objectId);
  emit(
    "fixture.supersedes",
    (capsule.fixture.supersedes !== null &&
      /^0x[0-9a-fA-F]{64}$/.test(capsule.fixture.supersedes)) ||
      (capsule.fixture.supersedes === null && isFirstCapsule),
    "real capsule must name the superseded fixture capsule root, or honestly record null supersedes as the first capsule for its object",
  );
  emit(
    "provenance.waived",
    capsule.provenance.state === "WAIVED" &&
      capsule.provenance.verified === false,
    "factory provenance is WAIVED, not PASS",
  );

  const object = capsule.subject.object;
  let objectRoot = "";
  let evidenceRoot = "";
  try {
    objectRoot = objectRootOf(object);
    evidenceRoot = evidenceRootOf(object.evidence);
    emit(
      "roots.objectRoot",
      objectRoot === capsule.subject.objectRoot,
      `recomputed=${objectRoot}`,
    );
    emit(
      "roots.evidenceRoot",
      evidenceRoot === capsule.subject.evidenceRoot,
      `recomputed=${evidenceRoot}`,
    );
  } catch (error) {
    emit("roots.objectRoot", false, `recompute threw: ${String(error)}`);
    emit("roots.evidenceRoot", false, `recompute threw: ${String(error)}`);
  }
  emit(
    "subject.objectId",
    capsule.subject.objectId === object.id,
    `subject.objectId=${capsule.subject.objectId}`,
  );
  emit(
    "subject.objectVersion",
    capsule.subject.objectVersion === object.version,
    `version=${object.version}`,
  );

  emit(
    "evidence.view",
    same(evidenceView(object, capsule.snapshot.asOfMs), capsule.evidence),
    "re-derived evidence section must equal the sealed one field for field",
  );
  emit(
    "evidence.everyClaimHasEvidence",
    object.claims.every(
      (claim) =>
        claim.evidenceRefs.length > 0 &&
        claim.evidenceRefs.every((id) =>
          object.evidence.some((e) => e.id === id),
        ),
    ),
    "every claim must reference at least one evidence item present in the object",
  );
  emit(
    "evidence.hashesWellFormed",
    object.evidence.every((e) => /^0x[0-9a-fA-F]{64}$/.test(e.contentHash)),
    "every evidence contentHash must be 0x + 64 hex chars",
  );
  emit(
    "fourD.identity",
    capsule.fourDimensionalView.identity.identifiers ===
      object.identifiers.length,
    `identifiers=${object.identifiers.length}`,
  );
  emit(
    "fourD.representation",
    capsule.fourDimensionalView.representation.total ===
      object.representations.length &&
      capsule.fourDimensionalView.representation.verifiedReads ===
        object.representations.filter((r) => r.status === "ACTIVE").length &&
      capsule.fourDimensionalView.representation.notRead ===
        object.representations.filter((r) => r.status === "UNKNOWN").length,
    `total=${object.representations.length}`,
  );
  emit(
    "fourD.rightsObligations",
    capsule.fourDimensionalView.rightsObligations.rights ===
      object.rights.length &&
      capsule.fourDimensionalView.rightsObligations.obligations ===
        object.obligations.length,
    `rights=${object.rights.length} obligations=${object.obligations.length}`,
  );
  emit(
    "fourD.exceptionsOpen",
    capsule.fourDimensionalView.evidenceTime.openExceptions ===
      object.exceptions.filter((e) => e.status === "OPEN").length,
    `open=${object.exceptions.filter((e) => e.status === "OPEN").length}`,
  );
  // Amended 2026-12-07 (USDY v2 re-seal, phase8d/PHASE8D.md §v2): the USDY v1
  // capsule root is accepted as a superseded predecessor — the same named-list
  // rule as the NVDAX v2–v5 roots. A wrong-object predecessor still fails.
  emit(
    "predecessor.chain",
    isFirstCapsule ||
      capsule.predecessor.capsuleRoot === SUPERSEDED_V2_CAPSULE_ROOT ||
      capsule.predecessor.capsuleRoot === SUPERSEDED_V3_CAPSULE_ROOT ||
      capsule.predecessor.capsuleRoot === SUPERSEDED_V4_CAPSULE_ROOT ||
      capsule.predecessor.capsuleRoot === SUPERSEDED_V5_CAPSULE_ROOT ||
      capsule.predecessor.capsuleRoot === SUPERSEDED_USDY_V1_CAPSULE_ROOT,
    "predecessor is honestly null (first capsule) or a superseded capsule root in this chain (v2, v3, v4 or v5, or the USDY v1 capsule superseded by the v2 schema re-seal) — no other predecessor is accepted",
  );

  const { integrity, ...body } = capsule;
  let recomputedCapsuleRoot = "";
  try {
    recomputedCapsuleRoot = sealCapsuleBody(body);
    emit(
      "integrity.capsuleRoot",
      recomputedCapsuleRoot === integrity.capsuleRoot,
      `recomputed=${recomputedCapsuleRoot}`,
    );
  } catch (error) {
    emit("integrity.capsuleRoot", false, `recompute threw: ${String(error)}`);
  }
  emit(
    "integrity.domain",
    integrity.capsuleDomain === EXPECTED.capsuleDomain,
    `domain=${integrity.capsuleDomain}`,
  );
  emit(
    "integrity.hashingVersion",
    integrity.hashingVersion === EXPECTED.hashingVersion,
    `hashingVersion=${integrity.hashingVersion}`,
  );
  emit(
    "integrity.sealedScope",
    integrity.sealedScope === EXPECTED.sealedScope,
    `sealedScope=${integrity.sealedScope}`,
  );

  if (options.expectedObjectRoot !== undefined) {
    emit(
      "pins.objectRoot",
      objectRoot === options.expectedObjectRoot,
      "pinned objectRoot must match the recomputed root",
    );
  }
  if (options.expectedCapsuleRoot !== undefined) {
    emit(
      "pins.capsuleRoot",
      recomputedCapsuleRoot === options.expectedCapsuleRoot,
      "pinned capsuleRoot must match the recomputed root",
    );
  }

  const overall = checks.every((check) => check.result === "PASS")
    ? "PASS"
    : "FAIL";
  return { overall, checks, notRechecked: [...NOT_RECHECKED] };
}
