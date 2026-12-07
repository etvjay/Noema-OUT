import { describe, it, expect } from "vitest";
import { PHASE1_SYNTHETIC_OBJECT, PHASE1_NOW_MS } from "./synthetic-object";
import { PHASE1_MANDATE, createPhase1VerificationReceipt, evaluatePhase1Mandate, deriveMandateInputs, encodeMandateInputs, decodeCircuitOutput } from "./mandate-evaluation";
import {
  parseCircuitInput,
  packCircuitOutput,
  evaluateCircuit,
  evaluateCircuitPacked,
  CIRCUIT_TRUTH_TABLE,
  verifyCircuitTruthTable
} from "./circuit-evaluation";
import { replayCircuitEvaluation, verifyReplayConsistency, replayCircuitTruthTable, fullCircuitReplay } from "./circuit-replay";
import { createPhase1Capsule, computePhase1CapsuleRoot } from "./capsule-record";
import type { TapeOutIdentity } from "@tapeout/evidence-capsules";

describe("Phase 1 Synthetic Object", () => {
  it("should have correct object ID", () => {
    expect(PHASE1_SYNTHETIC_OBJECT.id).toBe("obj:phase1-custody-bond-2026");
  });

  it("should have BOND classification", () => {
    expect(PHASE1_SYNTHETIC_OBJECT.classification.primary).toBe("BOND");
    expect(PHASE1_SYNTHETIC_OBJECT.classification.secondary).toContain("CUSTODIED_COLLATERAL");
  });

  it("should have three claims", () => {
    expect(PHASE1_SYNTHETIC_OBJECT.claims).toHaveLength(3);
  });

  it("should have verified custody claim", () => {
    const custodyClaim = PHASE1_SYNTHETIC_OBJECT.claims.find((c) => c.id === "claim:phase1-custody-verified");
    expect(custodyClaim).toBeDefined();
    expect(custodyClaim?.state).toBe("VERIFIED");
    expect(custodyClaim?.value).toBe(true);
  });

  it("should have stale NAV evidence", () => {
    const navEvidence = PHASE1_SYNTHETIC_OBJECT.evidence.find((e) => e.id === "ev:phase1-nav-legacy");
    expect(navEvidence).toBeDefined();
    expect(navEvidence?.freshness).toBe("STALE");
  });

  it("should have inferred AI rating claim", () => {
    const ratingClaim = PHASE1_SYNTHETIC_OBJECT.claims.find((c) => c.id === "claim:phase1-rating-inferred");
    expect(ratingClaim).toBeDefined();
    expect(ratingClaim?.state).toBe("INFERRED");
  });

  it("should have one exception for stale NAV", () => {
    expect(PHASE1_SYNTHETIC_OBJECT.exceptions).toHaveLength(1);
    expect(PHASE1_SYNTHETIC_OBJECT.exceptions.at(0)?.type).toBe("EVIDENCE_STALE");
  });

  it("should have PARTIALLY_RESOLVED status", () => {
    expect(PHASE1_SYNTHETIC_OBJECT.status).toBe("PARTIALLY_RESOLVED");
  });
});

describe("Phase 1 Mandate", () => {
  it("should have correct mandate ID", () => {
    expect(PHASE1_MANDATE.id).toBe("mandate:phase1-custody-eligible");
  });

  it("should allow BOND asset class", () => {
    expect(PHASE1_MANDATE.allowedAssetClasses).toContain("BOND");
  });

  it("should require custody verification", () => {
    const custodyReq = PHASE1_MANDATE.requiredClaims.find((c) => c.property === "collateral.custodied");
    expect(custodyReq).toBeDefined();
    expect(custodyReq?.requiredState).toBe("VERIFIED");
  });

  it("should require API_RESPONSE (NAV) evidence with 7-day max age", () => {
    const navReq = PHASE1_MANDATE.requiredEvidence.find((e) => e.type === "API_RESPONSE");
    expect(navReq).toBeDefined();
    expect(navReq?.maxAgeMs).toBe(7 * 24 * 60 * 60 * 1000);
  });
});

