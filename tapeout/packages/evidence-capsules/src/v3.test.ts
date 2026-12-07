// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  NOEMA_V3_CAPSULE_DOMAIN,
  NOEMA_V3_HASHING_VERSION,
  SUPERSEDED_USDY_V1_CAPSULE_ROOT,
  SUPERSEDED_V2_CAPSULE_ROOT,
  SUPERSEDED_V3_CAPSULE_ROOT,
  SUPERSEDED_V4_CAPSULE_ROOT,
  SUPERSEDED_V5_CAPSULE_ROOT,
  verifyNoemaV3Capsule
} from "./v3.js";

const REAL_CAPSULE_ROOT = "0x6fd8d85590fe3b4d1a9bcabbf5326bca5cac7cd5bdd77fb7b00f9a6701e79212";
const REAL_OBJECT_ROOT = "0xd999e8ca2bb596739626a2f06866eda8cde811233e937994afc859d48daa4ba6";
const REAL_EVIDENCE_ROOT = "0x47163fe06af1640a76ed0e7bfb2a4eb0fc2c866a9961c6b56d6d718e2533b13d";
// Phase 8d USDY v2 (schema re-seal; predecessor is the v1 capsule). The
// evidence root did not move — the evidence is byte-identical to v1.
const USDY_V2_CAPSULE_ROOT = "0x20144297bfecf11c5565bad2a12f71c12614295d3399f76c7e6bb9075fcce7f1";
const USDY_V2_OBJECT_ROOT = "0x2a0be031a3930d07ecf376d6b7e80afea09ffa94fc9ff982c1f7bb1aa42e7f8a";
const USDY_V2_EVIDENCE_ROOT = "0xf58fe74fd6f9f105922583df14e28b86d6a5d0443116799a5155c4b834eedf38";

function realCapsule(): unknown {
  const path = fileURLToPath(new URL("../../../apps/web/src/data/nvdax-capsule.json", import.meta.url));
  return JSON.parse(readFileSync(path, "utf8")) as unknown;
}

