// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { DecisionReceipt, EconomicObject } from "@noema/economic-kernel";
import { evaluateSubjectMandate } from "../../capsule-replay/src/policy";
import { SUBJECT_MANDATE } from "../../capsule-replay/src/subject";
import { AS_OF_MS, CONSUMER_TAG } from "./labels";
import { verifyAsOf } from "./object-view";

export interface ConsumerDecision {
  label: string;
  decision: DecisionReceipt["decision"];
  reasonCodes: string[];
  readsRecordedStatus: string;
}

/**
 * CONSUMER: a portfolio manager's eligibility mandate reads the object. It uses the recorded status, the claims, and
 * a fresh verifier run. It is one reader. The object does not depend on it.
 */
export function portfolioMandateConsumer(object: EconomicObject): ConsumerDecision {
  const decision = evaluateSubjectMandate(object, verifyAsOf(object), SUBJECT_MANDATE, AS_OF_MS);
  return {
    label: `${CONSUMER_TAG}: portfolio mandate (eligibility rule for a custodied bond)`,
    decision: decision.decision,
    reasonCodes: decision.reasonCodes,
    readsRecordedStatus: object.status
  };
}
