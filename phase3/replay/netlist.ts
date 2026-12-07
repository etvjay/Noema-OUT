// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
/*
 * Independent NAND netlist decoder and evaluator. It reads the raw netlist bytes from the capsule.
 * Record = 0x00, u24 a, u24 b, big-endian. Signals: 0 = const 0, 1 = const 1, then inputs, then gates.
 */

export interface NandRecord {
  a: number;
  b: number;
}

function u24(bytes: Buffer, offset: number): number {
  return ((bytes[offset] ?? 0) << 16) | ((bytes[offset + 1] ?? 0) << 8) | (bytes[offset + 2] ?? 0);
}

export function decodeNandRecords(hex: string): NandRecord[] {
  const body = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (body.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(body)) {
    throw new Error("netlist is not even-length hex");
  }
  const bytes = Buffer.from(body, "hex");
  const records: NandRecord[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0x00) {
      throw new Error(`unsupported opcode at byte ${offset}`);
    }
    if (offset + 7 > bytes.length) {
      throw new Error("truncated NAND record");
    }
    records.push({ a: u24(bytes, offset + 1), b: u24(bytes, offset + 4) });
    offset += 7;
  }
  return records;
}

export function evalNandRecords(records: readonly NandRecord[], nOut: number, inputs: readonly boolean[]): boolean[] {
  const signals: boolean[] = [false, true, ...inputs];
  for (const record of records) {
    const a = signals[record.a];
    const b = signals[record.b];
    if (a === undefined || b === undefined) {
      throw new Error("NAND reads a signal that does not exist yet");
    }
    signals.push(!(a && b));
  }
  return signals.slice(signals.length - nOut);
}

/** LSB-first packing of bits into one byte, 0x-prefixed, two hex digits. */
export function hexOfBits(bits: readonly boolean[]): string {
  let value = 0;
  bits.forEach((bit, index) => {
    if (bit) value |= 1 << index;
  });
  return `0x${value.toString(16).padStart(2, "0")}`;
}

export function truthTableOf(records: readonly NandRecord[], nIn: number, nOut: number): Array<{ input: string; output: string }> {
  const rows: Array<{ input: string; output: string }> = [];
  for (let value = 0; value < 2 ** nIn; value += 1) {
    const inputs = Array.from({ length: nIn }, (_, i) => ((value >> i) & 1) === 1);
    rows.push({ input: hexOfBits(inputs), output: hexOfBits(evalNandRecords(records, nOut, inputs)) });
  }
  return rows;
}
