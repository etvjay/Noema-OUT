// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Read-only. Compares the vendored hashing rule with HASHING_SPEC.md on the Phase 3 capsule and writes
// phase4/analysis/hashing-diff.json. It changes no root. Usage: npm run hashing:analysis (exit 0 when written, 2 on error).
import { computeRoots, hashCanonical, HASHING_VERSION as VENDORED_HASHING_VERSION } from "@noema/canonicalization";
import type { EconomicObject } from "@noema/economic-kernel";
import { INPUT, OUTPUT, PHASE4_LABEL } from "../src/constants";
import { linesOf } from "../src/gate";
import {
  HASHING_VERSION,
  SPEC_LISTED_RULE,
  VENDORED_RULE,
  canonicalHash,
  capsuleRootOf,
  evidenceTree,
  leafPayload,
  merkleNodePayload,
  objectPayload,
  rootsWith,
  type HashRule,
  type Json
} from "../src/hashing";
import { fileRef, readJson, readText, writeJson } from "../src/io";
import { repoPath } from "../src/paths";

const SPEC_PATH = INPUT.hashingSpec;
const VENDORED_PATH = INPUT.vendoredCanonicalization;
const ROOTS_PATH = "phase3/replay/roots.ts";
const PHASE3_HASHING_PATH = "phase3/src/hashing.ts";
const HISTORY_PATH = "phase4/evidence/upstream/canonicalization-history.json";
const PHASE1_CAPSULE_DOMAIN = "phase1:capsule-record:v1";

interface Variant {
  id: string;
  description: string;
  rule: HashRule;
}

/** Each variant changes one rule option from the vendored rule, except the spec-listed rule, which changes all of them. */
function variantsOf(): Variant[] {
  const vendored = VENDORED_RULE;
  return [
    { id: "vendored", description: "the rule as shipped", rule: vendored },
    { id: "spec-listed", description: "HASHING_SPEC.md field lists: no hashingVersion, no object domain key", rule: SPEC_LISTED_RULE },
    { id: "vendored-without-object-domain", description: "vendored, object payload without the domain key", rule: { ...vendored, objectDomain: false } },
    { id: "vendored-without-object-hashingVersion", description: "vendored, object payload without hashingVersion", rule: { ...vendored, objectHashingVersion: false } },
    { id: "vendored-without-leaf-hashingVersion", description: "vendored, leaf payload without hashingVersion", rule: { ...vendored, leafHashingVersion: false } },
    { id: "vendored-without-pair-hashingVersion", description: "vendored, Merkle pair payload without hashingVersion", rule: { ...vendored, pairHashingVersion: false } },
    { id: "vendored-without-empty-set-hashingVersion", description: "vendored, empty-set payload without hashingVersion", rule: { ...vendored, emptySetHashingVersion: false } },
    { id: "vendored-absent-locator-omitted", description: "vendored, absent locator left out instead of null", rule: { ...vendored, absentLocator: "omit" } },
    { id: "vendored-absent-freshness-omitted", description: "vendored, absent freshness left out instead of UNKNOWN", rule: { ...vendored, absentFreshness: "omit" } },
    { id: "vendored-layers-not-sorted", description: "vendored, Merkle layers kept in construction order", rule: { ...vendored, sortLayers: false } }
  ];
}

function keysOf(payload: Json): string[] {
  return Object.keys(payload).sort();
}

function differenceOf(vendored: string[], spec: string[]): { onlyVendored: string[]; onlySpecListed: string[] } {
  return {
    onlyVendored: vendored.filter((key) => !spec.includes(key)),
    onlySpecListed: spec.filter((key) => !vendored.includes(key))
  };
}

