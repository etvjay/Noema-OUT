// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import { runPhase5Demo } from "../src/phase5-demo";

describe("phase 5 Economic Object demo, run as the offline part of the demo path", () => {
  it("exits 0 and reports 9 of 9 self-checks", () => {
    const result = runPhase5Demo();
    expect(result.exitCode).toBe(0);
    expect(result.overallLine).toMatch(/9\/9 self-checks PASS/);
  }, 180_000);
});
