/**
 * Independent replay of the AND circuit (tap02-netlist.ts's AND_CIRCUIT), in the same spirit as
 * phase1/circuit-replay.ts: this module must NOT import evaluateBeat or any other function from
 * tap02-netlist.ts. It re-implements the two-NAND AND construction directly from the packed
 * 2-bit input, so that a second, independent code path reproduces the same output.
 */

export interface AndReplayResult {
  readonly input: `0x0${0 | 1 | 2 | 3}`;
  readonly output: "0x00" | "0x01";
  readonly custody: boolean;
  readonly navFresh: boolean;
}

function nand(a: boolean, b: boolean): boolean {
  return !(a && b);
}

/** Re-implements the AND_CIRCUIT's two NAND gates from raw bits, independent of tap02-netlist.ts. */
export function replayAndCircuit(packedInput: string): AndReplayResult {
  if (!/^0x0[0-3]$/.test(packedInput)) {
    throw new Error(`invalid packed input: ${packedInput}`);
  }
  const value = Number.parseInt(packedInput, 16);
  const custody = (value & 0x01) !== 0; // signal 2 (input 0)
  const navFresh = (value & 0x02) !== 0; // signal 3 (input 1)

  const s4 = nand(custody, navFresh); // NOT(custody AND navFresh)
  const s5 = nand(s4, s4); // NOT(NOT s4) = custody AND navFresh

  return {
    input: packedInput as AndReplayResult["input"],
    output: s5 ? "0x01" : "0x00",
    custody,
    navFresh
  };
}

export function replayAndTruthTable(): AndReplayResult[] {
  return [0, 1, 2, 3].map((i) => replayAndCircuit(`0x0${i}`));
}
