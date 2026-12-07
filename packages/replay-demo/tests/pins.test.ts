// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { computeRoots } from "@noema/canonicalization";
import { describe, expect, it } from "vitest";
import { BASE_OBJECT } from "../src/base-object";
import { PHASE1_CAPSULE_PATH, PHASE3_CAPSULE_PATH, sha256OfFile } from "../src/capsule-tamper";
import { PINS } from "../src/pins";

const PHASE4_RECEIPT_PATH = fileURLToPath(new URL("../../gate-manifest/receipts/phase3-capsule-receipt.json", import.meta.url));

interface Phase1Capsule {
  object: { objectRoot: string; evidenceRoot: string };
  capsuleRoot: string;
}

interface Phase3Capsule {
  subject: { objectRoot: string; evidenceRoot: string };
  integrity: { capsuleRoot: string };
}

interface Phase4Receipt {
  capsule: { sha256: string };
  commitment: { objectRoot: string; evidenceRoot: string; capsuleRoot: string; commitmentDigest: string };
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

describe("recorded pins in src/pins.ts", () => {
  it("are well-formed hex values", () => {
    for (const root of [PINS.objectRoot, PINS.evidenceRoot, PINS.phase1CapsuleRoot, PINS.phase3CapsuleRoot, PINS.commitmentDigest]) {
      expect(root).toMatch(/^0x[0-9a-f]{64}$/);
    }
    for (const digest of [PINS.phase1CapsuleSha256, PINS.phase3CapsuleSha256]) {
      expect(digest).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("match the Phase 1 capsule file", () => {
    const capsule = readJson<Phase1Capsule>(PHASE1_CAPSULE_PATH);
    expect(sha256OfFile(PHASE1_CAPSULE_PATH)).toBe(PINS.phase1CapsuleSha256);
    expect(capsule.object.objectRoot).toBe(PINS.objectRoot);
    expect(capsule.object.evidenceRoot).toBe(PINS.evidenceRoot);
    expect(capsule.capsuleRoot).toBe(PINS.phase1CapsuleRoot);
  });

  it("match the Phase 3 capsule file", () => {
    const capsule = readJson<Phase3Capsule>(PHASE3_CAPSULE_PATH);
    expect(sha256OfFile(PHASE3_CAPSULE_PATH)).toBe(PINS.phase3CapsuleSha256);
    expect(capsule.subject.objectRoot).toBe(PINS.objectRoot);
    expect(capsule.subject.evidenceRoot).toBe(PINS.evidenceRoot);
    expect(capsule.integrity.capsuleRoot).toBe(PINS.phase3CapsuleRoot);
  });

  it("match the Phase 4 receipt, which records the commitment", () => {
    const receipt = readJson<Phase4Receipt>(PHASE4_RECEIPT_PATH);
    expect(receipt.capsule.sha256).toBe(PINS.phase3CapsuleSha256);
    expect(receipt.commitment.objectRoot).toBe(PINS.objectRoot);
    expect(receipt.commitment.evidenceRoot).toBe(PINS.evidenceRoot);
    expect(receipt.commitment.capsuleRoot).toBe(PINS.phase3CapsuleRoot);
    expect(receipt.commitment.commitmentDigest).toBe(PINS.commitmentDigest);
  });

  it("are reproduced from the Phase 1 object by the vendored code", () => {
    const roots = computeRoots(BASE_OBJECT);
    expect(roots.objectRoot).toBe(PINS.objectRoot);
    expect(roots.evidenceRoot).toBe(PINS.evidenceRoot);
  });
});
