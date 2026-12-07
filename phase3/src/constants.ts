// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
/**
 * Phase 3 constants. These labels are part of the capsule. Do not weaken them.
 */
export const CAPSULE_SCHEMA_VERSION = "evidence-capsule/v3-noema-proposed" as const;
export const CAPSULE_STATUS = "PROPOSED_NOEMA_ARTIFACT_NOT_TAPEOUT_STANDARD" as const;
export const CAPSULE_LABEL =
  "Proposed Noema artifact. NOT an official TapeOut standard. The demo case is synthetic.";
export const CAPSULE_DOMAIN = "phase3:evidence-capsule-v3:v1";

export const PROVENANCE = {
  subject: "X Layer TapeOut factory implementation",
  implementation: "0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a",
  state: "WAIVED",
  verified: false,
  scope: "factory provenance only",
  note: "WAIVED is not PASS. This capsule does not verify the factory."
} as const;

export const DEMO_LABEL = {
  synthetic: true,
  text: "SYNTHETIC DEMO CASE. obj:phase1-custody-bond-2026 is a synthetic Phase 1 object, not a real bond."
} as const;

export const CHAIN_ID = 196;
export const EVAL_PROCESSOR = "0x839bdd6fa7a66416a609a735e11de5411b98574e";
export const TRANSISTORS = "0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D";

export const OBJECT_ID = "obj:phase1-custody-bond-2026";
export const MANDATE_ID = "mandate:phase1-custody-eligible";
export const SNAPSHOT_ID = "snap:phase1-custody-bond-2026@v1";
/** As-of time for the object state and evidence ages: 2026-12-01T10:00:00Z (same as Phase 1). */
export const AS_OF_MS = Date.UTC(2026, 11, 1, 10, 0, 0);
