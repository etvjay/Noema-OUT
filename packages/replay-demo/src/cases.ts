// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { EconomicObject } from "@noema/economic-kernel";
import { AppendOnlyVersionStore } from "@noema/noema-core";
import type { ReplayReport } from "../../capsule-replay/replay/verify";
import { BASE_OBJECT, CUSTODY_CLAIM, NAV_CLAIM, NAV_EVIDENCE, NAV_WARNING, cloneObject } from "./base-object";
import {
  TAMPER_DESCRIPTIONS,
  consistentForgery,
  failedIds,
  loadCapsule,
  navFreshnessEdit,
  replayInternal,
  replayPinned
} from "./capsule-tamper";
import { portfolioMandateConsumer, type ConsumerDecision } from "./consumers";
import {
  buildObjectReport,
  claimRows,
  reducedStatus,
  verifyAsOf,
  type CheckRow,
  type ClaimRow,
  type ObjectReport
} from "./object-view";
import { PINS } from "./pins";
import { CONFLICT_EXCEPTION, DENIAL_CLAIM, custodyConflictVersion, navMarkedStale, withoutException } from "./versions";

export interface CaseCheck {
  id: string;
  pass: boolean;
  detail: string;
}

export interface ObjectCase {
  id: string;
  title: string;
  input: string;
  steps: string[];
  reducedStatus: string;
  objectVisible: boolean;
  claims: ClaimRow[];
  failures: CheckRow[];
  consumer: ConsumerDecision;
  findings: string[];
  proves: string[];
  doesNotProve: string[];
  checks: CaseCheck[];
}

export interface ReplayRun {
  name: string;
  overall: "PASS" | "FAIL";
  passed: number;
  total: number;
  failedIds: string[];
}

export interface ReplayCase {
  id: string;
  title: string;
  input: string;
  steps: string[];
  capsuleSha256: string;
  capsuleSha256Matches: boolean;
  consumerBefore: string;
  consumerAfterEdit: string;
  runs: ReplayRun[];
  notRechecked: string[];
  findings: string[];
  proves: string[];
  doesNotProve: string[];
  checks: CaseCheck[];
}

export interface FileRecord {
  role: string;
  path: string;
  sha256: string;
  pinnedSha256: string;
  matches: boolean;
}

export interface DemoResult {
  object: ObjectReport;
  consumer: ConsumerDecision;
  objectCases: ObjectCase[];
  replayCase: ReplayCase;
  files: FileRecord[];
  globalChecks: CaseCheck[];
}

export function check(id: string, pass: boolean, detail: string): CaseCheck {
  return { id, pass, detail };
}

function findClaim(rows: readonly ClaimRow[], id: string): ClaimRow | undefined {
  return rows.find((row) => row.id === id);
}

function isVisible(report: ObjectReport, object: EconomicObject): boolean {
  return (
    report.claims.length === object.claims.length &&
    report.evidence.length === object.evidence.length &&
    report.exceptions.length === object.exceptions.length
  );
}

