import type { EconomicObject } from "@noema/economic-kernel";

/**
 * Phase 1 synthetic custodied bond object.
 * Fresh object ID and evidence set, not a copy of demo-object.ts.
 * Contains: verified custody claim, stale NAV claim, inferred rating claim.
 */
export const PHASE1_NOW_MS = Date.UTC(2026, 11, 1, 10, 0, 0); // 2026-12-01 10:00:00 UTC

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const OBJECT_ID = "obj:phase1-custody-bond-2026";

const hash = (byte: string): string => `0x${byte.repeat(64)}`;

export const PHASE1_SYNTHETIC_OBJECT: EconomicObject = {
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
  economics: { asOf: PHASE1_NOW_MS, values: {}, claimRefs: [] },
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
      createdAt: PHASE1_NOW_MS - 2 * DAY_MS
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
      createdAt: PHASE1_NOW_MS - 2 * DAY_MS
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
      createdAt: PHASE1_NOW_MS - 1 * DAY_MS
    }
  ],
  evidence: [
    {
      id: "ev:phase1-custody-filing",
      type: "FILING",
      source: "src:phase1-custody-registry",
      contentHash: hash("1"),
      observedAt: PHASE1_NOW_MS - 1 * DAY_MS,
      fetchedAt: PHASE1_NOW_MS - 1 * DAY_MS + HOUR_MS,
      authority: "PRIMARY_SOURCE",
      freshness: "FRESH",
      metadata: {}
    },
    {
      id: "ev:phase1-nav-legacy",
      type: "API_RESPONSE",
      source: "src:phase1-nav-service",
      contentHash: hash("2"),
      observedAt: PHASE1_NOW_MS - 60 * DAY_MS,
      fetchedAt: PHASE1_NOW_MS - 60 * DAY_MS + HOUR_MS,
      authority: "REFERENCE_DATA",
      freshness: "STALE",
      metadata: {}
    },
    {
      id: "ev:phase1-ai-analysis",
      type: "DOCUMENT",
      source: "src:phase1-ai-model",
      contentHash: hash("3"),
      observedAt: PHASE1_NOW_MS - 12 * HOUR_MS,
      fetchedAt: PHASE1_NOW_MS - 12 * HOUR_MS + HOUR_MS,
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
      detectedAt: PHASE1_NOW_MS,
      status: "OPEN"
    }
  ],
  provenance: { edges: [] },
  verification: { status: "FAIL", verifierVersion: "noema-verifier-v1", checks: [] },
  status: "PARTIALLY_RESOLVED",
  createdAt: PHASE1_NOW_MS - 2 * DAY_MS,
  updatedAt: PHASE1_NOW_MS
};