describe("Mandate Evaluation", () => {
  it("should create verification receipt with FAIL status", () => {
    const receipt = createPhase1VerificationReceipt();
    expect(receipt.overallStatus).toBe("FAIL");
  });

  it("should evaluate mandate and produce BLOCK decision", () => {
    const verification = createPhase1VerificationReceipt();
    const decision = evaluatePhase1Mandate(PHASE1_SYNTHETIC_OBJECT, verification, PHASE1_NOW_MS);
    expect(decision.decision).toBe("BLOCK");
    expect(decision.reasonCodes).toContain("EVIDENCE_AGE_EXCEEDED_API_RESPONSE");
  });

  it("should derive mandate inputs correctly", () => {
    const verification = createPhase1VerificationReceipt();
    const decision = evaluatePhase1Mandate(PHASE1_SYNTHETIC_OBJECT, verification, PHASE1_NOW_MS);
    const inputs = deriveMandateInputs(decision);
    expect(inputs.custodyVerified).toBe(true); // Custody claim is VERIFIED
    expect(inputs.navEvidenceFresh).toBe(false); // NAV evidence exceeded max age
  });

  it("should encode mandate inputs as 2-bit value", () => {
    const inputs = { custodyVerified: true, navEvidenceFresh: false };
    const encoded = encodeMandateInputs(inputs);
    expect(encoded).toBe("0x01"); // Bit 0 = true, Bit 1 = false
  });

  it("should decode all circuit input variants", () => {
    const inputs = [
      { custodyVerified: false, navEvidenceFresh: false },
      { custodyVerified: true, navEvidenceFresh: false },
      { custodyVerified: false, navEvidenceFresh: true },
      { custodyVerified: true, navEvidenceFresh: true }
    ];
    for (let i = 0; i < 4; i++) {
      const encoded = encodeMandateInputs(inputs.at(i)!);
      expect(encoded).toBe(`0x0${i.toString(16)}`);
    }
  });
});

describe("Circuit Evaluation", () => {
  it("should parse 2-bit circuit inputs", () => {
    expect(parseCircuitInput("0x00")).toEqual({ custodyVerified: false, navEvidenceFresh: false });
    expect(parseCircuitInput("0x01")).toEqual({ custodyVerified: true, navEvidenceFresh: false });
    expect(parseCircuitInput("0x02")).toEqual({ custodyVerified: false, navEvidenceFresh: true });
    expect(parseCircuitInput("0x03")).toEqual({ custodyVerified: true, navEvidenceFresh: true });
  });

  it("should reject invalid circuit inputs", () => {
    expect(() => parseCircuitInput("0x04")).toThrow();
    expect(() => parseCircuitInput("0xFF")).toThrow();
    expect(() => parseCircuitInput("invalid")).toThrow();
  });

  it("should pack circuit output correctly", () => {
    expect(packCircuitOutput({ decision: "BLOCK" })).toBe("0x00");
    expect(packCircuitOutput({ decision: "ALLOW" })).toBe("0x01");
  });

  it("should evaluate circuit: allow only if both bits true", () => {
    expect(evaluateCircuit({ custodyVerified: false, navEvidenceFresh: false })).toEqual({ decision: "BLOCK" });
    expect(evaluateCircuit({ custodyVerified: true, navEvidenceFresh: false })).toEqual({ decision: "BLOCK" });
    expect(evaluateCircuit({ custodyVerified: false, navEvidenceFresh: true })).toEqual({ decision: "BLOCK" });
    expect(evaluateCircuit({ custodyVerified: true, navEvidenceFresh: true })).toEqual({ decision: "ALLOW" });
  });

  it("should evaluate circuit from packed inputs", () => {
    expect(evaluateCircuitPacked("0x00")).toBe("0x00"); // BLOCK
    expect(evaluateCircuitPacked("0x01")).toBe("0x00"); // BLOCK
    expect(evaluateCircuitPacked("0x02")).toBe("0x00"); // BLOCK
    expect(evaluateCircuitPacked("0x03")).toBe("0x01"); // ALLOW
  });

  it("should verify circuit truth table", () => {
    expect(verifyCircuitTruthTable()).toBe(true);
  });

  it("should have correct truth table entries", () => {
    expect(CIRCUIT_TRUTH_TABLE).toHaveLength(4);
    expect(CIRCUIT_TRUTH_TABLE.at(0)?.output).toBe(0); // 0x00 -> BLOCK
    expect(CIRCUIT_TRUTH_TABLE.at(1)?.output).toBe(0); // 0x01 -> BLOCK
    expect(CIRCUIT_TRUTH_TABLE.at(2)?.output).toBe(0); // 0x02 -> BLOCK
    expect(CIRCUIT_TRUTH_TABLE.at(3)?.output).toBe(1); // 0x03 -> ALLOW
  });
});

