// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { decodeAbiParameters, encodeAbiParameters, encodeFunctionData, type Hex } from "viem";

/** Signatures copied from tapeout/adapters/tapeout/src/abi.ts (PROCESSOR_ABI). Only circuitInfo and eval are used. */
export const CIRCUIT_INFO_ABI = [
  {
    type: "function",
    name: "circuitInfo",
    stateMutability: "view",
    inputs: [{ name: "circuitId", type: "uint256" }],
    outputs: [
      { name: "nIn", type: "uint256" },
      { name: "nOut", type: "uint256" },
      { name: "nState", type: "uint256" },
      { name: "gateCount", type: "uint256" }
    ]
  }
] as const;

/** eval is declared nonpayable on chain. This check sends it only as eth_call, which does not broadcast. */
export const EVAL_ABI = [
  {
    type: "function",
    name: "eval",
    stateMutability: "nonpayable",
    inputs: [
      { name: "circuitId", type: "uint256" },
      { name: "inputs", type: "bytes" }
    ],
    outputs: [{ name: "outputs", type: "bytes" }]
  }
] as const;

const CIRCUIT_INFO_RETURN = [
  { type: "uint256" },
  { type: "uint256" },
  { type: "uint256" },
  { type: "uint256" }
] as const;
const BYTES_RETURN = [{ type: "bytes" }] as const;

/** Raised when a node returns data that is not the canonical encoding of the expected ABI type. */
export class MalformedResultError extends Error {
  readonly what: string;

  constructor(what: string) {
    super(`malformed result: ${what}`);
    this.name = "MalformedResultError";
    this.what = what;
  }
}

export function circuitInfoCalldata(circuitId: bigint): Hex {
  return encodeFunctionData({ abi: CIRCUIT_INFO_ABI, functionName: "circuitInfo", args: [circuitId] });
}

export function evalCalldata(circuitId: bigint, inputByte: number): Hex {
  const input: Hex = `0x${inputByte.toString(16).padStart(2, "0")}`;
  return encodeFunctionData({ abi: EVAL_ABI, functionName: "eval", args: [circuitId, input] });
}

export function parseHexQuantity(value: unknown): bigint {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]+$/.test(value)) {
    throw new MalformedResultError("quantity");
  }
  return BigInt(value);
}

/** Byte length of a code result. "0x" means no code. */
export function codeByteLength(value: unknown): number {
  if (typeof value !== "string" || !/^0x(?:[0-9a-fA-F]{2})*$/.test(value)) {
    throw new MalformedResultError("code");
  }
  return (value.length - 2) / 2;
}

/** An EIP-1967 slot holds one address in its low 20 bytes. The high 12 bytes must be zero. */
export function addressFromWord(value: unknown): string {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(value)) {
    throw new MalformedResultError("storage word");
  }
  if (!/^0{24}$/.test(value.slice(2, 26))) {
    throw new MalformedResultError("storage word has high bits set");
  }
  return `0x${value.slice(26).toLowerCase()}`;
}

/** Decodes circuitInfo. The values must re-encode to the exact bytes returned, as tapeout/adapters/tapeout does. */
export function decodeCircuitInfo(raw: string): readonly [bigint, bigint, bigint, bigint] {
  const values = tryDecode("circuitInfo", () => decodeAbiParameters(CIRCUIT_INFO_RETURN, raw as Hex));
  assertCanonical("circuitInfo", raw, () => encodeAbiParameters(CIRCUIT_INFO_RETURN, values));
  return values;
}

/** Decodes an eval result. The circuit has one output bit, so the output byte must be 0 or 1. */
export function decodeEvalOutput(raw: string): number {
  const values = tryDecode("eval output", () => decodeAbiParameters(BYTES_RETURN, raw as Hex));
  assertCanonical("eval output", raw, () => encodeAbiParameters(BYTES_RETURN, values));
  const [output] = values;
  if (!/^0x[0-9a-fA-F]{2}$/.test(output)) {
    throw new MalformedResultError("eval output must be one byte");
  }
  const bit = Number.parseInt(output.slice(2), 16);
  if (bit > 1) {
    throw new MalformedResultError("eval output is wider than one bit");
  }
  return bit;
}

function tryDecode<T>(what: string, decode: () => T): T {
  try {
    return decode();
  } catch {
    throw new MalformedResultError(what);
  }
}

function assertCanonical(what: string, raw: string, encode: () => Hex): void {
  let canonical: string;
  try {
    canonical = encode();
  } catch {
    throw new MalformedResultError(what);
  }
  if (canonical.toLowerCase() !== raw.toLowerCase()) {
    throw new MalformedResultError(what);
  }
}
