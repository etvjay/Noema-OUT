// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// The O2 pins reproduce from the sealed NVDAX v6 capsule: the published
// object and capsule roots pass, and changing one hex digit fails.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { replayCapsule } from "../replay/verify";
import type { Capsule } from "../src/capsule";

const capsule = JSON.parse(
  readFileSync(new URL("../../../verification/phase9-capsule.json", import.meta.url), "utf8")
) as Capsule;
const OBJECT_ROOT = "0xd999e8ca2bb596739626a2f06866eda8cde811233e937994afc859d48daa4ba6";
const CAPSULE_ROOT = "0x6fd8d85590fe3b4d1a9bcabbf5326bca5cac7cd5bdd77fb7b00f9a6701e79212";

describe("O2 pins reproduce from the sealed capsule", () => {
  it("passes with the published pins", () => {
    const report = replayCapsule(capsule, {
      expectedObjectRoot: OBJECT_ROOT,
      expectedCapsuleRoot: CAPSULE_ROOT
    });
    expect(report.overall).toBe("PASS");
    expect(report.checks.length).toBe(24);
    expect(report.checks.find((check) => check.id === "pins.objectRoot")?.result).toBe("PASS");
    expect(report.checks.find((check) => check.id === "pins.capsuleRoot")?.result).toBe("PASS");
  });

  it("fails when one hex digit of the object-root pin changes", () => {
    const wrong = "0xd999e8ca2bb596739626a2f06866eda8cde811233e937994afc859d48daa4ba7";
    const report = replayCapsule(capsule, {
      expectedObjectRoot: wrong,
      expectedCapsuleRoot: CAPSULE_ROOT
    });
    expect(report.overall).toBe("FAIL");
    expect(report.checks.find((check) => check.id === "pins.objectRoot")?.result).toBe("FAIL");
    expect(report.checks.find((check) => check.id === "pins.capsuleRoot")?.result).toBe("PASS");
  });
});
