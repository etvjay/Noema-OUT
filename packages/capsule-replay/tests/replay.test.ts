// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCapsule } from "../src/capsule";
import { deriveObjectRoots } from "../src/hashing";
import { exportCapsule, importCapsule } from "../src/exchange";
import { SUBJECT_OBJECT } from "../src/subject";
import { jcs, keccakOfJcs } from "../replay/canonical";
import { evidenceRootOf, objectRootOf } from "../replay/roots";
import { replayCapsule } from "../replay/verify";
import { EXPECTED_PHASE1_ROOTS } from "./pins";

const PHASE1 = JSON.parse(readFileSync(new URL("../../object-model/phase1-capsule-final.json", import.meta.url), "utf8"));

describe("independent replay", () => {
  it("passes every check on a freshly built capsule", () => {
    const report = replayCapsule(buildCapsule());
    expect(report.checks.filter((c) => c.result !== "PASS")).toEqual([]);
    expect(report.overall).toBe("PASS");
    expect(report.checks.length).toBeGreaterThanOrEqual(20);
  });

  it("passes on the capsule file written by the CLI (capsule-replay/capsule.json)", () => {
    const file = JSON.parse(readFileSync(new URL("../capsule.json", import.meta.url), "utf8"));
    expect(replayCapsule(file).overall).toBe("PASS");
  });

  it("passes after export and import through JSON", () => {
    const text = exportCapsule(buildCapsule());
    expect(replayCapsule(importCapsule(text)).overall).toBe("PASS");
  });

  it("re-derives the same roots as the vendored Noema canonicalization", () => {
    const vendored = deriveObjectRoots(SUBJECT_OBJECT);
    expect(objectRootOf(SUBJECT_OBJECT)).toBe(vendored.objectRoot);
    expect(evidenceRootOf(SUBJECT_OBJECT.evidence)).toBe(vendored.evidenceRoot);
  });

  it("re-derives the Phase 1 recorded roots", () => {
    expect(objectRootOf(SUBJECT_OBJECT)).toBe(EXPECTED_PHASE1_ROOTS.objectRoot);
    expect(evidenceRootOf(SUBJECT_OBJECT.evidence)).toBe(EXPECTED_PHASE1_ROOTS.evidenceRoot);
  });

  it("reproduces the Phase 1 mandate decision: reason codes and policy checks", () => {
    const capsule = buildCapsule();
    expect(capsule.policy.decision).toBe(PHASE1.mandate.decision);
    expect(capsule.policy.decisionReceipt.reasonCodes).toEqual(PHASE1.mandate.reasonCodes);
    expect(
      capsule.policy.decisionReceipt.policyChecks.map((c) => ({ ruleId: c.ruleId, result: c.result, reasonCode: c.reasonCode }))
    ).toEqual(PHASE1.mandate.policyChecks);
  });

  it("the Phase 1 capsule root reproduces from its own recorded content", () => {
    const { capsuleRoot, ...content } = PHASE1;
    expect(keccakOfJcs({ domain: "phase1:capsule-record:v1", hashingVersion: "noema-hashing-v1", ...content })).toBe(capsuleRoot);
  });

  it("re-derives the decision receipt byte-for-byte (canonical JSON)", () => {
    const capsule = buildCapsule();
    const report = replayCapsule(capsule);
    const row = report.checks.find((c) => c.id === "policy:decision-receipt");
    expect(row?.result).toBe("PASS");
    expect(jcs(capsule.policy.decisionReceipt).length).toBeGreaterThan(0);
  });

  it("reports the checks it did not re-run", () => {
    const report = replayCapsule(buildCapsule());
    expect(report.notRechecked.some((item) => item.includes("liveRead"))).toBe(true);
    expect(report.notRechecked.some((item) => item.includes("verifier"))).toBe(true);
  });

  it("FAILS a capsule missing a section, without throwing", () => {
    const broken = JSON.parse(exportCapsule(buildCapsule()));
    delete broken.receipt;
    const report = replayCapsule(broken);
    expect(report.overall).toBe("FAIL");
    expect(report.checks[0]?.id).toBe("shape");
  });
});
