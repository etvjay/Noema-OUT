import { computeRoots, HASHING_VERSION, hashCanonical } from "@noema/canonicalization";
import type { EconomicObject } from "@noema/economic-kernel";
import { describe, expect, it } from "vitest";
import { buildEvidenceCapsule } from "./builder.js";
import { verifyCapsuleChain, type CapsuleBundle } from "./chain.js";
import type { EvidenceCapsule, EvidenceCapsulePayload, TapeOutEvaluationResult } from "./types.js";

const hash = (byte: string): string => `0x${byte.repeat(64).slice(0, 64)}`;
const CONTAINER = `0x${"11".repeat(20)}`;
// The time every fixture capsule is verified at.
const VERIFIED_AT = 1700000004000;
const PROCESSOR = "0x839bdd6fa7a66416a609a735e11de5411b98574e";
const POLICY_REF = "tapeout:policy:custody/v1";
const INPUT_SCHEMA_REF = "tapeout:input-schema:expected-observed-bit/v1";
const IDENTITY = { chainId: 196, processorAddress: PROCESSOR, circuitId: "1", containerAddress: CONTAINER };
// A completed evaluation of input 0x03 (expected true, observed true) whose output bit 1 is the verdict's equivalence.
const RESULT: TapeOutEvaluationResult = {
  policyRef: POLICY_REF,
  inputSchemaRef: INPUT_SCHEMA_REF,
  input: "0x03",
  output: "0x01",
  verdict: { equivalentOutput: 1 },
  identity: IDENTITY
};
const RESULT_ROOT = hashCanonical({
  domain: "tapeout:evaluation-result:v1",
  hashingVersion: HASHING_VERSION,
  result: RESULT
});

