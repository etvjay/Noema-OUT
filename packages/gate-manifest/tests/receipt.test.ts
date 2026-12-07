// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import { buildCapsule } from "../../capsule-replay/src/capsule";
import { SUBJECT_OBJECT } from "../../capsule-replay/src/subject";
import { buildCapsuleReceipt, verifyCapsuleReceipt, type CapsuleReceipt } from "../src/capsule-receipt";
import { INPUT, OUTPUT } from "../src/constants";
import { digestBytes, digestFile, fileRef, readJson, type FileDigest } from "../src/io";
import type { Json } from "../src/hashing";
import { repoPath } from "../src/paths";

const CAPSULE_PATH = repoPath(INPUT.phase3Capsule);
const capsule = readJson<Json>(CAPSULE_PATH);
const saved = readJson<CapsuleReceipt>(repoPath(OUTPUT.capsuleReceipt));
const phase1 = readJson<{ object: { objectRoot: string; evidenceRoot: string } }>(repoPath(INPUT.phase1Capsule)).object;
const capsuleFile = digestFile(CAPSULE_PATH);
const pins = {
  objectRoot: saved.commitment.objectRoot,
  capsuleRoot: saved.commitment.capsuleRoot,
  commitmentDigest: saved.commitment.commitmentDigest
};

/** The digest of a capsule written as the Phase 3 files are written (two-space JSON, final newline). */
function digestOfCopy(value: unknown): FileDigest {
  return digestBytes(new TextEncoder().encode(`${JSON.stringify(value, null, 2)}\n`));
}

describe("Phase 3 capsule receipt", () => {
  it("rebuilds the saved receipt from the capsule, with replay at 24 of 24", () => {
    const rebuilt = buildCapsuleReceipt(capsule, fileRef(INPUT.phase3Capsule));
    expect(rebuilt.replay.overall).toBe("PASS");
    expect(rebuilt.replay.passed).toBe(24);
    expect(rebuilt).toEqual(saved);
  });

  it("commits to the Phase 1 object and evidence roots, the as-of time, and BLOCK", () => {
    expect(saved.commitment.objectRoot).toBe(phase1.objectRoot);
    expect(saved.commitment.evidenceRoot).toBe(phase1.evidenceRoot);
    expect(saved.commitment.asOfIso).toBe("2026-12-01T10:00:00.000Z");
    expect(saved.commitment.asOfMs).toBe(1796119200000);
    expect(saved.commitment.decision).toBe("BLOCK");
    expect(saved.externalPin.published).toBe(false);
  });

  it("verifies for internal consistency with no pins, and says no pin was supplied", () => {
    const outcome = verifyCapsuleReceipt({ receipt: saved, capsule, capsuleFile, pins: {} });
    expect(outcome.verdict).toBe("VERIFIED");
    expect(outcome.externalPins).toEqual([]);
  });

  it("verifies against correct supplied pins", () => {
    const outcome = verifyCapsuleReceipt({ receipt: saved, capsule, capsuleFile, pins });
    expect(outcome.verdict).toBe("VERIFIED");
    expect(outcome.externalPins).toHaveLength(3);
  });

  it("fails when a pinned object root is wrong", () => {
    const wrong = { ...pins, objectRoot: `0x${"00".repeat(32)}` };
    const outcome = verifyCapsuleReceipt({ receipt: saved, capsule, capsuleFile, pins: wrong });
    expect(outcome.verdict).toBe("FAILED");
    expect(outcome.checks.find((check) => check.id === "pin:object-root")?.result).toBe("FAIL");
  });

  it("fails for a tampered copy of the capsule, even when its file digest is recomputed", () => {
    const tampered = structuredClone(capsule);
    (tampered.policy as Json).decision = "ALLOW";
    const outcome = verifyCapsuleReceipt({ receipt: saved, capsule: tampered, capsuleFile: digestOfCopy(tampered), pins: {} });
    expect(outcome.verdict).toBe("FAILED");
    const failed = outcome.checks.filter((check) => check.result === "FAIL").map((check) => check.id);
    expect(failed).toEqual(expect.arrayContaining(["commitment:decision", "commitment:capsule-root", "commitment:digest"]));
  });

  it("a consistent forgery passes internal checks but fails the supplied pins", () => {
    const object = structuredClone(SUBJECT_OBJECT);
    const first = object.evidence[0];
    if (first === undefined) {
      throw new Error("fixture has no evidence");
    }
    const last = first.contentHash.slice(-1);
    first.contentHash = `${first.contentHash.slice(0, -1)}${last === "0" ? "1" : "0"}`;
    const forged = buildCapsule({ object }) as unknown as Json;
    const forgedFile = digestOfCopy(forged);
    const forgedReceipt = buildCapsuleReceipt(forged, { path: "forged-capsule.json", ...forgedFile });

    const internal = verifyCapsuleReceipt({ receipt: forgedReceipt, capsule: forged, capsuleFile: forgedFile, pins: {} });
    expect(internal.checks.filter((check) => check.result === "FAIL")).toEqual([]);
    expect(internal.verdict).toBe("VERIFIED");

    const pinned = verifyCapsuleReceipt({ receipt: forgedReceipt, capsule: forged, capsuleFile: forgedFile, pins });
    expect(pinned.verdict).toBe("FAILED");
    expect(pinned.checks.filter((check) => check.result === "FAIL").map((check) => check.id)).toEqual(
      expect.arrayContaining(["pin:object-root", "pin:capsule-root"])
    );
  });
});
