// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
/**
 * NAND-only netlist encoder and one-beat evaluator, following TAP-02 (okx-tapeout-docs/tap-TAP-02.md):
 * record = opcode 0x00 (NAND) + u24 a + u24 b, big-endian, no header. Signals: 0 = const 0,
 * 1 = const 1, then inputs, then one signal per gate in record order. LSB-first bit packing.
 * This is a local evaluator. It does not run on chain.
 */

export interface NandGate {
  readonly op: "NAND";
  readonly a: number;
  readonly b: number;
}

export interface NetlistSpec {
  readonly nIn: number;
  readonly nOut: number;
  readonly gates: readonly NandGate[];
}

/** AND(a, b) = NAND(NAND(a, b), NAND(a, b)). Signals: 2 = in0, 3 = in1, 4 = NAND(2,3), 5 = output. */
export const AND_PROGRAM: NetlistSpec = {
  nIn: 2,
  nOut: 1,
  gates: [
    { op: "NAND", a: 2, b: 3 },
    { op: "NAND", a: 4, b: 4 }
  ]
};

/** The same netlist as Phase 2 (phase2/and-circuit-netlist.json). Tests check the encoder against it. */
export const AND_NETLIST_HEX = "0x0000000200000300000004000004";

const U24_MAX = 0xffffff;

function u24Bytes(value: number): number[] {
  if (!Number.isInteger(value) || value < 0 || value > U24_MAX) {
    throw new Error(`value ${value} does not fit in u24`);
  }
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

function toHex(bytes: readonly number[]): `0x${string}` {
  return `0x${bytes.map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export function encodeNetlist(spec: NetlistSpec): `0x${string}` {
  const bytes: number[] = [];
  for (const gate of spec.gates) {
    bytes.push(0x00, ...u24Bytes(gate.a), ...u24Bytes(gate.b));
  }
  return toHex(bytes);
}

/** TAP-02 section 3 checks that matter for NAND-only netlists: no forward references, nOut signals exist. */
export function wellFormedReasons(spec: NetlistSpec): string[] {
  const reasons: string[] = [];
  const total = 2 + spec.nIn + spec.gates.length;
  if (spec.nOut < 1 || spec.nOut > total - (2 + spec.nIn)) {
    reasons.push("nOut is not produced by the gates");
  }
  spec.gates.forEach((gate, index) => {
    const own = 2 + spec.nIn + index;
    if (!(gate.a < own) || !(gate.b < own)) {
      reasons.push(`gate ${index}: forward reference`);
    }
  });
  return reasons;
}

export function signalMeanings(spec: NetlistSpec): Array<{ index: number; meaning: string }> {
  const rows = [
    { index: 0, meaning: "const 0" },
    { index: 1, meaning: "const 1" }
  ];
  for (let i = 0; i < spec.nIn; i += 1) {
    rows.push({ index: 2 + i, meaning: `input ${i}` });
  }
  spec.gates.forEach((gate, index) => {
    rows.push({ index: 2 + spec.nIn + index, meaning: `NAND(${gate.a}, ${gate.b})` });
  });
  return rows;
}

/** One beat, purely combinational (no LATCH). Returns the last nOut signals. */
export function evaluateBeat(spec: NetlistSpec, inputs: readonly boolean[]): boolean[] {
  if (inputs.length !== spec.nIn) {
    throw new Error(`expected ${spec.nIn} inputs, got ${inputs.length}`);
  }
  const signals: boolean[] = [false, true, ...inputs];
  for (const gate of spec.gates) {
    const a = signals[gate.a];
    const b = signals[gate.b];
    if (a === undefined || b === undefined) {
      throw new Error("NAND references an undefined signal");
    }
    signals.push(!(a && b));
  }
  return signals.slice(signals.length - spec.nOut);
}

/** LSB-first packing of up to 8 bits into one byte, as 0x-prefixed hex. */
export function packBits(bits: readonly boolean[]): `0x${string}` {
  let value = 0;
  bits.forEach((bit, index) => {
    if (bit) value |= 1 << index;
  });
  return toHex([value]);
}

export function unpackBits(hex: string, count: number): boolean[] {
  const value = Number.parseInt(hex.slice(2), 16);
  return Array.from({ length: count }, (_, index) => ((value >> index) & 1) === 1);
}

export function truthTable(spec: NetlistSpec): Array<{ input: `0x${string}`; output: `0x${string}` }> {
  const rows: Array<{ input: `0x${string}`; output: `0x${string}` }> = [];
  for (let value = 0; value < 2 ** spec.nIn; value += 1) {
    const inputs = unpackBits(packBits(Array.from({ length: spec.nIn }, (_, i) => ((value >> i) & 1) === 1)), spec.nIn);
    const outputs = evaluateBeat(spec, inputs);
    rows.push({ input: packBits(inputs), output: packBits(outputs) });
  }
  return rows;
}
