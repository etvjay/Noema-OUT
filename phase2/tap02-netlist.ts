/**
 * TAP-02 (Circuit Netlist Format and Evaluation Semantics, Draft) netlist encoder, well-formedness
 * checker, and one-beat evaluator for Path A: publishing our own AND circuit.
 *
 * Built only from the TAP-02 text (okx-tapeout-docs/tap-TAP-02.md) fetched into this workspace.
 * TAP-02 itself states (Deployments section) that its Test Cases and verified-source statements
 * apply to BNB Smart Chain only -- X Layer's processor contract, factory, and circuit beacon are
 * *listed* with different addresses but "has not [been] compare[d]... with the text, and has not
 * read their source." This module therefore implements the netlist format and §4 beat semantics
 * exactly as TAP-02 specifies, and labels every claim about whether X Layer's deployed contracts
 * actually behave this way as unverified until a live read confirms it (see publish-dry-run.ts).
 *
 * Scope: NAND and LATCH records only. REF (opcode 0x02) is not implemented -- our AND circuit
 * needs none, and REF requires resolving a second on-chain circuit's own arity/state, which is
 * out of scope for a from-scratch, local circuit.
 */

export type Opcode = "NAND" | "LATCH";

export interface NandElement {
  readonly op: "NAND";
  readonly a: number;
  readonly b: number;
}

export interface LatchElement {
  readonly op: "LATCH";
  readonly d: number;
}

export type NetlistElement = NandElement | LatchElement;

export interface NetlistSpec {
  readonly nIn: number;
  readonly nOut: number;
  readonly elements: readonly NetlistElement[];
}

export interface WellFormedCheck {
  readonly wellFormed: boolean;
  readonly reasons: string[];
  readonly totalSignals: number;
  readonly nState: number;
  readonly gateCount: number;
}

const U24_MAX = 2 ** 24 - 1;

/**
 * TAP-02 §2: signal numbering. 0 = const 0, 1 = const 1, 2..2+nIn-1 = inputs, then each
 * element's output(s) in record order. Returns the signal index of each element's single output
 * (NAND and LATCH each produce exactly one signal, per §2's opcode table), in order.
 */
export function elementOutputSignals(spec: NetlistSpec): number[] {
  const outputs: number[] = [];
  let next = 2 + spec.nIn;
  for (const _element of spec.elements) {
    outputs.push(next);
    next += 1;
  }
  return outputs;
}

/**
 * TAP-02 §3: well-formedness. Checks conditions 1-5 and 8 as written (NAND/LATCH-only scope, so
 * condition 6 (REF) does not apply and condition 7's gate/state bound is checked against this
 * netlist's own totals, with no REF sub-circuits to add in).
 */
export function checkWellFormed(spec: NetlistSpec): WellFormedCheck {
  const reasons: string[] = [];
  if (!(spec.nIn >= 0 && spec.nIn <= 65_536)) {
    reasons.push("nIn out of range [0, 65536]");
  }
  if (!(spec.nOut >= 1 && spec.nOut <= 65_536)) {
    reasons.push("nOut out of range [1, 65536]");
  }

  const outputSignals = elementOutputSignals(spec);
  const totalSignals = 2 + spec.nIn + spec.elements.length;
  if (!(2 + spec.nIn + spec.nOut <= totalSignals)) {
    reasons.push("elements do not produce at least nOut signals (condition 3)");
  }

  spec.elements.forEach((element, index) => {
    const ownOutput = outputSignals[index];
    if (ownOutput === undefined) {
      reasons.push(`element ${index}: missing computed output signal`);
      return;
    }
    if (element.op === "NAND") {
      if (!(element.a < ownOutput) || !(element.b < ownOutput)) {
        reasons.push(`element ${index} (NAND): forward reference (condition 4)`);
      }
      if (element.a < 0 || element.a > U24_MAX || element.b < 0 || element.b > U24_MAX) {
        reasons.push(`element ${index} (NAND): signal index out of u24 range`);
      }
    } else {
      if (!(element.d < totalSignals)) {
        reasons.push(`element ${index} (LATCH): d not below total signal count S (condition 5)`);
      }
      if (element.d < 0 || element.d > U24_MAX) {
        reasons.push(`element ${index} (LATCH): d out of u24 range`);
      }
    }
  });

  if (totalSignals > 2 ** 24) {
    reasons.push("S exceeds 2^24 (condition 8)");
  }

  const nState = spec.elements.filter((e) => e.op === "LATCH").length;
  const gateCount = spec.elements.length; // NAND + LATCH, no REF in this scope
  if (nState > 2 ** 24) {
    reasons.push("nState exceeds 2^24 (condition 7)");
  }
  if (gateCount > 2 ** 32 - 1) {
    reasons.push("gateCount exceeds 2^32-1 (condition 7)");
  }

  return { wellFormed: reasons.length === 0, reasons, totalSignals, nState, gateCount };
}

