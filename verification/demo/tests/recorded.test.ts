// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as recorded from "../src/recorded";
import { WORKSPACE_DIR } from "../src/paths";

function read(relative: string): string {
  return readFileSync(resolve(WORKSPACE_DIR, relative), "utf8");
}

describe("recorded values match the files they cite", () => {
  it("chain id and evaluation processor match packages/object-model/xlayer-read-result.json", () => {
    const record = JSON.parse(read("packages/object-model/xlayer-read-result.json")) as {
      chainId: number;
      processorAddress: string;
      circuitId: number;
    };
    expect(record.chainId).toBe(recorded.XLAYER_CHAIN_ID);
    expect(record.processorAddress).toBe(recorded.EVAL_PROCESSOR);
    expect(record.circuitId).toBe(Number(recorded.EVAL_CIRCUIT_ID));
  });

  it("the XOR truth table matches phase1 and phase2 recorded reads", () => {
    const phase1 = JSON.parse(read("packages/object-model/xlayer-onchain-truth-table.json")) as { input: string; output: string }[];
    const phase2 = JSON.parse(read("packages/onchain-publish/xlayer-live-result.json")) as {
      xorTruthTable: { input: string; output: string }[];
    };
    const toTable = (rows: { input: string; output: string }[]) =>
      rows.map((row) => [Number(row.input), Number(row.output)]);
    expect(toTable(phase1)).toEqual(recorded.EVAL_TRUTH_TABLE.map((row) => [...row]));
    expect(toTable(phase2.xorTruthTable)).toEqual(recorded.EVAL_TRUTH_TABLE.map((row) => [...row]));
  });

  it("the arity and the EIP-1967 slot match tapeout/adapters/tapeout/src/abi.ts", () => {
    const abi = read("tapeout/adapters/tapeout/src/abi.ts");
    expect(abi).toContain("nIn: 2, nOut: 1, nState: 0, gateCount: 4");
    expect(abi).toContain(recorded.EIP1967_IMPLEMENTATION_SLOT);
    expect(abi).toContain(recorded.FACTORY_PROXY);
    expect(abi).toContain(recorded.FACTORY_IMPLEMENTATION);
  });

  it("the factory proxy is named in docs/foundation.md", () => {
    expect(read("docs/foundation.md").toLowerCase()).toContain(recorded.FACTORY_PROXY);
  });

  it("the factory implementation agreed at block 77435233 is named in packages/gate-manifest/README.md", () => {
    expect(read("packages/gate-manifest/README.md").toLowerCase()).toContain(recorded.FACTORY_IMPLEMENTATION);
  });
});
