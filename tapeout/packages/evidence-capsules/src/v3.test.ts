// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { NOEMA_V3_CAPSULE_DOMAIN, NOEMA_V3_HASHING_VERSION, verifyNoemaV3Capsule } from "./v3.js";

const REAL_CAPSULE_ROOT = "0x8bd61a4db9634c6a2a9ed35cd7733b5eab0be198f26233538b3bcfe788a73e95";
const REAL_OBJECT_ROOT = "0xa8f4d4226ca90be48d638ceb83b778850da5616e3babbdf9ecac84629a681c4f";
const REAL_EVIDENCE_ROOT = "0x5c45567cff7ea5bca6b72d30e228956bbc4c9c039338062885ee564c32fa9dd9";

function realCapsule(): unknown {
  const path = fileURLToPath(new URL("../../../apps/web/src/data/nvdax-capsule.json", import.meta.url));
  return JSON.parse(readFileSync(path, "utf8")) as unknown;
}

describe("verifyNoemaV3Capsule", () => {
  it("passes the real Phase 9 capsule and recomputes all three roots", () => {
    const result = verifyNoemaV3Capsule(realCapsule(), {
      expectedCapsuleRoot: REAL_CAPSULE_ROOT,
      expectedObjectRoot: REAL_OBJECT_ROOT
    });
    expect(result.overall).toBe("PASS");
    expect(result.recomputedCapsuleRoot).toBe(REAL_CAPSULE_ROOT);
    expect(result.recomputedObjectRoot).toBe(REAL_OBJECT_ROOT);
    expect(result.recomputedEvidenceRoot).toBe(REAL_EVIDENCE_ROOT);
    expect(result.issues).toEqual([]);
    expect(result.capsule?.subject.objectId).toBe("obj:nvdax-2026");
    expect(result.capsule?.subject.objectVersion).toBe(2);
    expect(result.checks.length).toBeGreaterThan(20);
    expect(result.checks.every((check) => check.result === "PASS")).toBe(true);
  });

  it("reports the sealed roots and the 4D counts from the real capsule", () => {
    const result = verifyNoemaV3Capsule(realCapsule());
    const byId = new Map(result.checks.map((check) => [check.id, check] as const));
    expect(byId.get("fourD.identity")?.result).toBe("PASS");
    expect(byId.get("fourD.representation")?.result).toBe("PASS");
    expect(byId.get("fourD.rightsObligations")?.result).toBe("PASS");
    expect(byId.get("fourD.exceptionsOpen")?.result).toBe("PASS");
    expect(byId.get("predecessor.firstCapsule")?.result).toBe("PASS");
    expect(byId.get("provenance.waived")?.result).toBe("PASS");
    expect(byId.get("fixture.labelled")?.result).toBe("PASS");
  });

  it("fails a capsule whose evidence view no longer matches its subject object", () => {
    const capsule = realCapsule() as Record<string, unknown>;
    const subject = capsule["subject"] as Record<string, unknown>;
    const object = subject["object"] as Record<string, unknown>;
    const evidence = capsule["evidence"] as Record<string, unknown>;
    const claims = evidence["claims"] as Record<string, unknown>[];
    const tampered = {
      ...capsule,
      subject: { ...subject, object: { ...object, claims: [...(object["claims"] as unknown[]).slice(1)] } },
      evidence: { ...evidence, claims: [...claims.slice(1)] }
    };
    const result = verifyNoemaV3Capsule(tampered);
    expect(result.overall).toBe("FAIL");
    expect(result.issues.some((issue) => issue.startsWith("roots.objectRoot"))).toBe(true);
    expect(result.issues.some((issue) => issue.startsWith("integrity.capsuleRoot"))).toBe(true);
  });

  it("fails a capsule whose sealed root was edited without resealing", () => {
    const capsule = realCapsule() as Record<string, unknown>;
    const integrity = capsule["integrity"] as Record<string, unknown>;
    const tampered = { ...capsule, integrity: { ...integrity, capsuleRoot: `0x${"11".repeat(32)}` } };
    const result = verifyNoemaV3Capsule(tampered);
    expect(result.overall).toBe("FAIL");
    expect(result.checks.find((check) => check.id === "integrity.capsuleRoot")?.result).toBe("FAIL");
  });

  it("fails a v2-shaped capsule instead of mistaking it for v3", () => {
    const result = verifyNoemaV3Capsule({
      schemaVersion: "evidence-capsule/v2",
      object: { id: "obj:demo", version: 1, objectRoot: `0x${"aa".repeat(32)}`, evidenceRoot: `0x${"bb".repeat(32)}` },
      policy: { policyRef: "policy:demo", inputSchemaRef: "schema:demo" },
      inputs: [],
      evaluation: { state: "UNAVAILABLE", reason: "none" },
      outcome: "EQUIVALENT",
      tapeout: {
        chainId: 196,
        processorAddress: `0x${"cc".repeat(20)}`,
        circuitId: "1",
        containerAddress: `0x${"dd".repeat(20)}`
      },
      objectVerification: { overallStatus: "PASS", verifierVersion: "v1", verifiedAtMs: 1 },
      provenance: {
        subject: "X Layer TapeOut factory implementation",
        implementation: "0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a",
        state: "WAIVED",
        verified: false,
        scope: "factory provenance only"
      },
      capsuleRoot: `0x${"ee".repeat(32)}`
    });
    expect(result.overall).toBe("FAIL");
    expect(result.capsule).toBeNull();
    expect(result.issues[0]).toContain("schemaVersion");
  });

  it("fails a v3 capsule whose subject object does not parse", () => {
    const capsule = realCapsule() as Record<string, unknown>;
    const subject = capsule["subject"] as Record<string, unknown>;
    const tampered = { ...capsule, subject: { ...subject, object: { id: "obj:broken" } } };
    const result = verifyNoemaV3Capsule(tampered);
    expect(result.overall).toBe("FAIL");
    expect(result.issues[0]).toContain("subject.object");
  });

  it("fails the pinned capsule root when the pin names another root", () => {
    const result = verifyNoemaV3Capsule(realCapsule(), { expectedCapsuleRoot: `0x${"22".repeat(32)}` });
    expect(result.overall).toBe("FAIL");
    expect(result.checks.find((check) => check.id === "pins.capsuleRoot")?.result).toBe("FAIL");
    expect(result.recomputedCapsuleRoot).toBe(REAL_CAPSULE_ROOT);
  });

  it("names the domain and hashing version it seals under", () => {
    expect(NOEMA_V3_CAPSULE_DOMAIN).toBe("phase9:evidence-capsule-v3:v1");
    expect(NOEMA_V3_HASHING_VERSION).toBe("noema-hashing-v1");
  });
});
