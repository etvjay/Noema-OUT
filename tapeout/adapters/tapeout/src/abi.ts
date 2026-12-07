// Verified X Layer TapeOut ABI and network configuration. Sources: the Task 1 probe (tools/tapeout-qa.mjs),
// docs/RESEARCH_LEDGER.md, and read-only reads on 2026-11-16 (Task 4 ledger lines). Addresses are lowercase,
// the form the Capsule schema requires. Mutability is not stated in the verified sources: every call is an
// eth_call read, and this adapter has no write path.
import type { Address, Hex } from "viem";

export const XLAYER_CHAIN_ID = 196;
export const XLAYER_FACTORY: Address = "0x1f09daefa827f02cbb40967cc91b259763760761";
export const XLAYER_OPENER: Address = "0x536add8f30f03b69f6fbf29d425a816a0dc50106";
// The factory is an EIP-1967 proxy. Its implementation address is stored in this slot and must equal the pinned one.
export const EIP1967_IMPLEMENTATION_SLOT: Hex = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
export const XLAYER_FACTORY_IMPLEMENTATION: Address = "0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a";

const EVAL_PROCESSOR: Address = "0x839bdd6fa7a66416a609a735e11de5411b98574e";
const REF_PROCESSOR: Address = "0x0565ea48ca41ae559d8d491dbb0a9ec945db551b";
const REF_TARGET: Address = "0xf044d395c91e77459e6b2155015e14f0dd9b349f";

