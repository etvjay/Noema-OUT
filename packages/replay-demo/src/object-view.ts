// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { computeRoots } from "@noema/canonicalization";
import type { EconomicObject, Evidence, VerificationCheck, VerificationOutcome, VerificationReceipt } from "@noema/economic-kernel";
import { validateEconomicObjectLineage } from "@noema/noema-core";
import { verifyEconomicObject } from "@noema/verification";
import { evidenceRootOf, objectRootOf } from "../../capsule-replay/replay/roots";
import { displayStatusByAge, reducedStatusByAge } from "./freshness";
import { AS_OF_MS, DAY_MS, EVIDENCE_WINDOW_MS } from "./labels";
import { PINS } from "./pins";

export interface ClaimRow {
  id: string;
  property: string;
  value: string;
  state: string;
  displayStatus: string;
  evidenceRefs: string[];
}

export interface EvidenceRow {
  id: string;
  type: string;
  authority: string;
  source: string;
  observedAt: string;
  fetchedAt: string;
  ageDays: number;
  declaredFreshness: string;
  withinWindow: boolean;
  referencedBy: string[];
}

export interface ExceptionRow {
  id: string;
  type: string;
  severity: string;
  status: string;
  affectedClaims: string[];
}

export interface CheckRow {
  id: string;
  type: string;
  result: VerificationOutcome;
  reason: string;
}

export interface LineageRow {
  provenanceEdges: number;
  sourceSnapshotsSupplied: number;
  valid: boolean;
  issueCodes: string[];
}

export interface ObjectReport {
  id: string;
  version: number;
  identity: { primary: string; secondary: string[]; confidence: number; claimRef: string; identifiers: string[] };
  representation: { representations: string[]; relationships: string[] };
  rightsAndObligations: { parties: string[]; rights: string[]; obligations: string[]; restrictions: string[] };
  claims: ClaimRow[];
  evidence: EvidenceRow[];
  exceptions: ExceptionRow[];
  lineage: LineageRow;
  status: { recorded: string; reduced: string; agrees: boolean };
  roots: { objectRoot: string; evidenceRoot: string; independentAgree: boolean; matchesPins: boolean };
  verification: { overall: VerificationOutcome; checks: CheckRow[] };
}

export function isoOf(ms: number): string {
  return new Date(ms).toISOString();
}

/**
 * Status the reducer derives, with evidence age as the single freshness source (Phase 7, FROZEN O3).
 * Claim states are age-derived before the vendored reducer runs; the vendored reducer itself is unchanged.
 * The Phase 3 displayStatus (flag-based) is kept only for the sealed capsule record; the demo display uses
 * displayStatusByAge below.
 */
export function reducedStatus(object: EconomicObject): string {
  return reducedStatusByAge(object);
}

/** Verifier run (vendored noema-verifier-v1) at the as-of time, with the demo freshness window. */
export function verifyAsOf(object: EconomicObject): VerificationReceipt {
  return verifyEconomicObject(object, { nowMs: AS_OF_MS, maxEvidenceAgeMs: EVIDENCE_WINDOW_MS });
}

export function claimRows(object: EconomicObject): ClaimRow[] {
  const evidenceById = new Map<string, Evidence>(object.evidence.map((item): [string, Evidence] => [item.id, item]));
  return object.claims.map((claim) => ({
    id: claim.id,
    property: claim.property,
    value: JSON.stringify(claim.value),
    state: claim.state,
    displayStatus: displayStatusByAge(claim.state, claim.evidenceRefs, evidenceById),
    evidenceRefs: [...claim.evidenceRefs]
  }));
}

export function evidenceRows(object: EconomicObject, asOfMs: number = AS_OF_MS): EvidenceRow[] {
  return object.evidence.map((item) => {
    const ageMs = asOfMs - item.observedAt;
    return {
      id: item.id,
      type: item.type,
      authority: item.authority,
      source: item.source,
      observedAt: isoOf(item.observedAt),
      fetchedAt: isoOf(item.fetchedAt),
      ageDays: Math.round((ageMs / DAY_MS) * 10) / 10,
      declaredFreshness: item.freshness ?? "UNKNOWN",
      withinWindow: ageMs <= EVIDENCE_WINDOW_MS,
      referencedBy: object.claims.filter((claim) => claim.evidenceRefs.includes(item.id)).map((claim) => claim.id)
    };
  });
}

export function exceptionRows(object: EconomicObject): ExceptionRow[] {
  return object.exceptions.map((item) => ({
    id: item.id,
    type: item.type,
    severity: item.severity,
    status: item.status,
    affectedClaims: [...item.affectedClaims]
  }));
}

/** Lineage with no source snapshots supplied. Each claim needs a provenance edge and a resolvable source. */
export function lineageOf(object: EconomicObject): LineageRow {
  const report = validateEconomicObjectLineage(object, []);
  return {
    provenanceEdges: object.provenance.edges.length,
    sourceSnapshotsSupplied: 0,
    valid: report.valid,
    issueCodes: [...new Set(report.issues.map((issue) => issue.code))].sort()
  };
}

/** Roots from the vendored code and from the independent Phase 3 replay code. */
export function rootsOf(object: EconomicObject): ObjectReport["roots"] {
  const vendored = computeRoots(object);
  const independentObject = objectRootOf(object);
  const independentEvidence = evidenceRootOf(object.evidence);
  return {
    objectRoot: vendored.objectRoot,
    evidenceRoot: vendored.evidenceRoot,
    independentAgree: independentObject === vendored.objectRoot && independentEvidence === vendored.evidenceRoot,
    matchesPins: vendored.objectRoot === PINS.objectRoot && vendored.evidenceRoot === PINS.evidenceRoot
  };
}

/** True when both roots equal the Phase 1 pins. Only the recorded version 1 can match. */
export function matchesPhase1Pins(object: EconomicObject): boolean {
  return rootsOf(object).matchesPins;
}

function checkRow(check: VerificationCheck): CheckRow {
  return { id: check.id, type: check.type, result: check.result, reason: check.reason ?? "" };
}

/** The Economic Object as a report. Every claim, evidence item, and exception is listed. None is filtered out. */
export function buildObjectReport(object: EconomicObject): ObjectReport {
  const receipt = verifyAsOf(object);
  const reduced = reducedStatus(object);
  return {
    id: object.id,
    version: object.version,
    identity: {
      primary: object.classification.primary,
      secondary: [...object.classification.secondary],
      confidence: object.classification.confidence,
      claimRef: object.classification.claimRef,
      identifiers: object.identifiers.map((item) => `${item.scheme}:${item.value}`)
    },
    representation: {
      representations: object.representations.map((item) => `${item.id} [${item.environment}, ${item.status}]`),
      relationships: object.relationships.map((item) => `${item.id} ${item.predicate} ${item.object}`)
    },
    rightsAndObligations: {
      parties: object.parties.map((item) => `${item.id} (${item.role})`),
      rights: object.rights.map((item) => `${item.id} (${item.type})`),
      obligations: object.obligations.map((item) => `${item.id} (${item.type})`),
      restrictions: object.restrictions.map((item) => `${item.id} (${item.type})`)
    },
    claims: claimRows(object),
    evidence: evidenceRows(object),
    exceptions: exceptionRows(object),
    lineage: lineageOf(object),
    status: { recorded: object.status, reduced, agrees: reduced === object.status },
    roots: rootsOf(object),
    verification: { overall: receipt.overallStatus, checks: receipt.checks.map(checkRow) }
  };
}
