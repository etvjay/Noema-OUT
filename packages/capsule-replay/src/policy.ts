// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { evaluateMandate, POLICY_ENGINE_VERSION } from "@noema/noema-core";
import type { DecisionReceipt, EconomicObject, Mandate, VerificationReceipt } from "@noema/economic-kernel";
import { packBits } from "./netlist";

export const CUSTODY_RULE_ID = "rule:required-claim:collateral.custodied";
export const NAV_RULE_ID = "rule:required-evidence:API_RESPONSE";

/** Vendored evaluateMandate (noema-core) with the Phase 3 context. Not a re-implementation. */
export function evaluateSubjectMandate(
  object: EconomicObject,
  verification: VerificationReceipt,
  mandate: Mandate,
  nowMs: number
): DecisionReceipt {
  return evaluateMandate(object, verification, mandate, {
    nowMs,
    policyEngineVersion: POLICY_ENGINE_VERSION,
    allowConditionalOnWarnings: false
  });
}

export interface MandateInputs {
  /** Bit 0: the custody claim passed its required-claim check. */
  custodyVerified: boolean;
  /** Bit 1: the API_RESPONSE evidence passed its max-age check. */
  navEvidenceFresh: boolean;
}

/** Reads the two circuit input bits out of the mandate's policy checks. */
export function deriveMandateInputs(decision: DecisionReceipt): MandateInputs {
  const custody = decision.policyChecks.find((c) => c.ruleId === CUSTODY_RULE_ID);
  const nav = decision.policyChecks.find((c) => c.ruleId === NAV_RULE_ID);
  return {
    custodyVerified: custody?.result === "PASS",
    navEvidenceFresh: nav?.result === "PASS"
  };
}

/** Bit 0 = custodyVerified, bit 1 = navEvidenceFresh. Returns 0x00..0x03. */
export function encodeMandateInputs(inputs: MandateInputs): `0x${string}` {
  return packBits([inputs.custodyVerified, inputs.navEvidenceFresh]);
}
