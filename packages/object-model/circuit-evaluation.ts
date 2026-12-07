/**
 * Phase 1 policy circuit: stateless evaluation of mandate inputs to output decision.
 *
 * Circuit Interface (following TapeOut ABI):
 * - Inputs: 2 bits (1 byte, values 0x00-0x03)
 *   - Bit 0: custody claim verified (0=no, 1=yes)
 *   - Bit 1: NAV evidence fresh (0=no, 1=yes)
 * - Outputs: 1 bit (1 byte, value 0x00 or 0x01)
 *   - Bit 0: mandate decision (0=BLOCK, 1=ALLOW)
 * - State: none (stateless)
 * - Gate count: 4 (AND, NOT gates for simple boolean logic)
 *
 * Decision logic (reference implementation):
 * - ALLOW (output=1) if: (custody verified AND nav fresh)
 * - BLOCK (output=0) otherwise
 *
 * This matches the arity of the deployed X Layer evaluation circuit (processor
 * 0x839bdd6fa7a66416a609a735e11de5411b98574e, circuit 1): nIn=2, nOut=1, nState=0, gateCount=4
 * (tapeout/adapters/tapeout/src/abi.ts, EVALUATION_CIRCUIT). Matching arity is as far as the
 * correspondence goes: the deployed circuit's actual gate netlist is not published in any
 * verified source, and a real read-only call against it (phase1/xlayer-read.ts,
 * xlayer-live-read.test.ts) found its observed truth table is XOR of the two input bits
 * (0x00->0x00, 0x01->0x01, 0x02->0x01, 0x03->0x00), not the AND this file implements. This
 * module's AND logic is Phase 1's own authored policy circuit, demonstrating the
 * mandate-decision -> packed-input -> circuit-output -> independent-replay pipeline; it is not a
 * claim about what the already-deployed on-chain circuit computes. See xlayer-read.ts and
 * PHASE1.md §4/§7 for the live finding and its effect on the exit criteria.
 */

export interface CircuitEvalInput {
  custodyVerified: boolean; // Bit 0
  navEvidenceFresh: boolean; // Bit 1
}

export interface CircuitEvalOutput {
  decision: "ALLOW" | "BLOCK"; // Bit 0: 1=ALLOW, 0=BLOCK
}

/**
 * Parse packed input bytes (2 bits in one byte).
 * Input format: 0x0N where N is 0-3 (two bits).
 */
export function parseCircuitInput(packedInput: string): CircuitEvalInput {
  if (!/^0x0[0-3]$/.test(packedInput)) {
    throw new Error(`Invalid circuit input: ${packedInput}, expected 0x00-0x03`);
  }
  const value = parseInt(packedInput, 16);
  return {
    custodyVerified: (value & 0x01) !== 0,
    navEvidenceFresh: (value & 0x02) !== 0
  };
}

/**
 * Pack output decision into 1-bit byte.
 * Output format: 0x00 (BLOCK) or 0x01 (ALLOW).
 */
export function packCircuitOutput(output: CircuitEvalOutput): string {
  return output.decision === "ALLOW" ? "0x01" : "0x00";
}

/**
 * Evaluate the mandate policy circuit.
 * Core logic: ALLOW only if both custody verified AND NAV evidence fresh.
 * This reproduces the same decision the mandateEvaluation TypeScript function would make.
 */
export function evaluateCircuit(input: CircuitEvalInput): CircuitEvalOutput {
  // Both conditions must be true for ALLOW; otherwise BLOCK.
  // This logic matches the mandate's requirement that:
  // 1. Custody claim must be VERIFIED (custody verified input)
  // 2. FILING evidence must be fresh < 7 days (navEvidenceFresh input)
  const allow = input.custodyVerified && input.navEvidenceFresh;
  return {
    decision: allow ? "ALLOW" : "BLOCK"
  };
}

/**
 * Evaluate the circuit from packed byte inputs to packed byte outputs.
 * This is the form the TapeOut adapter would call.
 */
export function evaluateCircuitPacked(packedInput: string): string {
  const input = parseCircuitInput(packedInput);
  const output = evaluateCircuit(input);
  return packCircuitOutput(output);
}

/**
 * Truth table of the circuit: all 4 possible 2-bit inputs and their outputs.
 */
export const CIRCUIT_TRUTH_TABLE = [
  { input: 0, custody: false, nav: false, output: 0, decision: "BLOCK" },
  { input: 1, custody: true, nav: false, output: 0, decision: "BLOCK" },
  { input: 2, custody: false, nav: true, output: 0, decision: "BLOCK" },
  { input: 3, custody: true, nav: true, output: 1, decision: "ALLOW" }
];

/**
 * Verify that the circuit truth table is consistent with the evaluateCircuit function.
 */
export function verifyCircuitTruthTable(): boolean {
  return CIRCUIT_TRUTH_TABLE.every((row) => {
    const input = parseCircuitInput(`0x0${row.input.toString(16)}`);
    const output = evaluateCircuit(input);
    const outputBit = output.decision === "ALLOW" ? 1 : 0;
    return outputBit === row.output && output.decision === row.decision;
  });
}
