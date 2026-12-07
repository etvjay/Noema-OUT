import { computeRoots, HASHING_VERSION, hashCanonical } from "@noema/canonicalization";
import type { EconomicObject, Hex } from "@noema/economic-kernel";
import { verifyEconomicObject } from "@noema/verification";
import { evaluatePolicyInputs } from "./evaluate.js";
import { evidenceCapsulePayloadSchema, formatZodIssues, objectVerificationSchema } from "./schema.js";
import {
  EVIDENCE_CAPSULE_DOMAIN,
  FACTORY_PROVENANCE_LABEL,
  type CapsuleObjectInput,
  type CapsuleObjectVerification,
  type EvidenceCapsule,
  type EvidenceCapsuleContent,
  type EvidenceCapsulePayload
} from "./types.js";

function payloadRoot(content: EvidenceCapsuleContent): Hex {
  return hashCanonical({ domain: EVIDENCE_CAPSULE_DOMAIN, hashingVersion: HASHING_VERSION, ...content });
}

export function computeEvidenceCapsuleRoot(capsule: EvidenceCapsule): Hex {
  const { capsuleRoot, ...content } = capsule;
  return payloadRoot(content);
}

// A capsule records Noema's verdict for the object it names, so the supplied object must be that object.
function requireNamedObject(reference: EvidenceCapsulePayload["object"], object: EconomicObject): void {
  const roots = computeRoots(object);
  const named =
    object.id === reference.id &&
    object.version === reference.version &&
    roots.objectRoot === reference.objectRoot &&
    roots.evidenceRoot === reference.evidenceRoot;
  if (!named) {
    throw new Error(
      `the supplied object does not match the capsule's object reference ${reference.id} version ${reference.version}`
    );
  }
}

// Noema's verdict is computed here, at the given time, so a caller cannot supply it.
function objectVerificationAt(object: EconomicObject, nowMs: number): CapsuleObjectVerification {
  const receipt = verifyEconomicObject(object, { nowMs });
  const recorded = {
    overallStatus: receipt.overallStatus,
    verifierVersion: receipt.verifierVersion,
    verifiedAtMs: nowMs
  };
  const parsed = objectVerificationSchema.safeParse(recorded);
  if (!parsed.success) {
    throw new Error(`invalid object verification: ${formatZodIssues(parsed.error)}`);
  }
  return parsed.data;
}

export function buildEvidenceCapsule(payload: EvidenceCapsulePayload, input: CapsuleObjectInput): EvidenceCapsule {
  const parsed = evidenceCapsulePayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error(`invalid evidence capsule payload: ${formatZodIssues(parsed.error)}`);
  }
  requireNamedObject(parsed.data.object, input.object);
  const recomputed = evaluatePolicyInputs(parsed.data.inputs, parsed.data.evaluation);
  if (recomputed !== parsed.data.outcome) {
    throw new Error(`recorded outcome ${parsed.data.outcome} does not match recomputed outcome ${recomputed}`);
  }
  const content: EvidenceCapsuleContent = {
    ...parsed.data,
    provenance: { ...FACTORY_PROVENANCE_LABEL },
    objectVerification: objectVerificationAt(input.object, input.nowMs)
  };
  return { ...content, capsuleRoot: payloadRoot(content) };
}
