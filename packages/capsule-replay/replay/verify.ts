// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { DecisionReceipt, EconomicObject, Mandate, VerificationReceipt } from "@noema/economic-kernel";
import { jcs, keccakOfJcs } from "./canonical";
import { evidenceRootOf, evidenceViewOf, objectRootOf } from "./roots";
import { decodeNandRecords, evalNandRecords, hexOfBits, truthTableOf, type NandRecord } from "./netlist";
import { replayDecision } from "./mandate";

/** Values the verifier holds on its own. They are not read from the capsule. */
export const EXPECTED = {
  schemaVersion: "evidence-capsule/v3-noema-proposed",
  status: "PROPOSED_NOEMA_ARTIFACT_NOT_TAPEOUT_STANDARD",
  capsuleDomain: "phase3:evidence-capsule-v3:v1",
  hashingVersion: "noema-hashing-v1",
  sealedScope: "every top-level field except integrity",
  policyEngineVersion: "noema-policy-v1",
  andNetlistHex: "0x0000000200000300000004000004",
  sections: ["subject", "snapshot", "program", "policy", "execution", "evidence", "receipt", "integrity"]
} as const;

/** Shape of a capsule as the verifier reads it. Written separately from src/types.ts on purpose. */
export interface ReplayCapsule {
  schemaVersion: string;
  status: string;
  provenance: { state: string; verified: boolean; scope: string };
  subject: { objectId: string; objectVersion: number; objectRoot: string; evidenceRoot: string; object: EconomicObject };
  snapshot: { asOfMs: number };
  program: { netlistHex: string; nIn: number; nOut: number; gateCount: number; truthTable: Array<{ input: string; output: string }> };
  policy: {
    mandate: Mandate;
    policyEngineVersion: string;
    evaluatedAtMs: number;
    decision: string;
    decisionReceipt: DecisionReceipt;
    mandateInputs: { custodyVerified: boolean; navEvidenceFresh: boolean };
    mandateInputEncoding: string;
  };
  execution: {
    localEval: {
      label: string;
      input: string;
      output: string;
      decodedAs: string;
      matchesPolicyDecision: boolean;
      equivalence: { rule: string; holds: boolean };
    };
    liveRead: { label: string; ownership: string; matchesPhase3AndCircuit: boolean };
    simulated: { label: string; published: boolean };
  };
  evidence: unknown;
  receipt: {
    verificationReceipt: VerificationReceipt;
    verificationReceiptHash: string;
    decisionReceipt: DecisionReceipt;
    decisionReceiptHash: string;
  };
  integrity: { hashingVersion: string; capsuleDomain: string; sealedScope: string; capsuleRoot: string };
}

export interface ReplayOptions {
  /** objectRoot from an earlier publication. Catches a replaced subject object. */
  expectedObjectRoot?: string;
  /** capsuleRoot from an earlier publication. Catches any change, including a re-sealed capsule. */
  expectedCapsuleRoot?: string;
}

export interface ReplayCheck {
  id: string;
  result: "PASS" | "FAIL";
  detail: string;
}

export interface ReplayReport {
  overall: "PASS" | "FAIL";
  checks: ReplayCheck[];
  notRechecked: string[];
}

type Emit = (id: string, pass: boolean, detail: string) => void;

interface Derived {
  objectRoot: string;
  evidenceRoot: string;
  decision: DecisionReceipt;
  inputs: { custodyVerified: boolean; navEvidenceFresh: boolean };
  inputHex: string;
}

const NOT_RECHECKED = [
  "execution.liveRead: a recorded LIVE_READ observation. Replay checks its labels only, not the chain.",
  "execution.simulated: a recorded SIMULATED observation. Replay checks its labels only.",
  "receipt.verificationReceipt.overallStatus and checks: recorded verifier output. Replay does not re-run the verifier.",
  "subject.object and policy.mandate: raw inputs. Only a pinned objectRoot or capsuleRoot (ReplayOptions) detects a replaced input.",
  "provenance: the WAIVED label is checked, but factory provenance itself is not verified."
];

function missingSections(input: Record<string, unknown>): string[] {
  return EXPECTED.sections.filter((key) => typeof input[key] !== "object" || input[key] === null);
}

function checkEnvelope(c: ReplayCapsule, emit: Emit): void {
  emit(
    "envelope:schema",
    c.schemaVersion === EXPECTED.schemaVersion && c.status === EXPECTED.status,
    `schemaVersion ${c.schemaVersion}, status ${c.status}`
  );
  emit(
    "envelope:provenance-waived",
    c.provenance.state === "WAIVED" && c.provenance.verified === false && c.provenance.scope === "factory provenance only",
    `state ${c.provenance.state}, verified ${String(c.provenance.verified)}, scope ${c.provenance.scope}`
  );
  emit(
    "envelope:integrity-labels",
    c.integrity.capsuleDomain === EXPECTED.capsuleDomain &&
      c.integrity.hashingVersion === EXPECTED.hashingVersion &&
      c.integrity.sealedScope === EXPECTED.sealedScope,
    `capsuleDomain ${c.integrity.capsuleDomain}, hashingVersion ${c.integrity.hashingVersion}, sealedScope ${c.integrity.sealedScope}`
  );
}