describe("Circuit Replay", () => {
  it("should replay circuit evaluation independently", () => {
    const result = replayCircuitEvaluation("0x01");
    expect(result.input).toBe("0x01");
    expect(result.output).toBe("0x00");
    expect(result.verified).toBe(true);
  });

  it("should reject invalid inputs in replay", () => {
    expect(() => replayCircuitEvaluation("0x04")).toThrow();
  });

  it("should verify replay consistency for all truth table entries", () => {
    for (let i = 0; i <= 3; i++) {
      const packedInput = `0x0${i.toString(16)}`;
      expect(verifyReplayConsistency(packedInput)).toBe(true);
    }
  });

  it("should replay all truth table entries", () => {
    const results = replayCircuitTruthTable();
    expect(results).toHaveLength(4);
    for (let i = 0; i < 4; i++) {
      expect(results.at(i)?.input).toBe(`0x0${i.toString(16)}`);
      expect(results.at(i)?.verified).toBe(true);
    }
  });

  it("should perform full circuit replay and verify consistency", () => {
    const replay = fullCircuitReplay();
    expect(replay.truthTableResults).toHaveLength(4);
    expect(replay.allConsistent).toBe(true);
    expect(replay.replayRoots.replayInputRoot).toBeDefined();
    expect(replay.replayRoots.replayOutputRoot).toBeDefined();
  });

  it("should match circuit outputs in full replay", () => {
    const replay = fullCircuitReplay();
    for (let i = 0; i < 4; i++) {
      const circuitOutput = evaluateCircuitPacked(`0x0${i.toString(16)}`);
      expect(replay.truthTableResults.at(i)?.output).toBe(circuitOutput);
    }
  });
});

describe("Phase 1 Integration", () => {
  it("should flow from object through mandate to circuit input", () => {
    // 1. Verify object
    expect(PHASE1_SYNTHETIC_OBJECT.id).toBe("obj:phase1-custody-bond-2026");

    // 2. Evaluate mandate
    const verification = createPhase1VerificationReceipt();
    const mandateDecision = evaluatePhase1Mandate(PHASE1_SYNTHETIC_OBJECT, verification, PHASE1_NOW_MS);
    expect(mandateDecision.decision).toBe("BLOCK");

    // 3. Derive circuit inputs
    const mandateInputs = deriveMandateInputs(mandateDecision);
    const circuitInput = encodeMandateInputs(mandateInputs);
    expect(circuitInput).toBe("0x01");

    // 4. Evaluate circuit
    const circuitOutput = evaluateCircuitPacked(circuitInput);
    expect(circuitOutput).toBe("0x00"); // BLOCK

    // 5. Decode back to decision
    const circuitDecision = decodeCircuitOutput(circuitOutput);
    expect(circuitDecision).toBe("BLOCK");

    // 6. Verify replay
    const replayResult = replayCircuitEvaluation(circuitInput);
    expect(replayResult.output).toBe(circuitOutput);
  });

  it("should support all four mandate scenarios", () => {
    const scenarios = [
      {
        name: "Both failed",
        custody: false,
        nav: false,
        expectedInput: "0x00",
        expectedOutput: "0x00",
        expectedDecision: "BLOCK"
      },
      {
        name: "Custody verified, NAV stale",
        custody: true,
        nav: false,
        expectedInput: "0x01",
        expectedOutput: "0x00",
        expectedDecision: "BLOCK"
      },
      {
        name: "Custody failed, NAV fresh",
        custody: false,
        nav: true,
        expectedInput: "0x02",
        expectedOutput: "0x00",
        expectedDecision: "BLOCK"
      },
      {
        name: "Both succeeded",
        custody: true,
        nav: true,
        expectedInput: "0x03",
        expectedOutput: "0x01",
        expectedDecision: "ALLOW"
      }
    ];

    for (const scenario of scenarios) {
      const inputs = { custodyVerified: scenario.custody, navEvidenceFresh: scenario.nav };
      const encoded = encodeMandateInputs(inputs);
      expect(encoded).toBe(scenario.expectedInput);

      const output = evaluateCircuitPacked(encoded);
      expect(output).toBe(scenario.expectedOutput);

      const decision = decodeCircuitOutput(output);
      expect(decision).toBe(scenario.expectedDecision);
    }
  });
});

