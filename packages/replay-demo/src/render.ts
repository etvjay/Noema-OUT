// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { NAV_EVIDENCE } from "./base-object";
import type { CaseCheck, DemoResult, ObjectCase, ReplayCase } from "./cases";
import {
  AS_OF_MS,
  CONSUMER_TAG,
  EVIDENCE_WINDOW_DAYS,
  LABEL_ARTIFACT,
  LABEL_CHAIN,
  LABEL_CONSUMER,
  LABEL_PRODUCT,
  LABEL_SYNTHETIC
} from "./labels";
import { isoOf, type CheckRow, type ClaimRow, type EvidenceRow, type ExceptionRow, type ObjectReport } from "./object-view";

export const HEADING_OBJECT = "1. THE ECONOMIC OBJECT";
export const HEADING_CASES = "2. ADVERSARIAL CASES: WHAT HAPPENS TO THE OBJECT";
export const HEADING_CONSUMERS = "3. CONSUMERS OF THE OBJECT (readers, not the product)";
export const HEADING_CHECKS = "4. SELF-CHECKS";

/** The parts of a demo run that the printed body is built from. */
export type BodyInput = Pick<DemoResult, "object" | "consumer" | "objectCases" | "replayCase">;

/** A decision outcome: ALLOW, BLOCK, CONDITIONAL, or the label "decision". Such a line must carry the CONSUMER tag. */
const OUTCOME_WORD = /\b(ALLOW|BLOCK|CONDITIONAL)\b|\b[Dd]ecision(?=[\s:.,]|$)/;

/** Words the object section must not use: the mandate, a decision, or an outcome. */
const PRODUCT_FORBIDDEN = /\b[Mm]andate\b|\b[Dd]ecision(?=[\s:.,]|$)|\b(ALLOW|BLOCK|CONDITIONAL)\b/;

/** Lines that state a decision outcome without the CONSUMER tag. An empty result keeps decisions out of the product. */
export function untaggedDecisionLines(lines: readonly string[]): string[] {
  return lines.filter((line) => OUTCOME_WORD.test(line) && !line.includes(CONSUMER_TAG));
}

/** Lines of section 1, the Economic Object, from its heading up to the cases heading. */
export function objectSectionOf(body: readonly string[]): string[] {
  const start = body.indexOf(HEADING_OBJECT);
  const end = body.indexOf(HEADING_CASES);
  return start >= 0 && end > start ? body.slice(start, end) : [];
}

/** True when the object section names no mandate, decision, or outcome. */
export function productSectionIsClean(body: readonly string[]): boolean {
  const section = objectSectionOf(body);
  return section.length > 0 && section.every((line) => !PRODUCT_FORBIDDEN.test(line));
}

const FIELD_WIDTH = 22;

function field(name: string, value: string): string {
  return `  ${`${name}:`.padEnd(FIELD_WIDTH)}${value}`;
}

function list(items: readonly string[], empty: string): string {
  return items.length > 0 ? items.join(", ") : empty;
}

function numbered(steps: readonly string[]): string[] {
  return steps.map((step, index) => `  ${index + 1}. ${step}`);
}

function bullets(items: readonly string[]): string[] {
  return items.map((item) => `  - ${item}`);
}

function checkLine(item: CaseCheck): string {
  return `  ${item.pass ? "PASS" : "FAIL"}  ${item.id}  ${item.detail}`;
}

function asOfText(): string {
  return isoOf(AS_OF_MS);
}

/** Days with at most one decimal place. Singular for one day. */
function daysText(days: number): string {
  const rounded = Math.round(days * 10) / 10;
  return `${rounded} ${rounded === 1 ? "day" : "days"}`;
}

function identityLines(report: ObjectReport): string[] {
  const { identity } = report;
  return [
    "Identity: what the object is",
    field("classification", `${identity.primary}, secondary ${list(identity.secondary, "none")}, confidence ${identity.confidence}`),
    field("classification claim", identity.claimRef),
    field("identifiers", list(identity.identifiers, "none recorded"))
  ];
}

function claimLines(claim: ClaimRow): string[] {
  return [
    `    ${claim.id}`,
    `        ${claim.property} = ${claim.value}`,
    `        state ${claim.state}, shown as ${claim.displayStatus}, evidence ${list(claim.evidenceRefs, "none")}`
  ];
}

function representationLines(report: ObjectReport): string[] {
  return [
    "Representation: how the object describes the asset",
    "  Claims are the object's statements about the asset:",
    ...report.claims.flatMap(claimLines),
    field("representations", list(report.representation.representations, "none recorded")),
    field("relationships", list(report.representation.relationships, "none recorded"))
  ];
}

