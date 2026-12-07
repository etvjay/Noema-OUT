// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCapsule } from "../src/capsule";
import { exportCapsule, importCapsule } from "../src/exchange";
import { EXPECTED_PHASE1_ROOTS } from "./pins";

const PHASE1 = JSON.parse(readFileSync(new URL("../../object-model/phase1-capsule-final.json", import.meta.url), "utf8"));

describe("capsule build", () => {
  const capsule = buildCapsule();

  it("carries the proposed-artifact label and the synthetic-demo label", () => {
    expect(capsule.schemaVersion).toBe("evidence-capsule/v3-noema-proposed");
    expect(capsule.status).toBe("PROPOSED_NOEMA_ARTIFACT_NOT_TAPEOUT_STANDARD");
    expect(capsule.label).toContain("NOT an official TapeOut standard");
    expect(capsule.demo.synthetic).toBe(true);
  });

  it("states factory provenance as WAIVED, not PASS", () => {
    expect(capsule.provenance.state).toBe("WAIVED");
    expect(capsule.provenance.verified).toBe(false);
    expect(capsule.provenance.scope).toBe("factory provenance only");
  });

  it("is deterministic: two builds export identical JSON", () => {
    expect(exportCapsule(buildCapsule())).toBe(exportCapsule(capsule));
  });

  it("pins the object and evidence roots to the Phase 1 recorded values", () => {
    expect(capsule.subject.objectId).toBe("obj:phase1-custody-bond-2026");
    expect(capsule.subject.objectRoot).toBe(EXPECTED_PHASE1_ROOTS.objectRoot);
    expect(capsule.subject.evidenceRoot).toBe(EXPECTED_PHASE1_ROOTS.evidenceRoot);
    expect(capsule.subject.objectRoot).toBe(PHASE1.object.objectRoot);
    expect(capsule.subject.evidenceRoot).toBe(PHASE1.object.evidenceRoot);
  });

  it("records a BLOCK decision with the reason codes that drive it", () => {
    expect(capsule.policy.decision).toBe("BLOCK");
    expect(capsule.policy.decisionReceipt.reasonCodes).toEqual(
      expect.arrayContaining(["VERIFICATION_FAILED", "OBJECT_PARTIALLY_RESOLVED", "EVIDENCE_AGE_EXCEEDED_API_RESPONSE"])
    );
    expect(capsule.policy.decisionReceipt.evidenceRoot).toBe(EXPECTED_PHASE1_ROOTS.evidenceRoot);
  });

  it("evaluates the local AND program on mandate input 0x01 to output 0x00", () => {
    const local = capsule.execution.localEval;
    expect(local.label).toBe("LOCAL_EVAL");
    expect(local.input).toBe("0x01");
    expect(local.output).toBe("0x00");
    expect(local.decodedAs).toBe("BLOCK");
    expect(local.matchesPolicyDecision).toBe(true);
    expect(local.equivalence.holds).toBe(true);
  });

  it("labels the deployed circuit as LIVE_READ_RECORDED and not ours, with its XOR table", () => {
    const live = capsule.execution.liveRead;
    expect(live.label).toBe("LIVE_READ_RECORDED");
    expect(live.ownership.startsWith("NOT OURS")).toBe(true);
    expect(live.matchesPhase3AndCircuit).toBe(false);
    expect(live.verdictVerified).toBe(false);
    expect(live.truthTable.map((row) => row.output)).toEqual(["0x00", "0x01", "0x01", "0x00"]);
  });

  it("labels the tapeout dry run as SIMULATED and not published", () => {
    expect(capsule.execution.simulated.label).toBe("SIMULATED");
    expect(capsule.execution.simulated.published).toBe(false);
    expect(capsule.execution.simulated.circuitId).toBe("107");
    expect(capsule.execution.simulated.executableWithoutOverridesByPublishingWallet).toBe(false);
  });

  it("shows evidence states without promoting inferred or stale items", () => {
    const byId = new Map(capsule.evidence.claims.map((c) => [c.id, c.displayStatus] as const));
    expect(byId.get("claim:phase1-custody-verified")).toBe("VERIFIED");
    expect(byId.get("claim:phase1-nav-stale")).toBe("STALE_NOT_VERIFIED");
    expect(byId.get("claim:phase1-rating-inferred")).toBe("INFERRED_NOT_VERIFIED");
    expect(capsule.evidence.verifiedClaimIds).toEqual(["claim:phase1-custody-verified"]);
    expect(capsule.evidence.openExceptionIds).toEqual(["exc:phase1-nav-stale"]);
  });

  it("separates effective time from observation time, and fixes the snapshot as-of time", () => {
    expect(capsule.snapshot.version).toBe(1);
    expect(capsule.snapshot.immutable).toBe(true);
    expect(capsule.snapshot.asOfIso).toBe("2026-12-01T10:00:00.000Z");
    expect(capsule.evidence.effectiveTimeBasis).toBe("evidence.observedAt");
    expect(capsule.evidence.observationTimeBasis).toBe("evidence.fetchedAt");
  });

  it("exports and re-imports without change", () => {
    const text = exportCapsule(capsule);
    expect(exportCapsule(importCapsule(text))).toBe(text);
  });

  it("rejects malformed capsule files at import", () => {
    expect(() => importCapsule("not json")).toThrow(/not valid JSON/);
    const noIntegrity = JSON.parse(exportCapsule(capsule));
    delete noIntegrity.integrity;
    expect(() => importCapsule(JSON.stringify(noIntegrity))).toThrow(/envelope check/);
    const verifiedFactory = JSON.parse(exportCapsule(capsule));
    verifiedFactory.provenance.verified = true;
    expect(() => importCapsule(JSON.stringify(verifiedFactory))).toThrow(/envelope check/);
    const officialLabel = JSON.parse(exportCapsule(capsule));
    officialLabel.status = "OFFICIAL_TAPEOUT_STANDARD";
    expect(() => importCapsule(JSON.stringify(officialLabel))).toThrow(/envelope check/);
  });
});
