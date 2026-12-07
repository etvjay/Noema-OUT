// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import {
  PHASE3_CAPSULE_PATH,
  TAMPER_NAMES,
  failedIds,
  loadCapsule,
  replayInternal,
  replayPinned,
  sha256OfFile,
  tamperCapsule
} from "../src/capsule-tamper";
import { PINS } from "../src/pins";

const loaded = loadCapsule();

describe("the Phase 3 capsule", () => {
  it("is the file the pins record", () => {
    expect(sha256OfFile(PHASE3_CAPSULE_PATH)).toBe(PINS.phase3CapsuleSha256);
  });

  it("replays PASS on internal checks, 24 of 24", () => {
    const report = replayInternal(loaded.capsule);
    expect(report.overall).toBe("PASS");
    expect(report.checks).toHaveLength(24);
  });

  it("replays PASS with the pins, 26 of 26", () => {
    const report = replayPinned(loaded.capsule);
    expect(report.overall).toBe("PASS");
    expect(report.checks).toHaveLength(26);
  });
});

describe("tampering edits a copy in memory", () => {
  for (const name of TAMPER_NAMES) {
    it(`${name} leaves the loaded capsule and the file on disk unchanged`, () => {
      const before = JSON.stringify(loaded.capsule);
      tamperCapsule(name, loaded.capsule);
      expect(JSON.stringify(loaded.capsule)).toBe(before);
      expect(sha256OfFile(PHASE3_CAPSULE_PATH)).toBe(PINS.phase3CapsuleSha256);
    });
  }
});

describe("what replay catches", () => {
  it("a naive NAV freshness edit FAILs the internal and the pinned replay", () => {
    const edited = tamperCapsule("nav-freshness", loaded.capsule);
    expect(failedIds(replayInternal(edited))).toEqual(
      expect.arrayContaining(["subject:object-root", "integrity:capsule-root"])
    );
    expect(failedIds(replayPinned(edited))).toEqual(expect.arrayContaining(["pin:object-root", "pin:capsule-root"]));
  });

  it("a naive eval-output edit FAILs the internal replay on the local output", () => {
    const edited = tamperCapsule("eval-output", loaded.capsule);
    expect(failedIds(replayInternal(edited))).toEqual(
      expect.arrayContaining(["execution:local-output", "integrity:capsule-root"])
    );
    expect(replayPinned(edited).overall).toBe("FAIL");
  });

  it("a consistent forgery PASSes internal replay, and FAILs only with the pins", () => {
    const forged = tamperCapsule("forged", loaded.capsule);
    expect(replayInternal(forged).overall).toBe("PASS");
    expect(failedIds(replayPinned(forged))).toEqual(expect.arrayContaining(["pin:object-root", "pin:capsule-root"]));
  });
});
