// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import type { EconomicObject } from "@noema/economic-kernel";
import { deriveEvidenceSection } from "./evidence";
import { deriveObjectRoots, HASHING_VERSION, hashRecord, sealCapsuleBody } from "./hashing";
import { AND_PROGRAM, encodeNetlist, evaluateBeat, packBits, signalMeanings, truthTable, unpackBits } from "./netlist";
import {
  AS_OF_MS,
  CAPSULE_DOMAIN,
  CAPSULE_LABEL,
  CAPSULE_SCHEMA_VERSION,
  CAPSULE_STATUS,
  DEMO_LABEL,
  PROVENANCE,
  SNAPSHOT_ID
} from "./constants";
import { deriveMandateInputs, encodeMandateInputs, evaluateSubjectMandate } from "./policy";
import { LIVE_OBSERVATION, SIMULATED_TAPEOUT } from "./observations";
import { buildVerificationReceipt, SUBJECT_MANDATE, SUBJECT_OBJECT } from "./subject";
import type { CapsuleBody, EvidenceCapsuleV3 } from "./types";

export interface BuildOptions {
  /** Replaces the subject object. Tests use this to build a consistent capsule for tampered evidence. */
  object?: EconomicObject;
}

const LIMITATIONS = [
  "The circuit is a two-bit slice. It reproduces the mandate decision for this object and mandate only. It is not evaluateMandate in general.",
  "Mandate expiry, verification status, object state, and the asset-class lists are not circuit inputs. They are recorded in policy.decisionReceipt.",
  "Phase 2 mandate variants (phase2/mandate-variants.ts) change several fields together with the NAV bit, so the Phase 2 two-bit table does not test each field alone.",
  "verificationReceipt.overallStatus is a recorded verifier output. Replay does not re-run the verifier."
];

/** Adds the integrity section: the capsule root seals every other field. */
export function sealCapsule(body: CapsuleBody): EvidenceCapsuleV3 {
  return {
    ...body,
    integrity: {
      hashingVersion: HASHING_VERSION,
      capsuleDomain: CAPSULE_DOMAIN,
      sealedScope: "every top-level field except integrity",
      capsuleRoot: sealCapsuleBody(body)
    }
  };
}

/** Builds the Phase 3 capsule for obj:phase1-custody-bond-2026. Deterministic: no clock, no network. */
export function buildCapsule(options: BuildOptions = {}): EvidenceCapsuleV3 {
  const object = structuredClone(options.object ?? SUBJECT_OBJECT);
  const roots = deriveObjectRoots(object);
  const verification = buildVerificationReceipt(roots);
  const decisionReceipt = evaluateSubjectMandate(object, verification, SUBJECT_MANDATE, AS_OF_MS);
  const mandateInputs = deriveMandateInputs(decisionReceipt);
  const inputHex = encodeMandateInputs(mandateInputs);
  const outputBits = evaluateBeat(AND_PROGRAM, unpackBits(inputHex, AND_PROGRAM.nIn));
  const outputHex = packBits(outputBits);
  const outputBit = outputBits[0] === true;
  const decodedAs = outputBit ? "ALLOW" : "BLOCK";

  const body: CapsuleBody = {
    schemaVersion: CAPSULE_SCHEMA_VERSION,
    status: CAPSULE_STATUS,
    label: CAPSULE_LABEL,
    provenance: { ...PROVENANCE },
    demo: { ...DEMO_LABEL },
    subject: {
      objectId: object.id,
      objectVersion: object.version,
      classificationPrimary: object.classification.primary,
      objectStatus: object.status,
      objectRoot: roots.objectRoot,
      evidenceRoot: roots.evidenceRoot,
      rootMethod:
        "RFC 8785 JCS + Keccak-256 (noema-hashing-v1). objectRoot domain noema:economic-object:v1. evidenceRoot is a sorted Merkle root, domain noema:evidence-merkle:v1.",
      object
    },
    snapshot: {
      snapshotId: SNAPSHOT_ID,
      version: 1,
      immutable: true,
      asOfMs: AS_OF_MS,
      asOfIso: new Date(AS_OF_MS).toISOString(),
      effectiveTimeBasis: "evidence.observedAt: when the evidence says the fact was true",
      observationTimeBasis: "evidence.fetchedAt: when the system fetched the evidence",
      note: "Object state and evidence ages are evaluated at asOfMs. Execution observations carry their own recorded block numbers and sit outside this snapshot."
    },
    program: {
      name: "AND (two NAND gates)",
      netlistFormat: "TAP-02 NAND record: opcode 0x00, u24 a, u24 b, big-endian, no header (local encoder)",
      netlistHex: encodeNetlist(AND_PROGRAM),
      nIn: AND_PROGRAM.nIn,
      nOut: AND_PROGRAM.nOut,
      nState: 0,
      gateCount: AND_PROGRAM.gates.length,
      totalSignals: 2 + AND_PROGRAM.nIn + AND_PROGRAM.gates.length,
      signals: signalMeanings(AND_PROGRAM),
      inputBits: ["bit 0: custodyVerified", "bit 1: navEvidenceFresh"],
      outputBits: ["bit 0: 1 = ALLOW, 0 = BLOCK"],
      truthTable: truthTable(AND_PROGRAM),
      deployedNetlistPublished: false,
      scopeNote:
        "This is the local program. The deployed circuit 1 on the evaluation processor is a different, unpublished netlist that behaves as XOR (see execution.liveRead)."
    },
    policy: {
      mandate: SUBJECT_MANDATE,
      policyEngineVersion: decisionReceipt.policyEngineVersion,
      allowConditionalOnWarnings: false,
      evaluatedAtMs: AS_OF_MS,
      decision: decisionReceipt.decision,
      decisionReceipt,
      mandateInputs: { ...mandateInputs },
      mandateInputEncoding: inputHex,
      limitations: [...LIMITATIONS]
    },
    execution: {
      localEval: {
        label: "LOCAL_EVAL",
        source: "src/netlist.ts AND_PROGRAM, TAP-02 one-beat semantics, run locally",
        input: inputHex,
        output: outputHex,
        decodedAs,
        matchesPolicyDecision: decodedAs === decisionReceipt.decision,
        equivalence: {
          rule: "ALLOW corresponds to output 1. BLOCK or CONDITIONAL corresponds to output 0.",
          holds: (decisionReceipt.decision === "ALLOW") === outputBit
        }
      },
      liveRead: LIVE_OBSERVATION,
      simulated: SIMULATED_TAPEOUT
    },
    evidence: deriveEvidenceSection(object, AS_OF_MS),
    receipt: {
      verificationReceipt: verification,
      verificationReceiptHash: hashRecord(verification),
      decisionReceipt,
      decisionReceiptHash: hashRecord(decisionReceipt),
      note: "Each hash is RFC 8785 JCS + Keccak-256 of the receipt. Replay recomputes the decision and its hash from the subject and mandate."
    }
  };
  return sealCapsule(body);
}
