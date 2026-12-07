// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Commitment and receipt for the Phase 3 capsule. The commitment holds the roots, the as-of time and the decision, plus one digest
// over them: that digest is the value a second party pins. The receipt records the capsule file digest and the replay result.
// Verification re-derives every commitment value from the capsule file. Internal checks cannot detect a consistent rewrite (the
// capsule, its roots and the receipt changed together). Only a comparison with values pinned outside this repository can, and the
// receipt says so.
import type { Hex } from "viem";
import { replayCapsule, type ReplayReport } from "../../capsule-replay/replay/verify";
import { PHASE4_LABEL } from "./constants";
import { canonicalHash, capsuleRootOf, rootsWith, VENDORED_RULE, type Json } from "./hashing";
import type { FileDigest, FileRef } from "./io";

export const RECEIPT_SCHEMA = "phase4-capsule-receipt/v1";
export const COMMITMENT_DOMAIN = "phase4:capsule-commitment:v1";
export const VERIFY_COMMAND =
  "npm run receipt:verify -- --expect-object-root=<objectRoot> --expect-capsule-root=<capsuleRoot> --expect-commitment=<commitmentDigest>";
export const RECORDED_PIN_STATEMENT =
  "Recorded in-repo only (packages/replay-demo/src/pins.ts), not yet published outside the repository (Phase 4 item 46). Internal checks cannot detect a consistent rewrite of the capsule, its roots, and this receipt together. A second party detects it only by comparing the commitment values with values pinned outside this repository.";

export interface CapsuleCommitment {
  objectRoot: Hex;
  evidenceRoot: Hex;
  capsuleRoot: Hex;
  asOfMs: number;
  asOfIso: string;
  decision: string;
  hashingVersion: string;
  verificationReceiptHash: Hex;
  decisionReceiptHash: Hex;
  commitmentDigest: Hex;
}

export interface ReplaySummary {
  overall: "PASS" | "FAIL";
  checks: number;
  passed: number;
  failed: number;
  checkIds: string[];
  notRechecked: string[];
}

export interface CapsuleReceipt {
  schemaVersion: typeof RECEIPT_SCHEMA;
  label: string;
  capsule: FileRef & { schemaVersion: string; status: string; objectId: string; snapshotId: string };
  commitment: CapsuleCommitment;
  replay: ReplaySummary;
  externalPin: { published: false; statement: string; verifyWith: string };
}

export interface Pins {
  objectRoot?: string;
  capsuleRoot?: string;
  commitmentDigest?: string;
}

export interface CheckLine {
  id: string;
  result: "PASS" | "FAIL" | "INFO";
  detail: string;
}

export interface VerifyInput {
  receipt: unknown;
  capsule: Json;
  capsuleFile: FileDigest;
  pins: Pins;
}

export interface VerifyOutcome {
  verdict: "VERIFIED" | "FAILED";
  externalPins: string[];
  checks: CheckLine[];
}

type CommitmentBody = Omit<CapsuleCommitment, "commitmentDigest">;

export function commitmentDigestOf(body: CommitmentBody): Hex {
  return canonicalHash({ domain: COMMITMENT_DOMAIN, ...body });
}

/** Recomputes every commitment value from the capsule. Recorded values are never copied into the result. */
export function deriveCommitment(capsule: Json): CapsuleCommitment {
  const object = (capsule.subject as Json).object as Json;
  const roots = rootsWith(object, object.evidence as Json[], VENDORED_RULE);
  const snapshot = capsule.snapshot as Json;
  const policy = capsule.policy as Json;
  const integrity = capsule.integrity as Json;
  const receipt = capsule.receipt as Json;
  const body: CommitmentBody = {
    objectRoot: roots.objectRoot,
    evidenceRoot: roots.evidenceRoot,
    capsuleRoot: capsuleRootOf(capsule),
    asOfMs: snapshot.asOfMs as number,
    asOfIso: snapshot.asOfIso as string,
    decision: policy.decision as string,
    hashingVersion: integrity.hashingVersion as string,
    verificationReceiptHash: receipt.verificationReceiptHash as Hex,
    decisionReceiptHash: receipt.decisionReceiptHash as Hex
  };
  return { ...body, commitmentDigest: commitmentDigestOf(body) };
}

/** Roots the capsule records for itself, compared with the recomputed values. Empty when every recorded root recomputes. */
export function recordedRootMismatches(capsule: Json, derived: CapsuleCommitment): string[] {
  const subject = capsule.subject as Json;
  const integrity = capsule.integrity as Json;
  const verification = ((capsule.receipt as Json).verificationReceipt ?? {}) as Json;
  const recorded: Array<[string, unknown, string]> = [
    ["subject.objectRoot", subject.objectRoot, derived.objectRoot],
    ["subject.evidenceRoot", subject.evidenceRoot, derived.evidenceRoot],
    ["receipt.verificationReceipt.objectRoot", verification.objectRoot, derived.objectRoot],
    ["receipt.verificationReceipt.evidenceRoot", verification.evidenceRoot, derived.evidenceRoot],
    ["integrity.capsuleRoot", integrity.capsuleRoot, derived.capsuleRoot]
  ];
  return recorded
    .filter(([, value, expected]) => value !== expected)
    .map(([path, value, expected]) => `${path} is ${String(value)}, recomputed ${expected}`);
}

export function summarizeReplay(report: ReplayReport): ReplaySummary {
  return {
    overall: report.overall,
    checks: report.checks.length,
    passed: report.checks.filter((check) => check.result === "PASS").length,
    failed: report.checks.filter((check) => check.result === "FAIL").length,
    checkIds: report.checks.map((check) => check.id),
    notRechecked: report.notRechecked
  };
}