function specSentences(specText: string): Array<{ sentence: string; lines: number[] }> {
  const sentences = [
    "Object domain: noema:economic-object:v1",
    "The object root hashes this projection:",
    "createdAt, updatedAt, verification.objectRoot, and",
    "Each evidence leaf hashes the canonical object",
    "A pair is formed",
    "An empty evidence set hashes the canonical object",
    "The implementation must reject values that cannot be represented as valid JSON"
  ];
  return sentences.map((sentence) => ({ sentence, lines: linesOf(specText, sentence) }));
}

function vendoredLinesOf(vendoredText: string): Record<string, number[]> {
  const needles = [
    "export function toObjectHashProjection",
    "domain: OBJECT_DOMAIN",
    "hashingVersion: HASHING_VERSION",
    "function evidenceLeafPayload",
    "locator: evidence.locator ?? null",
    "freshness: evidence.freshness ?? \"UNKNOWN\"",
    "leaves: []",
    "const ordered = [left, right].sort()",
    "layer = next.sort()",
    "checks: object.verification.checks.map"
  ];
  return Object.fromEntries(needles.map((needle) => [needle, linesOf(vendoredText, needle)]));
}

function payloadRows(object: Json, sampleEvidence: Json): Array<Record<string, unknown>> {
  const objectVendored = keysOf(objectPayload(object, VENDORED_RULE));
  const objectSpec = keysOf(objectPayload(object, SPEC_LISTED_RULE));
  const leafVendored = keysOf(leafPayload(sampleEvidence, VENDORED_RULE));
  const leafSpec = keysOf(leafPayload(sampleEvidence, SPEC_LISTED_RULE));
  const pairVendored = keysOf(merkleNodePayload({ left: "", right: "" }, true));
  const pairSpec = keysOf(merkleNodePayload({ left: "", right: "" }, false));
  const emptyVendored = keysOf(merkleNodePayload({ leaves: [] }, true));
  const emptySpec = keysOf(merkleNodePayload({ leaves: [] }, false));
  return [
    { payload: "object projection", vendoredKeys: objectVendored, specListedKeys: objectSpec, ...differenceOf(objectVendored, objectSpec) },
    { payload: "evidence leaf", vendoredKeys: leafVendored, specListedKeys: leafSpec, ...differenceOf(leafVendored, leafSpec) },
    { payload: "Merkle node: pair", vendoredKeys: pairVendored, specListedKeys: pairSpec, ...differenceOf(pairVendored, pairSpec) },
    { payload: "Merkle node: empty evidence set", vendoredKeys: emptyVendored, specListedKeys: emptySpec, ...differenceOf(emptyVendored, emptySpec) }
  ];
}

function variantRows(object: Json, evidence: Json[], recorded: Record<string, string>): Array<Record<string, unknown>> {
  return variantsOf().map((variant) => {
    const roots = rootsWith(object, evidence, variant.rule);
    return {
      id: variant.id,
      description: variant.description,
      objectRoot: roots.objectRoot,
      evidenceRoot: roots.evidenceRoot,
      objectRootMatchesRecorded: roots.objectRoot === recorded.objectRoot,
      evidenceRootMatchesRecorded: roots.evidenceRoot === recorded.evidenceRoot
    };
  });
}

function syntheticLayerCheck(evidence: Json[]): Record<string, unknown> {
  const items = Array.from({ length: 5 }, (_, index) => ({
    ...evidence[0],
    id: `ev:synthetic-${index}`,
    contentHash: canonicalHash(`synthetic-${index}`)
  }));
  const sorted = evidenceTree(items, VENDORED_RULE).root;
  const unsorted = evidenceTree(items, { ...VENDORED_RULE, sortLayers: false }).root;
  return {
    leaves: items.length,
    description: "five synthetic items derived from the first Phase 3 evidence item; not part of the capsule",
    vendoredRoot: sorted,
    layersNotSortedRoot: unsorted,
    rootsDiffer: sorted !== unsorted
  };
}

