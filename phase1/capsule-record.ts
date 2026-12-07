/**
 * Phase 1 capsule record: binding object root, evidence root, mandate decision, and circuit result.
 *
 * This creates an evidence-capsule/v2-shaped record that documents:
 * - The synthetic object and its hash roots
 * - The mandate evaluation decision and reason codes
 * - The circuit inputs and outputs
 * - The TapeOut identity (from the X Layer mainnet read; see xlayer-read.ts)
 *
 * This is NOT the literal @tapeout/evidence-capsules `EvidenceCapsule` type (that type binds a single
 * criterion list computed by Noema's verifier, not a general mandate ALLOW/BLOCK/CONDITIONAL decision).
 * It is a Phase 1 record shaped the same way (object + evidence roots, one TapeOut evaluation, one
 * factory-provenance label, one integrity root) per phase0/PHASE1-ENTRY.md step 5, which explicitly
 * allows this to "still look like evidence-capsule/v2" without being the literal schema.
 *
 * Evidence Capsule (at any version, including this Phase 1 record) is a Noema/adapter artifact, not an
 * official TapeOut standard. Factory provenance is WAIVED, not PASS, scoped to factory provenance only.
 */

import type { EconomicObject, MandateDecision, DecisionReceipt, Ref } from "@noema/economic-kernel";
import { computeRoots, hashCanonical, HASHING_VERSION } from "@noema/canonicalization";
import { FACTORY_PROVENANCE_LABEL, type FactoryProvenanceLabel, type TapeOutIdentity } from "@tapeout/evidence-capsules";

export const PHASE1_CAPSULE_DOMAIN = "phase1:capsule-record:v1";

export interface Phase1CapsuleRecord {
  schemaVersion: "evidence-capsule/v2";
  // Object identity and roots
  object: {
    id: Ref;
    version: number;
    objectRoot: string; // Hex, RFC 8785 JCS + Keccak-256, domain noema:economic-object:v1
    evidenceRoot: string; // Hex, sorted Merkle commitment, domain noema:evidence-merkle:v1
  };
  // Mandate evaluation
  mandate: {
    id: Ref;
    version: number;
    decision: MandateDecision;
    reasonCodes: string[];
    policyChecks: Array<{
      ruleId: string;
      result: "PASS" | "FAIL" | "UNRESOLVED";
      reasonCode: string;
    }>;
  };
  // Circuit evaluation
  circuit: {
    policyRef: Ref;
    inputSchemaRef: Ref;
    input: string; // Packed 2-bit input (0x00-0x03)
    output: string; // Packed 1-bit output (0x00 or 0x01)
    verdict: { equivalentOutput: 0 | 1 };
    replayVerified: boolean;
  };
  // TapeOut identity. Carries a "state" field recording whether this was a LIVE_READ or could not be executed.
  tapeout: TapeOutIdentity & { readState: "LIVE_READ" | "BLOCKED"; readReason?: string };
  // Factory provenance label (WAIVED, not PASS). Imported from the pre-existing v2 capsule package so the
  // label text can never drift from the one source of truth.
  provenance: FactoryProvenanceLabel;
  // Capsule integrity: hash of the full record content (domain phase1:capsule-record:v1)
  capsuleRoot: string;
  createdAt: number; // Unix milliseconds
}

export interface Phase1CapsuleInputs {
  object: EconomicObject;
  mandateDecision: DecisionReceipt;
  circuitInput: string;
  circuitOutput: string;
  replayVerified: boolean;
  tapeoutIdentity: TapeOutIdentity;
  tapeoutReadState: "LIVE_READ" | "BLOCKED";
  tapeoutReadReason?: string;
  createdAt?: number;
}

/**
 * Build the Phase 1 capsule record. Computes real object/evidence roots via @noema/canonicalization
 * (the same package the pre-existing v2 capsule builder uses) and a real capsule root over the full
 * record content, so the record is not a placeholder.
 */
