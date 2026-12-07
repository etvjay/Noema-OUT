import { computeRoots } from "@noema/canonicalization";
import { describe, expect, it } from "vitest";
import { parseEconomicObjectSnapshot } from "./object-snapshot.js";

const hex32 = (byte: string): string => `0x${byte.repeat(32)}`;

// A raw Noema projection plus the two implicit timestamps, as exported by a reader.
function snapshotFixture() {
  return {
    id: "obj:bond-1",
    version: 1,
    classification: { primary: "BOND", secondary: [], confidence: 0.9, claimRef: "claim:class" },
    identifiers: [],
    representations: [],
    relationships: [],
    parties: [],
    rights: [],
    obligations: [],
    restrictions: [],
    economics: { asOf: 1700000000000, values: {}, claimRefs: [] },
    claims: [],
    evidence: [
      {
        id: "ev:issuer-filing",
        type: "FILING",
        source: "src:issuer",
        contentHash: hex32("ab"),
        observedAt: 1700000000000,
        fetchedAt: 1700000001000,
        authority: "PRIMARY_SOURCE",
        metadata: { form: "10-K" }
      }
    ],
    attestations: [],
    exceptions: [],
    provenance: { edges: [] },
    verification: { status: "PASS", verifierVersion: "noema-verifier-v1", checks: [] },
    status: "RESOLVED",
    createdAt: 1700000002000,
    updatedAt: 1700000003000
  };
}

const parse = (raw: unknown) => parseEconomicObjectSnapshot(raw);

describe("parseEconomicObjectSnapshot", () => {
  it("accepts a valid projection with canonical createdAt and updatedAt", () => {
    const object = parse(snapshotFixture());
    expect(object.id).toBe("obj:bond-1");
    expect(object.createdAt).toBe(1700000002000);
    expect(object.updatedAt).toBe(1700000003000);
    expect(computeRoots(object).objectRoot).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("keeps the implicit timestamps out of the object root", () => {
    const base = computeRoots(parse(snapshotFixture())).objectRoot;
    const retimed = computeRoots(parse({ ...snapshotFixture(), createdAt: 1, updatedAt: 2 })).objectRoot;
    expect(retimed).toBe(base);
  });

  it("rejects malformed projection fields", () => {
    const fixture = snapshotFixture();
    expect(() => parse({ ...fixture, classification: { ...fixture.classification, confidence: 2 } })).toThrow(
      /classification\.confidence/
    );
    expect(() => parse({ ...fixture, status: "UNKNOWN" })).toThrow(/status/);
    expect(() => parse({ ...fixture, evidence: [{ ...fixture.evidence[0], contentHash: "0x" }] })).toThrow(
      /contentHash/
    );
  });

  it("rejects invalid timestamps", () => {
    const fixture = snapshotFixture();
    expect(() => parse({ ...fixture, createdAt: -1 })).toThrow(/createdAt/);
    expect(() => parse({ ...fixture, updatedAt: 1.5 })).toThrow(/updatedAt/);
    expect(() => parse({ ...fixture, createdAt: "1700000002000" })).toThrow(/createdAt/);
    expect(() => parse({ ...fixture, createdAt: undefined })).toThrow(/createdAt/);
    expect(() => parse({ ...fixture, updatedAt: 1700000001000 })).toThrow(/updatedAt/);
  });

  it("rejects unknown extra properties at the top level and in nested records", () => {
    const fixture = snapshotFixture();
    expect(() => parse({ ...fixture, notes: "not part of the projection" })).toThrow(/notes/);
    expect(() => parse({ ...fixture, classification: { ...fixture.classification, extra: true } })).toThrow(/extra/);
  });

  it("rejects values that are not JSON objects", () => {
    for (const raw of [null, [], "obj:bond-1", 42]) {
      expect(() => parse(raw)).toThrow(/must be a JSON object/);
    }
  });
});
