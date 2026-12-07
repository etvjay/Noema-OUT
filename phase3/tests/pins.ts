// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
/**
 * Pinned values recorded in Phase 1 (phase1/phase1-capsule-final.json). These are checked against
 * the Phase 1 file in tests/replay.test.ts, so a drift in either place fails a test.
 */
export const EXPECTED_PHASE1_ROOTS = {
  objectRoot: "0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd",
  evidenceRoot: "0x53bfc2a6c1d393d00cd1d66b2e9b6e0c92e1a7a634ae43c9df08d5b8abbe9d2a"
} as const;
