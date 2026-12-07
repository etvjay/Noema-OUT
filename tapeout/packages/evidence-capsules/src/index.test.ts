import { computeRoots, HASHING_VERSION, hashCanonical } from "@noema/canonicalization";
import type { Attestation, EconomicObject, Evidence } from "@noema/economic-kernel";
import { describe, expect, it, vi } from "vitest";
import {
  buildEvidenceCapsule,
  computeEvidenceCapsuleRoot,
  evaluatePolicyInputs,
  evidenceCapsuleSchema,
  FACTORY_PROVENANCE_LABEL,
  verifyEvidenceCapsule,
  type CapsuleCriterionInput,
  type CapsuleCriterionState,
  type EvidenceCapsule,
  type EvidenceCapsulePayload,
  type TapeOutEvaluation,
  type TapeOutEvaluationResult
} from "./index.js";

const hex32 = (byte: string): string => `0x${byte.repeat(32)}`;
const FIXTURE_PROCESSOR = "0xf70d1ed4f62cf3780157b0b421b7e2f45bd0991c";
const FIXTURE_CONTAINER = `0x${"11".repeat(20)}`;
// Replay re-runs Noema at this time, so every fixture capsule is verified at the same moment.
const VERIFIED_AT = 1700000004000;

function fixtureEvidence(): Evidence {
  return {
    id: "ev:issuer-filing",
    type: "FILING",
    source: "src:issuer",
    contentHash: hex32("ab"),
    observedAt: 1700000000000,
    fetchedAt: 1700000001000,
    authority: "PRIMARY_SOURCE",
    metadata: { form: "10-K" }
  };
}

function fixtureObject(overrides: Partial<EconomicObject> = {}): EconomicObject {
  return {
    id: "obj:bond-1",
    version: 1,
    classification: { primary: "BOND", secondary: [], confidence: 0.9, claimRef: "claim:class" },
    identifiers: [],
    representations: [],
    relationships: [],
    parties: [],
    rights: [],
    obligations: [],
    restrictions: [],
    economics: { asOf: 1700000000000, values: {}, claimRefs: [] },
    claims: [],
    evidence: [fixtureEvidence()],
    attestations: [],
    exceptions: [],
    provenance: { edges: [] },
    verification: { status: "PASS", verifierVersion: "noema-verifier-v1", checks: [] },
    status: "RESOLVED",
    createdAt: 1700000002000,
    updatedAt: 1700000003000,
    ...overrides
  };
}

function criterion(
  criterionId: string,
  state: CapsuleCriterionState,
  extra: Partial<CapsuleCriterionInput> = {}
): CapsuleCriterionInput {
  return { criterionId, state, evidenceRefs: ["ev:issuer-filing"], ...extra };
}

const matchInput = criterion("criterion:maturity-date", "MATCH", {
  expected: "2030-01-01",
  observed: "2030-01-01",
  authority: "PRIMARY_SOURCE"
});
const secondMatch = criterion("criterion:issuer", "MATCH", {
  expected: "issuer:acme",
  observed: "issuer:acme"
});

const fixtureTapeOut = {
  chainId: 196,
  processorAddress: FIXTURE_PROCESSOR,
  circuitId: "circuit:1",
  containerAddress: FIXTURE_CONTAINER
};

const fixtureResult: TapeOutEvaluationResult = {
  policyRef: "policy:bond-equivalence-v1",
  inputSchemaRef: "schema:bond-inputs-v1",
  input: "0x03",
  output: "0x01",
  verdict: { equivalentOutput: 1 },
  identity: fixtureTapeOut
};

// The root a correct adapter records for a result. It is computed here, not by the package under test.
function rootOf(result: TapeOutEvaluationResult): string {
  return hashCanonical({ domain: "tapeout:evaluation-result:v1", hashingVersion: HASHING_VERSION, result });
}

type CompletedEvaluation = Extract<TapeOutEvaluation, { state: "COMPLETED" }>;

function completed(result: TapeOutEvaluationResult, supportsEquivalence: boolean): CompletedEvaluation {
  return { state: "COMPLETED", result, resultRoot: rootOf(result), supportsEquivalence };
}

const positiveEvaluation = completed(fixtureResult, true);
const negativeEvaluation = completed({ ...fixtureResult, output: "0x00" }, false);
const unavailableEvaluation: TapeOutEvaluation = {
  state: "UNAVAILABLE",
  reason: "public read endpoint did not respond"
};