describe("Phase 1 Capsule Record", () => {
  // A fixed, non-network identity stub, standing in for a real X Layer read in these offline,
  // deterministic tests. The real, live-read identity is captured separately by
  // xlayer-live-read.test.ts (see xlayer-read-result.json / phase1-capsule-final.json).
  const stubIdentity: TapeOutIdentity = {
    chainId: 196,
    processorAddress: "0x839bdd6fa7a66416a609a735e11de5411b98574e",
    circuitId: "1",
    containerAddress: "0xe2e5ffd861c8a0b50ce21a7bcbdd6bb5aac250ab"
  };

  function buildTestCapsule() {
    const verification = createPhase1VerificationReceipt();
    const mandateDecision = evaluatePhase1Mandate(PHASE1_SYNTHETIC_OBJECT, verification, PHASE1_NOW_MS);
    const mandateInputs = deriveMandateInputs(mandateDecision);
    const circuitInput = encodeMandateInputs(mandateInputs);
    const circuitOutput = evaluateCircuitPacked(circuitInput);
    return createPhase1Capsule({
      object: PHASE1_SYNTHETIC_OBJECT,
      mandateDecision,
      circuitInput,
      circuitOutput,
      replayVerified: verifyReplayConsistency(circuitInput),
      tapeoutIdentity: stubIdentity,
      tapeoutReadState: "BLOCKED",
      tapeoutReadReason: "OFFLINE_TEST_STUB"
    });
  }

  it("binds the real object id, mandate decision, and circuit result", () => {
    const capsule = buildTestCapsule();
    expect(capsule.object.id).toBe("obj:phase1-custody-bond-2026");
    expect(capsule.object.version).toBe(1);
    expect(capsule.mandate.id).toBe("mandate:phase1-custody-eligible");
    expect(capsule.mandate.decision).toBe("BLOCK");
    expect(capsule.circuit.input).toBe("0x01");
    expect(capsule.circuit.output).toBe("0x00");
    expect(capsule.circuit.replayVerified).toBe(true);
  });

  it("computes real, non-placeholder 32-byte object/evidence/capsule roots", () => {
    const capsule = buildTestCapsule();
    const hex64 = /^0x[0-9a-f]{64}$/;
    expect(capsule.object.objectRoot).toMatch(hex64);
    expect(capsule.object.evidenceRoot).toMatch(hex64);
    expect(capsule.capsuleRoot).toMatch(hex64);
    // Not the old placeholder value.
    expect(capsule.object.objectRoot).not.toBe(`0x${"00".repeat(32)}`);
  });

  it("is deterministic: the same inputs produce the same roots on every run", () => {
    const first = buildTestCapsule();
    const second = buildTestCapsule();
    expect(second.object.objectRoot).toBe(first.object.objectRoot);
    expect(second.object.evidenceRoot).toBe(first.object.evidenceRoot);
    expect(second.capsuleRoot).toBe(first.capsuleRoot);
  });

  it("recomputing the capsule root from the recorded content matches the stored capsuleRoot", () => {
    const capsule = buildTestCapsule();
    const { capsuleRoot, ...content } = capsule;
    expect(computePhase1CapsuleRoot(content)).toBe(capsuleRoot);
  });

  it("always carries the non-PASS, scoped factory provenance label", () => {
    const capsule = buildTestCapsule();
    expect(capsule.provenance.state).toBe("WAIVED");
    expect(capsule.provenance.verified).toBe(false);
    expect(capsule.provenance.scope).toBe("factory provenance only");
  });
});
