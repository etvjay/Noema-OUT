import type { Attestation, Claim, EconomicObject, Evidence } from "@noema/economic-kernel";
import { verifyEconomicObject } from "@noema/verification";
import { describe, expect, it } from "vitest";
import { deriveCriterionInputs, type PolicyCriterion } from "./criteria.js";

const NOW = Date.UTC(2026, 10, 16, 12);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SIGNATURE = `0x${"ab".repeat(65)}`;

const hash = (byte: string): string => `0x${byte.repeat(64).slice(0, 64)}`;

function evidence(id: string, overrides: Partial<Evidence> = {}): Evidence {
  return {
    id,
    type: "FILING",
    source: "src:registry",
    contentHash: hash("a"),
    observedAt: NOW - DAY,
    fetchedAt: NOW - DAY + HOUR,
    authority: "PRIMARY_SOURCE",
    freshness: "FRESH",
    metadata: {},
    ...overrides
  };
}

function custodyClaim(overrides: Partial<Claim> = {}): Claim {
  return {
    id: "claim:custody",
    subject: "obj:test-1",
    property: "collateral.custodied",
    value: true,
    state: "VERIFIED",
    sourceRefs: [],
    evidenceRefs: ["ev:registry"],
    attestationRefs: [],
    createdAt: NOW - 2 * DAY,
    ...overrides
  };
}

function attestation(state: "ACTIVE" | "REVOKED"): Attestation {
  return {
    id: "att:custody",
    subject: "obj:test-1",
    claimRef: "claim:custody",
    schema: "noema:test-attestation",
    attestor: "attestor:registry",
    signature: SIGNATURE,
    issuedAt: NOW - DAY,
    state,
    ...(state === "REVOKED" ? { revokedAt: NOW - HOUR } : {})
  };
}

function objectWith(claims: Claim[], overrides: Partial<EconomicObject> = {}): EconomicObject {
  return {
    id: "obj:test-1",
    version: 1,
    classification: { primary: "BOND", secondary: [], confidence: 0.9, claimRef: "claim:custody" },
    identifiers: [],
    representations: [],
    relationships: [],
    parties: [],
    rights: [],
    obligations: [],
    restrictions: [],
    economics: { asOf: NOW, values: {}, claimRefs: [] },
    claims,
    evidence: [evidence("ev:registry")],
    attestations: [],
    exceptions: [],
    provenance: { edges: [] },
    verification: { status: "UNRESOLVED", verifierVersion: "noema-verifier-v1", checks: [] },
    status: "PARTIALLY_RESOLVED",
    createdAt: NOW - 3 * DAY,
    updatedAt: NOW - DAY,
    ...overrides
  };
}

const custody: PolicyCriterion = { criterionId: "criterion:custody", claimId: "claim:custody", expected: true };

function deriveFor(object: EconomicObject, criteria: readonly PolicyCriterion[] = [custody]) {
  return deriveCriterionInputs(criteria, object, verifyEconomicObject(object, { nowMs: NOW }));
}

function stateFor(object: EconomicObject): string | undefined {
  return deriveFor(object)[0]?.state;
}

