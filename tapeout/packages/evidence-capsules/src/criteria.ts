import { canonicalJson } from "@noema/canonicalization";
import type {
  Claim,
  EconomicObject,
  EvidenceAuthority,
  JsonValue,
  Ref,
  VerificationCheck,
  VerificationReceipt
} from "@noema/economic-kernel";
import { buildEconomicObjectViewModel } from "@noema/noema-core";
import type { CapsuleCriterionInput, CapsuleCriterionState } from "./types.js";

export interface PolicyCriterion {
  criterionId: Ref;
  claimId: Ref;
  expected: JsonValue;
}

// Most severe first. A criterion reports the first failure in this order that its claim carries.
const SEVERITY_ORDER: readonly CapsuleCriterionState[] = ["REVOKED", "CONFLICTING", "MISSING", "STALE", "AMBIGUOUS"];

// Each failing or unresolved Noema check establishes the state it names. An unknown check type maps to AMBIGUOUS,
// so a check Noema adds later cannot settle a criterion by accident.
const CHECK_STATES = new Map<string, CapsuleCriterionState>([
  ["CLAIM_STATE", "REVOKED"],
  ["ATTESTATION_REVOCATION", "REVOKED"],
  ["EVIDENCE_CONFLICT", "CONFLICTING"],
  ["EVIDENCE_PRESENCE", "MISSING"],
  ["EVIDENCE_REFERENCE", "MISSING"],
  ["ATTESTATION_PRESENCE", "MISSING"],
  ["FRESHNESS", "STALE"],
  ["ATTESTATION_EXPIRY", "STALE"],
  ["INFERENCE_BOUNDARY", "AMBIGUOUS"],
  ["AUTHORITY_BOUNDARY", "AMBIGUOUS"],
  ["ATTESTOR_AUTHORITY", "AMBIGUOUS"],
  ["ATTESTATION_SIGNATURE", "AMBIGUOUS"],
  ["CONTENT_HASH", "AMBIGUOUS"]
]);

function claimStateFailure(state: Claim["state"]): CapsuleCriterionState | undefined {
  switch (state) {
    case "UNKNOWN":
      return "MISSING";
    case "CONFLICTING":
      return "CONFLICTING";
    case "REVOKED":
      return "REVOKED";
    case "STALE":
      return "STALE";
    case "INFERRED":
      return "AMBIGUOUS";
    default:
      return undefined;
  }
}

function failureStates(claim: Claim, checks: readonly VerificationCheck[]): CapsuleCriterionState[] {
  const states: CapsuleCriterionState[] = [];
  const fromClaim = claimStateFailure(claim.state);
  if (fromClaim !== undefined) {
    states.push(fromClaim);
  }
  for (const check of checks) {
    if (check.subject === claim.id && check.result !== "PASS") {
      states.push(CHECK_STATES.get(check.type) ?? "AMBIGUOUS");
    }
  }
  return states;
}

// A claim the Noema view model does not count as verified cannot settle a value comparison.
function valueState(criterion: PolicyCriterion, claim: Claim, verified: boolean): CapsuleCriterionState {
  if (!verified) {
    return "AMBIGUOUS";
  }
  return canonicalJson(criterion.expected) === canonicalJson(claim.value) ? "MATCH" : "MISMATCH";
}

// A criterion carries the most restrictive label among the evidence behind its claim. AI inference outranks demo data,
// and demo data outranks any other label, so one such item cannot hide behind a primary source.
const AUTHORITY_PRECEDENCE: readonly EvidenceAuthority[] = ["AI_INFERENCE", "DEMO_FIXTURE"];

function criterionAuthority(claim: Claim, object: EconomicObject): EvidenceAuthority | undefined {
  const labels = claim.evidenceRefs.flatMap((id) =>
    object.evidence.filter((item) => item.id === id).map((item) => item.authority)
  );
  return AUTHORITY_PRECEDENCE.find((label) => labels.includes(label)) ?? labels[0];
}

// Returns one input per criterion, in policy order. Verification and verified status come from Noema's verifier and
// view model; this function only maps their results onto criterion states.
export function deriveCriterionInputs(
  criteria: readonly PolicyCriterion[],
  object: EconomicObject,
  receipt: VerificationReceipt
): CapsuleCriterionInput[] {
  const verified = new Map(
    buildEconomicObjectViewModel(object, receipt).claims.map((claim) => [claim.id, claim.isVerified])
  );
  return criteria.map((criterion): CapsuleCriterionInput => {
    const claim = object.claims.find((item) => item.id === criterion.claimId);
    if (claim === undefined) {
      return { criterionId: criterion.criterionId, state: "MISSING", expected: criterion.expected, evidenceRefs: [] };
    }
    const failures = failureStates(claim, receipt.checks);
    const state =
      SEVERITY_ORDER.find((candidate) => failures.includes(candidate)) ??
      valueState(criterion, claim, verified.get(claim.id) === true);
    const authority = criterionAuthority(claim, object);
    return {
      criterionId: criterion.criterionId,
      state,
      expected: criterion.expected,
      observed: claim.value,
      evidenceRefs: [...claim.evidenceRefs],
      ...(authority === undefined ? {} : { authority })
    };
  });
}