function payloadFor(overrides: Partial<EvidenceCapsulePayload> = {}): EvidenceCapsulePayload {
  const roots = computeRoots(fixtureObject());
  return {
    schemaVersion: "evidence-capsule/v2",
    object: {
      id: "obj:bond-1",
      version: 1,
      objectRoot: roots.objectRoot,
      evidenceRoot: roots.evidenceRoot
    },
    policy: { policyRef: "policy:bond-equivalence-v1", inputSchemaRef: "schema:bond-inputs-v1" },
    inputs: [matchInput, secondMatch],
    evaluation: positiveEvaluation,
    outcome: "EQUIVALENT",
    tapeout: fixtureTapeOut,
    ...overrides
  };
}

function capsuleFor(overrides: Partial<EvidenceCapsulePayload> = {}): EvidenceCapsule {
  return buildEvidenceCapsule(payloadFor(overrides), { object: fixtureObject(), nowMs: VERIFIED_AT });
}

function refOf(object: EconomicObject): EvidenceCapsulePayload["object"] {
  const roots = computeRoots(object);
  return { id: object.id, version: object.version, objectRoot: roots.objectRoot, evidenceRoot: roots.evidenceRoot };
}

// A capsule that names the given object, so the object is the one the builder verifies.
function capsuleOf(object: EconomicObject): EvidenceCapsule {
  return buildEvidenceCapsule(payloadFor({ object: refOf(object) }), { object, nowMs: VERIFIED_AT });
}

function parses(raw: unknown): boolean {
  return evidenceCapsuleSchema.safeParse(raw).success;
}

describe("evidence capsule schema", () => {
  it("accepts a capsule built from a valid payload", () => {
    expect(parses(capsuleFor())).toBe(true);
  });

  it("rejects unknown keys at the top level and in nested records", () => {
    const capsule = capsuleFor();
    expect(parses({ ...capsule, notes: "not part of v1" })).toBe(false);
    expect(parses({ ...capsule, object: { ...capsule.object, extra: 1 } })).toBe(false);
    expect(parses({ ...capsule, tapeout: { ...capsule.tapeout, extra: 1 } })).toBe(false);
    expect(parses({ ...capsule, inputs: [{ ...matchInput, extra: 1 }] })).toBe(false);
  });

  it("rejects malformed references", () => {
    const capsule = capsuleFor();
    expect(parses({ ...capsule, policy: { ...capsule.policy, policyRef: "" } })).toBe(false);
    expect(parses({ ...capsule, inputs: [{ ...matchInput, criterionId: "" }] })).toBe(false);
    expect(parses({ ...capsule, inputs: [{ ...matchInput, evidenceRefs: [""] }] })).toBe(false);
    expect(parses({ ...capsule, tapeout: { ...capsule.tapeout, circuitId: "" } })).toBe(false);
  });

  it("rejects malformed roots and hex values", () => {
    const capsule = capsuleFor();
    expect(parses({ ...capsule, object: { ...capsule.object, objectRoot: "0x1234" } })).toBe(false);
    expect(parses({ ...capsule, object: { ...capsule.object, evidenceRoot: hex32("AB") } })).toBe(false);
    expect(parses({ ...capsule, capsuleRoot: "not-hex" })).toBe(false);
    expect(parses({ ...capsule, predecessorRoot: `0x${"zz".repeat(32)}` })).toBe(false);
    expect(parses({ ...capsule, evaluation: { ...positiveEvaluation, resultRoot: "0xabc" } })).toBe(false);
  });

  it("rejects an invalid chain identity", () => {
    const capsule = capsuleFor();
    for (const chainId of [0, -196, 1.5, Number.NaN, "196"]) {
      expect(parses({ ...capsule, tapeout: { ...capsule.tapeout, chainId } })).toBe(false);
    }
    expect(parses({ ...capsule, tapeout: { ...capsule.tapeout, processorAddress: "0x1234" } })).toBe(false);
    expect(parses({ ...capsule, tapeout: { ...capsule.tapeout, containerAddress: `0x${"AA".repeat(20)}` } })).toBe(
      false
    );
  });

  it("rejects invalid outcome values", () => {
    const capsule = capsuleFor();
    expect(parses({ ...capsule, outcome: "PASS" })).toBe(false);
    expect(parses({ ...capsule, outcome: "equivalent" })).toBe(false);
  });

  it("rejects unknown criterion states and duplicate criterion identifiers", () => {
    const capsule = capsuleFor();
    expect(parses({ ...capsule, inputs: [{ ...matchInput, state: "VERIFIED" }] })).toBe(false);
    expect(parses({ ...capsule, inputs: [matchInput, { ...matchInput, state: "MISSING" }] })).toBe(false);
  });

  it("rejects an unknown schema version", () => {
    expect(parses({ ...capsuleFor(), schemaVersion: "evidence-capsule/v3" })).toBe(false);
  });

  it("rejects evaluation results outside the evaluation circuit's bit widths", () => {
    const capsule = capsuleFor();
    for (const input of ["0x04", "0x3", "0x1f"]) {
      expect(parses({ ...capsule, evaluation: completed({ ...fixtureResult, input }, true) })).toBe(false);
    }
    expect(parses({ ...capsule, evaluation: completed({ ...fixtureResult, output: "0x02" }, false) })).toBe(false);
  });

  it("rejects a completed evaluation whose result is missing fields, without throwing", () => {
    const capsule = capsuleFor();
    const malformed = {
      state: "COMPLETED",
      result: { output: "0x01" },
      resultRoot: capsule.capsuleRoot,
      supportsEquivalence: true
    };
    expect(parses({ ...capsule, evaluation: malformed })).toBe(false);
  });
});