/** Phase 1 capsule root: hashCanonical({ domain, hashingVersion, ...content }), content = every top-level field except capsuleRoot (phase1/capsule-record.ts lines 132-133). */
function phase1CapsuleCheck(): Record<string, unknown> {
  const capsule = readJson<Json>(repoPath(INPUT.phase1Capsule));
  const recordedRoot = capsule.capsuleRoot as string;
  const content: Json = { ...capsule };
  delete content.capsuleRoot;
  const withVendored = hashCanonical({ domain: PHASE1_CAPSULE_DOMAIN, hashingVersion: VENDORED_HASHING_VERSION, ...content });
  const withPhase4 = canonicalHash({ domain: PHASE1_CAPSULE_DOMAIN, hashingVersion: HASHING_VERSION, ...content });
  return {
    formula: "keccak256(JCS({ domain: phase1:capsule-record:v1, hashingVersion, ...content })); content = every top-level field except capsuleRoot",
    hashingVersion: VENDORED_HASHING_VERSION,
    hashingVersionMatchesPhase4Constant: VENDORED_HASHING_VERSION === HASHING_VERSION,
    recordedCapsuleRoot: recordedRoot,
    recomputedWithVendoredHashCanonical: withVendored,
    recomputedWithPhase4Canonicalize: withPhase4,
    matches: withVendored === recordedRoot && withPhase4 === recordedRoot
  };
}

