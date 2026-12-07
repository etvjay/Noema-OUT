import type {
  DecisionReceipt,
  EconomicObject,
  Mandate,
  MandateDecision,
  UnixMillis,
  VerificationReceipt
} from "@noema/economic-kernel";
import { evaluateMandate, POLICY_ENGINE_VERSION } from "@noema/noema-core";

/**
 * Phase 1 mandate: a portfolio manager's eligibility rules for the synthetic bond.
 * - Asset class: BOND is allowed
 * - Required claims: verified custody claim with VERIFIED state
 * - Required evidence: API_RESPONSE type with max age of 7 days (freshness check)
 *
 * The required-evidence type is API_RESPONSE, matching the NAV evidence item's actual
 * `type` field in synthetic-object.ts (`ev:phase1-nav-legacy`). evaluateMandate's
 * required-evidence rule filters `object.evidence` by exact `type` match
 * (noema-core/src/mandate.ts step 7), so the rule only tests evidence whose type matches
 * here. The custody evidence (`ev:phase1-custody-filing`) is type FILING, not API_RESPONSE,
 * so it is not the evidence this rule checks.
 */
export const PHASE1_MANDATE: Mandate = {
  id: "mandate:phase1-custody-eligible",
  version: 1,
  principal: "party:phase1-portfolio-manager",
  objective: "Acquire custodied bond positions only when custody is verified and NAV evidence is fresh",
  expiresAt: Date.UTC(2027, 0, 1), // 2027-01-01, far future
  allowedAssetClasses: ["BOND"],
  prohibitedAssetClasses: [],
  jurisdictions: [],
  requiredClaims: [
    {
      property: "collateral.custodied",
      requiredState: "VERIFIED"
    }
  ],
  requiredEvidence: [
    {
      type: "API_RESPONSE",
      maxAgeMs: 7 * 24 * 60 * 60 * 1000 // 7 days
    }
  ]
};

/**
 * Mock verification receipt for the Phase 1 synthetic object.
 * Since the object has stale evidence (NAV), verification overall fails.
 */
export function createPhase1VerificationReceipt(): VerificationReceipt {
  return {
    id: "verification:phase1-synthetic-object",
    objectId: "obj:phase1-custody-bond-2026",
    objectVersion: 1,
    overallStatus: "FAIL",
    verifierVersion: "noema-verifier-v1",
    checks: [
      {
        id: "check:phase1-stale-nav",
        type: "EVIDENCE_FRESHNESS",
        subject: "claim:phase1-nav-stale",
        result: "FAIL",
        evidence: ["ev:phase1-nav-legacy"],
        ruleVersion: "v1",
        timestamp: Date.UTC(2026, 11, 1, 10, 0, 0),
        reason: "NAV evidence is 60 days old, exceeds acceptable age"
      }
    ],
    objectRoot: "", // Will be computed
    evidenceRoot: "", // Will be computed
    createdAt: Date.UTC(2026, 11, 1, 10, 0, 0)
  };
}

/**
 * Evaluate the mandate against the Phase 1 synthetic object.
 * This demonstrates both ALLOW (custody verified) and what would be BLOCK (stale NAV).
 *
 * Per the mandate:
 * - Mandate is not expired: PASS
 * - Verification has FAILED due to stale evidence: FAIL -> BLOCK decision
 * - Object status is PARTIALLY_RESOLVED: UNRESOLVED
 * - Asset class BOND is allowed: PASS
 * - Required claim "collateral.custodied" with VERIFIED state: PASS
 * - Required evidence API_RESPONSE type with max age 7 days: FAIL (60 days old)
 *
 * Decision: BLOCK (due to verification failure, stale NAV evidence exceeding the age
 * requirement, and the object's own PARTIALLY_RESOLVED state)
 */
export function evaluatePhase1Mandate(
  object: EconomicObject,
  verification: VerificationReceipt,
  nowMs: UnixMillis = Date.UTC(2026, 11, 1, 10, 0, 0)
): DecisionReceipt {
  return evaluateMandate(object, verification, PHASE1_MANDATE, {
    nowMs,
    policyEngineVersion: POLICY_ENGINE_VERSION,
    allowConditionalOnWarnings: false
  });
}

/**
 * Extract decision inputs as boolean flags for circuit encoding.
 * These 2-bit inputs represent the core decision factors.
 */
export interface MandateDecisionInputs {
  custodyVerified: boolean; // Bit 0: custody claim is VERIFIED
  navEvidenceFresh: boolean; // Bit 1: required (API_RESPONSE / NAV) evidence is fresh (< 7 days)
}

/**
 * Derive boolean inputs from mandate decision for circuit encoding.
 * Circuit takes these 2 bits and produces 1 output bit (ALLOW=1, BLOCK=0).
 *
 * This circuit is a deliberately small, 2-input slice of the full mandate decision
 * (noema-core/src/mandate.ts also checks mandate expiry, verification status, object
 * state, and asset-class allow/deny lists). It reproduces the mandate's decision for
 * the Phase 1 synthetic object/mandate pair, not a general circuit equivalent to
 * evaluateMandate for arbitrary objects.
 */
export function deriveMandateInputs(receipt: DecisionReceipt): MandateDecisionInputs {
  // Check if custody claim check passed
  const custodyCheck = receipt.policyChecks.find(
    (c) => c.ruleId === "rule:required-claim:collateral.custodied"
  );
  const custodyVerified = custodyCheck?.result === "PASS";

  // Check if the required-evidence freshness check passed (API_RESPONSE / NAV evidence)
  const evidenceCheck = receipt.policyChecks.find(
    (c) => c.ruleId === "rule:required-evidence:API_RESPONSE"
  );
  const navEvidenceFresh = evidenceCheck?.result === "PASS";

  return {
    custodyVerified,
    navEvidenceFresh
  };
}

/**
 * Encode mandate inputs as 2-bit value for circuit.
 * Bit 0 = custodyVerified, Bit 1 = navEvidenceFresh
 * Returns 0x00-0x03 depending on which bits are set.
 */
export function encodeMandateInputs(inputs: MandateDecisionInputs): string {
  let value = 0;
  if (inputs.custodyVerified) value |= 0x01;
  if (inputs.navEvidenceFresh) value |= 0x02;
  return `0x0${value.toString(16)}`;
}

/**
 * Decode circuit output back to mandate decision.
 * Output bit = 1 means ALLOW, 0 means BLOCK.
 */
export function decodeCircuitOutput(output: string): MandateDecision {
  const value = parseInt(output, 16);
  return value === 1 ? "ALLOW" : "BLOCK";
}