/** Builds the receipt for a capsule. Throws when a recorded root does not recompute, so no receipt vouches for a bad capsule. */
export function buildCapsuleReceipt(capsule: Json, capsuleFile: FileRef): CapsuleReceipt {
  const commitment = deriveCommitment(capsule);
  const mismatches = recordedRootMismatches(capsule, commitment);
  if (mismatches.length > 0) {
    throw new Error(`the capsule records roots that do not recompute: ${mismatches.join("; ")}`);
  }
  return {
    schemaVersion: RECEIPT_SCHEMA,
    label: PHASE4_LABEL,
    capsule: {
      ...capsuleFile,
      schemaVersion: capsule.schemaVersion as string,
      status: capsule.status as string,
      objectId: (capsule.subject as Json).objectId as string,
      snapshotId: (capsule.snapshot as Json).snapshotId as string
    },
    commitment,
    replay: summarizeReplay(replayCapsule(capsule)),
    externalPin: { published: false, statement: RECORDED_PIN_STATEMENT, verifyWith: VERIFY_COMMAND }
  };
}

/** Checks a receipt against the capsule file it names. Pure: the caller reads the files and digests them. */
export function verifyCapsuleReceipt(input: VerifyInput): VerifyOutcome {
  const checks: CheckLine[] = [];
  const externalPins: string[] = [];
  const emit = (id: string, pass: boolean, detail: string): void => {
    checks.push({ id, result: pass ? "PASS" : "FAIL", detail });
  };
  const agree = (id: string, recordedValue: unknown, derivedValue: unknown): void => {
    emit(id, recordedValue === derivedValue, `receipt ${String(recordedValue)}, recomputed ${String(derivedValue)}`);
  };
  const outcome = (): VerifyOutcome => ({
    verdict: checks.every((check) => check.result !== "FAIL") ? "VERIFIED" : "FAILED",
    externalPins,
    checks
  });

  const receipt = input.receipt as Json;
  emit("receipt:schema", receipt.schemaVersion === RECEIPT_SCHEMA && receipt.label === PHASE4_LABEL, `schemaVersion ${String(receipt.schemaVersion)}`);
  const recorded = receipt.commitment as Partial<CapsuleCommitment> | undefined;
  const capsuleRef = receipt.capsule as Json | undefined;
  if (recorded === undefined || capsuleRef === undefined) {
    emit("receipt:sections", false, "the receipt has no commitment or capsule section");
    return outcome();
  }
  emit(
    "capsule:file-digest",
    capsuleRef.sha256 === input.capsuleFile.sha256 && capsuleRef.bytes === input.capsuleFile.bytes,
    `file sha256 ${input.capsuleFile.sha256}, ${input.capsuleFile.bytes} bytes; receipt records ${String(capsuleRef.sha256)}, ${String(capsuleRef.bytes)} bytes`
  );

  const derived = deriveCommitment(input.capsule);
  agree("commitment:object-root", recorded.objectRoot, derived.objectRoot);
  agree("commitment:evidence-root", recorded.evidenceRoot, derived.evidenceRoot);
  agree("commitment:capsule-root", recorded.capsuleRoot, derived.capsuleRoot);
  agree("commitment:as-of-ms", recorded.asOfMs, derived.asOfMs);
  agree("commitment:as-of-iso", recorded.asOfIso, derived.asOfIso);
  agree("commitment:decision", recorded.decision, derived.decision);
  agree("commitment:hashing-version", recorded.hashingVersion, derived.hashingVersion);
  agree("commitment:verification-receipt-hash", recorded.verificationReceiptHash, derived.verificationReceiptHash);
  agree("commitment:decision-receipt-hash", recorded.decisionReceiptHash, derived.decisionReceiptHash);
  agree("commitment:digest", recorded.commitmentDigest, derived.commitmentDigest);
  emit("commitment:decision-is-block", derived.decision === "BLOCK", `policy.decision is ${derived.decision}`);
  const mismatches = recordedRootMismatches(input.capsule, derived);
  emit("capsule:recorded-roots", mismatches.length === 0, mismatches.length === 0 ? "every root the capsule records recomputes" : mismatches.join("; "));

  const replay = summarizeReplay(replayCapsule(input.capsule));
  const recordedReplay = receipt.replay as Partial<ReplaySummary> | undefined;
  emit(
    "replay:internal",
    replay.overall === "PASS" && recordedReplay !== undefined && recordedReplay.overall === "PASS" && recordedReplay.checks === replay.checks,
    `re-run ${replay.overall}, ${replay.passed} of ${replay.checks} checks PASS; receipt recorded ${String(recordedReplay?.overall)}, ${String(recordedReplay?.checks)} checks`
  );

  const pins = input.pins;
  if (pins.objectRoot !== undefined) {
    externalPins.push("object root");
    emit("pin:object-root", pins.objectRoot === derived.objectRoot, `pinned ${pins.objectRoot}, recomputed ${derived.objectRoot}`);
  }
  if (pins.capsuleRoot !== undefined) {
    externalPins.push("capsule root");
    emit("pin:capsule-root", pins.capsuleRoot === derived.capsuleRoot, `pinned ${pins.capsuleRoot}, recomputed ${derived.capsuleRoot}`);
  }
  if (pins.commitmentDigest !== undefined) {
    externalPins.push("commitment digest");
    emit("pin:commitment-digest", pins.commitmentDigest === derived.commitmentDigest, `pinned ${pins.commitmentDigest}, recomputed ${derived.commitmentDigest}`);
  }
  if (externalPins.length === 0) {
    checks.push({ id: "pin:external", result: "INFO", detail: "no pin supplied: this run checks internal consistency only" });
  }
  return outcome();
}