export function createPhase1Capsule(inputs: Phase1CapsuleInputs): Phase1CapsuleRecord {
  const { object, mandateDecision, circuitInput, circuitOutput, replayVerified } = inputs;
  const roots = computeRoots(object);
  const createdAt = inputs.createdAt ?? Date.UTC(2026, 11, 1, 10, 0, 0);

  const content: Omit<Phase1CapsuleRecord, "capsuleRoot"> = {
    schemaVersion: "evidence-capsule/v2",
    object: {
      id: object.id,
      version: object.version,
      objectRoot: roots.objectRoot,
      evidenceRoot: roots.evidenceRoot
    },
    mandate: {
      id: mandateDecision.mandateId,
      version: mandateDecision.mandateVersion,
      decision: mandateDecision.decision,
      reasonCodes: mandateDecision.reasonCodes,
      policyChecks: mandateDecision.policyChecks.map((check) => ({
        ruleId: check.ruleId,
        result: check.result,
        reasonCode: check.reasonCode
      }))
    },
    circuit: {
      policyRef: "policy:phase1-mandate-circuit",
      inputSchemaRef: "schema:phase1-mandate-inputs",
      input: circuitInput,
      output: circuitOutput,
      verdict: { equivalentOutput: 1 }, // 1 = ALLOW is equivalence
      replayVerified
    },
    tapeout: {
      ...inputs.tapeoutIdentity,
      readState: inputs.tapeoutReadState,
      ...(inputs.tapeoutReadReason === undefined ? {} : { readReason: inputs.tapeoutReadReason })
    },
    provenance: { ...FACTORY_PROVENANCE_LABEL },
    createdAt
  };

  return { ...content, capsuleRoot: computePhase1CapsuleRoot(content) };
}

/**
 * Hash the full capsule content (everything except the root itself) the same way the pre-existing
 * v2 capsule computes its root: RFC 8785 JCS canonicalization + Keccak-256, under a Phase 1-specific
 * domain tag so this record's root is never confused with an official evidence-capsule/v2 root.
 */
export function computePhase1CapsuleRoot(content: Omit<Phase1CapsuleRecord, "capsuleRoot">): string {
  return hashCanonical({ domain: PHASE1_CAPSULE_DOMAIN, hashingVersion: HASHING_VERSION, ...content });
}

/**
 * Document: Phase 1 capsule design notes
 *
 * The Phase 1 capsule is evidence-capsule/v2-shaped and captures:
 *
 * 1. OBJECT REFERENCE
 *    - Noema object ID and version
 *    - Object root (RFC 8785 JCS + Keccak-256, domain noema:economic-object:v1)
 *    - Evidence root (sorted Merkle commitment, domain noema:evidence-merkle:v1)
 *
 * 2. MANDATE DECISION
 *    - Mandate ID and version
 *    - Final decision: ALLOW | BLOCK | CONDITIONAL
 *    - Reason codes from each policy check
 *    - Full policy checks (rule, result, reason) for transparency
 *
 * 3. CIRCUIT EVALUATION
 *    - Policy reference and input schema reference
 *    - Packed circuit input (2 bits) and output (1 bit)
 *    - Verdict: which output bit means equivalence (1 = ALLOW is equivalent to acceptance)
 *    - Replay verification flag: confirms independent replay produced same output
 *
 * 4. TAPEOUT IDENTITY
 *    - Chain ID: 196 (X Layer mainnet)
 *    - Processor address: location of evaluation circuit
 *    - Circuit ID: identifier of the policy circuit
 *    - Container address: ERC-6551 account for the circuit instance
 *    - readState: LIVE_READ when the RPC call actually executed, BLOCKED with a reason otherwise
 *
 * 5. FACTORY PROVENANCE (WAIVED, not PASS)
 *    - Per PHASE0.md: factory provenance gate is WAIVED for two specific checks
 *    - Implementation: 0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a
 *    - State: WAIVED (not PASS); verified: false
 *    - Scope: factory provenance only (does not authorize writes)
 *
 * 6. CAPSULE INTEGRITY
 *    - Capsule root: hash of the full record content (domain phase1:capsule-record:v1)
 *    - Created at: timestamp of capsule construction
 *
 * PHASE 1 SCOPE:
 * - Uses evidence-capsule/v2 shape (not v3, and not the literal @tapeout/evidence-capsules schema)
 * - Single circuit evaluation (not REF composition)
 * - Read-only TapeOut adapter call (no container open, no write)
 * - Factory provenance remains WAIVED as stated in phase0/PHASE0.md §1.5
 */