/** TAP-02 §2: encodes a u24 big-endian. */
function u24(value: number): Uint8Array {
  if (!Number.isInteger(value) || value < 0 || value > U24_MAX) {
    throw new Error(`value ${value} does not fit in u24`);
  }
  return new Uint8Array([(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]);
}

/** TAP-02 §2: concatenation of records, no header, no padding, no terminator. */
export function encodeNetlist(spec: NetlistSpec): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const element of spec.elements) {
    if (element.op === "NAND") {
      parts.push(new Uint8Array([0x00]), u24(element.a), u24(element.b));
    } else {
      parts.push(new Uint8Array([0x01]), u24(element.d));
    }
  }
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export function netlistToHex(spec: NetlistSpec): `0x${string}` {
  return `0x${Buffer.from(encodeNetlist(spec)).toString("hex")}`;
}

/**
 * TAP-02 §4: one beat. No REF in this scope, and our AND circuit has no LATCH either, so this is
 * purely combinational: run once, from signal 0/1/inputs through each element in record order,
 * take the last nOut signals as the outputs.
 */
export function evaluateBeat(spec: NetlistSpec, inputs: boolean[]): boolean[] {
  if (inputs.length !== spec.nIn) {
    throw new Error(`expected ${spec.nIn} inputs, got ${inputs.length}`);
  }
  const signals: boolean[] = [false, true, ...inputs];
  for (const element of spec.elements) {
    if (element.op === "NAND") {
      const a = signals[element.a];
      const b = signals[element.b];
      if (a === undefined || b === undefined) {
        throw new Error("NAND references an undefined signal");
      }
      signals.push(!(a && b));
    } else {
      // No state is threaded through a single beat with no caller-supplied prior state; this
      // module has no LATCH elements in its AND circuit, so this branch exists only to keep the
      // evaluator TAP-02-general (it would need `state` to be meaningful).
      throw new Error("LATCH requires caller-supplied prior state; not used by the AND circuit");
    }
  }
  return signals.slice(signals.length - spec.nOut);
}

/** TAP-02 §5: LSB-first bit packing into one byte per up-to-8 bits, for nIn/nOut <= 8 here. */
export function packBits(bits: boolean[]): `0x${string}` {
  const byteCount = Math.ceil(bits.length / 8) || 0;
  const bytes = new Uint8Array(byteCount);
  bits.forEach((bit, index) => {
    if (bit) {
      const byteIndex = Math.floor(index / 8);
      const current = bytes[byteIndex];
      if (current !== undefined) {
        bytes[byteIndex] = current | (1 << (index % 8));
      }
    }
  });
  return `0x${Buffer.from(bytes).toString("hex").padStart(2, "0")}`;
}

export function unpackBits(packed: `0x${string}` | string, n: number): boolean[] {
  const bytes = Buffer.from(packed.slice(2), "hex");
  return Array.from({ length: n }, (_, i) => {
    const byteIndex = Math.floor(i / 8);
    const byte = byteIndex < bytes.length ? bytes[byteIndex] : 0;
    return ((byte ?? 0) >> (i % 8)) % 2 === 1;
  });
}

/**
 * Our AND circuit: two NAND gates implement AND(a, b) = NAND(NAND(a,b), NAND(a,b)), using the
 * classic NAND-only AND construction (NAND(x,x) = NOT x). nIn=2, nOut=1, nState=0.
 *
 * Signals: 0=const0, 1=const1, 2=input0 (a), 3=input1 (b),
 *          4 = NAND(2,3) = NOT(a AND b),
 *          5 = NAND(4,4) = NOT(NOT(a AND b)) = a AND b   <- the single output
 */
export const AND_CIRCUIT: NetlistSpec = {
  nIn: 2,
  nOut: 1,
  elements: [
    { op: "NAND", a: 2, b: 3 },
    { op: "NAND", a: 4, b: 4 }
  ]
};
