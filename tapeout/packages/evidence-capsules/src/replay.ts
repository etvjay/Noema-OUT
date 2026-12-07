import { computeRoots } from "@noema/canonicalization";
import type { EconomicObject, Hex, VerificationOutcome } from "@noema/economic-kernel";
import { verifyEconomicObject } from "@noema/verification";
import { computeEvidenceCapsuleRoot } from "./builder.js";
import { evaluatePolicyInputs } from "./evaluate.js";
import { parseEconomicObjectSnapshot } from "./object-snapshot.js";
import { evidenceCapsuleSchema, formatZodIssues } from "./schema.js";
import type { EvidenceCapsule } from "./types.js";

export type CapsuleVerificationState = "PASS" | "FAIL" | "INDETERMINATE";

export interface CapsuleVerificationContext {
  object?: EconomicObject;
  predecessor?: EvidenceCapsule;
}

export interface CapsuleVerification {
  state: CapsuleVerificationState;
  issues: string[];
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Checks that depend only on the capsule itself: its root and its outcome.
function selfIssues(capsule: EvidenceCapsule): string[] {
  const issues: string[] = [];
  const root = computeEvidenceCapsuleRoot(capsule);
  if (root !== capsule.capsuleRoot) {
    issues.push(`capsuleRoot: recorded ${capsule.capsuleRoot} does not match recomputed ${root}`);
  }
  const outcome = evaluatePolicyInputs(capsule.inputs, capsule.evaluation);
  if (outcome !== capsule.outcome) {
    issues.push(`outcome: recorded ${capsule.outcome} does not match recomputed ${outcome}`);
  }
  return issues;
}

function objectIssues(capsule: EvidenceCapsule, supplied: unknown): string[] {
  let object: EconomicObject;
  let roots: ReturnType<typeof computeRoots>;
  let verdict: VerificationOutcome;
  try {
    object = parseEconomicObjectSnapshot(supplied);
    roots = computeRoots(object);
    verdict = verifyEconomicObject(object, { nowMs: capsule.objectVerification.verifiedAtMs }).overallStatus;
  } catch (error) {
    return [`object: ${errorMessage(error)}`];
  }
  const issues: string[] = [];
  if (object.id !== capsule.object.id) {
    issues.push(`object.id: capsule records ${capsule.object.id} but the supplied object is ${object.id}`);
  }
  if (object.version !== capsule.object.version) {
    issues.push(
      `object.version: capsule records ${capsule.object.version} but the supplied object is ${object.version}`
    );
  }
  if (roots.objectRoot !== capsule.object.objectRoot) {
    issues.push(
      `objectRoot: capsule records ${capsule.object.objectRoot} but the supplied object hashes to ${roots.objectRoot}`
    );
  }
  if (roots.evidenceRoot !== capsule.object.evidenceRoot) {
    issues.push(
      `evidenceRoot: capsule records ${capsule.object.evidenceRoot} but the supplied object hashes to ${roots.evidenceRoot}`
    );
  }
  if (verdict !== capsule.objectVerification.overallStatus) {
    issues.push(
      `objectVerification.overallStatus: capsule records ${capsule.objectVerification.overallStatus} but the supplied object verifies as ${verdict} at ${capsule.objectVerification.verifiedAtMs}`
    );
  }
  return issues;
}

function predecessorIssues(capsule: EvidenceCapsule, linkedRoot: Hex, supplied: unknown): string[] {
  const parsed = evidenceCapsuleSchema.safeParse(supplied);
  if (!parsed.success) {
    return [`predecessor: invalid capsule: ${formatZodIssues(parsed.error)}`];
  }
  const predecessor: EvidenceCapsule = parsed.data;
  const issues: string[] = [];
  if (predecessor.capsuleRoot !== linkedRoot) {
    issues.push(`predecessor: capsule links ${linkedRoot} but the supplied predecessor is ${predecessor.capsuleRoot}`);
  }
  if (predecessor.object.id !== capsule.object.id) {
    issues.push(`predecessor: belongs to object ${predecessor.object.id} but the capsule is for ${capsule.object.id}`);
  }
  issues.push(...selfIssues(predecessor).map((issue) => `predecessor ${issue}`));
  return issues;
}

// Failures are definitive; unresolved checks (missing object or predecessor) never yield PASS.
export function verifyEvidenceCapsule(capsule: unknown, context: CapsuleVerificationContext): CapsuleVerification {
  const parsed = evidenceCapsuleSchema.safeParse(capsule);
  if (!parsed.success) {
    return { state: "FAIL", issues: [`schema: ${formatZodIssues(parsed.error)}`] };
  }
  const subject: EvidenceCapsule = parsed.data;
  const failures = selfIssues(subject);
  const unresolved: string[] = [];

  if (context.object === undefined) {
    unresolved.push("object not supplied: object and evidence roots are unverified");
  } else {
    failures.push(...objectIssues(subject, context.object));
  }

  if (subject.predecessorRoot === undefined) {
    if (context.predecessor !== undefined) {
      failures.push("predecessor: supplied for a capsule that links no predecessor");
    }
  } else if (context.predecessor === undefined) {
    unresolved.push(`predecessor required: ${subject.predecessorRoot} is unverified until it is supplied`);
  } else {
    failures.push(...predecessorIssues(subject, subject.predecessorRoot, context.predecessor));
  }

  const issues = [...failures, ...unresolved];
  const state: CapsuleVerificationState =
    failures.length > 0 ? "FAIL" : unresolved.length > 0 ? "INDETERMINATE" : "PASS";
  return { state, issues };
}