describe("evaluatePolicyInputs", () => {
  it("returns EQUIVALENT when every criterion matches and TapeOut supports equivalence", () => {
    expect(evaluatePolicyInputs([matchInput, secondMatch], positiveEvaluation)).toBe("EQUIVALENT");
  });

  it("returns NOT_EQUIVALENT for a known criterion mismatch", () => {
    expect(evaluatePolicyInputs([matchInput, criterion("criterion:issuer", "MISMATCH")], positiveEvaluation)).toBe(
      "NOT_EQUIVALENT"
    );
  });

  it("returns NOT_EQUIVALENT for a completed negative TapeOut result even when every criterion matches", () => {
    expect(evaluatePolicyInputs([matchInput, secondMatch], negativeEvaluation)).toBe("NOT_EQUIVALENT");
  });

  it("keeps a known mismatch dominant over missing and conflicting criteria", () => {
    const inputs = [
      criterion("criterion:a", "MISMATCH"),
      criterion("criterion:b", "MISSING"),
      criterion("criterion:c", "CONFLICTING")
    ];
    expect(evaluatePolicyInputs(inputs, positiveEvaluation)).toBe("NOT_EQUIVALENT");
  });

  it("keeps a known mismatch dominant over an unavailable TapeOut evaluation", () => {
    expect(evaluatePolicyInputs([criterion("criterion:a", "MISMATCH")], unavailableEvaluation)).toBe("NOT_EQUIVALENT");
  });

  it.each(["MISSING", "CONFLICTING", "STALE", "REVOKED", "AMBIGUOUS"] as const)(
    "returns INDETERMINATE for an unresolved %s criterion",
    (state) => {
      const inputs = [matchInput, criterion("criterion:unresolved", state)];
      expect(evaluatePolicyInputs(inputs, positiveEvaluation)).toBe("INDETERMINATE");
    }
  );

  it("returns INDETERMINATE when the TapeOut evaluation is unavailable", () => {
    expect(evaluatePolicyInputs([matchInput, secondMatch], unavailableEvaluation)).toBe("INDETERMINATE");
  });

  it("returns INDETERMINATE for empty inputs even with a positive TapeOut result", () => {
    expect(evaluatePolicyInputs([], positiveEvaluation)).toBe("INDETERMINATE");
  });

  it("treats a non-boolean supportsEquivalence as unresolved", () => {
    const malformed = { ...positiveEvaluation, supportsEquivalence: "true" } as unknown as TapeOutEvaluation;
    expect(evaluatePolicyInputs([matchInput], malformed)).toBe("INDETERMINATE");
  });

  it("does not let a DEMO_FIXTURE label change the outcome", () => {
    const labelled = (input: CapsuleCriterionInput): CapsuleCriterionInput => ({
      ...input,
      authority: "DEMO_FIXTURE"
    });
    const cases: Array<[CapsuleCriterionInput[], TapeOutEvaluation]> = [
      [[matchInput, secondMatch], positiveEvaluation],
      [[criterion("criterion:a", "MISMATCH")], positiveEvaluation],
      [[criterion("criterion:a", "STALE")], positiveEvaluation]
    ];
    for (const [inputs, evaluation] of cases) {
      expect(evaluatePolicyInputs(inputs.map(labelled), evaluation)).toBe(evaluatePolicyInputs(inputs, evaluation));
    }
    expect(evaluatePolicyInputs([matchInput, secondMatch].map(labelled), positiveEvaluation)).toBe("EQUIVALENT");
  });

  it("does not let expected or observed values turn an unresolved criterion into a match", () => {
    const unresolved = criterion("criterion:issuer", "MISSING", {
      expected: "issuer:acme",
      observed: "issuer:acme"
    });
    expect(evaluatePolicyInputs([unresolved], positiveEvaluation)).toBe("INDETERMINATE");
  });

  it("does not let AI inference establish a match", () => {
    const aiMatch = criterion("criterion:ai", "MATCH", { authority: "AI_INFERENCE" });
    expect(evaluatePolicyInputs([matchInput, aiMatch], positiveEvaluation)).toBe("INDETERMINATE");
  });

  it("does not let AI inference establish a mismatch", () => {
    const aiMismatch = criterion("criterion:ai", "MISMATCH", { authority: "AI_INFERENCE" });
    expect(evaluatePolicyInputs([matchInput, aiMismatch], positiveEvaluation)).toBe("INDETERMINATE");
  });

  it("treats a MATCH whose expected and observed values differ as unresolved", () => {
    const contradicted = criterion("criterion:maturity-date", "MATCH", {
      expected: "2030-01-01",
      observed: "2030-01-02"
    });
    expect(evaluatePolicyInputs([contradicted], positiveEvaluation)).toBe("INDETERMINATE");
  });

  it("treats a MISMATCH whose expected and observed values agree as unresolved", () => {
    const contradicted = criterion("criterion:issuer", "MISMATCH", {
      expected: "issuer:acme",
      observed: "issuer:acme"
    });
    expect(evaluatePolicyInputs([contradicted], positiveEvaluation)).toBe("INDETERMINATE");
  });

  it("compares expected and observed JSON by canonical form, not key order", () => {
    const reordered = criterion("criterion:terms", "MATCH", {
      expected: { currency: "USD", amount: 10 },
      observed: { amount: 10, currency: "USD" }
    });
    expect(evaluatePolicyInputs([reordered], positiveEvaluation)).toBe("EQUIVALENT");
  });

  it("keeps a completed negative TapeOut result dominant over unresolved criteria", () => {
    const missing = criterion("criterion:issuer", "MISSING");
    expect(evaluatePolicyInputs([matchInput, missing], negativeEvaluation)).toBe("NOT_EQUIVALENT");
  });
});

