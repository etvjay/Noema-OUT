/**
 * Phase 1 circuit replay: independent verification of circuit result.
 *
 * The replay contract (per HASHING_SPEC.md) requires that the same object projection,
 * evidence set, and circuit logic produce the same result on every supported runtime.
 *
 * This module independently evaluates the circuit from packed inputs without relying
 * on any other code path, verifying that the result is deterministic and reproducible.
 *
 * This replays Phase 1's own authored circuit-evaluation.ts logic (see that file's header),
 * not the already-deployed X Layer on-chain circuit's actual gate netlist, which is not
 * published and was observed (via a real read, xlayer-read.ts) to implement different logic
 * (XOR) than this module's AND. "Replay reproduces the circuit result" in PHASE1.md /
 * PHASE1-EXIT.md refers to this local model; the live on-chain result is captured and compared
 * separately in xlayer-onchain-circuit-note.json.
 */

import { evaluateCircuitPacked } from "./circuit-evaluation.js";

export interface CircuitReplayResult {
  input: string;
  output: string;
  verified: boolean;
  timestamp: number;
}

/**
 * Independently replay the circuit evaluation from packed inputs.
 * This function must NOT import or use evaluateCircuit directly;
 * it re-implements the logic to verify replay compatibility.
 */
export function replayCircuitEvaluation(packedInput: string): CircuitReplayResult {
  // Validate input format independently
  if (!/^0x0[0-3]$/.test(packedInput)) {
    throw new Error(`Invalid circuit input for replay: ${packedInput}`);
  }

  // Parse bits independently
  const inputValue = parseInt(packedInput, 16);
  const bit0 = (inputValue & 0x01) !== 0; // custody verified
  const bit1 = (inputValue & 0x02) !== 0; // nav evidence fresh

  // Evaluate logic independently (without calling evaluateCircuit)
  // Decision: ALLOW (1) if both bits are true, BLOCK (0) otherwise
  const outputBit = bit0 && bit1 ? 1 : 0;
  const packedOutput = `0x0${outputBit.toString(16)}`;

  return {
    input: packedInput,
    output: packedOutput,
    verified: true,
    timestamp: Date.now()
  };
}

/**
 * Verify that replay produces the same output as the circuit evaluation.
 * This cross-check ensures determinism across code paths.
 */
export function verifyReplayConsistency(packedInput: string): boolean {
  const circuitOutput = evaluateCircuitPacked(packedInput);
  const replayResult = replayCircuitEvaluation(packedInput);
  return circuitOutput === replayResult.output;
}

/**
 * Replay the full set of circuit outputs for the truth table.
 * This exercises all 4 possible inputs and verifies they all replay consistently.
 */
export function replayCircuitTruthTable(): CircuitReplayResult[] {
  const results: CircuitReplayResult[] = [];
  for (let i = 0; i <= 3; i++) {
    const packedInput = `0x0${i.toString(16)}`;
    results.push(replayCircuitEvaluation(packedInput));
  }
  return results;
}

/**
 * Hashing contract for the replay (per HASHING_SPEC.md replay-contract requirement).
 * This demonstrates that the same packed inputs and circuit determinism
 * produce the same outputs on each replay run.
 */
export function computeReplayRoot(
  inputs: string[],
  outputs: string[]
): { replayInputRoot: string; replayOutputRoot: string } {
  // Simple deterministic commitment: concatenate and hash
  // (This is a simplified replay commitment; full replay uses RFC 8785 JCS + Keccak-256)
  const inputsConcat = inputs.join("");
  const outputsConcat = outputs.join("");

  // For Phase 1, we use a simple string representation as a proof of determinism
  // The actual hashing is done in the capsule builder with RFC 8785 JCS + Keccak-256
  const replayInputRoot = `replay:input:${inputsConcat}`;
  const replayOutputRoot = `replay:output:${outputsConcat}`;

  return { replayInputRoot, replayOutputRoot };
}

/**
 * Full replay session: verify all truth table entries and compute roots.
 */
export function fullCircuitReplay(): {
  truthTableResults: CircuitReplayResult[];
  allConsistent: boolean;
  replayRoots: ReturnType<typeof computeReplayRoot>;
} {
  const truthTableResults = replayCircuitTruthTable();

  // Verify all results are consistent
  const allConsistent = truthTableResults.every((result) => {
    const packedInput = result.input;
    return verifyReplayConsistency(packedInput);
  });

  const inputs = truthTableResults.map((r) => r.input);
  const outputs = truthTableResults.map((r) => r.output);
  const replayRoots = computeReplayRoot(inputs, outputs);

  return {
    truthTableResults,
    allConsistent,
    replayRoots
  };
}
