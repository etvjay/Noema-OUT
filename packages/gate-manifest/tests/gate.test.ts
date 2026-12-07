// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import { OUTPUT, TAP21_PINS } from "../src/constants";
import { decideGate, evaluateFactoryGate, type GateCheck, type GateInputs, type GateReport } from "../src/gate";
import { loadGateInputs } from "../src/gate-inputs";
import type { PinnedObservation } from "../src/proof";
import { readJson } from "../src/io";
import { repoPath } from "../src/paths";

function checkNamed(report: GateReport, id: string): GateCheck {
  const found = report.checks.find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`no gate check named ${id}`);
  }
  return found;
}

/** The same recorded evidence, with the user's waiver not in force. */
function withoutWaiver(inputs: GateInputs): GateInputs {
  return { ...inputs, waiver: { ...inputs.waiver, userWaiver: { ...inputs.waiver.userWaiver, state: "NOT_WAIVED" } } };
}

const inputs = loadGateInputs();
const report = evaluateFactoryGate(inputs);

describe("factory provenance gate", () => {
  it("returns WAIVED for the recorded evidence, and never PASS", () => {
    expect(report.result).toBe("WAIVED");
    expect(report.neverPass).toBe(true);
    expect(report.reasons[0]).toMatch(/^WAIVED, not PASS\./);
  });

  it("returns BLOCKED when the waiver is not in force, and covers no residual item", () => {
    const blocked = evaluateFactoryGate(withoutWaiver(inputs));
    expect(blocked.result).toBe("BLOCKED");
    expect(blocked.waiver.appliesToLiveImplementation).toBe(false);
    expect(blocked.checks.filter((item) => item.coveredBy !== null)).toEqual([]);
  });

  it("does not return PASS even when the TAP-21 pin matches the live implementation", () => {
    const moved = structuredClone(inputs);
    const pin = TAP21_PINS.factoryImplementation.slice(2).toLowerCase();
    moved.recheck.reads.factoryImplementationSlot = {
      ...moved.recheck.reads.factoryImplementationSlot,
      value: `0x${"0".repeat(24)}${pin}`
    };
    const outcome = evaluateFactoryGate(moved);
    expect(checkNamed(outcome, "tap21-factory-implementation-pin").result).toBe("PASS");
    expect(outcome.result).toBe("BLOCKED");
    expect(outcome.neverPass).toBe(true);
  });

  it("records the TAP-21 pin and the TapeKit pin as MISMATCH, with the recorded values", () => {
    const tap21 = checkNamed(report, "tap21-factory-implementation-pin");
    expect(tap21.result).toBe("MISMATCH");
    expect(tap21.expected).toBe("0x74956236ab64ed143933040b4137e8a352e4d17b");
    expect(tap21.observed).toBe("0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a");
    expect(tap21.coveredBy).not.toBeNull();
    expect(checkNamed(report, "tapekit-pin-factory-implementation").result).toBe("MISMATCH");
  });

  it("keeps factory-implementation-compatibility BLOCKED and outside the WAIVED result", () => {
    const compatibility = checkNamed(report, "factory-implementation-compatibility");
    expect(compatibility.result).toBe("BLOCKED");
    expect(compatibility.required).toBe(false);
    expect(report.context.factoryImplementationCompatibility).toBe("BLOCKED");
  });

  it("leaves a required item open unless it is PASS, so an INFO result cannot pass silently", () => {
    const item = (id: string, result: GateCheck["result"], coveredBy: string | null): GateCheck => ({
      id,
      question: id,
      required: true,
      block: null,
      source: "test",
      expected: null,
      observed: "test",
      result,
      coveredBy,
      reason: "test"
    });
    expect(decideGate([item("a", "PASS", null)]).result).toBe("BLOCKED");
    expect(decideGate([item("a", "INFO", null)]).result).toBe("BLOCKED");
    expect(decideGate([item("a", "INFO", "userWaiver.acceptedRisks[0]")]).result).toBe("WAIVED");
    expect(decideGate([item("a", "MISMATCH", "x"), item("b", "UNAVAILABLE", null)]).result).toBe("BLOCKED");
  });

  it("maps the factory pinned-block observation to INFO or MISMATCH, and the WAIVED result does not change", () => {
    const withObservation = (observation: PinnedObservation): GateReport => {
      const proof = structuredClone(inputs.proof);
      const factory = proof.pinnedBlock.targets.find((item) => item.target === "factory-implementation-slot");
      if (factory === undefined) {
        throw new Error("no pinned factory target");
      }
      factory.observation = observation;
      return evaluateFactoryGate({ ...inputs, proof });
    };
    const verified = withObservation("verified-at-agreed-header");
    expect(checkNamed(verified, "eth-getproof-pinned-block").result).toBe("INFO");
    expect(verified.result).toBe("WAIVED");
    expect(checkNamed(withObservation("verified-value-differs"), "eth-getproof-pinned-block").result).toBe("MISMATCH");
    expect(checkNamed(withObservation("served-unverified"), "eth-getproof-pinned-block").result).toBe("UNAVAILABLE");
    expect(checkNamed(report, "eth-getproof-pinned-block").result).toBe("UNAVAILABLE");
  });

  it("matches the gate receipt saved on disk", () => {
    expect(readJson<GateReport>(repoPath(OUTPUT.gate))).toEqual(report);
  });
});
