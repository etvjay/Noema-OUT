/**
 * Path B: the real mandate decision for all 4 combinations of the two derived circuit-input
 * booleans (custodyVerified, navEvidenceFresh), computed with the real, unmodified
 * `evaluateMandate` (tapeout/vendor/noema/packages/noema-core/src/mandate.ts) against the same
 * mandate (phase1/mandate-evaluation.ts's PHASE1_MANDATE) and a new object variant per
 * combination.
 *
 * Phase 1 only ever ran the real object for one combination (0x01: custody verified, NAV stale --
 * the mandate's own narrative case). This module builds the other 3 combinations honestly: each
 * variant changes only the custody claim's state and the NAV evidence's age, and recomputes the
 * object's own `status` and the verification receipt's `overallStatus` to match what a real
 * verifier would find for that object (an object with fresh NAV evidence and no other open issue
 * is RESOLVED and verification PASSES; one with stale NAV evidence remains PARTIALLY_RESOLVED
 * with verification FAIL, same as Phase 1's real object) -- it does not hand-wave those fields to
 * force a particular decision.
 */
import type { EconomicObject, VerificationReceipt } from "@noema/economic-kernel";
import { evaluateMandate, POLICY_ENGINE_VERSION } from "@noema/noema-core";
import { PHASE1_MANDATE } from "../object-model/mandate-evaluation.js";
import { PHASE1_NOW_MS, PHASE1_SYNTHETIC_OBJECT } from "../object-model/synthetic-object.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface MandateVariantInput {
  readonly custodyVerified: boolean;
  readonly navEvidenceFresh: boolean;
}

export interface MandateVariantResult extends MandateVariantInput {
  readonly packedInput: `0x0${0 | 1 | 2 | 3}`;
  readonly decision: string;
  readonly reasonCodes: string[];
}

function buildVariantObject(input: MandateVariantInput): EconomicObject {
  const base = PHASE1_SYNTHETIC_OBJECT;
  const navAge = input.navEvidenceFresh ? 1 * DAY_MS : 60 * DAY_MS;
  return {
    ...base,
    status: input.navEvidenceFresh ? "RESOLVED" : "PARTIALLY_RESOLVED",
    claims: base.claims.map((claim) =>
      claim.id === "claim:phase1-custody-verified"
        ? { ...claim, state: input.custodyVerified ? "VERIFIED" : "OBSERVED" }
        : claim
    ),
    evidence: base.evidence.map((evidence) =>
      evidence.id === "ev:phase1-nav-legacy"
        ? {
            ...evidence,
            observedAt: PHASE1_NOW_MS - navAge,
            fetchedAt: PHASE1_NOW_MS - navAge + 60 * 60 * 1000,
            freshness: input.navEvidenceFresh ? "FRESH" : "STALE"
          }
        : evidence
    ),
    // The only open issue in Phase 1's real object is the stale-NAV exception; a variant with
    // fresh NAV evidence has nothing open to flag.
    exceptions: input.navEvidenceFresh ? [] : base.exceptions
  };
}

function buildVariantReceipt(input: MandateVariantInput): VerificationReceipt {
  return {
    id: `verification:phase2-variant-${input.custodyVerified ? 1 : 0}${input.navEvidenceFresh ? 1 : 0}`,
    objectId: PHASE1_SYNTHETIC_OBJECT.id,
    objectVersion: PHASE1_SYNTHETIC_OBJECT.version,
    // The one verification check Phase 1 records is NAV freshness (phase1/mandate-evaluation.ts's
    // createPhase1VerificationReceipt); a variant with fresh NAV evidence has no failing check, so
    // the receipt's overallStatus genuinely passes rather than being forced.
    overallStatus: input.navEvidenceFresh ? "PASS" : "FAIL",
    verifierVersion: "noema-verifier-v1",
    checks: input.navEvidenceFresh
      ? []
      : [
          {
            id: "check:phase2-stale-nav",
            type: "EVIDENCE_FRESHNESS",
            subject: "claim:phase1-nav-stale",
            result: "FAIL",
            evidence: ["ev:phase1-nav-legacy"],
            ruleVersion: "v1",
            timestamp: PHASE1_NOW_MS,
            reason: "NAV evidence exceeds the mandate's 7-day maximum age"
          }
        ],
    objectRoot: "",
    evidenceRoot: "",
    createdAt: PHASE1_NOW_MS
  };
}

function pack(input: MandateVariantInput): `0x0${0 | 1 | 2 | 3}` {
  const value = ((input.custodyVerified ? 1 : 0) | (input.navEvidenceFresh ? 2 : 0)) as 0 | 1 | 2 | 3;
  return `0x0${value}`;
}

/** Runs the real evaluateMandate for one of the 4 combinations. */
export function evaluateMandateVariant(input: MandateVariantInput): MandateVariantResult {
  const object = buildVariantObject(input);
  const receipt = buildVariantReceipt(input);
  const decision = evaluateMandate(object, receipt, PHASE1_MANDATE, {
    nowMs: PHASE1_NOW_MS,
    policyEngineVersion: POLICY_ENGINE_VERSION,
    allowConditionalOnWarnings: false
  });
  return {
    ...input,
    packedInput: pack(input),
    decision: decision.decision,
    reasonCodes: decision.reasonCodes
  };
}

export const ALL_MANDATE_VARIANTS: MandateVariantInput[] = [
  { custodyVerified: false, navEvidenceFresh: false },
  { custodyVerified: true, navEvidenceFresh: false },
  { custodyVerified: false, navEvidenceFresh: true },
  { custodyVerified: true, navEvidenceFresh: true }
];

/** The real mandate decision for all 4 packed inputs 0x00-0x03, ordered by packed input value. */
export function mandateTruthTable(): MandateVariantResult[] {
  return ALL_MANDATE_VARIANTS.map(evaluateMandateVariant).sort((a, b) =>
    a.packedInput.localeCompare(b.packedInput)
  );
}
