// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import { INPUT, OUTPUT } from "../src/constants";
import {
  HASHING_VERSION,
  OBJECT_DOMAIN,
  SPEC_LISTED_RULE,
  VENDORED_RULE,
  canonicalHash,
  capsuleRootOf,
  evidenceTree,
  leafPayload,
  merkleNodePayload,
  objectPayload,
  rootsWith,
  type Json
} from "../src/hashing";
import { readJson } from "../src/io";
import { repoPath } from "../src/paths";

const capsule = readJson<Json>(repoPath(INPUT.phase3Capsule));
const subject = capsule.subject as Json;
const object = subject.object as Json;
const evidence = object.evidence as Json[];
const integrity = capsule.integrity as Json;
const pair = { left: `0x${"11".repeat(32)}`, right: `0x${"22".repeat(32)}` };

describe("hashing rules against the recorded roots", () => {
  it("the vendored rule reproduces the recorded object root, evidence root, and capsule root", () => {
    const roots = rootsWith(object, evidence, VENDORED_RULE);
    expect(roots.objectRoot).toBe(subject.objectRoot);
    expect(roots.evidenceRoot).toBe(subject.evidenceRoot);
    expect(capsuleRootOf(capsule)).toBe(integrity.capsuleRoot);
  });

  it("the vendored rule reproduces the Phase 1 capsule root", () => {
    const phase1 = readJson<Json>(repoPath(INPUT.phase1Capsule));
    const { capsuleRoot, ...content } = phase1;
    expect(canonicalHash({ domain: "phase1:capsule-record:v1", hashingVersion: HASHING_VERSION, ...content })).toBe(capsuleRoot);
  });

  it("the spec-listed rule reproduces neither the object root nor the evidence root", () => {
    const roots = rootsWith(object, evidence, SPEC_LISTED_RULE);
    expect(roots.objectRoot).not.toBe(subject.objectRoot);
    expect(roots.evidenceRoot).not.toBe(subject.evidenceRoot);
  });

  it("the saved hashing analysis agrees with these checks", () => {
    const analysis = readJson<Json>(repoPath(OUTPUT.hashingAnalysis));
    const conclusion = analysis.conclusion as Json;
    expect(conclusion.vendoredReproducesRecordedObjectRoot).toBe(true);
    expect(conclusion.vendoredReproducesRecordedEvidenceRoot).toBe(true);
    expect(conclusion.vendoredReproducesRecordedCapsuleRoot).toBe(true);
    expect(conclusion.specListedReproducesRecordedObjectRoot).toBe(false);
    expect(conclusion.specListedReproducesRecordedEvidenceRoot).toBe(false);
    expect(analysis.payloadShapes).toHaveLength(4);
  });
});

describe("the four payload shapes where the vendored code and HASHING_SPEC.md differ", () => {
  it("1. object projection: the vendored payload adds a domain key and hashingVersion", () => {
    const vendored = objectPayload(object, VENDORED_RULE);
    const listed = objectPayload(object, SPEC_LISTED_RULE);
    expect(Object.keys(vendored).filter((key) => !(key in listed))).toEqual(["domain", "hashingVersion"]);
    expect(vendored.domain).toBe(OBJECT_DOMAIN);
    expect(canonicalHash(vendored)).not.toBe(canonicalHash(listed));
  });

  it("2. evidence leaf: hashingVersion, and an absent locator hashed as null", () => {
    expect(evidence.every((item) => item.locator === undefined)).toBe(true);
    for (const item of evidence) {
      expect(leafPayload(item, VENDORED_RULE)).toHaveProperty("hashingVersion", HASHING_VERSION);
      expect(leafPayload(item, VENDORED_RULE)).toHaveProperty("locator", null);
      expect(leafPayload(item, SPEC_LISTED_RULE)).not.toHaveProperty("hashingVersion");
      expect(canonicalHash(leafPayload(item, VENDORED_RULE))).not.toBe(canonicalHash(leafPayload(item, SPEC_LISTED_RULE)));
    }
  });

  it("3. Merkle pair: hashingVersion is in the pair payload", () => {
    expect(canonicalHash(merkleNodePayload(pair, true))).not.toBe(canonicalHash(merkleNodePayload(pair, false)));
    expect(merkleNodePayload(pair, true)).toHaveProperty("hashingVersion", HASHING_VERSION);
  });

  it("4. empty evidence set: hashingVersion is in the empty-set payload", () => {
    expect(evidenceTree([], VENDORED_RULE).root).not.toBe(evidenceTree([], SPEC_LISTED_RULE).root);
  });
});