function main(): number {
  const capsule = readJson<Json>(repoPath(INPUT.phase3Capsule));
  const subject = capsule.subject as Json;
  const object = subject.object as Json;
  const evidence = object.evidence as Json[];
  const verification = object.verification as Json;
  const checks = verification.checks as Json[];
  const receipt = capsule.receipt as Json;
  const verificationReceipt = receipt.verificationReceipt as Json;
  const integrity = capsule.integrity as Json;
  const recorded = {
    objectRoot: subject.objectRoot as string,
    evidenceRoot: subject.evidenceRoot as string,
    capsuleRoot: integrity.capsuleRoot as string
  };

  const vendoredLib = computeRoots(object as unknown as EconomicObject);
  const ours = rootsWith(object, evidence, VENDORED_RULE);
  const vendoredParity = {
    libraryObjectRoot: vendoredLib.objectRoot,
    libraryEvidenceRoot: vendoredLib.evidenceRoot,
    reproducedObjectRoot: ours.objectRoot,
    reproducedEvidenceRoot: ours.evidenceRoot,
    equal: vendoredLib.objectRoot === ours.objectRoot && vendoredLib.evidenceRoot === ours.evidenceRoot,
    leafRootsEqual: JSON.stringify(vendoredLib.evidenceLeaves) === JSON.stringify(ours.evidenceLeaves)
  };

  const rows = variantRows(object, evidence, recorded);
  const vendoredRow = rows.find((row) => row.id === "vendored");
  const specRow = rows.find((row) => row.id === "spec-listed");
  const capsuleRecomputed = capsuleRootOf(capsule);

  const specText = readText(repoPath(SPEC_PATH));
  const vendoredText = readText(repoPath(VENDORED_PATH));
  const phase1Check = phase1CapsuleCheck();
  const analysis = {
    schemaVersion: "phase4-hashing-analysis/v1",
    label: PHASE4_LABEL,
    question:
      "Phase 3 PARTIAL (criterion 16): which hashing payloads in the vendored code differ from HASHING_SPEC.md, and which rule reproduces the roots recorded in the Phase 3 capsule?",
    method:
      "Read-only. The vendored rule runs through @noema/canonicalization (computeRoots) and through the parameterized rule in phase4/src/hashing.ts; the two must agree. Each variant changes one rule option and is compared with the recorded roots. No root is changed or written back.",
    inputs: {
      hashingSpec: fileRef(SPEC_PATH),
      vendoredCanonicalization: fileRef(VENDORED_PATH),
      replayRoots: fileRef(ROOTS_PATH),
      phase3Hashing: fileRef(PHASE3_HASHING_PATH),
      phase3Capsule: fileRef(INPUT.phase3Capsule),
      upstreamHistory: fileRef(HISTORY_PATH),
      phase1Capsule: fileRef(INPUT.phase1Capsule)
    },
    recorded: {
      ...recorded,
      verificationReceiptObjectRoot: verificationReceipt.objectRoot,
      verificationReceiptEvidenceRoot: verificationReceipt.evidenceRoot
    },
    phase3Inputs: {
      evidenceItems: evidence.length,
      itemsWithoutLocator: evidence.filter((item) => item.locator === undefined || item.locator === null).length,
      itemsWithoutFreshness: evidence.filter((item) => item.freshness === undefined || item.freshness === null).length,
      verificationChecks: checks.length
    },
    vendoredParity,
    payloadShapes: ["object projection", "evidence leaf", "Merkle pair", "Merkle empty evidence set"],
    payloads: payloadRows(object, evidence[0] ?? {}),
    specSentences: specSentences(specText),
    vendoredLines: vendoredLinesOf(vendoredText),
    variants: rows,
    capsuleRoot: {
      formula: "keccak256(JCS({ domain, hashingVersion, body })), body = every top-level field except integrity",
      domain: "phase3:evidence-capsule-v3:v1",
      specCoverage: "not defined in HASHING_SPEC.md",
      recordedCapsuleRoot: recorded.capsuleRoot,
      recomputedCapsuleRoot: capsuleRecomputed,
      matches: capsuleRecomputed === recorded.capsuleRoot
    },
    phase1Capsule: phase1Check,
    syntheticLayerCheck: syntheticLayerCheck(evidence),
    emptySetCheck: {
      vendoredRoot: rootsWith(object, [], VENDORED_RULE).evidenceRoot,
      specListedRoot: rootsWith(object, [], SPEC_LISTED_RULE).evidenceRoot,
      note: "no empty evidence set occurs in the Phase 3 capsule, so no recorded root tests this payload"
    },
    conclusion: {
      vendoredReproducesRecordedObjectRoot: vendoredRow?.objectRootMatchesRecorded === true,
      vendoredReproducesRecordedEvidenceRoot: vendoredRow?.evidenceRootMatchesRecorded === true,
      vendoredReproducesRecordedCapsuleRoot: capsuleRecomputed === recorded.capsuleRoot,
      vendoredReproducesPhase1CapsuleRoot: phase1Check.matches === true,
      specListedReproducesRecordedObjectRoot: specRow?.objectRootMatchesRecorded === true,
      specListedReproducesRecordedEvidenceRoot: specRow?.evidenceRootMatchesRecorded === true,
      recommendation:
        "Keep the roots as computed (vendored rule, noema-hashing-v1). Amend HASHING_SPEC.md upstream in Noema to state the four payload shapes, the object domain key, the absent-field defaults, the check fields that are hashed, and the Merkle layer order. Do not change Phase 1 or Phase 3 roots."
    },
    upstreamHistory: readJson<unknown>(repoPath(HISTORY_PATH))
  };
  writeJson(repoPath(OUTPUT.hashingAnalysis), analysis);

  console.log(PHASE4_LABEL);
  console.log(`vendored library equals reproduction: ${String(vendoredParity.equal)}`);
  for (const row of rows) {
    console.log(`${String(row.id).padEnd(44)} objectRoot ${String(row.objectRootMatchesRecorded).padEnd(5)} evidenceRoot ${String(row.evidenceRootMatchesRecorded)}`);
  }
  console.log(`capsuleRoot recomputed matches recorded: ${String(capsuleRecomputed === recorded.capsuleRoot)}`);
  console.log(`phase1 capsuleRoot recomputed matches recorded: ${String(phase1Check.matches)}`);
  console.log(`wrote ${OUTPUT.hashingAnalysis}`);
  return 0;
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(`hashing analysis stopped: ${(error as Error).message}`);
  process.exitCode = 2;
}
