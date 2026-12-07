// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EVAL_PROCESSOR } from "../src/constants";
import { LIVE_OBSERVATION, SIMULATED_TAPEOUT } from "../src/observations";

const read = (path: string): any => JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8"));
const finalCosts = readFileSync(new URL("../../onchain-publish/publish/final-costs.mjs", import.meta.url), "utf8");

describe("recorded observations match their source files", () => {
  const truthRows: any[] = read("packages/object-model/xlayer-onchain-truth-table.json");

  it("live truth table rows match packages/object-model/xlayer-onchain-truth-table.json", () => {
    for (const row of LIVE_OBSERVATION.truthTable) {
      const source = truthRows.find((r) => r.input === row.input);
      expect(source, `source row for ${row.input}`).toBeDefined();
      expect(source.output).toBe(row.output);
      expect(String(source.blockNumber)).toBe(row.blockNumber);
      expect(source.processorAddress).toBe(EVAL_PROCESSOR);
      expect(String(source.circuitId)).toBe(LIVE_OBSERVATION.circuitId);
    }
  });

  it("the three recorded block numbers for input 0x01 all return 0x01", () => {
    const readResult = read("packages/object-model/xlayer-read-result.json");
    const note = read("packages/object-model/xlayer-onchain-circuit-note.json");
    expect(LIVE_OBSERVATION.input0x01Reads).toEqual([
      { output: readResult.output, blockNumber: readResult.blockNumber, source: "phase1/xlayer-read-result.json" },
      { output: "0x01", blockNumber: "77369729", source: "phase1/xlayer-onchain-truth-table.json" },
      { output: note.liveReadOutput, blockNumber: note.liveReadBlockNumber, source: "phase1/xlayer-onchain-circuit-note.json" }
    ]);
    expect(readResult.input).toBe("0x01");
  });

  it("phase 2 live XOR table agrees with the recorded rows", () => {
    const live = read("packages/onchain-publish/xlayer-live-result.json");
    const outputs = live.xorTruthTable.map((r: { output: string }) => r.output);
    expect(outputs).toEqual(LIVE_OBSERVATION.truthTable.map((r) => r.output));
  });

  it("simulated tapeout values match packages/onchain-publish/publish/final-costs-result.json", () => {
    const costs = read("packages/onchain-publish/publish/final-costs-result.json");
    expect(SIMULATED_TAPEOUT.blockNumber).toBe(costs.block);
    expect(SIMULATED_TAPEOUT.tapeoutGasEstimate).toBe(costs.tapeoutGasEstimate);
    expect(SIMULATED_TAPEOUT.circuitId).toBe(costs.tapeoutSimulation.returnedCircuitId);
    expect(costs.tapeoutSimulation.ok).toBe(true);
  });

  it("the simulation overrides match phase2/publish/final-costs.mjs", () => {
    expect(finalCosts).toContain("0xD8E03769d8620af7a11f485C48FC076Fc15cbf46");
    expect(finalCosts).toContain("[FRESH_WALLET]: { balance: \"0x\" + (10n ** 17n).toString(16) }");
    expect(finalCosts).toContain("[balanceSlot1155(0n, FRESH_WALLET)]: u256(2n)");
    expect(SIMULATED_TAPEOUT.overrides.length).toBe(2);
  });
});