/** Re-derives the roots and the policy decision from the raw subject, verification receipt, and mandate. */
function deriveFrom(c: ReplayCapsule): Derived {
  const object = c.subject.object;
  const decision = replayDecision(
    object,
    c.receipt.verificationReceipt,
    c.policy.mandate,
    c.policy.evaluatedAtMs,
    EXPECTED.policyEngineVersion
  );
  const custody = decision.policyChecks.find((x) => x.ruleId === "rule:required-claim:collateral.custodied")?.result === "PASS";
  const nav = decision.policyChecks.find((x) => x.ruleId === "rule:required-evidence:API_RESPONSE")?.result === "PASS";
  return {
    objectRoot: objectRootOf(object),
    evidenceRoot: evidenceRootOf(object.evidence),
    decision,
    inputs: { custodyVerified: custody, navEvidenceFresh: nav },
    inputHex: hexOfBits([custody, nav])
  };
}

function checkSubject(c: ReplayCapsule, d: Derived, emit: Emit): void {
  const object = c.subject.object;
  emit(
    "subject:object-root",
    c.subject.objectRoot === d.objectRoot,
    `re-derived ${d.objectRoot}, capsule ${c.subject.objectRoot}`
  );
  emit(
    "subject:evidence-root",
    c.subject.evidenceRoot === d.evidenceRoot,
    `re-derived ${d.evidenceRoot}, capsule ${c.subject.evidenceRoot}`
  );
  emit(
    "subject:identity",
    c.subject.objectId === object.id && c.subject.objectVersion === object.version,
    `objectId ${object.id} v${object.version}`
  );
  const v = c.receipt.verificationReceipt;
  emit(
    "receipt:verification-roots",
    v.objectRoot === d.objectRoot && v.evidenceRoot === d.evidenceRoot,
    `receipt objectRoot and evidenceRoot compared with the re-derived roots`
  );
  const evidence = evidenceViewOf(object, c.snapshot.asOfMs);
  emit(
    "evidence:section",
    jcs(evidence) === jcs(c.evidence),
    "evidence section re-derived from subject evidence and claims, compared as canonical JSON"
  );
}

function checkPolicy(c: ReplayCapsule, d: Derived, emit: Emit): void {
  emit(
    "policy:decision-receipt",
    jcs(d.decision) === jcs(c.policy.decisionReceipt),
    `re-derived ${d.decision.decision} with ${d.decision.reasonCodes.length} reason codes, compared as canonical JSON`
  );
  emit(
    "policy:decision-label",
    c.policy.decision === d.decision.decision,
    `re-derived ${d.decision.decision}, capsule ${c.policy.decision}`
  );
  emit(
    "policy:mandate-inputs",
    jcs(d.inputs) === jcs(c.policy.mandateInputs) && d.inputHex === c.policy.mandateInputEncoding,
    `re-derived ${d.inputHex}, capsule ${c.policy.mandateInputEncoding}`
  );
}

function checkProgram(c: ReplayCapsule, emit: Emit): NandRecord[] {
  const records = decodeNandRecords(c.program.netlistHex);
  emit(
    "program:netlist-hex",
    c.program.netlistHex === EXPECTED.andNetlistHex,
    `capsule ${c.program.netlistHex}, expected ${EXPECTED.andNetlistHex}`
  );
  emit(
    "program:gate-count",
    records.length === c.program.gateCount && c.program.nIn === 2 && c.program.nOut === 1,
    `decoded ${records.length} NAND records, capsule gateCount ${c.program.gateCount}, nIn ${c.program.nIn}, nOut ${c.program.nOut}`
  );
  const table = truthTableOf(records, c.program.nIn, c.program.nOut);
  emit(
    "program:truth-table",
    jcs(table) === jcs(c.program.truthTable),
    `re-evaluated ${table.map((r) => `${r.input}->${r.output}`).join(" ")}`
  );
  return records;
}

