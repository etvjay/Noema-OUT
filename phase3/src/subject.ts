// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { EconomicObject, Hex, Mandate, VerificationReceipt } from "@noema/economic-kernel";
import { AS_OF_MS, MANDATE_ID, OBJECT_ID } from "./constants";

/**
 * SYNTHETIC subject. This is a copy of the Phase 1 object `obj:phase1-custody-bond-2026`
 * (phase1/synthetic-object.ts). It is copied, not imported, so this package does not depend on
 * Phase 1 code. The pinned roots in tests/ check that the copy still matches Phase 1.
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const hash = (byte: string): string => `0x${byte.repeat(64)}`;

export const SUBJECT_OBJECT: EconomicObject = {
  id: OBJECT_ID,
  version: 1,
  classification: {
    primary: "BOND",
    secondary: ["CUSTODIED_COLLATERAL"],
    confidence: 0.95,
    claimRef: "claim:phase1-custody-verified"
  },
  identifiers: [],
  representations: [],
  relationships: [],
  parties: [],
  rights: [],
  obligations: [],
  restrictions: [],
  economics: { asOf: AS_OF_MS, values: {}, claimRefs: [] },
  claims: [
    {
      id: "claim:phase1-custody-verified",
      subject: OBJECT_ID,
      property: "collateral.custodied",
      value: true,
      state: "VERIFIED",
      sourceRefs: [],
      evidenceRefs: ["ev:phase1-custody-filing"],
      attestationRefs: [],
      createdAt: AS_OF_MS - 2 * DAY_MS
    },
    {
      id: "claim:phase1-nav-stale",
      subject: OBJECT_ID,
      property: "nav.published",
      value: 1250.75,
      state: "OBSERVED",
      sourceRefs: [],
      evidenceRefs: ["ev:phase1-nav-legacy"],
      attestationRefs: [],
      createdAt: AS_OF_MS - 2 * DAY_MS
    },
    {
      id: "claim:phase1-rating-inferred",
      subject: OBJECT_ID,
      property: "risk.assessment",
      value: "A",
      state: "INFERRED",
      sourceRefs: [],
      evidenceRefs: ["ev:phase1-ai-analysis"],
      attestationRefs: [],
      createdAt: AS_OF_MS - 1 * DAY_MS
    }
  ],
  evidence: [
    {
      id: "ev:phase1-custody-filing",
      type: "FILING",
      source: "src:phase1-custody-registry",
      contentHash: hash("1"),
      observedAt: AS_OF_MS - 1 * DAY_MS,
      fetchedAt: AS_OF_MS - 1 * DAY_MS + HOUR_MS,
      authority: "PRIMARY_SOURCE",
      freshness: "FRESH",
      metadata: {}
    },
    {
      id: "ev:phase1-nav-legacy",
      type: "API_RESPONSE",
      source: "src:phase1-nav-service",
      contentHash: hash("2"),
      observedAt: AS_OF_MS - 60 * DAY_MS,
      fetchedAt: AS_OF_MS - 60 * DAY_MS + HOUR_MS,
      authority: "REFERENCE_DATA",
      freshness: "STALE",
      metadata: {}
    },
    {
      id: "ev:phase1-ai-analysis",
      type: "DOCUMENT",
      source: "src:phase1-ai-model",
      contentHash: hash("3"),
      observedAt: AS_OF_MS - 12 * HOUR_MS,
      fetchedAt: AS_OF_MS - 12 * HOUR_MS + HOUR_MS,
      authority: "AI_INFERENCE",
      freshness: "FRESH",
      metadata: {}
    }
  ],
  attestations: [],
  exceptions: [
    {
      id: "exc:phase1-nav-stale",
      objectId: OBJECT_ID,
      type: "EVIDENCE_STALE",
      severity: "WARNING",
      affectedClaims: ["claim:phase1-nav-stale"],
      evidence: ["ev:phase1-nav-legacy"],
      detectedAt: AS_OF_MS,
      status: "OPEN"
    }
  ],
  provenance: { edges: [] },
  verification: { status: "FAIL", verifierVersion: "noema-verifier-v1", checks: [] },
  status: "PARTIALLY_RESOLVED",
  createdAt: AS_OF_MS - 2 * DAY_MS,
  updatedAt: AS_OF_MS
};

/** The mandate: a portfolio manager's eligibility rules for the synthetic bond (same as Phase 1). */
export const SUBJECT_MANDATE: Mandate = {
  id: MANDATE_ID,
  version: 1,
  principal: "party:phase1-portfolio-manager",
  objective: "Acquire custodied bond positions only when custody is verified and NAV evidence is fresh",
  expiresAt: Date.UTC(2027, 0, 1),
  allowedAssetClasses: ["BOND"],
  prohibitedAssetClasses: [],
  jurisdictions: [],
  requiredClaims: [{ property: "collateral.custodied", requiredState: "VERIFIED" }],
  requiredEvidence: [{ type: "API_RESPONSE", maxAgeMs: 7 * DAY_MS }]
};

/**
 * Verification receipt for the subject. Phase 1 left objectRoot and evidenceRoot empty. Phase 3
 * fills them with the roots computed from the subject, so the receipt can be checked.
 */
export function buildVerificationReceipt(roots: { objectRoot: Hex; evidenceRoot: Hex }): VerificationReceipt {
  return {
    id: "verification:phase3-synthetic-object",
    objectId: OBJECT_ID,
    objectVersion: 1,
    overallStatus: "FAIL",
    verifierVersion: "noema-verifier-v1",
    checks: [
      {
        id: "check:phase3-stale-nav",
        type: "EVIDENCE_FRESHNESS",
        subject: "claim:phase1-nav-stale",
        result: "FAIL",
        evidence: ["ev:phase1-nav-legacy"],
        ruleVersion: "v1",
        timestamp: AS_OF_MS,
        reason: "NAV evidence is 60 days old, exceeds acceptable age"
      }
    ],
    objectRoot: roots.objectRoot,
    evidenceRoot: roots.evidenceRoot,
    createdAt: AS_OF_MS
  };
}
