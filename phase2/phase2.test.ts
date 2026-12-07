import { describe, expect, it } from "vitest";
import { AND_CIRCUIT, checkWellFormed, encodeNetlist, evaluateBeat, netlistToHex, packBits, unpackBits } from "./tap02-netlist.js";
import { replayAndCircuit, replayAndTruthTable } from "./and-circuit-replay.js";
import { ALL_MANDATE_VARIANTS, evaluateMandateVariant, mandateTruthTable } from "./mandate-variants.js";
import { bruteForceLiteralEncodings, proveOrDisproveExactMatch, type MandateTruthRow, type XorTruthRow } from "./xor-remap-proof.js";

describe("Path A: TAP-02 AND netlist", () => {
  it("is well-formed per TAP-02 §3 (NAND/LATCH scope)", () => {
    const result = checkWellFormed(AND_CIRCUIT);
    expect(result.wellFormed).toBe(true);
    expect(result.reasons).toEqual([]);
    expect(result.nState).toBe(0);
    expect(result.gateCount).toBe(2);
    expect(result.totalSignals).toBe(6); // 2 (const) + 2 (in) + 2 (NAND outputs)
  });

  it("encodes to the exact TAP-02 §2 byte layout", () => {
    const bytes = encodeNetlist(AND_CIRCUIT);
    // element0: NAND(2,3) -> 00 000002 000003 ; element1: NAND(4,4) -> 00 000004 000004
    expect(Buffer.from(bytes).toString("hex")).toBe("00000002000003" + "00000004000004");
    expect(netlistToHex(AND_CIRCUIT)).toBe(`0x${Buffer.from(bytes).toString("hex")}`);
  });

  it("evaluates the full AND truth table via the TAP-02 §4 one-beat evaluator", () => {
    const rows: [boolean, boolean, boolean][] = [
      [false, false, false],
      [true, false, false],
      [false, true, false],
      [true, true, true]
    ];
    for (const [a, b, expected] of rows) {
      const [output] = evaluateBeat(AND_CIRCUIT, [a, b]);
      expect(output).toBe(expected);
    }
  });

  it("packs and unpacks bits LSB-first per TAP-02 §5", () => {
    expect(packBits([true, false])).toBe("0x01");
    expect(packBits([false, true])).toBe("0x02");
    expect(packBits([true, true])).toBe("0x03");
    expect(unpackBits("0x03", 2)).toEqual([true, true]);
    expect(unpackBits("0x00", 2)).toEqual([false, false]);
  });

  it("the independent replay reproduces the evaluator's output for all 4 inputs", () => {
    for (const i of [0, 1, 2, 3] as const) {
      const input = `0x0${i}` as const;
      const [custody, navFresh] = unpackBits(input, 2);
      const [evaluated] = evaluateBeat(AND_CIRCUIT, [custody ?? false, navFresh ?? false]);
      const replayed = replayAndCircuit(input);
      expect(replayed.output).toBe(evaluated ? "0x01" : "0x00");
    }
  });

  it("replays the whole truth table deterministically", () => {
    const table = replayAndTruthTable();
    expect(table.map((r) => r.output)).toEqual(["0x00", "0x00", "0x00", "0x01"]);
  });
});

describe("Path B: real mandate truth table across all 4 derived inputs", () => {
  it("reproduces Phase 1's real, executed case (0x01: custody verified, NAV stale -> BLOCK)", () => {
    const result = evaluateMandateVariant({ custodyVerified: true, navEvidenceFresh: false });
    expect(result.packedInput).toBe("0x01");
    expect(result.decision).toBe("BLOCK");
    expect(result.reasonCodes).toContain("VERIFICATION_FAILED");
    expect(result.reasonCodes).toContain("EVIDENCE_AGE_EXCEEDED_API_RESPONSE");
  });

  it("produces an AND-shaped decision table: ALLOW only when both custody verified and NAV fresh", () => {
    const table = mandateTruthTable();
    expect(table.map((r) => `${r.packedInput}:${r.decision}`)).toEqual([
      "0x00:BLOCK",
      "0x01:BLOCK",
      "0x02:BLOCK",
      "0x03:ALLOW"
    ]);
  });

  it("covers all 4 combinations exactly once", () => {
    expect(ALL_MANDATE_VARIANTS).toHaveLength(4);
    const packed = new Set(ALL_MANDATE_VARIANTS.map((v) => `${v.custodyVerified}:${v.navEvidenceFresh}`));
    expect(packed.size).toBe(4);
  });
});

describe("Path B: can any literal re-encoding make deployed XOR match the mandate's AND-shaped table?", () => {
  // The live-observed truth table (phase1/xlayer-onchain-truth-table.json, re-confirmed live in
  // phase2/xlayer-live-read.test.ts): 0x00->0x00, 0x01->0x01, 0x02->0x01, 0x03->0x00 (XOR).
  const xor: XorTruthRow[] = [
    { packedInput: 0, output: 0 },
    { packedInput: 1, output: 1 },
    { packedInput: 2, output: 1 },
    { packedInput: 3, output: 0 }
  ];
  const mandate: MandateTruthRow[] = mandateTruthTable().map((r) => ({
    custodyVerified: r.custodyVerified,
    navEvidenceFresh: r.navEvidenceFresh,
    decision: r.decision as MandateTruthRow["decision"]
  }));

  it("tries all 16 literal encodings (2 positions x 2 x 2 negations x 2 output interpretations)", () => {
    const attempts = bruteForceLiteralEncodings(mandate, xor);
    expect(attempts).toHaveLength(16);
  });

  it("finds no exact (4/4) match, and the best is 3/4", () => {
    const conclusion = proveOrDisproveExactMatch(mandate, xor);
    expect(conclusion.exactMatchExists).toBe(false);
    expect(conclusion.bestMatch).toBe(3);
    expect(conclusion.totalCases).toBe(4);
  });

  it("the best encodings all fail on exactly the (custody=false, nav=false) case", () => {
    const conclusion = proveOrDisproveExactMatch(mandate, xor);
    for (const encoding of conclusion.bestEncodings) {
      expect(encoding.mismatches).toHaveLength(1);
      expect(encoding.mismatches[0]).toMatchObject({ custodyVerified: false, navEvidenceFresh: false });
    }
  });
});
