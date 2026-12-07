import type {
  EconomicObject,
  EvidenceAuthority,
  Hex,
  JsonValue,
  Ref,
  VerificationOutcome
} from "@noema/economic-kernel";

export const EVIDENCE_CAPSULE_SCHEMA_VERSION = "evidence-capsule/v2";
export const EVIDENCE_CAPSULE_DOMAIN = "tapeout:evidence-capsule:v1";
// Domain of the root that records a TapeOut evaluation result. The adapter computes it; replay recomputes it.
export const EVALUATION_RESULT_DOMAIN = "tapeout:evaluation-result:v1";

// The user waived factory provenance for the X Layer factory on 2026-11-16 (qa/tapeout-integrity.json, userWaiver).
// Every capsule carries this label inside its root. It is never PASS and is not verified.
export const FACTORY_PROVENANCE_LABEL = {
  subject: "X Layer TapeOut factory implementation",
  implementation: "0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a",
  state: "WAIVED",
  verified: false,
  scope: "factory provenance only"
} as const;
export type FactoryProvenanceLabel = typeof FACTORY_PROVENANCE_LABEL;

export type CapsuleOutcome = "EQUIVALENT" | "NOT_EQUIVALENT" | "INDETERMINATE";

export type CapsuleCriterionState =
  "MATCH" | "MISMATCH" | "MISSING" | "CONFLICTING" | "STALE" | "REVOKED" | "AMBIGUOUS";

export interface CapsuleCriterionInput {
  criterionId: Ref;
  state: CapsuleCriterionState;
  expected?: JsonValue;
  observed?: JsonValue;
  evidenceRefs: Ref[];
  authority?: EvidenceAuthority;
}

// Chain-local TapeOut identity. The adapter checks these values against verified network and address rules.
export interface TapeOutIdentity {
  chainId: number;
  processorAddress: string;
  circuitId: Ref;
  containerAddress: string;
}

// One completed evaluation as the adapter read it. The evaluation circuit takes two input bits and returns one output
// bit. The verdict names the output bit that the policy treats as equivalence.
export interface TapeOutEvaluationResult {
  policyRef: Ref;
  inputSchemaRef: Ref;
  input: string;
  output: string;
  verdict: { equivalentOutput: 0 | 1 };
  identity: TapeOutIdentity;
}

export type TapeOutEvaluation =
  | { state: "COMPLETED"; result: TapeOutEvaluationResult; resultRoot: Hex; supportsEquivalence: boolean }
  | { state: "UNAVAILABLE"; reason: string };

// Noema's verdict on the object when the capsule was built, and the time Noema checked it at. Replay recomputes it.
export interface CapsuleObjectVerification {
  overallStatus: VerificationOutcome;
  verifierVersion: string;
  verifiedAtMs: number;
}

// The Noema object a capsule describes, and the time Noema verifies it at. The builder records Noema's verdict for it.
export interface CapsuleObjectInput {
  object: EconomicObject;
  nowMs: number;
}

// Noema object identity, policy and input schema, input snapshot, evaluation, and TapeOut identity stay separate.
export interface EvidenceCapsule {
  schemaVersion: "evidence-capsule/v2";
  object: { id: Ref; version: number; objectRoot: Hex; evidenceRoot: Hex };
  objectVerification: CapsuleObjectVerification;
  policy: { policyRef: Ref; inputSchemaRef: Ref };
  inputs: CapsuleCriterionInput[];
  evaluation: TapeOutEvaluation;
  outcome: CapsuleOutcome;
  tapeout: TapeOutIdentity;
  provenance: FactoryProvenanceLabel;
  predecessorRoot?: Hex;
  capsuleRoot: Hex;
}

// Everything a capsule root covers. The builder adds the provenance label and the object verification, so callers cannot set them.
export type EvidenceCapsuleContent = Omit<EvidenceCapsule, "capsuleRoot">;
export type EvidenceCapsulePayload = Omit<EvidenceCapsule, "capsuleRoot" | "provenance" | "objectVerification">;