describe("evaluation records", () => {
  // Recomputes the capsule root after a change, so only that change can make verification fail.
  function rerooted(capsule: EvidenceCapsule): EvidenceCapsule {
    return { ...capsule, capsuleRoot: computeEvidenceCapsuleRoot(capsule) };
  }

  it("treats a MATCH without evidence references as unresolved", () => {
    const unsupported = criterion("criterion:issuer", "MATCH", {
      expected: "issuer:acme",
      observed: "issuer:acme",
      evidenceRefs: []
    });
    expect(evaluatePolicyInputs([unsupported], positiveEvaluation)).toBe("INDETERMINATE");
  });

  it("treats a MISMATCH without evidence references as unresolved", () => {
    const unsupported = criterion("criterion:issuer", "MISMATCH", { evidenceRefs: [] });
    expect(evaluatePolicyInputs([unsupported], positiveEvaluation)).toBe("INDETERMINATE");
  });

  it("refuses to build a capsule that records EQUIVALENT for a MATCH without evidence", () => {
    const unsupported = criterion("criterion:issuer", "MATCH", {
      expected: "issuer:acme",
      observed: "issuer:acme",
      evidenceRefs: []
    });
    expect(() => capsuleFor({ inputs: [unsupported], outcome: "EQUIVALENT" })).toThrow(/does not match/);
  });

  it("fails a capsule whose recorded result root does not follow from its result", () => {
    const forged = rerooted({ ...capsuleFor(), evaluation: { ...positiveEvaluation, resultRoot: hex32("ef") } });
    expect(verifyEvidenceCapsule(forged, { object: fixtureObject() }).state).toBe("FAIL");
  });

  it("fails a capsule whose supportsEquivalence contradicts the output in its result", () => {
    const contradicted = completed({ ...fixtureResult, output: "0x00" }, true);
    const forged = rerooted({ ...capsuleFor(), evaluation: contradicted });
    expect(verifyEvidenceCapsule(forged, { object: fixtureObject() }).state).toBe("FAIL");
  });

  it("fails a completed evaluation whose input bits do not encode its single criterion", () => {
    const single = criterion("criterion:issuer", "MATCH", { expected: true, observed: true });
    const misencoded = completed({ ...fixtureResult, input: "0x00" }, true);
    const forged = rerooted({ ...capsuleFor(), inputs: [single], evaluation: misencoded });
    expect(verifyEvidenceCapsule(forged, { object: fixtureObject() }).state).toBe("FAIL");
  });

  it("fails a completed evaluation whose result names another policy", () => {
    const foreign = completed({ ...fixtureResult, policyRef: "policy:other" }, true);
    const forged = rerooted({ ...capsuleFor(), evaluation: foreign });
    expect(verifyEvidenceCapsule(forged, { object: fixtureObject() }).state).toBe("FAIL");
  });

  it("fails a completed evaluation whose result names another TapeOut identity", () => {
    const foreign = completed({ ...fixtureResult, identity: { ...fixtureTapeOut, chainId: 1952 } }, true);
    const forged = rerooted({ ...capsuleFor(), evaluation: foreign });
    expect(verifyEvidenceCapsule(forged, { object: fixtureObject() }).state).toBe("FAIL");
  });

  it("does not build a capsule whose evaluation record is internally inconsistent", () => {
    const contradicted = completed({ ...fixtureResult, output: "0x00" }, true);
    expect(() => capsuleFor({ evaluation: contradicted, outcome: "EQUIVALENT" })).toThrow();
  });
});

