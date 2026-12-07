// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { DecisionReceipt, EconomicObject, Hex, Mandate, VerificationReceipt } from "@noema/economic-kernel";
import type { CAPSULE_SCHEMA_VERSION, CAPSULE_STATUS } from "./constants";
import type { EvidenceSection } from "./evidence";

export interface ProvenanceLabel {
  subject: string;
  implementation: string;
  state: string;
  verified: boolean;
  scope: string;
  note: string;
}

export interface DemoLabel {
  synthetic: boolean;
  text: string;
}

export interface SubjectSection {
  objectId: string;
  objectVersion: number;
  classificationPrimary: string;
  objectStatus: string;
  objectRoot: Hex;
  evidenceRoot: Hex;
  rootMethod: string;
  object: EconomicObject;
}

export interface SnapshotSection {
  snapshotId: string;
  version: number;
  immutable: boolean;
  asOfMs: number;
  asOfIso: string;
  effectiveTimeBasis: string;
  observationTimeBasis: string;
  note: string;
}

export interface ProgramSection {
  name: string;
  netlistFormat: string;
  netlistHex: Hex;
  nIn: number;
  nOut: number;
  nState: number;
  gateCount: number;
  totalSignals: number;
  signals: Array<{ index: number; meaning: string }>;
  inputBits: string[];
  outputBits: string[];
  truthTable: Array<{ input: Hex; output: Hex }>;
  deployedNetlistPublished: boolean;
  scopeNote: string;
}

export interface PolicySection {
  mandate: Mandate;
  policyEngineVersion: string;
  allowConditionalOnWarnings: boolean;
  evaluatedAtMs: number;
  decision: string;
  decisionReceipt: DecisionReceipt;
  mandateInputs: { custodyVerified: boolean; navEvidenceFresh: boolean };
  mandateInputEncoding: Hex;
  limitations: string[];
}

export interface LocalEvalRecord {
  label: "LOCAL_EVAL";
  source: string;
  input: Hex;
  output: Hex;
  decodedAs: "ALLOW" | "BLOCK";
  matchesPolicyDecision: boolean;
  equivalence: { rule: string; holds: boolean };
}

export interface LiveObservationRecord {
  label: "LIVE_READ_RECORDED";
  ownership: string;
  chainId: number;
  processorAddress: string;
  circuitId: string;
  method: string;
  observedShape: string;
  matchesPhase3AndCircuit: boolean;
  verdictVerified: boolean;
  truthTable: Array<{ input: string; output: string; blockNumber: string; source: string }>;
  input0x01Reads: Array<{ output: string; blockNumber: string; source: string }>;
  note: string;
}

export interface SimulatedRecord {
  label: "SIMULATED";
  published: false;
  circuitId: string;
  chainId: number;
  processorAddress: string;
  method: string;
  blockNumber: string;
  tapeoutGasEstimate: string;
  overrides: string[];
  executableWithoutOverridesByPublishingWallet: boolean;
  source: string;
  note: string;
}

export interface ExecutionSection {
  localEval: LocalEvalRecord;
  liveRead: LiveObservationRecord;
  simulated: SimulatedRecord;
}

export interface ReceiptSection {
  verificationReceipt: VerificationReceipt;
  verificationReceiptHash: Hex;
  decisionReceipt: DecisionReceipt;
  decisionReceiptHash: Hex;
  note: string;
}

export interface IntegritySection {
  hashingVersion: string;
  capsuleDomain: string;
  sealedScope: string;
  capsuleRoot: Hex;
}

/** Every field except `integrity`. The capsule root is computed over this body. */
export interface CapsuleBody {
  schemaVersion: typeof CAPSULE_SCHEMA_VERSION;
  status: typeof CAPSULE_STATUS;
  label: string;
  provenance: ProvenanceLabel;
  demo: DemoLabel;
  subject: SubjectSection;
  snapshot: SnapshotSection;
  program: ProgramSection;
  policy: PolicySection;
  execution: ExecutionSection;
  evidence: EvidenceSection;
  receipt: ReceiptSection;
}

export interface EvidenceCapsuleV3 extends CapsuleBody {
  integrity: IntegritySection;
}
