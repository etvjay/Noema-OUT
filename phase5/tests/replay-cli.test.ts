// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import { LABEL_ARTIFACT } from "../src/labels";
import { runCli } from "./cli-support";

const TIMEOUT = 60000;

describe("cli/replay.ts", () => {
  it("replays the Phase 3 capsule: exit 0, label first, 24 of 24", () => {
    const run = runCli("cli/replay.ts");
    expect(run.status).toBe(0);
    expect(run.stdout.split("\n")[0]).toBe(LABEL_ARTIFACT);
    expect(run.stdout).toContain("OVERALL PASS (24/24 checks passed)");
  }, TIMEOUT);

  it("compares with the pins: exit 0, 26 of 26", () => {
    const run = runCli("cli/replay.ts", ["--pinned"]);
    expect(run.status).toBe(0);
    expect(run.stdout).toContain("OVERALL PASS (26/26 checks passed)");
  }, TIMEOUT);

  it("FAILs a naive edit visibly: exit 1, and FAIL lines for the roots", () => {
    const run = runCli("cli/replay.ts", ["--tamper=nav-freshness", "--pinned"]);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("FAIL  subject:object-root");
    expect(run.stdout).toContain("FAIL  pin:object-root");
    expect(run.stdout).toContain("OVERALL FAIL (19/26 checks passed)");
  }, TIMEOUT);

  it("passes a consistent forgery without pins, with a note, and FAILs it with pins", () => {
    const internal = runCli("cli/replay.ts", ["--tamper=forged"]);
    expect(internal.status).toBe(0);
    expect(internal.stdout).toContain("passes internal checks by design");
    const pinned = runCli("cli/replay.ts", ["--tamper=forged", "--pinned"]);
    expect(pinned.status).toBe(1);
    expect(pinned.stdout).toContain("FAIL  pin:capsule-root");
  }, TIMEOUT);

  it("FAILs when an expected root differs from the replayed one", () => {
    const run = runCli("cli/replay.ts", ["--expect-object-root=0x" + "0".repeat(64)]);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("FAIL  pin:object-root");
  }, TIMEOUT);

  it("exits 2 for an unknown option", () => {
    expect(runCli("cli/replay.ts", ["--bogus"]).status).toBe(2);
  }, TIMEOUT);

  it("exits 2 for an unknown tamper name", () => {
    expect(runCli("cli/replay.ts", ["--tamper=unknown"]).status).toBe(2);
  }, TIMEOUT);

  it("exits 2 for a file that cannot be read", () => {
    const run = runCli("cli/replay.ts", ["--file=/nonexistent/capsule.json"]);
    expect(run.status).toBe(2);
    expect(run.stderr).toContain("cannot read");
  }, TIMEOUT);
});