describe("capsule roots and replay", () => {
  it("reproduces the same root from identical payloads", () => {
    const first = capsuleFor();
    const second = capsuleFor();
    expect(second.capsuleRoot).toBe(first.capsuleRoot);
    expect(computeEvidenceCapsuleRoot(first)).toBe(first.capsuleRoot);
  });

  const alterations: Array<[string, (capsule: EvidenceCapsule) => EvidenceCapsule]> = [
    ["an input", (capsule) => ({ ...capsule, inputs: [{ ...matchInput, evidenceRefs: ["ev:other"] }, secondMatch] })],
    [
      "the evaluation result",
      (capsule) => ({ ...capsule, evaluation: { ...positiveEvaluation, result: { ...fixtureResult, output: "0x00" } } })
    ],
    ["the policy reference", (capsule) => ({ ...capsule, policy: { ...capsule.policy, policyRef: "policy:v2" } })],
    ["the chain identity", (capsule) => ({ ...capsule, tapeout: { ...capsule.tapeout, chainId: 1952 } })],
    ["the circuit identity", (capsule) => ({ ...capsule, tapeout: { ...capsule.tapeout, circuitId: "circuit:2" } })],
    ["the predecessor", (capsule) => ({ ...capsule, predecessorRoot: hex32("ee") })],
    ["the object root", (capsule) => ({ ...capsule, object: { ...capsule.object, objectRoot: hex32("01") } })],
    [
      "the object evidence root",
      (capsule) => ({ ...capsule, object: { ...capsule.object, evidenceRoot: hex32("02") } })
    ],
    ["the object id", (capsule) => ({ ...capsule, object: { ...capsule.object, id: "obj:bond-2" } })],
    ["the object version", (capsule) => ({ ...capsule, object: { ...capsule.object, version: 2 } })],
    [
      "the processor address",
      (capsule) => ({ ...capsule, tapeout: { ...capsule.tapeout, processorAddress: `0x${"22".repeat(20)}` } })
    ],
    [
      "the container address",
      (capsule) => ({ ...capsule, tapeout: { ...capsule.tapeout, containerAddress: `0x${"22".repeat(20)}` } })
    ]
  ];

  it.each(alterations)("changes the root when %s changes", (label, alter) => {
    const capsule = capsuleFor();
    expect(computeEvidenceCapsuleRoot(alter(capsule))).not.toBe(capsule.capsuleRoot);
  });

  it("rejects a recorded outcome that differs from the recomputed outcome", () => {
    expect(() => capsuleFor({ inputs: [criterion("criterion:issuer", "MISSING")], outcome: "EQUIVALENT" })).toThrow(
      /does not match/
    );
  });

  it("verifies a genesis capsule against its supplied object", () => {
    expect(verifyEvidenceCapsule(capsuleFor(), { object: fixtureObject() })).toEqual({
      state: "PASS",
      issues: []
    });
  });

  it("fails when the supplied object's evidence differs from the capsule roots", () => {
    const changed = fixtureObject({
      evidence: [{ ...fixtureEvidence(), contentHash: hex32("ff") }]
    });
    const result = verifyEvidenceCapsule(capsuleFor(), { object: changed });
    expect(result.state).toBe("FAIL");
    expect(result.issues.join(" ")).toMatch(/evidenceRoot/);
    expect(result.issues.join(" ")).toMatch(/objectRoot/);
  });

  it("fails when the supplied object id or version differs from the capsule", () => {
    expect(verifyEvidenceCapsule(capsuleFor(), { object: fixtureObject({ id: "obj:other" }) }).state).toBe("FAIL");
    expect(verifyEvidenceCapsule(capsuleFor(), { object: fixtureObject({ version: 2 }) }).state).toBe("FAIL");
  });

  it("fails when a capsule root field is tampered without recomputing the capsule root", () => {
    const capsule = capsuleFor();
    const tampered = { ...capsule, object: { ...capsule.object, objectRoot: hex32("ef") } };
    const result = verifyEvidenceCapsule(tampered, { object: fixtureObject() });
    expect(result.state).toBe("FAIL");
    expect(result.issues.join(" ")).toMatch(/capsuleRoot/);
  });

  it("fails when the outcome is changed and the capsule root is recomputed", () => {
    const honest = capsuleFor({ inputs: [criterion("criterion:issuer", "MISSING")], outcome: "INDETERMINATE" });
    const forged = { ...honest, outcome: "EQUIVALENT" as const };
    const forgedWithRoot = { ...forged, capsuleRoot: computeEvidenceCapsuleRoot(forged) };
    const result = verifyEvidenceCapsule(forgedWithRoot, { object: fixtureObject() });
    expect(result.state).toBe("FAIL");
    expect(result.issues.join(" ")).toMatch(/outcome/);
  });

  it("is INDETERMINATE without the object and never PASS", () => {
    const result = verifyEvidenceCapsule(capsuleFor(), {});
    expect(result.state).toBe("INDETERMINATE");
    expect(result.issues.join(" ")).toMatch(/object not supplied/);
  });

  it("is INDETERMINATE when a linked predecessor is required but absent", () => {
    const genesis = capsuleFor();
    const successor = capsuleFor({ predecessorRoot: genesis.capsuleRoot });
    const result = verifyEvidenceCapsule(successor, { object: fixtureObject() });
    expect(result.state).toBe("INDETERMINATE");
    expect(result.issues.join(" ")).toMatch(/predecessor required/);
  });

  it("fails when the supplied predecessor is not the linked capsule", () => {
    const successor = capsuleFor({ predecessorRoot: capsuleFor().capsuleRoot });
    const other = capsuleFor({ inputs: [criterion("criterion:issuer", "MISSING")], outcome: "INDETERMINATE" });
    const result = verifyEvidenceCapsule(successor, { object: fixtureObject(), predecessor: other });
    expect(result.state).toBe("FAIL");
    expect(result.issues.join(" ")).toMatch(/predecessor/);
  });

  it("fails when the predecessor contents were altered after linking", () => {
    const genesis = capsuleFor();
    const successor = capsuleFor({ predecessorRoot: genesis.capsuleRoot });
    const altered = { ...genesis, evaluation: negativeEvaluation, outcome: "NOT_EQUIVALENT" as const };
    const result = verifyEvidenceCapsule(successor, { object: fixtureObject(), predecessor: altered });
    expect(result.state).toBe("FAIL");
    expect(result.issues.join(" ")).toMatch(/predecessor/);
  });

  it("does not mutate the capsule or predecessor while verifying", () => {
    const genesis = capsuleFor();
    const successor = capsuleFor({ predecessorRoot: genesis.capsuleRoot });
    const before = JSON.stringify([genesis, successor]);
    verifyEvidenceCapsule(successor, { object: fixtureObject(), predecessor: genesis });
    expect(JSON.stringify([genesis, successor])).toBe(before);
  });

  it("reports a malformed capsule as FAIL without throwing", () => {
    expect(verifyEvidenceCapsule({ schemaVersion: "evidence-capsule/v1" }, {})).toMatchObject({ state: "FAIL" });
  });

  it("fails closed when the supplied object cannot be canonicalized", () => {
    const result = verifyEvidenceCapsule(capsuleFor(), {
      object: { id: "obj:bond-1" } as unknown as EconomicObject
    });
    expect(result.state).toBe("FAIL");
  });

  it("fails when a predecessor is supplied for a genesis capsule", () => {
    const genesis = capsuleFor();
    const other = capsuleFor({ inputs: [criterion("criterion:issuer", "MISSING")], outcome: "INDETERMINATE" });
    const result = verifyEvidenceCapsule(genesis, { object: fixtureObject(), predecessor: other });
    expect(result.state).toBe("FAIL");
    expect(result.issues.join(" ")).toMatch(/predecessor/);
  });

  it("fails when the linked predecessor belongs to a different object", () => {
    const otherCapsule = capsuleOf(fixtureObject({ id: "obj:bond-2" }));
    const successor = capsuleFor({ predecessorRoot: otherCapsule.capsuleRoot });
    const result = verifyEvidenceCapsule(successor, { object: fixtureObject(), predecessor: otherCapsule });
    expect(result.state).toBe("FAIL");
    expect(result.issues.join(" ")).toMatch(/belongs to object obj:bond-2/);
  });
});