function rightsLines(report: ObjectReport): string[] {
  const items = report.rightsAndObligations;
  const nothingRecorded = [items.parties, items.rights, items.obligations, items.restrictions].every(
    (entries) => entries.length === 0
  );
  return [
    "Rights and obligations: what attaches to holding it",
    field("parties", list(items.parties, "none recorded")),
    field("rights", list(items.rights, "none recorded")),
    field("obligations", list(items.obligations, "none recorded")),
    field("restrictions", list(items.restrictions, "none recorded")),
    ...(nothingRecorded
      ? ["  The object does not say what a holder may do or must do. That is a gap in the record, not a fact about the asset."]
      : [])
  ];
}

function evidenceItemLines(item: EvidenceRow): string[] {
  return [
    `    ${item.id}`,
    `        ${item.type} from ${item.authority}, source ${item.source}`,
    `        observed ${item.observedAt}, fetched ${item.fetchedAt}, age ${daysText(item.ageDays)}`,
    `        declared freshness ${item.declaredFreshness}, inside the ${EVIDENCE_WINDOW_DAYS}-day window: ${item.withinWindow ? "yes" : "no"}, used by ${list(item.referencedBy, "no claim")}`
  ];
}

function evidenceLines(report: ObjectReport): string[] {
  return [
    `Evidence and time: what is known, when it was observed and fetched, and how old it is (as of ${asOfText()})`,
    ...report.evidence.flatMap(evidenceItemLines)
  ];
}

function exceptionItemLines(item: ExceptionRow): string[] {
  return [`    ${item.id}`, `        ${item.type}, ${item.severity}, ${item.status}, affects ${list(item.affectedClaims, "no claim")}`];
}

function exceptionLines(report: ObjectReport): string[] {
  return [
    "Exceptions: open issues the object keeps visible",
    ...(report.exceptions.length > 0 ? report.exceptions.flatMap(exceptionItemLines) : ["  none recorded"])
  ];
}

function lineageLines(report: ObjectReport): string[] {
  const { lineage } = report;
  return [
    "Lineage: how claims connect to sources",
    field("provenance edges", String(lineage.provenanceEdges)),
    field("source snapshots", `${lineage.sourceSnapshotsSupplied} supplied to the check`),
    field("lineage check", lineage.valid ? "valid" : `NOT VALID (${list(lineage.issueCodes, "no issue code")})`)
  ];
}

function statusLines(report: ObjectReport): string[] {
  const { status } = report;
  return [
    "Status: what the object says about itself",
    field("recorded", status.recorded),
    field("derived", `${status.reduced} (vendored reducer: reads claim states and exception types, not evidence flags)`),
    field("agree", status.agrees ? "yes" : "NO. Both are shown. Neither is hidden.")
  ];
}

function rootLines(report: ObjectReport): string[] {
  const { roots } = report;
  return [
    "Roots: how to check the object",
    field("objectRoot", roots.objectRoot),
    field("evidenceRoot", roots.evidenceRoot),
    field("two methods agree", roots.independentAgree ? "yes (vendored computeRoots and independent replay code)" : "NO"),
    field("Phase 1 pins", roots.matchesPins ? "yes (packages/replay-demo/src/pins.ts)" : "NO")
  ];
}

function verifierRowLines(row: CheckRow): string[] {
  const head = `    ${row.result.padEnd(12)}${row.type.padEnd(24)}${row.id}`;
  return row.result === "PASS" ? [head] : [head, `        ${row.reason}`];
}

function verifierLines(report: ObjectReport): string[] {
  return [
    `Verifier: noema-verifier-v1 as of ${asOfText()}, ${EVIDENCE_WINDOW_DAYS}-day window. Overall: ${report.verification.overall}.`,
    ...report.verification.checks.flatMap(verifierRowLines)
  ];
}

function objectProvesLines(report: ObjectReport): string[] {
  const nav = report.evidence.find((item) => item.id === NAV_EVIDENCE);
  return [
    "What the object proves at version 1:",
    ...bullets([
      "which claims, evidence, and exceptions it records, with observed and fetched times for each evidence item",
      "that the same content gives the same objectRoot and evidenceRoot under two separate implementations",
      "how the vendored verifier scores each claim and evidence item at the as-of time"
    ]),
    "What the object does not prove:",
    ...bullets([
      "that the custody filing is true (one filing is recorded for it)",
      `that the NAV value is current or correct (its evidence is ${nav === undefined ? "of unknown age" : `${daysText(nav.ageDays)} old`})`,
      "that the bond exists or is held on any chain (no representation is recorded)",
      "legal rights, obligations, issuer truth, or offchain evidence correctness (none are recorded or checked)"
    ])
  ];
}

function renderObject(report: ObjectReport): string[] {
  return [
    HEADING_OBJECT,
    "",
    LABEL_PRODUCT,
    `Object ${report.id}, version ${report.version}. This is the recorded Phase 1 object. No case changes it; a case that needs a change creates a new version.`,
    "",
    ...identityLines(report),
    "",
    ...representationLines(report),
    "",
    ...rightsLines(report),
    "",
    ...evidenceLines(report),
    "",
    ...exceptionLines(report),
    "",
    ...lineageLines(report),
    "",
    ...statusLines(report),
    "",
    ...rootLines(report),
    "",
    ...verifierLines(report),
    "",
    ...objectProvesLines(report)
  ];
}

