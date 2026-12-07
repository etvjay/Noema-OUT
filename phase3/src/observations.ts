// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { CHAIN_ID, EVAL_PROCESSOR } from "./constants";
import type { LiveObservationRecord, SimulatedRecord } from "./types";

/**
 * Recorded on-chain observations. They are copied from earlier phase files, and
 * tests/observations.test.ts checks each value against its source file. Phase 3 does not
 * re-read the chain, so each record keeps the label "recorded" and names its source.
 */
export const LIVE_OBSERVATION: LiveObservationRecord = {
  label: "LIVE_READ_RECORDED",
  ownership:
    "NOT OURS: circuit 1 is deployed on the X Layer evaluation processor. Phase 3 neither owns nor modifies it.",
  chainId: CHAIN_ID,
  processorAddress: EVAL_PROCESSOR,
  circuitId: "1",
  method: "eth_call (read-only), recorded by Phase 1 and Phase 2. Not re-read in Phase 3.",
  observedShape: "XOR of the two input bits (4 rows observed)",
  matchesPhase3AndCircuit: false,
  verdictVerified: false,
  truthTable: [
    { input: "0x00", output: "0x00", blockNumber: "77369722", source: "phase1/xlayer-onchain-truth-table.json" },
    { input: "0x01", output: "0x01", blockNumber: "77369729", source: "phase1/xlayer-onchain-truth-table.json" },
    { input: "0x02", output: "0x01", blockNumber: "77369735", source: "phase1/xlayer-onchain-truth-table.json" },
    { input: "0x03", output: "0x00", blockNumber: "77369742", source: "phase1/xlayer-onchain-truth-table.json" }
  ],
  input0x01Reads: [
    { output: "0x01", blockNumber: "77369716", source: "phase1/xlayer-read-result.json" },
    { output: "0x01", blockNumber: "77369729", source: "phase1/xlayer-onchain-truth-table.json" },
    { output: "0x01", blockNumber: "77369748", source: "phase1/xlayer-onchain-circuit-note.json" }
  ],
  note:
    "Three block numbers are recorded for the input 0x01 read, and all three return 0x01. " +
    "The capsule does not pick one as canonical. The phase 2 live XOR table (phase2/xlayer-live-result.json) agrees on all four rows."
};

/** Tapeout dry run. This is a state-overridden simulation. It is not a transaction, and nothing was published. */
export const SIMULATED_TAPEOUT: SimulatedRecord = {
  label: "SIMULATED",
  published: false,
  circuitId: "107",
  chainId: CHAIN_ID,
  processorAddress: EVAL_PROCESSOR,
  method: "eth_call with stateOverrides (read-only simulation). Not a transaction.",
  blockNumber: "77374023",
  tapeoutGasEstimate: "235461",
  overrides: [
    "native balance of the fresh wallet 0xD8E03769d8620af7a11f485C48FC076Fc15cbf46 set to 0.1 OKB",
    "Transistors id 0 balance of that wallet set to 2 (stateDiff on the Transistors token)"
  ],
  executableWithoutOverridesByPublishingWallet: false,
  source: "phase2/publish/final-costs-result.json",
  note:
    "Circuit 107 exists only in this simulation. The publishing wallet could not run this call as-is: " +
    "it held about 0.0025 OKB (phase2/BLOCKERS.md), and Blocker 2 there records the id-0 Transistors it still needs."
};
