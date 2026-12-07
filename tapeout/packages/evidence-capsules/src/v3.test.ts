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

function mutatedCapsule(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(realCapsule())) as Record<string, unknown>;
}

function checkById(result: ReturnType<typeof verifyNoemaV3Capsule>, id: string): string | undefined {
  return result.checks.find((check) => check.id === id)?.result;
}

function objectOf(capsule: Record<string, unknown>): Record<string, unknown> {
  return (capsule["subject"] as Record<string, unknown>)["object"] as Record<string, unknown>;
}

function evidenceOf(capsule: Record<string, unknown>): Record<string, unknown> {
  return capsule["evidence"] as Record<string, unknown>;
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
    expect(result.checks).toHaveLength(1);
    expect(result.checks[0]?.id).toBe("schema.parse");
    expect(result.issues.join("; ")).toContain("subject");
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
    expect(checkById(result, "pins.capsuleRoot")).toBe("FAIL");
    expect(result.recomputedCapsuleRoot).toBe(REAL_CAPSULE_ROOT);
  });

  it("fails the pinned object root when the pin names another root", () => {
    const result = verifyNoemaV3Capsule(realCapsule(), { expectedObjectRoot: `0x${"33".repeat(32)}` });
    expect(result.overall).toBe("FAIL");
    expect(checkById(result, "pins.objectRoot")).toBe("FAIL");
    expect(result.recomputedObjectRoot).toBe(REAL_OBJECT_ROOT);
  });

  it.each([
    [
      "schemaVersion",
      (capsule: Record<string, unknown>) => {
        capsule["schemaVersion"] = "evidence-capsule/v2";
      },
      "envelope.schemaVersion"
    ],
    [
      "status",
      (capsule: Record<string, unknown>) => {
        capsule["status"] = "DRAFT";
      },
      "envelope.status"
    ],
    [
      "fixture flag",
      (capsule: Record<string, unknown>) => {
        (capsule["fixture"] as Record<string, unknown>)["fixture"] = true;
      },
      "fixture.labelled"
    ],
    [
      "label without REAL",
      (capsule: Record<string, unknown>) => {
        capsule["label"] = "Demo capsule";
      },
      "fixture.labelled"
    ],
    [
      "superseded root",
      (capsule: Record<string, unknown>) => {
        (capsule["fixture"] as Record<string, unknown>)["supersedes"] = "not-a-root";
      },
      "fixture.supersedes"
    ],
    [
      "provenance state",
      (capsule: Record<string, unknown>) => {
        (capsule["provenance"] as Record<string, unknown>)["state"] = "PASS";
      },
      "provenance.waived"
    ],
    [
      "provenance verified flag",
      (capsule: Record<string, unknown>) => {
        (capsule["provenance"] as Record<string, unknown>)["verified"] = true;
      },
      "provenance.waived"
    ]
  ])("fails the %s check when its value was changed", (label, mutate, checkId) => {
    const capsule = mutatedCapsule();
    mutate(capsule);
    const result = verifyNoemaV3Capsule(capsule);
    expect(result.overall).toBe("FAIL");
    expect(checkById(result, checkId)).toBe("FAIL");
  });

  it.each([
    [
      "objectRoot",
      (capsule: Record<string, unknown>) => {
        (capsule["subject"] as Record<string, unknown>)["objectRoot"] = `0x${"00".repeat(32)}`;
      },
      "roots.objectRoot"
    ],
    [
      "evidenceRoot",
      (capsule: Record<string, unknown>) => {
        (capsule["subject"] as Record<string, unknown>)["evidenceRoot"] = `0x${"00".repeat(32)}`;
      },
      "roots.evidenceRoot"
    ],
    [
      "objectId",
      (capsule: Record<string, unknown>) => {
        (capsule["subject"] as Record<string, unknown>)["objectId"] = "obj:other";
      },
      "subject.objectId"
    ],
    [
      "objectVersion",
      (capsule: Record<string, unknown>) => {
        (capsule["subject"] as Record<string, unknown>)["objectVersion"] = 1;
      },
      "subject.objectVersion"
    ],
    [
      "hashingVersion",
      (capsule: Record<string, unknown>) => {
        (capsule["integrity"] as Record<string, unknown>)["hashingVersion"] = "noema-hashing-v2";
      },
      "integrity.hashingVersion"
    ],
    [
      "capsuleDomain",
      (capsule: Record<string, unknown>) => {
        (capsule["integrity"] as Record<string, unknown>)["capsuleDomain"] = "other-domain";
      },
      "integrity.domain"
    ],
    [
      "sealedScope",
      (capsule: Record<string, unknown>) => {
        (capsule["integrity"] as Record<string, unknown>)["sealedScope"] = "everything";
      },
      "integrity.sealedScope"
    ]
  ])("fails the %s check when its value was changed", (label, mutate, checkId) => {
    const capsule = mutatedCapsule();
    mutate(capsule);
    const result = verifyNoemaV3Capsule(capsule);
    expect(result.overall).toBe("FAIL");
    expect(checkById(result, checkId)).toBe("FAIL");
  });

  it.each([
    [
      "identity count",
      (capsule: Record<string, unknown>) => {
        ((capsule["fourDimensionalView"] as Record<string, unknown>)["identity"] as Record<string, unknown>)[
          "identifiers"
        ] = 99;
      },
      "fourD.identity"
    ],
    [
      "verified reads",
      (capsule: Record<string, unknown>) => {
        ((capsule["fourDimensionalView"] as Record<string, unknown>)["representation"] as Record<string, unknown>)[
          "verifiedReads"
        ] = 0;
      },
      "fourD.representation"
    ],
    [
      "rights count",
      (capsule: Record<string, unknown>) => {
        ((capsule["fourDimensionalView"] as Record<string, unknown>)["rightsObligations"] as Record<string, unknown>)[
          "rights"
        ] = 0;
      },
      "fourD.rightsObligations"
    ],
    [
      "open exceptions",
      (capsule: Record<string, unknown>) => {
        ((capsule["fourDimensionalView"] as Record<string, unknown>)["evidenceTime"] as Record<string, unknown>)[
          "openExceptions"
        ] = 0;
      },
      "fourD.exceptionsOpen"
    ],
    [
      "predecessor root",
      (capsule: Record<string, unknown>) => {
        (capsule["predecessor"] as Record<string, unknown>)["capsuleRoot"] = `0x${"00".repeat(32)}`;
      },
      "predecessor.firstCapsule"
    ]
  ])("fails the %s check when its value was changed", (label, mutate, checkId) => {
    const capsule = mutatedCapsule();
    mutate(capsule);
    const result = verifyNoemaV3Capsule(capsule);
    expect(result.overall).toBe("FAIL");
    expect(checkById(result, checkId)).toBe("FAIL");
  });

  it("fails the evidence view when only the sealed evidence section changes", () => {
    const capsule = mutatedCapsule();
    const items = evidenceOf(capsule)["items"] as Record<string, unknown>[];
    const first = items[0];
    if (first !== undefined) first["source"] = "tampered";
    const result = verifyNoemaV3Capsule(capsule);
    expect(result.overall).toBe("FAIL");
    expect(checkById(result, "evidence.view")).toBe("FAIL");
  });

  it("fails a claim left with no evidence reference", () => {
    const capsule = mutatedCapsule();
    const objectClaims = objectOf(capsule)["claims"] as Record<string, unknown>[];
    const evidenceClaims = evidenceOf(capsule)["claims"] as Record<string, unknown>[];
    const firstObjectClaim = objectClaims[0];
    const firstEvidenceClaim = evidenceClaims[0];
    if (firstObjectClaim !== undefined) firstObjectClaim["evidenceRefs"] = [];
    if (firstEvidenceClaim !== undefined) firstEvidenceClaim["evidenceRefs"] = [];
    const result = verifyNoemaV3Capsule(capsule);
    expect(result.overall).toBe("FAIL");
    expect(checkById(result, "evidence.everyClaimHasEvidence")).toBe("FAIL");
  });

  it("fails a sealed evidence item with a malformed contentHash", () => {
    const capsule = mutatedCapsule();
    const items = evidenceOf(capsule)["items"] as Record<string, unknown>[];
    const first = items[0];
    if (first !== undefined) first["contentHash"] = "not-a-hash";
    const result = verifyNoemaV3Capsule(capsule);
    expect(result.overall).toBe("FAIL");
    expect(checkById(result, "evidence.hashesWellFormed")).toBe("FAIL");
  });

  it("derives INFERRED_NOT_VERIFIED for an inferred claim", () => {
    const capsule = mutatedCapsule();
    const objectClaims = objectOf(capsule)["claims"] as Record<string, unknown>[];
    const evidenceClaims = evidenceOf(capsule)["claims"] as Record<string, unknown>[];
    const firstObjectClaim = objectClaims[0];
    const firstEvidenceClaim = evidenceClaims[0];
    if (firstObjectClaim !== undefined) firstObjectClaim["state"] = "INFERRED";
    if (firstEvidenceClaim !== undefined) {
      firstEvidenceClaim["state"] = "INFERRED";
      firstEvidenceClaim["displayStatus"] = "INFERRED_NOT_VERIFIED";
    }
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "evidence.view")).toBe("PASS");
    expect(result.overall).toBe("FAIL");
  });

  it("derives VERIFIED for a verified claim", () => {
    const capsule = mutatedCapsule();
    const objectClaims = objectOf(capsule)["claims"] as Record<string, unknown>[];
    const evidenceClaims = evidenceOf(capsule)["claims"] as Record<string, unknown>[];
    const firstObjectClaim = objectClaims[0];
    const firstEvidenceClaim = evidenceClaims[0];
    if (firstObjectClaim !== undefined) firstObjectClaim["state"] = "VERIFIED";
    if (firstEvidenceClaim !== undefined) {
      firstEvidenceClaim["state"] = "VERIFIED";
      firstEvidenceClaim["displayStatus"] = "VERIFIED";
    }
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "evidence.view")).toBe("PASS");
    expect(result.overall).toBe("FAIL");
  });

  it("derives STALE_NOT_VERIFIED for a claim on stale evidence", () => {
    const capsule = mutatedCapsule();
    const objectEvidence = objectOf(capsule)["evidence"] as Record<string, unknown>[];
    const evidenceItems = evidenceOf(capsule)["items"] as Record<string, unknown>[];
    const evidenceClaims = evidenceOf(capsule)["claims"] as Record<string, unknown>[];
    const firstObjectItem = objectEvidence[0];
    const firstEvidenceItem = evidenceItems[0];
    if (firstObjectItem !== undefined) firstObjectItem["freshness"] = "STALE";
    if (firstEvidenceItem !== undefined) firstEvidenceItem["freshness"] = "STALE";
    const staleId = firstObjectItem?.["id"] as string | undefined;
    for (const claim of evidenceClaims) {
      const refs = claim["evidenceRefs"] as string[];
      if (staleId !== undefined && refs.includes(staleId)) claim["displayStatus"] = "STALE_NOT_VERIFIED";
    }
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "evidence.view")).toBe("PASS");
    expect(result.overall).toBe("FAIL");
  });

  it("derives UNKNOWN freshness and unknown network when the object omits them", () => {
    const capsule = mutatedCapsule();
    const objectEvidence = objectOf(capsule)["evidence"] as Record<string, unknown>[];
    const evidenceItems = evidenceOf(capsule)["items"] as Record<string, unknown>[];
    const objectRepresentations = objectOf(capsule)["representations"] as Record<string, unknown>[];
    const evidenceRepresentations = evidenceOf(capsule)["representations"] as Record<string, unknown>[];
    const firstObjectItem = objectEvidence[0];
    const firstEvidenceItem = evidenceItems[0];
    const firstObjectRepresentation = objectRepresentations[0];
    const firstEvidenceRepresentation = evidenceRepresentations[0];
    if (firstObjectItem !== undefined) delete firstObjectItem["freshness"];
    if (firstEvidenceItem !== undefined) firstEvidenceItem["freshness"] = "UNKNOWN";
    if (firstObjectRepresentation !== undefined) delete firstObjectRepresentation["network"];
    if (firstEvidenceRepresentation !== undefined) firstEvidenceRepresentation["network"] = "unknown";
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "evidence.view")).toBe("PASS");
    expect(result.overall).toBe("FAIL");
  });

  it("names the domain and hashing version it seals under", () => {
    expect(NOEMA_V3_CAPSULE_DOMAIN).toBe("phase9:evidence-capsule-v3:v1");
    expect(NOEMA_V3_HASHING_VERSION).toBe("noema-hashing-v1");
  });
});