function checkExecution(c: ReplayCapsule, d: Derived, records: NandRecord[], emit: Emit): void {
  const local = c.execution.localEval;
  const outBits = evalNandRecords(records, 1, [d.inputs.custodyVerified, d.inputs.navEvidenceFresh]);
  const outHex = hexOfBits(outBits);
  emit("execution:local-input", local.input === d.inputHex, `capsule ${local.input}, re-derived ${d.inputHex}`);
  emit("execution:local-output", local.output === outHex, `re-evaluated ${outHex}, capsule ${local.output}`);
  const decodedAs = outBits[0] === true ? "ALLOW" : "BLOCK";
  emit(
    "execution:local-decoded",
    local.label === "LOCAL_EVAL" &&
      local.decodedAs === decodedAs &&
      local.matchesPolicyDecision === (decodedAs === d.decision.decision),
    `re-derived decodedAs ${decodedAs}, capsule ${local.decodedAs}, matchesPolicyDecision ${String(local.matchesPolicyDecision)}`
  );
  const holds = (d.decision.decision === "ALLOW") === (outBits[0] === true);
  emit(
    "execution:equivalence",
    holds && local.equivalence.holds === true,
    `re-derived equivalence ${String(holds)}, capsule ${String(local.equivalence.holds)}`
  );
  const live = c.execution.liveRead;
  emit(
    "execution:live-label",
    live.label === "LIVE_READ_RECORDED" && live.ownership.startsWith("NOT OURS") && live.matchesPhase3AndCircuit === false,
    `label ${live.label}, matchesPhase3AndCircuit ${String(live.matchesPhase3AndCircuit)}`
  );
  const sim = c.execution.simulated;
  emit(
    "execution:simulated-label",
    sim.label === "SIMULATED" && sim.published === false,
    `label ${sim.label}, published ${String(sim.published)}`
  );
}

function checkReceipt(c: ReplayCapsule, d: Derived, emit: Emit): void {
  emit(
    "receipt:decision-receipt",
    jcs(c.receipt.decisionReceipt) === jcs(d.decision),
    "capsule decision receipt compared with the re-derived receipt"
  );
  emit(
    "receipt:decision-hash",
    c.receipt.decisionReceiptHash === keccakOfJcs(d.decision),
    `re-derived ${keccakOfJcs(d.decision)}, capsule ${c.receipt.decisionReceiptHash}`
  );
  emit(
    "receipt:verification-hash",
    c.receipt.verificationReceiptHash === keccakOfJcs(c.receipt.verificationReceipt),
    `capsule ${c.receipt.verificationReceiptHash}`
  );
}

function checkIntegrity(c: ReplayCapsule, d: Derived, options: ReplayOptions, emit: Emit): void {
  const body: Record<string, unknown> = { ...c };
  delete body.integrity;
  const rederived = keccakOfJcs({ domain: EXPECTED.capsuleDomain, hashingVersion: EXPECTED.hashingVersion, body });
  emit("integrity:capsule-root", rederived === c.integrity.capsuleRoot, `re-derived ${rederived}, capsule ${c.integrity.capsuleRoot}`);
  if (options.expectedObjectRoot !== undefined) {
    emit("pin:object-root", d.objectRoot === options.expectedObjectRoot, `pinned ${options.expectedObjectRoot}, re-derived ${d.objectRoot}`);
  }
  if (options.expectedCapsuleRoot !== undefined) {
    emit("pin:capsule-root", rederived === options.expectedCapsuleRoot, `pinned ${options.expectedCapsuleRoot}, re-derived ${rederived}`);
  }
}

function finish(checks: ReplayCheck[]): ReplayReport {
  const ok = checks.length > 0 && checks.every((check) => check.result === "PASS");
  return { overall: ok ? "PASS" : "FAIL", checks, notRechecked: [...NOT_RECHECKED] };
}

/** Replays a capsule from its raw inputs. Returns one row per check. Never trusts a recorded hash or decision. */
export function replayCapsule(input: unknown, options: ReplayOptions = {}): ReplayReport {
  const checks: ReplayCheck[] = [];
  const emit: Emit = (id, pass, detail) => {
    checks.push({ id, result: pass ? "PASS" : "FAIL", detail });
  };
  if (typeof input !== "object" || input === null) {
    emit("shape", false, "capsule is not a JSON object");
    return finish(checks);
  }
  const record = input as Record<string, unknown>;
  const missing = missingSections(record);
  if (missing.length > 0) {
    emit("shape", false, `missing sections: ${missing.join(", ")}`);
    return finish(checks);
  }
  try {
    const c = input as ReplayCapsule;
    checkEnvelope(c, emit);
    const d = deriveFrom(c);
    checkSubject(c, d, emit);
    checkPolicy(c, d, emit);
    const records = checkProgram(c, emit);
    checkExecution(c, d, records, emit);
    checkReceipt(c, d, emit);
    checkIntegrity(c, d, options, emit);
  } catch (error) {
    emit("replay:exception", false, `replay stopped: ${(error as Error).message}`);
  }
  return finish(checks);
}
