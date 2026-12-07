import { describe, expect, it } from "vitest";
import { evaluationInputFor } from "./evaluation-input.js";
import type { CapsuleCriterionInput } from "./types.js";

function criterion(overrides: Partial<CapsuleCriterionInput> = {}): CapsuleCriterionInput {
  return {
    criterionId: "criterion:custody",
    state: "MATCH",
    expected: true,
    observed: true,
    evidenceRefs: ["ev:registry"],
    ...overrides
  };
}

describe("evaluationInputFor", () => {
  it("encodes a matched true criterion as its expected and observed bits", () => {
    expect(evaluationInputFor([criterion()])).toStrictEqual({ state: "READY", input: "0x03" });
  });

  it("encodes a matched false criterion as 0x00", () => {
    expect(evaluationInputFor([criterion({ expected: false, observed: false })])).toStrictEqual({
      state: "READY",
      input: "0x00"
    });
  });

  it("encodes a mismatch as bits that differ", () => {
    expect(evaluationInputFor([criterion({ state: "MISMATCH", observed: false })])).toStrictEqual({
      state: "READY",
      input: "0x02"
    });
  });

  it("leaves an unresolved criterion unevaluated", () => {
    expect(evaluationInputFor([criterion({ state: "MISSING" })])).toStrictEqual({
      state: "UNRESOLVED",
      reason: "CRITERION_UNRESOLVED"
    });
  });

  it("refuses a criterion whose value is not a boolean", () => {
    expect(evaluationInputFor([criterion({ expected: "2030-01-01", observed: "2030-01-01" })])).toStrictEqual({
      state: "UNRESOLVED",
      reason: "VALUE_NOT_BOOLEAN"
    });
  });

  it("refuses a MATCH whose expected and observed values differ", () => {
    expect(evaluationInputFor([criterion({ state: "MATCH", expected: true, observed: false })])).toStrictEqual({
      state: "UNRESOLVED",
      reason: "CRITERION_CONTRADICTS_VALUES"
    });
  });

  it("refuses a MISMATCH whose expected and observed values agree", () => {
    expect(evaluationInputFor([criterion({ state: "MISMATCH", expected: true, observed: true })])).toStrictEqual({
      state: "UNRESOLVED",
      reason: "CRITERION_CONTRADICTS_VALUES"
    });
  });

  it("requires exactly one criterion, the shape of the verified two-bit circuit", () => {
    expect(evaluationInputFor([])).toStrictEqual({ state: "UNRESOLVED", reason: "SINGLE_CRITERION_REQUIRED" });
    expect(evaluationInputFor([criterion(), criterion({ criterionId: "criterion:second" })])).toStrictEqual({
      state: "UNRESOLVED",
      reason: "SINGLE_CRITERION_REQUIRED"
    });
  });
});
