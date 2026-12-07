import { VERIFICATION_OUTCOMES, type JsonValue } from "@noema/economic-kernel";
import { evidenceAuthoritySchema } from "@noema/schemas";
import { z } from "zod";
import { evaluationRecordIssues, type EvaluationRecord } from "./evaluation-record.js";
import { EVIDENCE_CAPSULE_SCHEMA_VERSION, FACTORY_PROVENANCE_LABEL } from "./types.js";

export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema)
  ])
);

const refSchema = z.string().min(1);
const hex32Schema = z.string().regex(/^0x[0-9a-f]{64}$/, "expected 32 bytes of lowercase hex");
const addressSchema = z.string().regex(/^0x[0-9a-f]{40}$/, "expected a 20-byte lowercase hex address");

const criterionStateSchema = z.enum(["MATCH", "MISMATCH", "MISSING", "CONFLICTING", "STALE", "REVOKED", "AMBIGUOUS"]);
const outcomeSchema = z.enum(["EQUIVALENT", "NOT_EQUIVALENT", "INDETERMINATE"]);

// Noema's verdict on the object and the time it was checked. The time stays within the range a JavaScript Date holds.
export const objectVerificationSchema = z
  .object({
    overallStatus: z.enum(VERIFICATION_OUTCOMES),
    verifierVersion: refSchema,
    verifiedAtMs: z.number().int().nonnegative().max(8.64e15)
  })
  .strict();

const criterionSchema = z
  .object({
    criterionId: refSchema,
    state: criterionStateSchema,
    expected: jsonValueSchema.exactOptional(),
    observed: jsonValueSchema.exactOptional(),
    evidenceRefs: z.array(refSchema),
    authority: evidenceAuthoritySchema.exactOptional()
  })
  .strict();

const objectRefSchema = z
  .object({
    id: refSchema,
    version: z.number().int().positive(),
    objectRoot: hex32Schema,
    evidenceRoot: hex32Schema
  })
  .strict();

const policyRefSchema = z.object({ policyRef: refSchema, inputSchemaRef: refSchema }).strict();

const tapeOutIdentitySchema = z
  .object({
    chainId: z.number().int().positive(),
    processorAddress: addressSchema,
    circuitId: refSchema,
    containerAddress: addressSchema
  })
  .strict();

// The evaluation circuit takes two input bits and returns one output bit, so only these byte values exist.
const evaluationInputSchema = z.string().regex(/^0x0[0-3]$/, "expected a two-bit input, 0x00 to 0x03");
const evaluationOutputSchema = z.string().regex(/^0x0[01]$/, "expected a one-bit output, 0x00 or 0x01");

const evaluationResultSchema = z
  .object({
    policyRef: refSchema,
    inputSchemaRef: refSchema,
    input: evaluationInputSchema,
    output: evaluationOutputSchema,
    verdict: z.object({ equivalentOutput: z.union([z.literal(0), z.literal(1)]) }).strict(),
    identity: tapeOutIdentitySchema
  })
  .strict();

const evaluationSchema = z.discriminatedUnion("state", [
  z
    .object({
      state: z.literal("COMPLETED"),
      result: evaluationResultSchema,
      resultRoot: hex32Schema,
      supportsEquivalence: z.boolean()
    })
    .strict(),
  z.object({ state: z.literal("UNAVAILABLE"), reason: refSchema }).strict()
]);

const provenanceSchema = z
  .object({
    subject: z.literal(FACTORY_PROVENANCE_LABEL.subject),
    implementation: z.literal(FACTORY_PROVENANCE_LABEL.implementation),
    state: z.literal(FACTORY_PROVENANCE_LABEL.state),
    verified: z.literal(FACTORY_PROVENANCE_LABEL.verified),
    scope: z.literal(FACTORY_PROVENANCE_LABEL.scope)
  })
  .strict();

const payloadShape = z
  .object({
    schemaVersion: z.literal(EVIDENCE_CAPSULE_SCHEMA_VERSION),
    object: objectRefSchema,
    policy: policyRefSchema,
    inputs: z.array(criterionSchema),
    evaluation: evaluationSchema,
    outcome: outcomeSchema,
    tapeout: tapeOutIdentitySchema,
    predecessorRoot: hex32Schema.exactOptional()
  })
  .strict();

function rejectDuplicateCriteria(
  capsule: { inputs: ReadonlyArray<{ criterionId: string }> },
  context: z.RefinementCtx
): void {
  const seen = new Set<string>();
  capsule.inputs.forEach((input, index) => {
    if (seen.has(input.criterionId)) {
      context.addIssue({
        code: "custom",
        path: ["inputs", index, "criterionId"],
        message: `duplicate criterionId ${input.criterionId}`
      });
    }
    seen.add(input.criterionId);
  });
}

// A recorded evaluation must agree with its own result and with the capsule that records it.
function rejectInconsistentEvaluation(record: EvaluationRecord, context: z.RefinementCtx): void {
  for (const message of evaluationRecordIssues(record)) {
    context.addIssue({ code: "custom", message });
  }
}

export const evidenceCapsulePayloadSchema = payloadShape
  .superRefine(rejectDuplicateCriteria)
  .superRefine(rejectInconsistentEvaluation);

export const evidenceCapsuleSchema = payloadShape
  .extend({ objectVerification: objectVerificationSchema, provenance: provenanceSchema, capsuleRoot: hex32Schema })
  .strict()
  .superRefine(rejectDuplicateCriteria)
  .superRefine(rejectInconsistentEvaluation);

export function formatZodIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => (issue.path.length > 0 ? `${issue.path.map(String).join(".")}: ${issue.message}` : issue.message))
    .join("; ");
}