/** The store's refusal message, or undefined when the store accepts the object. */
function refusal(store: AppendOnlyVersionStore, object: EconomicObject): string | undefined {
  try {
    store.save(object);
    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
}

function firstSentence(message: string): string {
  return message.split(" (stored:")[0] ?? message;
}

function droppedRecordIds(before: EconomicObject, after: EconomicObject): string[] {
  const kept = new Set<string>([
    ...after.claims.map((item) => item.id),
    ...after.evidence.map((item) => item.id),
    ...after.exceptions.map((item) => item.id)
  ]);
  const recorded = [...before.claims, ...before.evidence, ...before.exceptions].map((item) => item.id);
  return recorded.filter((id) => !kept.has(id));
}

function navFreshnessFailures(rows: readonly CheckRow[]): CheckRow[] {
  return rows.filter((row) => row.result === "FAIL" && row.type === "FRESHNESS" && row.id.includes(NAV_EVIDENCE));
}

function notPass(rows: readonly CheckRow[]): CheckRow[] {
  return rows.filter((row) => row.result !== "PASS");
}

function navDisplay(object: EconomicObject): string {
  return claimRows(object).find((row) => row.id === NAV_CLAIM)?.displayStatus ?? "missing";
}

function countOf(report: ReplayReport): string {
  const passed = report.checks.filter((row) => row.result === "PASS").length;
  return `${passed}/${report.checks.length} checks PASS`;
}

function runOf(name: string, report: ReplayReport): ReplayRun {
  return {
    name,
    overall: report.overall,
    passed: report.checks.filter((row) => row.result === "PASS").length,
    total: report.checks.length,
    failedIds: failedIds(report)
  };
}

/** Case A: the NAV evidence is stale. The object stays visible, and the NAV claim is marked STALE. */
export function staleNavCase(): ObjectCase {
  const v1 = cloneObject(BASE_OBJECT);
  const v2 = navMarkedStale(v1);
  const v1Report = buildObjectReport(v1);
  const v2Report = buildObjectReport(v2);
  const store = new AppendOnlyVersionStore();
  store.save(v1);
  store.save(v2);
  const rewriteError = refusal(store, { ...cloneObject(v1), exceptions: [] });
  const v2WithoutWarning = reducedStatus(withoutException(v2, NAV_WARNING));
  const v1WithoutWarning = reducedStatus(withoutException(v1, NAV_WARNING));
  const navV1 = findClaim(v1Report.claims, NAV_CLAIM);
  const navV2 = findClaim(v2Report.claims, NAV_CLAIM);
  return {
    id: "A",
    title: "Adversarial case A: stale NAV evidence",
    input: "The NAV evidence (ev:phase1-nav-legacy) was observed 60 days before the as-of time. The window is 7 days.",
    steps: [
      "v1 is the recorded Phase 1 object. The NAV claim is OBSERVED, and its evidence is flagged STALE and is 60 days old.",
      `v1 stays visible. The NAV claim shows as ${navV1?.displayStatus ?? "missing"}. Nothing is dropped.`,
      `v1 recorded status is ${v1Report.status.recorded}. The vendored reducer derives ${v1Report.status.reduced}. The mismatch is shown.`,
      "v2 is a refresh step. The NAV claim moves to STALE, and the warning stays open.",
      `v2 derived status is ${v2Report.status.reduced}.`,
      `Probe: the warning is removed from v2. Derived status is still ${v2WithoutWarning}, because the NAV claim is STALE.`,
      `Probe: recorded v1 is rewritten without the warning. The store refuses: ${rewriteError === undefined ? "no refusal" : firstSentence(rewriteError)}`
    ],
    reducedStatus: v2Report.status.reduced,
    objectVisible: isVisible(v2Report, v2),
    claims: v2Report.claims,
    failures: notPass(v2Report.verification.checks),
    consumer: portfolioMandateConsumer(v2),
    findings: [
      `Finding (Phase 7): if the warning alone is removed from v1, the derived status is still ${v1WithoutWarning}. The NAV evidence is 60 days old, and display, reducer, verifier, and mandate now all read evidence age, so removing the warning cannot clear STALE. Before Phase 7 the derived status became PARTIALLY_RESOLVED here, because the reducer read claims and exceptions only.`
    ],
    proves: [
      "The NAV value (1250.75) and its evidence stay in the object, with the time each was observed and fetched.",
      "The object says the NAV evidence is 60 days old, outside the 7-day window. In v2 the NAV claim is marked STALE.",
      "A later version cannot silently replace an earlier one. The store refuses the rewrite."
    ],
    doesNotProve: [
      "That the NAV value is wrong. STALE means old, not false.",
      "The current NAV. No newer NAV evidence is recorded.",
      "Anything about custody. This case does not change the custody claim."
    ],
    checks: [
      check(
        "A.1 v1 stays visible, with the NAV claim shown as STALE_NOT_VERIFIED",
        isVisible(v1Report, v1) && navV1?.displayStatus === "STALE_NOT_VERIFIED",
        `visible ${String(isVisible(v1Report, v1))}, NAV display ${navV1?.displayStatus ?? "missing"}`
      ),
      check(
        "A.2 v1 recorded and derived status differ, and the difference is reported",
        v1Report.status.agrees === false && v1Report.status.reduced === "STALE",
        `recorded ${v1Report.status.recorded}, derived ${v1Report.status.reduced}`
      ),
      check(
        "A.3 the verifier FAILs the NAV freshness check on v1",
        navFreshnessFailures(v1Report.verification.checks).length === 1,
        `${navFreshnessFailures(v1Report.verification.checks).length} NAV FRESHNESS FAIL`
      ),
      check(
        "A.4 refreshed v2 marks the NAV claim STALE and derives STALE",
        navV2?.state === "STALE" && v2Report.status.reduced === "STALE",
        `claim state ${navV2?.state ?? "missing"}, derived ${v2Report.status.reduced}`
      ),
      check(
        "A.5 v2 stays visible, with every claim, evidence item, and exception listed",
        isVisible(v2Report, v2),
        `claims ${v2Report.claims.length}, evidence ${v2Report.evidence.length}, exceptions ${v2Report.exceptions.length}`
      ),
      check(
        "A.6 removing the warning from v2 does not clear STALE",
        v2WithoutWarning === "STALE",
        `derived ${v2WithoutWarning} with the warning removed`
      ),
      check(
        "A.7 the store refuses a rewrite of recorded v1",
        rewriteError !== undefined && rewriteError.includes("Immutability violation"),
        rewriteError === undefined ? "no refusal" : firstSentence(rewriteError)
      )
    ]
  };
}

/** Case B: a synthetic statement conflicts with the custody filing. The object shows CONFLICTING and hides nothing. */
export function conflictCase(): ObjectCase {
  const v1 = cloneObject(BASE_OBJECT);
  const v2 = custodyConflictVersion(v1);
  const report = buildObjectReport(v2);
  const custody = findClaim(report.claims, CUSTODY_CLAIM);
  const denial = findClaim(report.claims, DENIAL_CLAIM);
  const conflictFailures = report.verification.checks.filter(
    (row) => row.type === "EVIDENCE_CONFLICT" && row.result === "FAIL"
  );
  const conflict = report.exceptions.find((item) => item.id === CONFLICT_EXCEPTION);
  const dropped = droppedRecordIds(v1, v2);
  return {
    id: "B",
    title: "Adversarial case B: conflicting evidence",
    input: "A SYNTHETIC custodian statement (ATTESTATION, AUTHORIZED_ATTESTOR, fresh) says collateral.custodied is false.",
    steps: [
      "The custody filing says custody is verified. The synthetic statement says it is not. Both are recorded as evidence, with their times.",
      "The case records the conflict. The custody claim moves to CONFLICTING, the statement becomes a second claim, and a BLOCKING EVIDENCE_CONFLICT exception opens.",
      `The object reduces to ${report.status.reduced}. Both claims, both evidence items, and the exception are listed. The object picks no winner.`,
      `The verifier reports ${conflictFailures.length} EVIDENCE_CONFLICT FAIL checks, one for each custody claim.`
    ],
    reducedStatus: report.status.reduced,
    objectVisible: isVisible(report, v2),
    claims: report.claims,
    failures: notPass(report.verification.checks),
    consumer: portfolioMandateConsumer(v2),
    findings: [
      "Finding: the vendored code does not detect conflicts. This case records the conflict by hand, so a real system needs its own detection step.",
      "Finding: the AUTHORIZED_ATTESTOR label is not checked. The statement has no signature, so the authority is a label, not a verified fact."
    ],
    proves: [
      "Both records exist, with the time each one was observed and fetched.",
      "The object shows the conflict. It lists both sides and the open exception."
    ],
    doesNotProve: [
      "Which statement is true. The object does not decide.",
      "That the statement came from the custodian. No signature is checked.",
      "Anything about the real bond. This case is synthetic."
    ],
    checks: [
      check("B.1 object status is CONFLICTING", report.status.reduced === "CONFLICTING", `derived ${report.status.reduced}`),
      check(
        "B.2 both custody claims are listed as CONFLICTING",
        custody?.state === "CONFLICTING" && denial?.state === "CONFLICTING",
        `custody ${custody?.state ?? "missing"}, denial ${denial?.state ?? "missing"}`
      ),
      check(
        "B.3 neither custody claim is displayed as VERIFIED",
        custody?.displayStatus !== "VERIFIED" && denial?.displayStatus !== "VERIFIED",
        `custody display ${custody?.displayStatus ?? "missing"}, denial display ${denial?.displayStatus ?? "missing"}`
      ),
      check(
        "B.4 the verifier FAILs EVIDENCE_CONFLICT on both custody claims",
        conflictFailures.length === 2,
        `${conflictFailures.length} EVIDENCE_CONFLICT FAIL checks`
      ),
      check(
        "B.5 the BLOCKING EVIDENCE_CONFLICT exception is listed as OPEN",
        conflict !== undefined && conflict.severity === "BLOCKING" && conflict.status === "OPEN",
        `exception ${conflict?.id ?? "missing"}`
      ),
      check(
        "B.6 nothing recorded in v1 is dropped",
        dropped.length === 0 && isVisible(report, v2),
        dropped.length === 0 ? "every v1 claim, evidence item, and exception is present" : `dropped: ${dropped.join(", ")}`
      )
    ]
  };
}

/** Case C: the Phase 3 capsule is edited. Replay FAILs visibly. A consistent forgery needs the pins to be caught. */
export function tamperCase(): ReplayCase {
  const loaded = loadCapsule();
  const genuineInternal = replayInternal(loaded.capsule);
  const genuinePinned = replayPinned(loaded.capsule);
  const naive = navFreshnessEdit(loaded.capsule);
  const naiveInternal = replayInternal(naive);
  const naivePinned = replayPinned(naive);
  const forged = consistentForgery(loaded.capsule);
  const forgedInternal = replayInternal(forged);
  const forgedPinned = replayPinned(forged);
  const displayAfter = navDisplay(naive.subject.object);
  const decisionBefore = portfolioMandateConsumer(loaded.capsule.subject.object).decision;
  const decisionAfter = portfolioMandateConsumer(naive.subject.object).decision;
  const navAgeFails = navFreshnessFailures(buildObjectReport(naive.subject.object).verification.checks).length;
  const naiveFailed = failedIds(naiveInternal);
  const forgedFailed = failedIds(forgedPinned);
  return {
    id: "C",
    title: "Adversarial case C: tampered capsule",
    input: "The capsule packages/capsule-replay/capsule.json, edited in memory. The file on disk is not changed.",
    steps: [
      "Loaded packages/capsule-replay/capsule.json and hashed its bytes. The hash is compared with the recorded value.",
      "Replay re-derives the roots, the evidence section, the CONSUMER mandate decision, and the local eval from the subject, then checks the capsule root.",
      `Naive edit. ${TAMPER_DESCRIPTIONS["nav-freshness"]}`,
      `A display built from the edited object still shows the NAV claim as ${displayAfter}. The display reads evidence age now (Phase 7), so a one-word flag edit changes nothing in it; the evidence is still 60 days old.`,
      `CONSUMER: the portfolio mandate reads the NAV age, not the flag. Decision: ${decisionBefore} before the edit, ${decisionAfter} after.`,
      `Consistent forgery. ${TAMPER_DESCRIPTIONS.forged}`
    ],
    capsuleSha256: loaded.sha256,
    capsuleSha256Matches: loaded.sha256 === PINS.phase3CapsuleSha256,
    consumerBefore: decisionBefore,
    consumerAfterEdit: decisionAfter,
    runs: [
      runOf("genuine capsule, internal checks", genuineInternal),
      runOf("genuine capsule, with pins", genuinePinned),
      runOf("naive edit, internal checks", naiveInternal),
      runOf("naive edit, with pins", naivePinned),
      runOf("consistent forgery, internal checks", forgedInternal),
      runOf("consistent forgery, with pins", forgedPinned)
    ],
    notRechecked: [...genuineInternal.notRechecked],
    findings: [
      `Finding (Phase 7): the display follows age (${displayAfter} after the edit, unchanged). The verifier and the mandate follow the age too, so the verifier still reports ${navAgeFails} NAV FRESHNESS FAIL. Before Phase 7 the display followed the flag, so the same edit changed it to OBSERVED_NOT_VERIFIED.`
    ],
    proves: [
      "Replay re-derives the roots, the evidence section, and the CONSUMER mandate decision from the sealed fields. It names each check that disagrees.",
      "With the Phase 1/3 pins, a consistent forgery also FAILs. Internal checks alone cannot catch it."
    ],
    doesNotProve: [
      "That the pins are published or held by anyone else. They are recorded in packages/replay-demo/src/pins.ts only.",
      "That the chain reads in the capsule are current. Replay checks their labels, not the chain.",
      "That factory provenance is verified. It is WAIVED, not PASS.",
      "That a re-sealed forgery is caught without the pins. Internal checks PASS for it."
    ],
    checks: [
      check(
        "C.1 the Phase 3 capsule file matches its recorded sha256",
        loaded.sha256 === PINS.phase3CapsuleSha256,
        loaded.sha256
      ),
      check("C.2 the genuine capsule replays PASS on internal checks", genuineInternal.overall === "PASS", countOf(genuineInternal)),
      check("C.3 the genuine capsule replays PASS with the pins", genuinePinned.overall === "PASS", countOf(genuinePinned)),
      check(
        "C.4 the naive edit FAILs on the object root and the capsule root",
        naiveInternal.overall === "FAIL" &&
          naiveFailed.includes("subject:object-root") &&
          naiveFailed.includes("integrity:capsule-root"),
        `failed: ${naiveFailed.join(", ")}`
      ),
      check(
        "C.5 the naive edit also FAILs with the pins",
        naivePinned.overall === "FAIL" && failedIds(naivePinned).includes("pin:object-root"),
        countOf(naivePinned)
      ),
      check("C.6 the verifier still FAILs NAV on age after the flag edit", navAgeFails === 1, `${navAgeFails} NAV FRESHNESS FAIL`),
      check("C.7 a consistent forgery PASSes internal checks", forgedInternal.overall === "PASS", countOf(forgedInternal)),
      check(
        "C.8 the consistent forgery FAILs with the pins",
        forgedPinned.overall === "FAIL" && forgedFailed.includes("pin:object-root") && forgedFailed.includes("pin:capsule-root"),
        `failed: ${forgedFailed.join(", ")}`
      )
    ]
  };
}
