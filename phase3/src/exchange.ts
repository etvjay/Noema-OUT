// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { z } from "zod";
import { CAPSULE_DOMAIN, CAPSULE_SCHEMA_VERSION, CAPSULE_STATUS, PROVENANCE } from "./constants";
import { HASHING_VERSION } from "./hashing";
import type { EvidenceCapsuleV3 } from "./types";

const HEX32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/, "expected 0x-prefixed 32-byte hex");

/**
 * Envelope check only. It confirms the labels, the roots, and the section names are present.
 * It does not verify any hash. Replay (replay/) does that.
 */
const envelope = z.looseObject({
  schemaVersion: z.literal(CAPSULE_SCHEMA_VERSION),
  status: z.literal(CAPSULE_STATUS),
  provenance: z.looseObject({
    state: z.literal(PROVENANCE.state),
    verified: z.literal(false),
    scope: z.literal(PROVENANCE.scope)
  }),
  subject: z.looseObject({ objectRoot: HEX32, evidenceRoot: HEX32 }),
  snapshot: z.looseObject({}),
  program: z.looseObject({}),
  policy: z.looseObject({}),
  execution: z.looseObject({}),
  evidence: z.looseObject({}),
  receipt: z.looseObject({}),
  integrity: z.looseObject({
    hashingVersion: z.literal(HASHING_VERSION),
    capsuleDomain: z.literal(CAPSULE_DOMAIN),
    capsuleRoot: HEX32
  })
});

/** Serializes a capsule as pretty JSON with a trailing newline. */
export function exportCapsule(capsule: EvidenceCapsuleV3): string {
  return `${JSON.stringify(capsule, null, 2)}\n`;
}

/** Parses and envelope-checks a capsule JSON text. Throws on failure. Hashes are checked by replay. */
export function importCapsule(text: string): EvidenceCapsuleV3 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`capsule is not valid JSON: ${(error as Error).message}`);
  }
  const result = envelope.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => `${issue.path.map(String).join(".")}: ${issue.message}`);
    throw new Error(`capsule failed the envelope check: ${issues.join("; ")}`);
  }
  return parsed as EvidenceCapsuleV3;
}
