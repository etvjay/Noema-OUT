// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import { BASE_OBJECT, CUSTODY_CLAIM, NAV_CLAIM, cloneObject } from "../src/base-object";
import { conflictCase, staleNavCase, tamperCase, type ObjectCase } from "../src/cases";
import { buildObjectReport } from "../src/object-view";
import { CONFLICT_EXCEPTION, DENIAL_CLAIM, custodyConflictVersion } from "../src/versions";

function stateOf(item: ObjectCase, id: string): string | undefined {
  return item.claims.find((claim) => claim.id === id)?.state;
}

function displayOf(item: ObjectCase, id: string): string | undefined {
  return item.claims.find((claim) => claim.id === id)?.displayStatus;
}

function expectPassingAndDocumented(
  checks: readonly { pass: boolean }[],
  proves: readonly string[],
  doesNotProve: readonly string[]
): void {
  expect(checks.filter((check) => !check.pass)).toEqual([]);
  expect(proves.length).toBeGreaterThan(0);
  expect(doesNotProve.length).toBeGreaterThan(0);
}

describe("Case A: stale NAV evidence", () => {
  const item = staleNavCase();

  it("keeps the object visible, with the NAV claim marked STALE", () => {
    expect(item.objectVisible).toBe(true);
    expect(stateOf(item, NAV_CLAIM)).toBe("STALE");
    expect(displayOf(item, NAV_CLAIM)).toBe("STALE_NOT_VERIFIED");
    expect(item.reducedStatus).toBe("STALE");
  });

  it("leaves the custody claim visible and unchanged", () => {
    expect(stateOf(item, CUSTODY_CLAIM)).toBe("VERIFIED");
  });

  it("states what it proves and does not prove, and every check passes", () => {
    expectPassingAndDocumented(item.checks, item.proves, item.doesNotProve);
  });
});

describe("Case B: conflicting evidence", () => {
  const item = conflictCase();
  const after = buildObjectReport(custodyConflictVersion(cloneObject(BASE_OBJECT)));

  it("shows the object as CONFLICTING, with both sides listed", () => {
    expect(item.objectVisible).toBe(true);
    expect(item.reducedStatus).toBe("CONFLICTING");
    expect(stateOf(item, CUSTODY_CLAIM)).toBe("CONFLICTING");
    expect(stateOf(item, DENIAL_CLAIM)).toBe("CONFLICTING");
  });

  it("shows neither custody claim as VERIFIED", () => {
    expect(displayOf(item, CUSTODY_CLAIM)).not.toBe("VERIFIED");
    expect(displayOf(item, DENIAL_CLAIM)).not.toBe("VERIFIED");
  });

  it("keeps the BLOCKING conflict exception open, and drops no recorded claim, evidence, or exception", () => {
    expect(after.exceptions.find((row) => row.id === CONFLICT_EXCEPTION)).toMatchObject({
      severity: "BLOCKING",
      status: "OPEN"
    });
    const claimIds = new Set(after.claims.map((row) => row.id));
    const evidenceIds = new Set(after.evidence.map((row) => row.id));
    const exceptionIds = new Set(after.exceptions.map((row) => row.id));
    for (const claim of BASE_OBJECT.claims) expect(claimIds.has(claim.id)).toBe(true);
    for (const evidence of BASE_OBJECT.evidence) expect(evidenceIds.has(evidence.id)).toBe(true);
    for (const exception of BASE_OBJECT.exceptions) expect(exceptionIds.has(exception.id)).toBe(true);
  });

  it("states what it proves and does not prove, and every check passes", () => {
    expectPassingAndDocumented(item.checks, item.proves, item.doesNotProve);
  });
});

describe("Case C: tampered capsule", () => {
  const item = tamperCase();
  const run = (name: string) => item.runs.find((row) => row.name === name);

  it("replays the genuine capsule PASS, on internal checks and with pins", () => {
    expect(run("genuine capsule, internal checks")).toMatchObject({ overall: "PASS", passed: 24, total: 24 });
    expect(run("genuine capsule, with pins")).toMatchObject({ overall: "PASS", passed: 26, total: 26 });
  });

  it("FAILs a naive edit on the subject roots and the capsule root", () => {
    const naive = run("naive edit, internal checks");
    expect(naive?.overall).toBe("FAIL");
    expect(naive?.failedIds).toEqual(
      expect.arrayContaining(["subject:object-root", "subject:evidence-root", "integrity:capsule-root"])
    );
  });

  it("FAILs a naive edit with pins, on the pinned object root", () => {
    expect(run("naive edit, with pins")?.overall).toBe("FAIL");
    expect(run("naive edit, with pins")?.failedIds).toContain("pin:object-root");
  });

  it("PASSes a consistent forgery on internal checks, and FAILs it with pins", () => {
    expect(run("consistent forgery, internal checks")?.overall).toBe("PASS");
    expect(run("consistent forgery, with pins")?.failedIds).toEqual(
      expect.arrayContaining(["pin:object-root", "pin:capsule-root"])
    );
  });

  it("finds the Phase 3 capsule file matching its pin, and shows the consumer decision unchanged by the flag edit", () => {
    expect(item.capsuleSha256Matches).toBe(true);
    expect(item.consumerAfterEdit).toBe(item.consumerBefore);
  });

  it("states what it proves and does not prove, and every check passes", () => {
    expectPassingAndDocumented(item.checks, item.proves, item.doesNotProve);
  });
});