describe("factory provenance label", () => {
  it("records the WAIVED, unverified factory label inside every built capsule", () => {
    const capsule = capsuleFor();
    expect(capsule.provenance).toEqual(FACTORY_PROVENANCE_LABEL);
    expect(capsule.provenance).toMatchObject({ state: "WAIVED", verified: false, scope: "factory provenance only" });
    expect(verifyEvidenceCapsule(capsule, { object: fixtureObject() })).toEqual({ state: "PASS", issues: [] });
  });

  it("covers the label with the capsule root, so relabelling a capsule breaks its root", () => {
    const capsule = capsuleFor();
    const relabelled = {
      ...capsule,
      provenance: { ...capsule.provenance, state: "PASS" }
    } as unknown as EvidenceCapsule;
    expect(computeEvidenceCapsuleRoot(relabelled)).not.toBe(capsule.capsuleRoot);
    const result = verifyEvidenceCapsule(relabelled, { object: fixtureObject() });
    expect(result.state).toBe("FAIL");
    expect(result.issues.join(" ")).toMatch(/provenance\.state/);
  });

  it("rejects a stored capsule that claims PASS or verified provenance, even with a recomputed root", () => {
    const capsule = capsuleFor();
    const forged = { ...capsule, provenance: { ...capsule.provenance, state: "PASS", verified: true } };
    const forgedWithRoot = { ...forged, capsuleRoot: computeEvidenceCapsuleRoot(forged as EvidenceCapsule) };
    expect(parses(forgedWithRoot)).toBe(false);
    const result = verifyEvidenceCapsule(forgedWithRoot, { object: fixtureObject() });
    expect(result.state).toBe("FAIL");
    expect(result.issues.join(" ")).toMatch(/provenance\.state/);
  });

  it("rejects a stored capsule that omits the label", () => {
    const { provenance, ...withoutLabel } = capsuleFor();
    expect(parses(withoutLabel)).toBe(false);
  });

  it("refuses a caller-supplied label, so no caller can set the disclosure", () => {
    const attempt = {
      ...payloadFor(),
      provenance: { ...FACTORY_PROVENANCE_LABEL, state: "PASS" }
    } as unknown as EvidenceCapsulePayload;
    expect(() => buildEvidenceCapsule(attempt, { object: fixtureObject(), nowMs: VERIFIED_AT })).toThrow(/provenance/);
  });
});

