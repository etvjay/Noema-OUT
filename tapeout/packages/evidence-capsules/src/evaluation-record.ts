import { HASHING_VERSION, hashCanonical } from "@noema/canonicalization";
import type { Hex } from "@noema/economic-kernel";
import { evaluationInputFor } from "./evaluation-input.js";
import {
  EVALUATION_RESULT_DOMAIN,
  type CapsuleCriterionInput,
  type TapeOutEvaluation,
  type TapeOutEvaluationResult,
  type TapeOutIdentity
} from "./types.js";

// The root that records one completed evaluation. The adapter computes the same value when it reads the result.
export function evaluationResultRoot(result: TapeOutEvaluationResult): Hex {
  return hashCanonical({ domain: EVALUATION_RESULT_DOMAIN, hashingVersion: HASHING_VERSION, result });
}

// The circuit output supports equivalence when its bit equals the verdict's equivalence bit.
export function outputSupportsEquivalence(result: TapeOutEvaluationResult): boolean {
  return Number.parseInt(result.output.slice(2), 16) === result.verdict.equivalentOutput;
}

export interface EvaluationRecord {
  policy: { policyRef: string; inputSchemaRef: string };
  inputs: readonly CapsuleCriterionInput[];
  tapeout: TapeOutIdentity;
  evaluation: TapeOutEvaluation;
}

function sameIdentity(left: TapeOutIdentity, right: TapeOutIdentity): boolean {
  return (
    left.chainId === right.chainId &&
    left.processorAddress === right.processorAddress &&
    left.circuitId === right.circuitId &&
    left.containerAddress === right.containerAddress
  );
}

// Each message names one part of a completed evaluation that disagrees with its own result or with the capsule.
// Callers pass only structurally valid records.
export function evaluationRecordIssues(record: EvaluationRecord): string[] {
  const { evaluation } = record;
  if (evaluation.state !== "COMPLETED") {
    return [];
  }
  const { result } = evaluation;
  const issues: string[] = [];
  const recomputedRoot = evaluationResultRoot(result);
  if (evaluation.resultRoot !== recomputedRoot) {
    issues.push(`evaluation.resultRoot: recorded ${evaluation.resultRoot} does not match recomputed ${recomputedRoot}`);
  }
  const supports = outputSupportsEquivalence(result);
  if (evaluation.supportsEquivalence !== supports) {
    issues.push(
      `evaluation.supportsEquivalence: recorded ${evaluation.supportsEquivalence} but output ${result.output} and verdict ${result.verdict.equivalentOutput} give ${supports}`
    );
  }
  if (result.policyRef !== record.policy.policyRef) {
    issues.push(
      `evaluation.result.policyRef: ${result.policyRef} does not match the capsule policy ${record.policy.policyRef}`
    );
  }
  if (result.inputSchemaRef !== record.policy.inputSchemaRef) {
    issues.push(
      `evaluation.result.inputSchemaRef: ${result.inputSchemaRef} does not match the capsule input schema ${record.policy.inputSchemaRef}`
    );
  }
  if (!sameIdentity(result.identity, record.tapeout)) {
    issues.push("evaluation.result.identity: does not match the capsule TapeOut identity");
  }
  // Only a single boolean criterion has a defined circuit input. For any other inputs the input is not checked here.
  const encoded = evaluationInputFor(record.inputs);
  if (encoded.state === "READY" && result.input !== encoded.input) {
    issues.push(`evaluation.result.input: ${result.input} does not encode the criterion, which is ${encoded.input}`);
  }
  return issues;
}
