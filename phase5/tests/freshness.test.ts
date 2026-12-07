// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Phase 7: evidence age is the single freshness source. Display, reducer, verifier, and mandate must agree.
import { describe, expect, it } from "vitest";
import { BASE_OBJECT, NAV_CLAIM, NAV_EVIDENCE, NAV_WARNING, cloneObject } from "../src/base-object";
import { loadCapsule, navFreshnessEdit } from "../src/capsule-tamper";
import { portfolioMandateConsumer } from "../src/consumers";
import {
  FRESHNESS_RULE,
  ageNormalisedObject,
  displayStatusByAge,
  evidenceAgeMs,
  isWithinWindow,
  reducedStatusByAge
} from "../src/freshness";
import { AS_OF_MS, EVIDENCE_WINDOW_MS } from "../src/labels";
import { buildObjectReport, claimRows, reducedStatus, verifyAsOf } from "../src/object-view";
import { withoutException } from "../src/versions";

function evidenceById(object: typeof BASE_OBJECT): Map<string, (typeof BASE_OBJECT.evidence)[number]> {
  return new Map(object.evidence.map((item): [string, (typeof BASE_OBJECT.evidence)[number]] => [item.id, item]));
}

describe("Phase 7 freshness rule: age is the single source", () => {
  it("states the rule, and the window is 7 days", () => {
    expect(FRESHNESS_RULE).toContain("Age is the single freshness source");
    expect(EVIDENCE_WINDOW_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it("reads age, not the declared flag: NAV evidence is 60 days old, custody evidence is 1 day old", () => {
    const nav = BASE_OBJECT.evidence.find((item) => item.id === NAV_EVIDENCE);
    const custody = BASE_OBJECT.evidence.find((item) => item.id === "ev:phase1-custody-filing");
    expect(nav).toBeDefined();
    expect(custody).toBeDefined();
    expect(Math.round(evidenceAgeMs(nav!, AS_OF_MS) / (24 * 60 * 60 * 1000))).toBe(60);
    expect(isWithinWindow(nav!, AS_OF_MS)).toBe(false);
    expect(isWithinWindow(custody!, AS_OF_MS)).toBe(true);
  });

  it("display, reducer, verifier, and mandate agree on the recorded object", () => {
    const report = buildObjectReport(BASE_OBJECT);
    const nav = report.claims.find((row) => row.id === NAV_CLAIM);
    expect(nav?.displayStatus).toBe("STALE_NOT_VERIFIED");
    expect(report.status.reduced).toBe("STALE");
    expect(report.verification.checks.some((row) => row.type === "FRESHNESS" && row.result === "FAIL")).toBe(true);
    expect(portfolioMandateConsumer(BASE_OBJECT).decision).toBe("BLOCK");
  });

  it("display follows age when the flag disagrees: a flag edit to FRESH changes nothing in the display", () => {
    const loaded = loadCapsule();
    const edited = navFreshnessEdit(loaded.capsule);
    const before = claimRows(loaded.capsule.subject.object).find((row) => row.id === NAV_CLAIM)?.displayStatus;
    const after = claimRows(edited.subject.object).find((row) => row.id === NAV_CLAIM)?.displayStatus;
    expect(before).toBe("STALE_NOT_VERIFIED");
    expect(after).toBe("STALE_NOT_VERIFIED");
  });

  it("reducer follows age: removing the warning alone no longer clears STALE", () => {
    const v1 = cloneObject(BASE_OBJECT);
    const withoutWarning = withoutException(v1, NAV_WARNING);
    expect(reducedStatus(withoutWarning)).toBe("STALE");
    expect(reducedStatusByAge(withoutWarning)).toBe("STALE");
  });

  it("age normalisation does not mutate the recorded object", () => {
    const v1 = cloneObject(BASE_OBJECT);
    const normalised = ageNormalisedObject(v1);
    expect(v1.claims.find((claim) => claim.id === NAV_CLAIM)?.state).toBe("OBSERVED");
    expect(normalised.claims.find((claim) => claim.id === NAV_CLAIM)?.state).toBe("STALE");
    expect(normalised.claims.find((claim) => claim.id === "claim:phase1-custody-verified")?.state).toBe("VERIFIED");
  });

  it("displayStatusByAge reads age, never the flag", () => {
    const byId = evidenceById(BASE_OBJECT);
    // NAV evidence is 60 days old but flagged STALE; custody is 1 day old and flagged FRESH.
    expect(displayStatusByAge("OBSERVED", [NAV_EVIDENCE], byId)).toBe("STALE_NOT_VERIFIED");
    expect(displayStatusByAge("VERIFIED", ["ev:phase1-custody-filing"], byId)).toBe("VERIFIED");
    // A flag that says FRESH on 60-day-old evidence must not clear STALE: relabel the flag in a copy.
    const relabelled = cloneObject(BASE_OBJECT);
    const nav = relabelled.evidence.find((item) => item.id === NAV_EVIDENCE);
    if (nav !== undefined) nav.freshness = "FRESH";
    expect(displayStatusByAge("OBSERVED", [NAV_EVIDENCE], evidenceById(relabelled))).toBe("STALE_NOT_VERIFIED");
    expect(verifyAsOf(relabelled).checks.some((row) => row.type === "FRESHNESS" && row.result === "FAIL")).toBe(true);
  });
});
