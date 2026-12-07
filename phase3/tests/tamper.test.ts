// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import { buildCapsule, sealCapsule } from "../src/capsule";
import { SUBJECT_OBJECT } from "../src/subject";
import type { CapsuleBody, EvidenceCapsuleV3 } from "../src/types";
import { replayCapsule, type ReplayReport } from "../replay/verify";

const original = buildCapsule();

function clone(c: EvidenceCapsuleV3): EvidenceCapsuleV3 {
  return JSON.parse(JSON.stringify(c));
}

function bodyOf(c: EvidenceCapsuleV3): CapsuleBody {
  const { integrity, ...body } = clone(c);
  void integrity;
  return body;
}

/** Changes the last hex digit, so the value stays well-formed but no longer matches. */
function flipLastNibble(hex: string): string {
  const last = hex.slice(-1);
  return `${hex.slice(0, -1)}${last === "0" ? "1" : "0"}`;
}

function failedIds(report: ReplayReport): string[] {
  return report.checks.filter((c) => c.result === "FAIL").map((c) => c.id);
}

describe("tamper evidence: replay must FAIL visibly", () => {
  it("baseline: the untouched capsule PASSES", () => {
    expect(replayCapsule(clone(original)).overall).toBe("PASS");
  });

  it("flipped evidence in the subject object FAILS the object and evidence roots", () => {
    const t = clone(original);
    const ev = t.subject.object.evidence[0];
    if (!ev) throw new Error("fixture has no evidence");
    ev.contentHash = flipLastNibble(ev.contentHash);
    const report = replayCapsule(t);
    expect(report.overall).toBe("FAIL");
    expect(failedIds(report)).toEqual(expect.arrayContaining(["subject:object-root", "subject:evidence-root"]));
  });

  it("flipped evidence in the evidence section FAILS the evidence check", () => {
    const t = clone(original);
    const item = t.evidence.items.find((i) => i.id === "ev:phase1-nav-legacy");
    if (!item) throw new Error("fixture has no NAV evidence item");
    item.declaredFreshness = "FRESH";
    const report = replayCapsule(t);
    expect(report.overall).toBe("FAIL");
    // The section is part of the sealed body, so the capsule root also fails until the capsule is re-sealed.
    expect(failedIds(report)).toEqual(["evidence:section", "integrity:capsule-root"]);
  });

  it("flipped eval output FAILS the local-eval check", () => {
    const t = clone(original);
    t.execution.localEval.output = "0x01";
    const report = replayCapsule(t);
    expect(report.overall).toBe("FAIL");
    expect(failedIds(report)).toContain("execution:local-output");
  });

  it("flipped eval output, re-sealed so the capsule root matches again, STILL FAILS", () => {
    const body = bodyOf(original);
    body.execution.localEval.output = "0x01";
    const resealed = sealCapsule(body);
    const report = replayCapsule(resealed);
    expect(report.overall).toBe("FAIL");
    expect(failedIds(report)).toContain("execution:local-output");
    expect(report.checks.find((c) => c.id === "integrity:capsule-root")?.result).toBe("PASS");
  });

  it("flipped capsule root FAILS the integrity check", () => {
    const t = clone(original);
    t.integrity.capsuleRoot = flipLastNibble(t.integrity.capsuleRoot);
    const report = replayCapsule(t);
    expect(report.overall).toBe("FAIL");
    expect(failedIds(report)).toEqual(["integrity:capsule-root"]);
  });

  it("flipped object root in the subject section FAILS the subject check", () => {
    const t = clone(original);
    t.subject.objectRoot = flipLastNibble(t.subject.objectRoot);
    const report = replayCapsule(t);
    expect(report.overall).toBe("FAIL");
    expect(failedIds(report)).toContain("subject:object-root");
  });

  it("a consistent forged capsule PASSES internal replay but FAILS against pinned roots", () => {
    const object = structuredClone(SUBJECT_OBJECT);
    const ev = object.evidence[0];
    if (!ev) throw new Error("fixture has no evidence");
    ev.contentHash = flipLastNibble(ev.contentHash);
    const forged = buildCapsule({ object });

    expect(replayCapsule(forged).overall).toBe("PASS");

    const pins = { expectedObjectRoot: original.subject.objectRoot, expectedCapsuleRoot: original.integrity.capsuleRoot };
    expect(replayCapsule(clone(original), pins).overall).toBe("PASS");
    const pinned = replayCapsule(forged, pins);
    expect(pinned.overall).toBe("FAIL");
    expect(failedIds(pinned)).toEqual(expect.arrayContaining(["pin:object-root", "pin:capsule-root"]));
  });
});

type Path = Array<string | number>;
type Json = Record<string | number, unknown>;

/** Every path in the capsule: each object key and array index, at any depth. */
function allPaths(value: unknown, path: Path = [], out: Path[] = []): Path[] {
  if (path.length > 0) out.push(path);
  if (value !== null && typeof value === "object") {
    for (const key of Object.keys(value)) {
      allPaths((value as Json)[key], [...path, Array.isArray(value) ? Number(key) : key], out);
    }
  }
  return out;
}

function parentOf(doc: unknown, path: Path): Json {
  return path.slice(0, -1).reduce<Json>((cur, key) => cur[key] as Json, doc as Json);
}

function changed(value: unknown): unknown {
  if (typeof value === "string") return /^0x[0-9a-fA-F]+$/.test(value) ? flipLastNibble(value) : `${value}x`;
  if (typeof value === "number") return value + 1;
  if (typeof value === "boolean") return !value;
  return "x";
}

describe("every field is covered by replay", () => {
  it("changing or deleting any field of the genuine capsule makes replay FAIL", () => {
    const escapes: string[] = [];
    for (const path of allPaths(original)) {
      const label = path.join(".");
      const key = path[path.length - 1] as string | number;

      const edited = clone(original);
      const parent = parentOf(edited, path);
      const value = parent[key];
      if (value === null || typeof value !== "object") {
        parent[key] = changed(value);
        if (replayCapsule(edited).overall !== "FAIL") escapes.push(`change ${label}`);
      }

      const removed = clone(original);
      const removedParent = parentOf(removed, path);
      if (Array.isArray(removedParent)) removedParent.splice(key as number, 1);
      else delete removedParent[key];
      if (replayCapsule(removed).overall !== "FAIL") escapes.push(`delete ${label}`);
    }
    expect(escapes).toEqual([]);
  }, 60_000); // about 800 replays; the default 5 s is too short under vitest
});
