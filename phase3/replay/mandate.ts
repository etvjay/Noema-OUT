// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { DecisionReceipt, EconomicObject, Mandate, MandateDecision, PolicyCheck, VerificationReceipt } from "@noema/economic-kernel";

/*
 * Independent re-implementation of the seven mandate rules and the decision rule of the vendored
 * noema-core evaluateMandate (mandate.ts). Written from that source. It does not import it.
 */

const RULE_VERIFICATION = "rule:verification:status";
const RULE_OBJECT = "rule:object:state";
const RULE_PROHIBITED = "rule:asset-class:prohibited";
const RULE_ALLOWED = "rule:asset-class:allowed";
const DEAD_STATES = ["REVOKED", "CONFLICTING", "INSUFFICIENT_EVIDENCE"];

function mk(
  ruleId: string,
  result: PolicyCheck["result"],
  claimRefs: string[],
  evidenceRefs: string[],
  reasonCode: string
): PolicyCheck {
  return { ruleId, result, claimRefs, evidenceRefs, reasonCode };
}

function validityRule(mandate: Mandate, nowMs: number): PolicyCheck {
  const expired = mandate.expiresAt !== undefined && nowMs > mandate.expiresAt;
  return expired
    ? mk("rule:mandate:validity", "FAIL", [], [], "MANDATE_EXPIRED")
    : mk("rule:mandate:validity", "PASS", [], [], "MANDATE_ACTIVE");
}

function verificationRule(v: VerificationReceipt): PolicyCheck {
  const claimRefs = v.checks.map((c) => c.subject);
  const evidenceRefs = v.checks.flatMap((c) => c.evidence);
  if (v.overallStatus === "FAIL") return mk(RULE_VERIFICATION, "FAIL", claimRefs, evidenceRefs, "VERIFICATION_FAILED");
  if (v.overallStatus === "UNRESOLVED") {
    return mk(RULE_VERIFICATION, "UNRESOLVED", claimRefs, evidenceRefs, "VERIFICATION_UNRESOLVED");
  }
  return mk(RULE_VERIFICATION, "PASS", [], [], "VERIFICATION_PASSED");
}

function objectStateRule(o: EconomicObject): PolicyCheck {
  const claimRefs = o.claims.map((c) => c.id);
  const evidenceRefs = o.evidence.map((e) => e.id);
  if (DEAD_STATES.includes(o.status)) {
    return mk(RULE_OBJECT, "FAIL", claimRefs, evidenceRefs, `OBJECT_STATUS_${o.status}`);
  }
  if (o.status === "STALE") return mk(RULE_OBJECT, "FAIL", claimRefs, evidenceRefs, "OBJECT_STATUS_STALE");
  if (o.status === "PARTIALLY_RESOLVED") {
    return mk(RULE_OBJECT, "UNRESOLVED", claimRefs, evidenceRefs, "OBJECT_PARTIALLY_RESOLVED");
  }
  return mk(RULE_OBJECT, "PASS", [], [], "OBJECT_RESOLVED");
}

function prohibitedRule(o: EconomicObject, m: Mandate): PolicyCheck {
  const ref = [o.classification.claimRef];
  if (m.prohibitedAssetClasses.includes(o.classification.primary)) {
    return mk(RULE_PROHIBITED, "FAIL", ref, [], "PROHIBITED_ASSET_CLASS");
  }
  return mk(RULE_PROHIBITED, "PASS", ref, [], "NOT_PROHIBITED");
}

function allowedRule(o: EconomicObject, m: Mandate): PolicyCheck {
  const ref = [o.classification.claimRef];
  const isAllowed =
    m.allowedAssetClasses.includes(o.classification.primary) ||
    o.classification.secondary.some((s) => m.allowedAssetClasses.includes(s));
  return isAllowed
    ? mk(RULE_ALLOWED, "PASS", ref, [], "ASSET_CLASS_ALLOWED")
    : mk(RULE_ALLOWED, "FAIL", ref, [], "ASSET_CLASS_NOT_ALLOWED");
}

function requiredClaimRule(
  o: EconomicObject,
  req: Mandate["requiredClaims"][number]
): { check: PolicyCheck; supported: string | undefined } {
  const ruleId = `rule:required-claim:${req.property}`;
  const upper = req.property.toUpperCase();
  const match = o.claims.find((c) => c.property === req.property);
  if (match === undefined) {
    return { check: mk(ruleId, "FAIL", [], [], `MISSING_REQUIRED_CLAIM_${upper}`), supported: undefined };
  }
  if (match.state !== req.requiredState) {
    const result: PolicyCheck["result"] = match.state === "INFERRED" ? "UNRESOLVED" : "FAIL";
    return {
      check: mk(ruleId, result, [match.id], match.evidenceRefs, `CLAIM_STATE_MISMATCH_${upper}`),
      supported: undefined
    };
  }
  return {
    check: mk(ruleId, "PASS", [match.id], match.evidenceRefs, `REQUIRED_CLAIM_${upper}_SATISFIED`),
    supported: match.id
  };
}

function requiredEvidenceRule(o: EconomicObject, req: Mandate["requiredEvidence"][number], nowMs: number): PolicyCheck {
  const ruleId = `rule:required-evidence:${req.type}`;
  const matches = o.evidence.filter((e) => e.type === req.type);
  if (matches.length === 0) return mk(ruleId, "FAIL", [], [], `MISSING_REQUIRED_EVIDENCE_${req.type}`);
  const maxAge = req.maxAgeMs;
  const aged = maxAge === undefined ? true : matches.every((e) => nowMs - e.observedAt <= maxAge);
  const ids = matches.map((e) => e.id);
  if (!aged) return mk(ruleId, "FAIL", [], ids, `EVIDENCE_AGE_EXCEEDED_${req.type}`);
  return mk(ruleId, "PASS", [], ids, `REQUIRED_EVIDENCE_${req.type}_SATISFIED`);
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

/** Re-derives the full decision receipt. Field set and order rules match evaluateMandate. */
export function replayDecision(
  o: EconomicObject,
  v: VerificationReceipt,
  m: Mandate,
  nowMs: number,
  policyEngineVersion: string
): DecisionReceipt {
  const supporting: string[] = [];
  const checks: PolicyCheck[] = [validityRule(m, nowMs), verificationRule(v), objectStateRule(o), prohibitedRule(o, m)];
  if (m.allowedAssetClasses.length > 0) {
    const allowed = allowedRule(o, m);
    checks.push(allowed);
    if (allowed.result === "PASS") supporting.push(o.classification.claimRef);
  }
  for (const req of m.requiredClaims) {
    const r = requiredClaimRule(o, req);
    checks.push(r.check);
    if (r.supported !== undefined) supporting.push(r.supported);
  }
  for (const req of m.requiredEvidence) {
    checks.push(requiredEvidenceRule(o, req, nowMs));
  }
  let decision: MandateDecision = "ALLOW";
  if (checks.some((c) => c.result === "FAIL")) {
    decision = "BLOCK";
  } else if (checks.some((c) => c.result === "UNRESOLVED")) {
    decision = "CONDITIONAL";
  }
  return {
    id: `decision:${m.id}:${o.id}:v${o.version}`,
    objectId: o.id,
    objectVersion: o.version,
    mandateId: m.id,
    mandateVersion: m.version,
    decision,
    reasonCodes: unique(checks.map((c) => c.reasonCode)),
    policyChecks: checks,
    supportingClaims: unique(supporting),
    evidenceRoot: v.evidenceRoot,
    verificationReceiptRef: v.id,
    policyEngineVersion,
    createdAt: nowMs
  };
}