describe("deriveCriterionInputs", () => {
  it("maps a verified claim whose value equals the expected value to MATCH", () => {
    expect(deriveFor(objectWith([custodyClaim()]))).toStrictEqual([
      {
        criterionId: "criterion:custody",
        state: "MATCH",
        expected: true,
        observed: true,
        evidenceRefs: ["ev:registry"],
        authority: "PRIMARY_SOURCE"
      }
    ]);
  });

  it("maps a verified claim whose value differs from the expected value to MISMATCH", () => {
    expect(stateFor(objectWith([custodyClaim({ value: false })]))).toBe("MISMATCH");
  });

  it("maps an absent claim to MISSING with no observed value", () => {
    expect(deriveFor(objectWith([]))).toStrictEqual([
      { criterionId: "criterion:custody", state: "MISSING", expected: true, evidenceRefs: [] }
    ]);
  });

  it("maps a claim with no evidence reference to MISSING", () => {
    expect(stateFor(objectWith([custodyClaim({ evidenceRefs: [] })]))).toBe("MISSING");
  });

  it("maps a claim whose evidence reference does not resolve to MISSING", () => {
    expect(stateFor(objectWith([custodyClaim({ evidenceRefs: ["ev:absent"] })]))).toBe("MISSING");
  });

  it("maps a conflicting claim to CONFLICTING", () => {
    expect(stateFor(objectWith([custodyClaim({ state: "CONFLICTING" })]))).toBe("CONFLICTING");
  });

  it("maps a revoked claim to REVOKED", () => {
    expect(stateFor(objectWith([custodyClaim({ state: "REVOKED" })]))).toBe("REVOKED");
  });

  it("maps a claim backed by stale evidence to STALE", () => {
    const object = objectWith([custodyClaim()], { evidence: [evidence("ev:registry", { freshness: "STALE" })] });
    expect(stateFor(object)).toBe("STALE");
  });

  it("maps a claim whose own Noema state is STALE to STALE, even when its value matches", () => {
    expect(stateFor(objectWith([custodyClaim({ state: "STALE" })]))).toBe("STALE");
  });

  it("maps a claim with a revoked attestation to REVOKED", () => {
    const object = objectWith([custodyClaim({ attestationRefs: ["att:custody"] })], {
      attestations: [attestation("REVOKED")]
    });
    expect(stateFor(object)).toBe("REVOKED");
  });

  it("keeps AI-inference evidence from settling a matching value and records its authority", () => {
    const object = objectWith([custodyClaim()], {
      evidence: [evidence("ev:registry", { authority: "AI_INFERENCE" })]
    });
    expect(deriveFor(object)[0]).toStrictEqual({
      criterionId: "criterion:custody",
      state: "AMBIGUOUS",
      expected: true,
      observed: true,
      evidenceRefs: ["ev:registry"],
      authority: "AI_INFERENCE"
    });
  });

  it("records AI-inference authority when an AI item sits beside a primary source behind the claim", () => {
    const object = objectWith([custodyClaim({ evidenceRefs: ["ev:registry", "ev:model"] })], {
      evidence: [evidence("ev:registry"), evidence("ev:model", { authority: "AI_INFERENCE" })]
    });
    expect(deriveFor(object)[0]?.authority).toBe("AI_INFERENCE");
  });

  it("records DEMO_FIXTURE authority when a demo item sits beside a primary source behind the claim", () => {
    const object = objectWith([custodyClaim({ evidenceRefs: ["ev:registry", "ev:demo"] })], {
      evidence: [evidence("ev:registry"), evidence("ev:demo", { authority: "DEMO_FIXTURE" })]
    });
    expect(deriveFor(object)[0]?.authority).toBe("DEMO_FIXTURE");
  });

  it("records AI-inference authority over DEMO_FIXTURE when both sit behind the claim", () => {
    const object = objectWith([custodyClaim({ evidenceRefs: ["ev:demo", "ev:model"] })], {
      evidence: [
        evidence("ev:demo", { authority: "DEMO_FIXTURE" }),
        evidence("ev:model", { authority: "AI_INFERENCE" })
      ]
    });
    expect(deriveFor(object)[0]?.authority).toBe("AI_INFERENCE");
  });

  it("maps an unknown-state claim to MISSING", () => {
    expect(stateFor(objectWith([custodyClaim({ state: "UNKNOWN" })]))).toBe("MISSING");
  });

  it("maps an inferred claim to AMBIGUOUS", () => {
    expect(stateFor(objectWith([custodyClaim({ state: "INFERRED" })]))).toBe("AMBIGUOUS");
  });

  it("maps an observed claim that the Noema view model does not count as verified to AMBIGUOUS", () => {
    expect(stateFor(objectWith([custodyClaim({ state: "OBSERVED" })]))).toBe("AMBIGUOUS");
  });

  it("reports the most severe state when a claim has several failing checks", () => {
    const object = objectWith([custodyClaim({ attestationRefs: ["att:custody"] })], {
      evidence: [evidence("ev:registry", { freshness: "STALE" })],
      attestations: [attestation("REVOKED")]
    });
    expect(stateFor(object)).toBe("REVOKED");
  });

  it("records a DEMO_FIXTURE label without changing the derived state", () => {
    const object = objectWith([custodyClaim()], {
      evidence: [evidence("ev:registry", { authority: "DEMO_FIXTURE" })]
    });
    expect(deriveFor(object)[0]).toStrictEqual({
      criterionId: "criterion:custody",
      state: "MATCH",
      expected: true,
      observed: true,
      evidenceRefs: ["ev:registry"],
      authority: "DEMO_FIXTURE"
    });
  });

  it("compares values canonically, so object key order does not change the result", () => {
    const object = objectWith([custodyClaim({ value: { b: 2, a: 1 } })]);
    const criteria: PolicyCriterion[] = [{ ...custody, expected: { a: 1, b: 2 } }];
    expect(deriveFor(object, criteria)[0]?.state).toBe("MATCH");
  });

  it("returns one input per criterion in policy order", () => {
    const second: PolicyCriterion = { criterionId: "criterion:second", claimId: "claim:absent", expected: 1 };
    const inputs = deriveFor(objectWith([custodyClaim()]), [custody, second]);
    expect(inputs.map((input) => [input.criterionId, input.state])).toStrictEqual([
      ["criterion:custody", "MATCH"],
      ["criterion:second", "MISSING"]
    ]);
  });
});