function realUsdyCapsule(): unknown {
  const path = fileURLToPath(new URL("../../../apps/web/src/data/usdy-capsule.json", import.meta.url));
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
    expect(result.capsule?.subject.objectVersion).toBe(6);
    expect(result.checks.length).toBe(23);
    expect(result.checks.every((check) => check.result === "PASS")).toBe(true);
  });

  it("passes the real Phase 8d USDY v2 capsule and accepts its superseded v1 predecessor", () => {
    const result = verifyNoemaV3Capsule(realUsdyCapsule(), {
      expectedCapsuleRoot: USDY_V2_CAPSULE_ROOT,
      expectedObjectRoot: USDY_V2_OBJECT_ROOT
    });
    expect(result.overall).toBe("PASS");
    expect(result.recomputedCapsuleRoot).toBe(USDY_V2_CAPSULE_ROOT);
    expect(result.recomputedObjectRoot).toBe(USDY_V2_OBJECT_ROOT);
    expect(result.recomputedEvidenceRoot).toBe(USDY_V2_EVIDENCE_ROOT);
    expect(result.issues).toEqual([]);
    expect(result.capsule?.subject.objectId).toBe("obj:usdy-2026");
    expect(result.capsule?.subject.objectVersion).toBe(2);
    expect(result.capsule?.predecessor.capsuleRoot).toBe(SUPERSEDED_USDY_V1_CAPSULE_ROOT);
    expect(checkById(result, "predecessor.chain")).toBe("PASS");
    expect(result.checks.every((check) => check.result === "PASS")).toBe(true);
  });

  it("rejects a USDY v2 capsule whose predecessor names an unknown root", () => {
    const capsule = JSON.parse(JSON.stringify(realUsdyCapsule())) as Record<string, unknown>;
    capsule["predecessor"] = {
      capsuleRoot: "0x0000000000000000000000000000000000000000000000000000000000000000",
      objectId: "obj:usdy-2026",
      note: "Not a superseded root."
    };
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "predecessor.chain")).toBe("FAIL");
    expect(result.overall).toBe("FAIL");
  });

  it("reports the sealed roots and the 4D counts from the real capsule", () => {
    const result = verifyNoemaV3Capsule(realCapsule());
    const byId = new Map(result.checks.map((check) => [check.id, check] as const));
    expect(byId.get("fourD.identity")?.result).toBe("PASS");
    expect(byId.get("fourD.representation")?.result).toBe("PASS");
    expect(byId.get("fourD.rightsObligations")?.result).toBe("PASS");
    expect(byId.get("fourD.exceptionsOpen")?.result).toBe("PASS");
    expect(byId.get("predecessor.chain")?.result).toBe("PASS");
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

  // One changed value per case, set by path: the check named in the last column must fail.
  const ZERO_ROOT = `0x${"00".repeat(32)}`;
  function setPath(record: Record<string, unknown>, path: string[], value: unknown): void {
    let current: Record<string, unknown> = record;
    for (const key of path.slice(0, -1)) current = current[key] as Record<string, unknown>;
    const last = path[path.length - 1];
    if (last !== undefined) current[last] = value;
  }

  it.each([
    ["schemaVersion", ["schemaVersion"], "evidence-capsule/v2", "envelope.schemaVersion"],
    ["status", ["status"], "DRAFT", "envelope.status"],
    ["fixture flag", ["fixture", "fixture"], true, "fixture.labelled"],
    ["label without REAL", ["label"], "Demo capsule", "fixture.labelled"],
    ["superseded root", ["fixture", "supersedes"], "not-a-root", "fixture.supersedes"],
    ["provenance state", ["provenance", "state"], "PASS", "provenance.waived"],
    ["provenance verified flag", ["provenance", "verified"], true, "provenance.waived"],
    ["objectRoot", ["subject", "objectRoot"], ZERO_ROOT, "roots.objectRoot"],
    ["evidenceRoot", ["subject", "evidenceRoot"], ZERO_ROOT, "roots.evidenceRoot"],
    ["objectId", ["subject", "objectId"], "obj:other", "subject.objectId"],
    ["objectVersion", ["subject", "objectVersion"], 1, "subject.objectVersion"],
    ["hashingVersion", ["integrity", "hashingVersion"], "noema-hashing-v2", "integrity.hashingVersion"],
    ["capsuleDomain", ["integrity", "capsuleDomain"], "other-domain", "integrity.domain"],
    ["sealedScope", ["integrity", "sealedScope"], "everything", "integrity.sealedScope"],
    ["identity count", ["fourDimensionalView", "identity", "identifiers"], 99, "fourD.identity"],
    ["verified reads", ["fourDimensionalView", "representation", "verifiedReads"], 0, "fourD.representation"],
    ["rights count", ["fourDimensionalView", "rightsObligations", "rights"], 0, "fourD.rightsObligations"],
    ["open exceptions", ["fourDimensionalView", "evidenceTime", "openExceptions"], 0, "fourD.exceptionsOpen"],
    ["predecessor root", ["predecessor", "capsuleRoot"], ZERO_ROOT, "predecessor.chain"]
  ])("fails the %s check when its value was changed", (label, path, value, checkId) => {
    const capsule = mutatedCapsule();
    setPath(capsule, path as string[], value);
    const result = verifyNoemaV3Capsule(capsule);
    expect(result.overall).toBe("FAIL");
    expect(checkById(result, checkId as string)).toBe("FAIL");
  });

  it("accepts an honestly-null predecessor as a first capsule", () => {
    const capsule = mutatedCapsule();
    capsule["predecessor"] = {
      capsuleRoot: null,
      objectId: null,
      note: "No predecessor — first capsule for this object."
    };
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "predecessor.chain")).toBe("PASS");
    // The seal itself no longer matches — the predecessor is part of the sealed body.
    expect(result.overall).toBe("FAIL");
  });

  it("accepts null supersedes exactly when the predecessor is null (first capsule for a new object)", () => {
    const capsule = mutatedCapsule();
    capsule["predecessor"] = {
      capsuleRoot: null,
      objectId: null,
      note: "No predecessor — first capsule for this object."
    };
    (capsule["fixture"] as Record<string, unknown>)["supersedes"] = null;
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "fixture.supersedes")).toBe("PASS");
    expect(checkById(result, "predecessor.chain")).toBe("PASS");
    // The seal itself no longer matches — the predecessor and fixture are part of the sealed body.
    expect(result.overall).toBe("FAIL");
  });

  // A null capsule root is a first capsule only when the predecessor names
  // its own object (the USDY v1 capsule names obj:usdy-2026) or nothing at
  // all. Naming a different object is not a first capsule.
  it.each([
    ["its own object", "obj:nvdax-2026", "PASS"],
    ["a different object", "obj:other-2026", "FAIL"]
  ])("accepts a null capsule root whose predecessor names %s", (label, predecessorObjectId, expected) => {
    const capsule = mutatedCapsule();
    capsule["predecessor"] = {
      capsuleRoot: null,
      objectId: predecessorObjectId,
      note: "No predecessor capsule — first capsule for this object."
    };
    (capsule["fixture"] as Record<string, unknown>)["supersedes"] = null;
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "fixture.supersedes")).toBe(expected);
    expect(checkById(result, "predecessor.chain")).toBe(expected);
    // The seal itself no longer matches — the predecessor and fixture are part of the sealed body.
    expect(result.overall).toBe("FAIL");
  });

  it("rejects null supersedes when the predecessor is not null", () => {
    const capsule = mutatedCapsule();
    (capsule["fixture"] as Record<string, unknown>)["supersedes"] = null;
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "fixture.supersedes")).toBe("FAIL");
    expect(result.overall).toBe("FAIL");
  });

  it("accepts the v2 capsule root as a predecessor (earlier link in the chain)", () => {
    const capsule = mutatedCapsule();
    capsule["predecessor"] = {
      capsuleRoot: SUPERSEDED_V2_CAPSULE_ROOT,
      objectId: "obj:nvdax-2026",
      note: "Supersedes the v2 capsule (first capsule for this object)."
    };
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "predecessor.chain")).toBe("PASS");
    // The seal itself no longer matches — the predecessor is part of the sealed body.
    expect(result.overall).toBe("FAIL");
  });

  it("accepts the v3 capsule root as a predecessor (earlier link in the chain)", () => {
    const capsule = mutatedCapsule();
    capsule["predecessor"] = {
      capsuleRoot: SUPERSEDED_V3_CAPSULE_ROOT,
      objectId: "obj:nvdax-2026",
      note: "Supersedes the v3 capsule."
    };
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "predecessor.chain")).toBe("PASS");
    // The seal itself no longer matches — the predecessor is part of the sealed body.
    expect(result.overall).toBe("FAIL");
  });

  it("accepts the v4 capsule root as a predecessor (the real capsule's link)", () => {
    const capsule = mutatedCapsule();
    capsule["predecessor"] = {
      capsuleRoot: SUPERSEDED_V4_CAPSULE_ROOT,
      objectId: "obj:nvdax-2026",
      note: "Supersedes the v4 capsule."
    };
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "predecessor.chain")).toBe("PASS");
    // The seal itself no longer matches — the predecessor is part of the sealed body.
    expect(result.overall).toBe("FAIL");
  });

  it("accepts the v5 capsule root as a predecessor (the real capsule's link)", () => {
    const capsule = mutatedCapsule();
    capsule["predecessor"] = {
      capsuleRoot: SUPERSEDED_V5_CAPSULE_ROOT,
      objectId: "obj:nvdax-2026",
      note: "Supersedes the v5 capsule."
    };
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "predecessor.chain")).toBe("PASS");
    // The seal itself no longer matches — the predecessor is part of the sealed body.
    expect(result.overall).toBe("FAIL");
  });

  it("carries observedAt on every sealed claim (v6: G9 data half)", () => {
    const capsule = mutatedCapsule();
    const claims = evidenceOf(capsule)["claims"] as Record<string, unknown>[];
    expect(claims.length).toBe(38);
    for (const claim of claims) {
      expect(typeof claim["observedAt"]).toBe("number");
      expect(claim["observedAt"] as number).toBeGreaterThan(0);
    }
    const liveReread = claims.find((c) => c["id"] === "claim:live-reread-v6");
    expect(liveReread).toBeDefined();
    expect((liveReread?.["value"] as Record<string, unknown>)["result"]).toBe("MATCHED");
    expect(liveReread?.["observedAt"]).toBe(1796633145896);
  });

  it("carries supply + block on every sealed representation (v6: G6)", () => {
    const capsule = mutatedCapsule();
    const representations = evidenceOf(capsule)["representations"] as Record<string, unknown>[];
    expect(representations.length).toBe(12);
    const mantle = representations.find((r) => r["id"] === "rep:nvdax:mantle");
    expect(mantle?.["supply"]).toBe(96878.65328315551);
    expect(mantle?.["supplyRaw"]).toBe("96878653283155516978289");
    expect(mantle?.["block"]).toBe(104251404);
    expect(mantle?.["decimals"]).toBe(18);
    expect(mantle?.["codeBytes"]).toBe(2138);
    expect(mantle?.["observedAt"]).toBe(1796633120000);
    for (const rep of representations) {
      if (rep["status"] === "ACTIVE") {
        expect(typeof rep["supply"]).toBe("number");
        expect(typeof rep["supplyRaw"]).toBe("string");
      }
    }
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

  function firstClaims(
    capsule: Record<string, unknown>
  ): [Record<string, unknown> | undefined, Record<string, unknown> | undefined] {
    const objectClaims = objectOf(capsule)["claims"] as Record<string, unknown>[];
    const evidenceClaims = evidenceOf(capsule)["claims"] as Record<string, unknown>[];
    return [objectClaims[0], evidenceClaims[0]];
  }

  it("fails a claim left with no evidence reference", () => {
    const capsule = mutatedCapsule();
    const [objectClaim, evidenceClaim] = firstClaims(capsule);
    if (objectClaim !== undefined) objectClaim["evidenceRefs"] = [];
    if (evidenceClaim !== undefined) evidenceClaim["evidenceRefs"] = [];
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

  it.each([
    ["INFERRED_NOT_VERIFIED", "INFERRED"],
    ["VERIFIED", "VERIFIED"]
  ])("derives the %s displayStatus for a %s claim", (displayStatus, state) => {
    const capsule = mutatedCapsule();
    const [objectClaim, evidenceClaim] = firstClaims(capsule);
    if (objectClaim !== undefined) objectClaim["state"] = state;
    if (evidenceClaim !== undefined) {
      evidenceClaim["state"] = state;
      evidenceClaim["displayStatus"] = displayStatus;
    }
    const result = verifyNoemaV3Capsule(capsule);
    expect(checkById(result, "evidence.view")).toBe("PASS");
    expect(result.overall).toBe("FAIL");
  });

  function firstEvidenceItems(
    capsule: Record<string, unknown>
  ): [Record<string, unknown> | undefined, Record<string, unknown> | undefined] {
    const objectEvidence = objectOf(capsule)["evidence"] as Record<string, unknown>[];
    const evidenceItems = evidenceOf(capsule)["items"] as Record<string, unknown>[];
    return [objectEvidence[0], evidenceItems[0]];
  }

  it("derives STALE_NOT_VERIFIED for a claim on stale evidence", () => {
    const capsule = mutatedCapsule();
    const [firstObjectItem, firstEvidenceItem] = firstEvidenceItems(capsule);
    const evidenceClaims = evidenceOf(capsule)["claims"] as Record<string, unknown>[];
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
    const [firstObjectItem, firstEvidenceItem] = firstEvidenceItems(capsule);
    const objectRepresentations = objectOf(capsule)["representations"] as Record<string, unknown>[];
    const evidenceRepresentations = evidenceOf(capsule)["representations"] as Record<string, unknown>[];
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
