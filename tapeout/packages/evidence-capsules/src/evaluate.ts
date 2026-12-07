import { canonicalJson } from "@noema/canonicalization";
import type { JsonValue } from "@noema/economic-kernel";
import type { CapsuleCriterionInput, CapsuleOutcome, TapeOutEvaluation } from "./types.js";

type Resolution = "MATCH" | "MISMATCH" | "UNRESOLVED";

function sameValue(left: JsonValue, right: JsonValue): boolean {
  try {
    return canonicalJson(left) === canonicalJson(right);
  } catch {
    return false;
  }
}

function contradictsItself(input: CapsuleCriterionInput): boolean {
  if (input.expected === undefined || input.observed === undefined) {
    return false;
  }
  const agree = sameValue(input.expected, input.observed);
  return (input.state === "MATCH" && !agree) || (input.state === "MISMATCH" && agree);
}

// A criterion settles only with evidence behind it, as Noema's verifier requires (EVIDENCE_PRESENCE). AI-inferred
// evidence cannot settle a criterion, as in Noema's verifier. A state that contradicts its own expected and observed
// values cannot settle one either.
function resolve(input: CapsuleCriterionInput): Resolution {
  if (input.authority === "AI_INFERENCE" || input.evidenceRefs.length === 0 || contradictsItself(input)) {
    return "UNRESOLVED";
  }
  if (input.state === "MATCH" || input.state === "MISMATCH") {
    return input.state;
  }
  return "UNRESOLVED";
}

export function evaluatePolicyInputs(
  inputs: readonly CapsuleCriterionInput[],
  evaluation: TapeOutEvaluation
): CapsuleOutcome {
  const resolutions = inputs.map(resolve);
  if (evaluation.state === "COMPLETED" && evaluation.supportsEquivalence === false) {
    return "NOT_EQUIVALENT";
  }
  if (resolutions.includes("MISMATCH")) {
    return "NOT_EQUIVALENT";
  }
  if (inputs.length === 0 || evaluation.state !== "COMPLETED" || evaluation.supportsEquivalence !== true) {
    return "INDETERMINATE";
  }
  return resolutions.every((resolution) => resolution === "MATCH") ? "EQUIVALENT" : "INDETERMINATE";
}
