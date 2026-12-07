import type { CapsuleCriterionInput } from "./types.js";

export type EvaluationInputReason =
  "SINGLE_CRITERION_REQUIRED" | "CRITERION_UNRESOLVED" | "VALUE_NOT_BOOLEAN" | "CRITERION_CONTRADICTS_VALUES";

export type EvaluationInput =
  { state: "READY"; input: `0x${string}` } | { state: "UNRESOLVED"; reason: EvaluationInputReason };

// The verified two-input circuit takes one criterion as two bits: the expected value is the high bit and the observed
// value is the low bit. Its output bit 0 means the two bits agree, and a policy must declare that as equivalence.
export function evaluationInputFor(inputs: readonly CapsuleCriterionInput[]): EvaluationInput {
  const [criterion, ...rest] = inputs;
  if (criterion === undefined || rest.length > 0) {
    return { state: "UNRESOLVED", reason: "SINGLE_CRITERION_REQUIRED" };
  }
  if (criterion.state !== "MATCH" && criterion.state !== "MISMATCH") {
    return { state: "UNRESOLVED", reason: "CRITERION_UNRESOLVED" };
  }
  if (typeof criterion.expected !== "boolean" || typeof criterion.observed !== "boolean") {
    return { state: "UNRESOLVED", reason: "VALUE_NOT_BOOLEAN" };
  }
  // A MATCH must have agreeing values and a MISMATCH differing ones. Anything else is a contradiction, not a result.
  const agree = criterion.expected === criterion.observed;
  if (agree !== (criterion.state === "MATCH")) {
    return { state: "UNRESOLVED", reason: "CRITERION_CONTRADICTS_VALUES" };
  }
  const bits = (criterion.expected ? 2 : 0) + (criterion.observed ? 1 : 0);
  return { state: "READY", input: `0x${bits.toString(16).padStart(2, "0")}` };
}
