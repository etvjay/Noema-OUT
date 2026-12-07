/**
 * Path B: can any legitimate re-encoding make the deployed, 2-input/1-output XOR circuit
 * (phase1/xlayer-onchain-truth-table.json; re-confirmed live in phase2, see xlayer-live-read.ts)
 * reproduce the real mandate decision (mandate-variants.ts) for all 4 input combinations?
 *
 * A "legitimate" encoding, per the task's own wording ("re-mapping which mandate facts go to
 * which input bit"), is one where each circuit input bit is an independent literal of exactly one
 * mandate fact: bit_k = custodyVerified or NOT custodyVerified, and the other bit = navEvidenceFresh
 * or NOT navEvidenceFresh (the two facts may also be swapped between bit positions), and the
 * circuit's single output bit is read either directly (1 = ALLOW) or inverted (1 = BLOCK). That is
 * 2 (position assignment) x 2 (negate bit0's literal) x 2 (negate bit1's literal) x 2 (output
 * interpretation) = 16 encodings. This module brute-forces all 16 and reports the best possible
 * match count against the real mandate truth table.
 *
 * An encoding that is NOT of this literal form -- for example, one where the circuit input sent
 * for a given (custody, nav) pair is chosen by first computing what decision that pair "should"
 * get and then picking whichever circuit input happens to produce that XOR output -- is excluded.
 * Such an encoding could trivially reach 4/4 (XOR's output set {0, 1} is non-empty either way), but
 * it does so by embedding the answer in the choice of circuit input rather than deriving it from
 * the circuit, which would make the on-chain read decorative, not verifying. Excluding it is the
 * substantive claim this module tests, not an incidental restriction.
 *
 * The underlying reason no literal encoding reaches 4/4: XOR is a balanced function of 2 inputs
 * (exactly 2 of its 4 rows are 1); the mandate's truth table over these two booleans is AND-shaped
 * (exactly 1 of its 4 rows is ALLOW, see mandate-variants.ts). Swapping which bit holds which
 * fact, or negating a literal before it reaches the circuit, is a bijection on the 4-point input
 * domain -- it only permutes which row produces which circuit output, so it preserves the circuit
 * function's balance (2-of-4 ones). Inverting the single output bit swaps that circuit function's
 * zero-count and one-count globally (2-of-4 stays 2-of-4, since 4-2=2) -- it cannot turn a 2-of-4
 * function into a 1-of-4 (AND-shaped) one. No combination of these reversible operations can close
 * a gap between "2 of 4 rows true" and "1 of 4 rows true"; the code below confirms this by trying
 * every one of the 16 combinations rather than relying only on this argument.
 */

export type MandateDecision = "ALLOW" | "BLOCK" | "CONDITIONAL";

export interface MandateTruthRow {
  readonly custodyVerified: boolean;
  readonly navEvidenceFresh: boolean;
  readonly decision: MandateDecision;
}

export interface XorTruthRow {
  readonly packedInput: number; // 0-3, bit0 then bit1
  readonly output: 0 | 1;
}

export interface EncodingAttempt {
  readonly bit0Fact: "custody" | "nav";
  readonly bit0Negated: boolean;
  readonly bit1Negated: boolean;
  readonly outputMeansAllow: boolean; // false => output 1 means BLOCK
  readonly matches: number;
  readonly mismatches: { custodyVerified: boolean; navEvidenceFresh: boolean; wanted: MandateDecision; got: MandateDecision }[];
}

function xorOutputFor(xor: XorTruthRow[], bit0: boolean, bit1: boolean): 0 | 1 {
  const packed = (bit0 ? 1 : 0) | (bit1 ? 2 : 0);
  const row = xor.find((r) => r.packedInput === packed);
  if (row === undefined) {
    throw new Error(`no XOR truth row for packed input ${packed}`);
  }
  return row.output;
}

/** Brute-forces all 16 literal encodings and returns them ordered by best match count, descending. */
export function bruteForceLiteralEncodings(mandate: MandateTruthRow[], xor: XorTruthRow[]): EncodingAttempt[] {
  const attempts: EncodingAttempt[] = [];
  for (const bit0Fact of ["custody", "nav"] as const) {
    for (const bit0Negated of [false, true]) {
      for (const bit1Negated of [false, true]) {
        for (const outputMeansAllow of [false, true]) {
          const mismatches: EncodingAttempt["mismatches"] = [];
          let matches = 0;
          for (const row of mandate) {
            const fact0 = bit0Fact === "custody" ? row.custodyVerified : row.navEvidenceFresh;
            const fact1 = bit0Fact === "custody" ? row.navEvidenceFresh : row.custodyVerified;
            const bit0 = bit0Negated ? !fact0 : fact0;
            const bit1 = bit1Negated ? !fact1 : fact1;
            const output = xorOutputFor(xor, bit0, bit1);
            const decoded: MandateDecision = (output === 1) === outputMeansAllow ? "ALLOW" : "BLOCK";
            if (decoded === row.decision) {
              matches += 1;
            } else {
              mismatches.push({
                custodyVerified: row.custodyVerified,
                navEvidenceFresh: row.navEvidenceFresh,
                wanted: row.decision,
                got: decoded
              });
            }
          }
          attempts.push({ bit0Fact, bit0Negated, bit1Negated, outputMeansAllow, matches, mismatches });
        }
      }
    }
  }
  return attempts.sort((a, b) => b.matches - a.matches);
}

export interface RemapConclusion {
  readonly bestMatch: number;
  readonly totalCases: number;
  readonly exactMatchExists: boolean;
  readonly bestEncodings: EncodingAttempt[];
}

export function proveOrDisproveExactMatch(mandate: MandateTruthRow[], xor: XorTruthRow[]): RemapConclusion {
  const attempts = bruteForceLiteralEncodings(mandate, xor);
  const bestMatch = attempts[0]?.matches ?? 0;
  return {
    bestMatch,
    totalCases: mandate.length,
    exactMatchExists: bestMatch === mandate.length,
    bestEncodings: attempts.filter((a) => a.matches === bestMatch)
  };
}