describe("object verification status", () => {
  type ClaimRecord = EconomicObject["claims"][number];

  function claimOn(state: ClaimRecord["state"], evidenceRefs: string[]): ClaimRecord {
    return {
      id: "claim:custody",
      subject: "obj:bond-1",
      property: "collateral.custodied",
      value: true,
      state,
      sourceRefs: [],
      evidenceRefs,
      attestationRefs: [],
      createdAt: 1700000000000
    };
  }

  // A VERIFIED claim that an attestation backs until expiresAt. Noema fails the claim once that time has passed.
  function attestedObject(expiresAt: number): EconomicObject {
    const attestation: Attestation = {
      id: "att:board",
      subject: "obj:bond-1",
      claimRef: "claim:custody",
      schema: "tapeout:test-attestation/v1",
      attestor: "attestor:board",
      signature: `0x${"ab".repeat(65)}`,
      issuedAt: 1700000000000,
      expiresAt,
      state: "ACTIVE"
    };
    const claim = { ...claimOn("VERIFIED", ["ev:issuer-filing"]), attestationRefs: ["att:board"] };
    return fixtureObject({ claims: [claim], attestations: [attestation] });
  }

  // A VERIFIED claim with no evidence reference fails Noema's evidence-presence rule, so the object FAILs.
  function failingObject(): EconomicObject {
    return fixtureObject({ claims: [claimOn("VERIFIED", [])] });
  }

  // An inferred claim cannot establish verified state, so the object is UNRESOLVED.
  function unresolvedObject(): EconomicObject {
    return fixtureObject({ claims: [claimOn("INFERRED", ["ev:issuer-filing"])] });
  }

  function verifiedCapsule(): EvidenceCapsule {
    return buildEvidenceCapsule(payloadFor(), { object: fixtureObject(), nowMs: VERIFIED_AT });
  }

  function issuePaths(raw: unknown): string {
    const result = evidenceCapsuleSchema.safeParse(raw);
    return result.success ? "" : result.error.issues.map((issue) => issue.path.map(String).join(".")).join(" ");
  }

  it("records the status Noema gives the object, its verifier version, and the time it was checked", () => {
    expect(verifiedCapsule().objectVerification).toEqual({
      overallStatus: "PASS",
      verifierVersion: "noema-verifier-v1",
      verifiedAtMs: VERIFIED_AT
    });
  });

  it("records FAIL for an object Noema fails, even when every cited criterion matches", () => {
    const object = failingObject();
    const capsule = buildEvidenceCapsule(payloadFor({ object: refOf(object) }), { object, nowMs: VERIFIED_AT });
    expect(capsule.objectVerification).toEqual({
      overallStatus: "FAIL",
      verifierVersion: "noema-verifier-v1",
      verifiedAtMs: VERIFIED_AT
    });
  });

  it("records UNRESOLVED for an object whose claim is only inferred", () => {
    const object = unresolvedObject();
    const capsule = buildEvidenceCapsule(payloadFor({ object: refOf(object) }), { object, nowMs: VERIFIED_AT });
    expect(capsule.objectVerification).toEqual({
      overallStatus: "UNRESOLVED",
      verifierVersion: "noema-verifier-v1",
      verifiedAtMs: VERIFIED_AT
    });
  });

  it("refuses an object that is not the one the capsule names", () => {
    expect(() => buildEvidenceCapsule(payloadFor(), { object: failingObject(), nowMs: VERIFIED_AT })).toThrow(
      /does not match the capsule's object reference/
    );
  });

  it("refuses a caller-supplied status, so no caller can set what Noema said", () => {
    const attempt = {
      ...payloadFor(),
      objectVerification: { overallStatus: "PASS", verifierVersion: "noema-verifier-v1", verifiedAtMs: VERIFIED_AT }
    } as unknown as EvidenceCapsulePayload;
    expect(() => buildEvidenceCapsule(attempt, { object: fixtureObject(), nowMs: VERIFIED_AT })).toThrow(
      /objectVerification/
    );
  });

  it("rejects a stored capsule that omits the recorded status", () => {
    const { objectVerification, ...withoutStatus } = verifiedCapsule();
    expect(parses(withoutStatus)).toBe(false);
  });

  it.each(["PASS", "FAIL", "UNRESOLVED"] as const)("accepts a recorded status of %s", (overallStatus) => {
    const capsule = verifiedCapsule();
    expect(parses({ ...capsule, objectVerification: { ...capsule.objectVerification, overallStatus } })).toBe(true);
  });

  it("rejects a status outside PASS, FAIL, and UNRESOLVED", () => {
    const capsule = verifiedCapsule();
    const bad = { ...capsule, objectVerification: { ...capsule.objectVerification, overallStatus: "MAYBE" } };
    expect(parses(bad)).toBe(false);
    expect(issuePaths(bad)).toContain("objectVerification.overallStatus");
  });

  it("rejects a capsule that still uses the v1 schema version", () => {
    expect(parses({ ...verifiedCapsule(), schemaVersion: "evidence-capsule/v1" })).toBe(false);
  });

  it("covers the recorded status with the capsule root, so changing the status breaks the root", () => {
    const capsule = verifiedCapsule();
    const tampered = {
      ...capsule,
      objectVerification: { ...capsule.objectVerification, overallStatus: "FAIL" as const }
    };
    const result = verifyEvidenceCapsule(tampered, { object: fixtureObject() });
    expect(result.state).toBe("FAIL");
    expect(result.issues.join(" ")).toContain("capsuleRoot");
  });

  it("flags a recorded status that Noema does not reproduce for the supplied object", () => {
    const object = failingObject();
    const honest = buildEvidenceCapsule(payloadFor({ object: refOf(object) }), { object, nowMs: VERIFIED_AT });
    const forged = { ...honest, objectVerification: { ...honest.objectVerification, overallStatus: "PASS" as const } };
    const sealed = { ...forged, capsuleRoot: computeEvidenceCapsuleRoot(forged) };
    const result = verifyEvidenceCapsule(sealed, { object });
    expect(result.state).toBe("FAIL");
    expect(result.issues.join(" ")).toContain("capsule records PASS but the supplied object verifies as FAIL");
  });

  it("replays the verdict as of the recorded time, so the clock at replay does not change it", () => {
    // The attestation is in force at VERIFIED_AT and expires a second later.
    const attested = attestedObject(VERIFIED_AT + 1000);
    const capsule = buildEvidenceCapsule(payloadFor({ object: refOf(attested) }), {
      object: attested,
      nowMs: VERIFIED_AT
    });
    expect(capsule.objectVerification.overallStatus).toBe("PASS");
    // The same object built a minute later records FAIL, so the verdict depends on the time it is checked.
    const later = buildEvidenceCapsule(payloadFor({ object: refOf(attested) }), {
      object: attested,
      nowMs: VERIFIED_AT + 60000
    });
    expect(later.objectVerification.overallStatus).toBe("FAIL");
    vi.useFakeTimers();
    vi.setSystemTime(VERIFIED_AT + 60000);
    try {
      expect(verifyEvidenceCapsule(capsule, { object: attested })).toEqual({ state: "PASS", issues: [] });
    } finally {
      vi.useRealTimers();
    }
  });

  it("replays a capsule for a FAIL object as PASS, because the capsule records the failure faithfully", () => {
    const object = failingObject();
    const capsule = buildEvidenceCapsule(payloadFor({ object: refOf(object) }), { object, nowMs: VERIFIED_AT });
    expect(verifyEvidenceCapsule(capsule, { object })).toEqual({ state: "PASS", issues: [] });
  });
});
