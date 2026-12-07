// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { PHASE1_NOW_MS } from "../../object-model/synthetic-object";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const HOUR_MS = 60 * 60 * 1000;

/** As-of time for object state and evidence ages: 2026-12-01T10:00:00Z, the same instant as Phase 1. */
export const AS_OF_MS = PHASE1_NOW_MS;

/**
 * Demo freshness window. The verifier uses it as maxEvidenceAgeMs, and the portfolio mandate uses the same seven
 * days (phase3/src/subject.ts). This is a demo policy, not a Noema rule.
 */
export const EVIDENCE_WINDOW_DAYS = 7;
export const EVIDENCE_WINDOW_MS = EVIDENCE_WINDOW_DAYS * DAY_MS;

/** Every line that names a decision carries this tag. The demo checks it (self-check G.5). */
export const CONSUMER_TAG = "CONSUMER";

export const LABEL_ARTIFACT =
  "Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).";
export const LABEL_SYNTHETIC =
  "SYNTHETIC DEMO CASE. obj:phase1-custody-bond-2026 is a synthetic Phase 1 object, not a real bond.";
export const LABEL_CHAIN =
  "Chain status: circuit 107 is simulated only and not published. Live circuit 1 computes XOR, not AND.";
export const LABEL_PRODUCT =
  "The product is the Economic Object: identity, representation, rights and obligations, evidence, and time.";
export const LABEL_CONSUMER =
  "CONSUMER: a possible reader of the Economic Object. A mandate is one consumer, not the product.";
