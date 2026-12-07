// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import { combineExitCode, describeDemoPath, type LiveStatus } from "../src/demo-path";

describe("demo path exit codes", () => {
  it.each<[number, LiveStatus, number]>([
    [0, "PASS", 0],
    [0, "DIFFERS", 0],
    [0, "SKIPPED", 0],
    [0, "UNAVAILABLE", 2],
    [0, "FAIL", 1],
    [1, "PASS", 1],
    [1, "UNAVAILABLE", 1],
    [1, "SKIPPED", 1],
    [2, "PASS", 1]
  ])("offline exit %i with live %s gives exit %i", (offline, live, expected) => {
    expect(combineExitCode(offline, live)).toBe(expected);
  });

  it("says plainly when the live check did not run", () => {
    expect(describeDemoPath(0, "UNAVAILABLE")).toMatch(/LIVE CHECK NOT RUN/);
  });

  it("says plainly when the live state differs from the recorded state", () => {
    expect(describeDemoPath(0, "DIFFERS")).toMatch(/differ from the recorded state/);
  });
});