function objectVersion(version: number, overrides: Partial<EconomicObject> = {}): EconomicObject {
  return {
    id: "obj:bond-1",
    version,
    classification: { primary: "BOND", secondary: [], confidence: 0.9, claimRef: "claim:custody" },
    identifiers: [],
    representations: [],
    relationships: [],
    parties: [],
    rights: [],
    obligations: [],
    restrictions: [],
    economics: { asOf: 1700000000000, values: {}, claimRefs: [] },
    claims: [
      {
        id: "claim:custody",
        subject: "obj:bond-1",
        property: "collateral.custodied",
        value: true,
        state: "VERIFIED",
        sourceRefs: [],
        evidenceRefs: ["ev:registry"],
        attestationRefs: [],
        createdAt: 1700000000000
      }
    ],
    evidence: [
      {
        id: "ev:registry",
        type: "FILING",
        source: "src:registry",
        contentHash: hash("a"),
        observedAt: 1700000000000,
        fetchedAt: 1700000001000,
        authority: "PRIMARY_SOURCE",
        freshness: "FRESH",
        metadata: {}
      }
    ],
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

function capsuleFor(object: EconomicObject, predecessorRoot?: string): EvidenceCapsule {
  const roots = computeRoots(object);
  const payload: EvidenceCapsulePayload = {
    schemaVersion: "evidence-capsule/v2",
    object: { id: object.id, version: object.version, objectRoot: roots.objectRoot, evidenceRoot: roots.evidenceRoot },
    policy: { policyRef: POLICY_REF, inputSchemaRef: INPUT_SCHEMA_REF },
    inputs: [
      {
        criterionId: "criterion:custody",
        state: "MATCH",
        expected: true,
        observed: true,
        evidenceRefs: ["ev:registry"],
        authority: "PRIMARY_SOURCE"
      }
    ],
    evaluation: { state: "COMPLETED", result: RESULT, resultRoot: RESULT_ROOT, supportsEquivalence: true },
    outcome: "EQUIVALENT",
    tapeout: IDENTITY,
    ...(predecessorRoot === undefined ? {} : { predecessorRoot })
  };
  return buildEvidenceCapsule(payload, { object, nowMs: VERIFIED_AT });
}

const v1 = objectVersion(1);
const v2 = objectVersion(2);
const genesis = capsuleFor(v1);
const head = capsuleFor(v2, genesis.capsuleRoot);

function bundleOf(capsules: unknown[], objects: unknown[] = [v1, v2]): CapsuleBundle {
  return { capsules, objects };
}

describe("verifyCapsuleChain", () => {
  it("passes when every capsule and object in the chain is supplied and the chain reaches genesis", () => {
    const result = verifyCapsuleChain(head.capsuleRoot, bundleOf([head, genesis]));
    expect(result.state).toBe("PASS");
    expect(result.links.map((link) => link.state)).toStrictEqual(["PASS", "PASS"]);
    expect(result.issues).toStrictEqual([]);
  });

  it("stays indeterminate when the head object snapshot is not supplied", () => {
    const result = verifyCapsuleChain(head.capsuleRoot, bundleOf([head, genesis], [v1]));
    expect(result.state).toBe("INDETERMINATE");
    expect(result.issues.some((issue) => issue.includes("object not supplied"))).toBe(true);
  });

  it("stays indeterminate when a predecessor is not in the bundle", () => {
    const result = verifyCapsuleChain(head.capsuleRoot, bundleOf([head]));
    expect(result.state).toBe("INDETERMINATE");
    expect(result.links).toHaveLength(1);
    expect(result.issues.some((issue) => issue.includes("predecessor required"))).toBe(true);
  });

  it("fails when a predecessor no longer matches its recorded root", () => {
    const tamperedGenesis = { ...genesis, outcome: "NOT_EQUIVALENT" };
    const result = verifyCapsuleChain(head.capsuleRoot, bundleOf([head, tamperedGenesis]));
    expect(result.state).toBe("FAIL");
    expect(result.issues.some((issue) => issue.includes("capsuleRoot"))).toBe(true);
  });

  // The object root is covered by the capsule root alone here. An edited TapeOut identity fails the evaluation
  // binding first, which index.test.ts covers.
  it("fails when the head capsule was edited after its root was recorded", () => {
    const tamperedHead = { ...head, object: { ...head.object, evidenceRoot: hash("e") } };
    const result = verifyCapsuleChain(head.capsuleRoot, bundleOf([tamperedHead, genesis]));
    expect(result.state).toBe("FAIL");
    expect(result.issues.some((issue) => issue.includes("capsuleRoot"))).toBe(true);
  });

  it("fails when the predecessor belongs to a different object", () => {
    const other = objectVersion(1, { id: "obj:other" });
    const otherCapsule = capsuleFor(other);
    const crossLinked = capsuleFor(v2, otherCapsule.capsuleRoot);
    const result = verifyCapsuleChain(crossLinked.capsuleRoot, bundleOf([crossLinked, otherCapsule], [v2, other]));
    expect(result.state).toBe("FAIL");
    expect(result.issues.some((issue) => issue.includes("belongs to object"))).toBe(true);
  });

  it("fails rather than looping when recorded links form a cycle", () => {
    const cycleA = { ...genesis, predecessorRoot: head.capsuleRoot };
    const cycleB = { ...head, predecessorRoot: genesis.capsuleRoot };
    const result = verifyCapsuleChain(cycleA.capsuleRoot, bundleOf([cycleA, cycleB]));
    expect(result.state).toBe("FAIL");
    expect(result.issues.some((issue) => issue.includes("cycle"))).toBe(true);
  });

  it("fails when a supplied capsule is not a valid capsule", () => {
    const result = verifyCapsuleChain(head.capsuleRoot, bundleOf([head, genesis, { bogus: true }]));
    expect(result.state).toBe("FAIL");
    expect(result.issues.some((issue) => issue.startsWith("capsules[2]"))).toBe(true);
  });

  it("fails when the bundle holds two capsules with the same root", () => {
    const result = verifyCapsuleChain(head.capsuleRoot, bundleOf([head, genesis, genesis]));
    expect(result.state).toBe("FAIL");
    expect(result.issues.some((issue) => issue.includes("duplicate"))).toBe(true);
  });

  it("fails when a supplied object snapshot does not match the capsule's object root", () => {
    const tamperedV2 = { ...v2, claims: v2.claims.map((claim) => ({ ...claim, value: false })) };
    const result = verifyCapsuleChain(head.capsuleRoot, bundleOf([head, genesis], [v1, tamperedV2]));
    expect(result.state).toBe("FAIL");
    expect(result.issues.some((issue) => issue.includes("objectRoot"))).toBe(true);
  });

  it("fails when a supplied object snapshot is not a valid Noema projection", () => {
    const invalidV2 = { ...v2, status: "BOGUS" };
    const result = verifyCapsuleChain(head.capsuleRoot, bundleOf([head, genesis], [v1, invalidV2]));
    expect(result.state).toBe("FAIL");
    expect(result.issues.some((issue) => issue.startsWith("objects[1]"))).toBe(true);
  });

  it("stays indeterminate when the requested head capsule is not in the bundle", () => {
    const result = verifyCapsuleChain(`0x${"ee".repeat(32)}`, bundleOf([genesis], [v1]));
    expect(result.state).toBe("INDETERMINATE");
    expect(result.issues.some((issue) => issue.includes("not in the bundle"))).toBe(true);
  });
});
