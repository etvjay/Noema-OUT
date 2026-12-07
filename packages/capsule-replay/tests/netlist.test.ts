// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AND_NETLIST_HEX,
  AND_PROGRAM,
  encodeNetlist,
  packBits,
  truthTable,
  unpackBits,
  wellFormedReasons,
  type NetlistSpec
} from "../src/netlist";
import { decodeNandRecords, truthTableOf } from "../replay/netlist";

const PHASE2 = JSON.parse(readFileSync(new URL("../../onchain-publish/and-circuit-netlist.json", import.meta.url), "utf8"));

describe("AND netlist", () => {
  it("encodes to the same bytes Phase 2 recorded", () => {
    expect(encodeNetlist(AND_PROGRAM)).toBe(AND_NETLIST_HEX);
    expect(AND_NETLIST_HEX).toBe(PHASE2.netlistHex);
  });

  it("is well-formed under TAP-02 section 3 checks used here", () => {
    expect(wellFormedReasons(AND_PROGRAM)).toEqual([]);
  });

  it("computes AND on all four input rows", () => {
    expect(truthTable(AND_PROGRAM)).toEqual([
      { input: "0x00", output: "0x00" },
      { input: "0x01", output: "0x00" },
      { input: "0x02", output: "0x00" },
      { input: "0x03", output: "0x01" }
    ]);
  });

  it("the independent replay decoder reads the same table from the raw bytes", () => {
    expect(truthTableOf(decodeNandRecords(AND_NETLIST_HEX), 2, 1)).toEqual(truthTable(AND_PROGRAM));
  });

  it("flags a forward reference", () => {
    const bad: NetlistSpec = {
      nIn: 2,
      nOut: 1,
      gates: [
        { op: "NAND", a: 2, b: 9 },
        { op: "NAND", a: 4, b: 4 }
      ]
    };
    expect(wellFormedReasons(bad).length).toBeGreaterThan(0);
  });

  it("rejects a signal index that does not fit in u24", () => {
    expect(() => encodeNetlist({ nIn: 2, nOut: 1, gates: [{ op: "NAND", a: 2 ** 24, b: 3 }] })).toThrow(/u24/);
  });

  it("packs bits LSB-first and unpacks them back", () => {
    expect(packBits([true, false])).toBe("0x01");
    expect(packBits([false, true])).toBe("0x02");
    expect(unpackBits("0x03", 2)).toEqual([true, true]);
  });
});
