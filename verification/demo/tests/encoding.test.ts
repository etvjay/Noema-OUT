// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { encodeAbiParameters, type Hex } from "viem";
import { describe, expect, it } from "vitest";
import {
  addressFromWord,
  codeByteLength,
  decodeCircuitInfo,
  decodeEvalOutput,
  MalformedResultError,
  parseHexQuantity
} from "../src/encoding";

const CIRCUIT_INFO_RAW: Hex = encodeAbiParameters(
  [{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }],
  [2n, 1n, 0n, 4n]
);

describe("strict decoding of chain results", () => {
  it("decodes a canonical circuitInfo result", () => {
    expect(decodeCircuitInfo(CIRCUIT_INFO_RAW)).toEqual([2n, 1n, 0n, 4n]);
  });

  it("rejects a circuitInfo result with trailing bytes or a short result", () => {
    expect(() => decodeCircuitInfo(`${CIRCUIT_INFO_RAW}00`)).toThrow(MalformedResultError);
    expect(() => decodeCircuitInfo(CIRCUIT_INFO_RAW.slice(0, -64))).toThrow(MalformedResultError);
  });

  it("decodes a one-bit eval output and rejects a wider one", () => {
    expect(decodeEvalOutput(encodeAbiParameters([{ type: "bytes" }], ["0x01"]))).toBe(1);
    expect(() => decodeEvalOutput(encodeAbiParameters([{ type: "bytes" }], ["0x02"]))).toThrow(MalformedResultError);
    expect(() => decodeEvalOutput(encodeAbiParameters([{ type: "bytes" }], ["0x0001"]))).toThrow(MalformedResultError);
  });

  it("reads an EIP-1967 address from a clean word and rejects dirty high bits", () => {
    const clean = `0x${"0".repeat(24)}336E9F0F4C3FEE7C8C803377E4DEA00293F4AE2A`;
    expect(addressFromWord(clean)).toBe("0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a");
    expect(() => addressFromWord(`0x1${"0".repeat(63)}`)).toThrow(MalformedResultError);
    expect(() => addressFromWord("0x1234")).toThrow(MalformedResultError);
  });

  it("measures code length and rejects malformed code", () => {
    expect(codeByteLength("0x")).toBe(0);
    expect(codeByteLength("0x6080")).toBe(2);
    expect(() => codeByteLength("0x6")).toThrow(MalformedResultError);
    expect(() => codeByteLength("6080")).toThrow(MalformedResultError);
  });

  it("parses hex quantities and rejects text without a 0x prefix", () => {
    expect(parseHexQuantity("0xc4")).toBe(196n);
    expect(() => parseHexQuantity("c4")).toThrow(MalformedResultError);
    expect(() => parseHexQuantity("")).toThrow(MalformedResultError);
  });
});
