// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
/**
 * Values recorded in Phase 1, Phase 3, and Phase 4. Phase 4 exit item 46 asks for them to be recorded outside the
 * Phase 4 repository. Phase 5 records them here and checks each one against its source file in tests/pins.test.ts.
 * They are recorded in-repo only: nothing is published to a third party, so item 46 stays open until someone
 * outside this workspace compares them. Do not call them "external pins": the Phase 4 verifier's wording was
 * corrected in Phase 7 to "supplied pins (recorded in-repo)".
 */
export const PINS = {
  objectRoot: "0xac50d76fd88bb5a90628601814d3bc5bc997244658040bc4bede1f8be482d1fd",
  evidenceRoot: "0x53bfc2a6c1d393d00cd1d66b2e9b6e0c92e1a7a634ae43c9df08d5b8abbe9d2a",
  phase1CapsuleRoot: "0x34e63f94f231724c12980926548d8c87a8069acf426e4a161ca1a08ffb5d0f1a",
  phase1CapsuleSha256: "561989fc924bfcdb83e0fd722b939dfa1c9d5398cb114322b8743e11891b77f3",
  phase3CapsuleRoot: "0xb31d484d9d84e54fd94804a20b4fd4f983d66ca748b1195f25a37fee572b63d9",
  phase3CapsuleSha256: "a95231a7c3e651db24091d7a2fec7aee13e7cb5527c98dcffb542b5c287a17e3",
  commitmentDigest: "0x8ba15bfc0e2346117100e06ae16ce6bf10be2ad6b3c1803960d4a28368593ef3"
} as const;