function renderObjectCase(item: ObjectCase): string[] {
  const failures = item.failures.map((row) => `    ${row.result} ${row.type} ${row.id}: ${row.reason}`);
  const passed = item.checks.filter((check) => check.pass).length;
  return [
    "",
    item.title,
    `Input: ${item.input}`,
    "Steps:",
    ...numbered(item.steps),
    "The object after the case:",
    field("visible", item.objectVisible ? "yes. Every claim, evidence item, and exception is listed." : "NO"),
    field("derived status", item.reducedStatus),
    "  Claims:",
    ...item.claims.map((claim) => `    ${claim.id}: state ${claim.state}, shown as ${claim.displayStatus}`),
    "  Verifier results that are not PASS:",
    ...(failures.length > 0 ? failures : ["    none"]),
    "Proves:",
    ...bullets(item.proves),
    "Does not prove:",
    ...bullets(item.doesNotProve),
    "Findings:",
    ...bullets(item.findings),
    `${item.consumer.label}: decision ${item.consumer.decision}. Reason codes: ${list(item.consumer.reasonCodes, "none")}.`,
    "Checks:",
    ...item.checks.map(checkLine),
    `Result: ${passed}/${item.checks.length} checks PASS`
  ];
}

function renderReplayCase(item: ReplayCase): string[] {
  const passed = item.checks.filter((check) => check.pass).length;
  return [
    "",
    item.title,
    `Input: ${item.input}`,
    "Steps:",
    ...numbered(item.steps),
    field("capsule sha256", `${item.capsuleSha256} (matches recorded pin: ${item.capsuleSha256Matches ? "yes" : "NO"})`),
    "Replay runs (a FAIL names the checks that disagree):",
    ...item.runs.map(
      (run) =>
        `  ${run.overall}  ${run.name}: ${run.passed}/${run.total} checks PASS${run.failedIds.length > 0 ? `; FAILED: ${run.failedIds.join(", ")}` : ""}`
    ),
    "Not re-checked by replay:",
    ...bullets(item.notRechecked),
    "Findings:",
    ...bullets(item.findings),
    "Proves:",
    ...bullets(item.proves),
    "Does not prove:",
    ...bullets(item.doesNotProve),
    "Checks:",
    ...item.checks.map(checkLine),
    `Result: ${passed}/${item.checks.length} checks PASS`
  ];
}

function consumerLines(result: BodyInput): string[] {
  const { consumer, objectCases, replayCase } = result;
  return [
    HEADING_CONSUMERS,
    "",
    LABEL_CONSUMER,
    consumer.label,
    `CONSUMER decision on the recorded object: ${consumer.decision}. Reason codes: ${list(consumer.reasonCodes, "none")}.`,
    "CONSUMER decision on each object state the cases produce:",
    ...objectCases.map((item) => `CONSUMER  after case ${item.id}: ${item.consumer.decision}`),
    `CONSUMER  after case C, naive edit not re-sealed: ${replayCase.consumerAfterEdit} (before the edit: ${replayCase.consumerBefore})`,
    "CONSUMER: a reader does not change the object. Other readers are possible, such as an auditor checking what was known when, or a developer composing identifiers. Phase 5 builds only the mandate reader."
  ];
}

/** Sections 1 to 3. Self-check G.8 and G.9 read these lines. */
export function renderBody(result: BodyInput): string[] {
  return [
    ...renderObject(result.object),
    "",
    HEADING_CASES,
    ...result.objectCases.flatMap(renderObjectCase),
    ...renderReplayCase(result.replayCase),
    "",
    ...consumerLines(result)
  ];
}

function fileLines(result: DemoResult): string[] {
  return result.files.map(
    (file) => `  ${file.path.padEnd(36)}sha256 ${file.sha256}  pin matches: ${file.matches ? "yes" : "NO"}`
  );
}

export function renderChecks(result: DemoResult): string[] {
  const passed = result.globalChecks.filter((item) => item.pass).length;
  return [
    HEADING_CHECKS,
    "",
    "Files on disk, compared with the pins in packages/replay-demo/src/pins.ts:",
    ...fileLines(result),
    "",
    ...result.globalChecks.map(checkLine),
    "",
    `OVERALL ${passed === result.globalChecks.length ? "PASS" : "FAIL"} (${passed}/${result.globalChecks.length} self-checks PASS)`
  ];
}

function headerLines(): string[] {
  return [LABEL_ARTIFACT, LABEL_SYNTHETIC, LABEL_CHAIN, ""];
}

export function renderDemo(result: DemoResult): string {
  return [...headerLines(), ...renderBody(result), "", ...renderChecks(result)].join("\n");
}

export function renderObjectOnly(report: ObjectReport): string {
  return [...headerLines(), ...renderObject(report)].join("\n");
}
