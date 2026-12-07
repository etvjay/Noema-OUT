// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import { BASE_OBJECT, NAV_CLAIM, NAV_EVIDENCE } from "../src/base-object";
import { buildObjectReport } from "../src/object-view";
import { PINS } from "../src/pins";

const report = buildObjectReport(BASE_OBJECT);

describe("the Economic Object as recorded in Phase 1", () => {
  it("lists every claim, evidence item, and exception", () => {
    expect(report.claims).toHaveLength(3);
    expect(report.evidence).toHaveLength(3);
    expect(report.exceptions).toHaveLength(1);
  });

  it("records a classification, but no identifiers, representations, rights, obligations, or restrictions", () => {
    expect(report.identity.primary).toBe("BOND");
    expect(report.identity.identifiers).toEqual([]);
    expect(report.representation.representations).toEqual([]);
    expect(report.rightsAndObligations).toEqual({ parties: [], rights: [], obligations: [], restrictions: [] });
  });

  it("reproduces the Phase 1 pins, with two independent root methods", () => {
    expect(report.roots).toMatchObject({
      objectRoot: PINS.objectRoot,
      evidenceRoot: PINS.evidenceRoot,
      independentAgree: true,
      matchesPins: true
    });
  });

  it("reports the recorded status and the derived status, and says that they differ", () => {
    expect(report.status).toEqual({ recorded: "PARTIALLY_RESOLVED", reduced: "STALE", agrees: false });
  });

  it("reports lineage as invalid, with no provenance edges and no source snapshots", () => {
    expect(report.lineage.valid).toBe(false);
    expect(report.lineage.provenanceEdges).toBe(0);
    expect(report.lineage.issueCodes).toEqual(
      expect.arrayContaining(["PROVENANCE_EDGE_MISSING", "SOURCE_SNAPSHOT_MISSING"])
    );
  });

  it("puts the NAV evidence 60 days old, outside the 7-day window, and the verifier FAILs it", () => {
    const nav = report.evidence.find((row) => row.id === NAV_EVIDENCE);
    expect(nav).toMatchObject({ withinWindow: false, declaredFreshness: "STALE", referencedBy: [NAV_CLAIM] });
    expect(nav?.ageDays).toBe(60);
    expect(report.verification.overall).toBe("FAIL");
    expect(report.verification.checks.some((row) => row.type === "FRESHNESS" && row.result === "FAIL")).toBe(true);
  });
});