export const PROCESSOR_ABI = [
  {
    type: "function",
    name: "eval",
    stateMutability: "nonpayable",
    inputs: [
      { name: "circuitId", type: "uint256" },
      { name: "inputs", type: "bytes" }
    ],
    outputs: [{ name: "outputs", type: "bytes" }]
  },
  {
    type: "function",
    name: "step",
    stateMutability: "nonpayable",
    inputs: [
      { name: "circuitId", type: "uint256" },
      { name: "state", type: "bytes" },
      { name: "inputs", type: "bytes" }
    ],
    outputs: [
      { name: "newState", type: "bytes" },
      { name: "outputs", type: "bytes" }
    ]
  },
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

export const FACTORY_ABI = [
  {
    type: "function",
    name: "cpuAt",
    stateMutability: "view",
    inputs: [{ name: "index", type: "uint256" }],
    outputs: [{ name: "", type: "address" }]
  },
  {
    type: "function",
    name: "isCPU",
    stateMutability: "view",
    inputs: [{ name: "processor", type: "address" }],
    outputs: [{ name: "", type: "bool" }]
  }
] as const;

export const OPENER_ABI = [
  {
    type: "function",
    name: "accountOf",
    stateMutability: "view",
    inputs: [
      { name: "processor", type: "address" },
      { name: "circuitId", type: "uint256" }
    ],
    outputs: [{ name: "", type: "address" }]
  },
  {
    type: "function",
    name: "isOpened",
    stateMutability: "view",
    inputs: [
      { name: "processor", type: "address" },
      { name: "circuitId", type: "uint256" }
    ],
    outputs: [{ name: "", type: "bool" }]
  }
] as const;

// The SiteRegistry proxy holds the files of a site. Its implementation sits behind the same EIP-1967 slot. Sources:
// TapeKit SPEC.md §B.5 and kernel/src/config.js at commit 37c617e. Writes need the container's holder or an operator.
// The adapter encodes these two writes for the user's wallet and never sends them.
export const XLAYER_SITE_REGISTRY: Address = "0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6";
export const XLAYER_SITE_REGISTRY_IMPLEMENTATION: Address = "0xa85c4143d1d4a77f54b8e4ecc9e6d1418afea45f";

export const SITE_REGISTRY_ABI = [
  {
    type: "function",
    name: "putFile",
    stateMutability: "nonpayable",
    inputs: [
      { name: "container", type: "address" },
      { name: "path", type: "string" },
      { name: "contentType", type: "string" },
      { name: "sha256Hash", type: "bytes32" },
      { name: "data", type: "bytes" }
    ],
    outputs: []
  },
  {
    type: "function",
    name: "appendChunk",
    stateMutability: "nonpayable",
    inputs: [
      { name: "container", type: "address" },
      { name: "path", type: "string" },
      { name: "expectIndex", type: "uint256" },
      { name: "data", type: "bytes" }
    ],
    outputs: []
  },
  {
    type: "function",
    name: "fileInfo",
    stateMutability: "view",
    inputs: [
      { name: "container", type: "address" },
      { name: "path", type: "string" }
    ],
    outputs: [
      { name: "size", type: "uint32" },
      { name: "contentType", type: "string" },
      { name: "sha256Hash", type: "bytes32" },
      { name: "updatedAt", type: "uint40" },
      { name: "chunkCount", type: "uint256" }
    ]
  },
  {
    type: "function",
    name: "readRange",
    stateMutability: "view",
    inputs: [
      { name: "container", type: "address" },
      { name: "path", type: "string" },
      { name: "offset", type: "uint256" },
      { name: "len", type: "uint256" }
    ],
    outputs: [{ name: "", type: "bytes" }]
  },
  {
    type: "function",
    name: "isOpenedContainer",
    stateMutability: "view",
    inputs: [{ name: "container", type: "address" }],
    outputs: [{ name: "", type: "bool" }]
  }
] as const;

// Return layouts used to decode each read. Decoding re-encodes the values and compares bytes (client.ts).
export const ADDRESS_RETURN = [{ type: "address" }] as const;
export const BOOL_RETURN = [{ type: "bool" }] as const;
export const CIRCUIT_INFO_RETURN = [
  { type: "uint256" },
  { type: "uint256" },
  { type: "uint256" },
  { type: "uint256" }
] as const;
export const BYTES_RETURN = [{ type: "bytes" }] as const;
export const STEP_RETURN = [{ type: "bytes" }, { type: "bytes" }] as const;
export const FILE_INFO_RETURN = [
  { type: "uint32" },
  { type: "string" },
  { type: "bytes32" },
  { type: "uint40" },
  { type: "uint256" }
] as const;

interface CircuitArity {
  readonly nIn: number;
  readonly nOut: number;
  readonly nState: number;
  readonly gateCount: number;
}

export interface VerifiedCircuit {
  readonly label: string;
  readonly processor: Address;
  readonly processorIndex: number;
  readonly circuitId: number;
  readonly arity: CircuitArity;
  readonly target?: { readonly processor: Address; readonly circuitId: number };
}

// The evaluation circuit: two input bits, one output bit, no state.
export const EVALUATION_CIRCUIT: VerifiedCircuit = {
  label: "evaluation",
  processor: EVAL_PROCESSOR,
  processorIndex: 0,
  circuitId: 1,
  arity: { nIn: 2, nOut: 1, nState: 0, gateCount: 4 }
};

// The REF circuit: no inputs, one output bit, two state bits. It delegates to circuit 102 on a registered target.
export const REFERENCE_CIRCUIT: VerifiedCircuit = {
  label: "REF",
  processor: REF_PROCESSOR,
  processorIndex: 1,
  circuitId: 1,
  arity: { nIn: 0, nOut: 1, nState: 2, gateCount: 10 },
  target: { processor: REF_TARGET, circuitId: 102 }
};

// A bit value is one byte. Its value must fit the declared width, because the chain accepts wider values silently.
// Returns the normalized lowercase form, or undefined when the value is malformed or too wide.
export function parseBitValue(value: unknown, bits: number): Hex | undefined {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{2}$/.test(value)) {
    return undefined;
  }
  const numeric = Number.parseInt(value.slice(2), 16);
  if (numeric >= 2 ** bits) {
    return undefined;
  }
  return `0x${numeric.toString(16).padStart(2, "0")}`;
}
