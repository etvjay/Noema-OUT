import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalJson, computeRoots } from "@noema/canonicalization";
import type { EconomicObject, Evidence } from "@noema/economic-kernel";
import {
  buildEvidenceCapsule,
  evaluationResultRoot,
  type CapsuleCriterionInput,
  type EvidenceCapsule,
  type EvidenceCapsulePayload,
  type TapeOutEvaluationResult,
  type TapeOutIdentity
} from "@tapeout/evidence-capsules";
import {
  bytesToHex,
  concatHex,
  decodeAbiParameters,
  decodeFunctionData,
  encodeAbiParameters,
  encodeFunctionData,
  hexToBytes,
  type Hex
} from "viem";
import { describe, expect, it } from "vitest";
import {
  FACTORY_ABI,
  OPENER_ABI,
  PROCESSOR_ABI,
  SITE_REGISTRY_ABI,
  EVALUATION_CIRCUIT,
  REFERENCE_CIRCUIT,
  XLAYER_CHAIN_ID,
  XLAYER_FACTORY,
  XLAYER_OPENER
} from "./abi.js";
import type { TapeOutReadClient } from "./client.js";
import * as adapter from "./index.js";
import { evaluatePolicy } from "./index.js";
import { evaluateRefComposition } from "./index.js";
import { prepareCapsulePublication } from "./index.js";
import { readTapeOutIdentity } from "./index.js";
import { capsuleFile, encodeAppendChunk, encodePutFile, fitsSiteFile, splitIntoChunks } from "./capsule-file.js";
import { preparePublication, type PublicationGate } from "./publication.js";
import { verifyCapsulePublication } from "./publication-verify.js";

// Live values observed read-only on X Layer mainnet (chain 196) on 2026-11-16 and recorded in
// docs/RESEARCH_LEDGER.md. These fixtures reproduce those observations; the live probe, not this
// test, is the evidence that the chain currently answers this way.
const FACTORY = "0x1f09daefa827f02cbb40967cc91b259763760761";
const OPENER = "0x536add8f30f03b69f6fbf29d425a816a0dc50106";
const EVAL_PROCESSOR = "0x839bdd6fa7a66416a609a735e11de5411b98574e";
const REF_PROCESSOR = "0x0565ea48ca41ae559d8d491dbb0a9ec945db551b";
const REF_TARGET = "0xf044d395c91e77459e6b2155015e14f0dd9b349f";
const EVAL_CONTAINER = "0xe2e5ffd861c8a0b50ce21a7bcbdd6bb5aac250ab";
const REF_CONTAINER = "0x374fa57399f356030847eb0c56851be9a1194e5d";
const ZERO_ADDRESS = `0x${"00".repeat(20)}` as const;
const RUNTIME: Hex = "0x6080604052";
// The factory's EIP-1967 implementation slot, the implementation pinned for X Layer, and storage words for them.
const IMPLEMENTATION_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
const IMPLEMENTATION = "0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a";
const IMPLEMENTATION_WORD: Hex = `0x${"00".repeat(12)}${IMPLEMENTATION.slice(2)}`;
const OTHER_IMPLEMENTATION_WORD: Hex = `0x${"00".repeat(12)}${"22".repeat(20)}`;
const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;

// SiteRegistry, the X Layer site store that the TapeKit pins. Its implementation is read from the EIP-1967 slot.
// The dispatch code below stands in for the deployed bytecode: each PUSH4 names a selector the adapter uses.
const SITE_REGISTRY = "0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6";
const SITE_REGISTRY_IMPLEMENTATION = "0xa85c4143d1d4a77f54b8e4ecc9e6d1418afea45f";
const SITE_REGISTRY_IMPLEMENTATION_WORD: Hex = `0x${"00".repeat(12)}${SITE_REGISTRY_IMPLEMENTATION.slice(2)}`;
const PUT_FILE = "0xfab2ed82";
const APPEND_CHUNK = "0xe2b51347";
const SITE_SEL = {
  fileInfo: "0x6c609107",
  readRange: "0x15a4cae2",
  isOpenedContainer: "0x8951bab2"
} as const;
const push4 = (selector: string): string => `63${selector.slice(2)}`;
const SITE_REGISTRY_DISPATCH: Hex = `0x${push4(PUT_FILE)}${push4(APPEND_CHUNK)}${push4(SITE_SEL.fileInfo)}${push4(SITE_SEL.readRange)}${push4(SITE_SEL.isOpenedContainer)}00`;

// Selectors: the probe's constants (tools/tapeout-qa.mjs) plus the research reads checked with cast sig.
const SEL = {
  eval: "0x934d06ea",
  step: "0xe8281a1a",
  isCPU: "0x5f5a364f",
  circuitInfo: "0x084d60f1",
  cpuAt: "0x4bc7cbbd",
  accountOf: "0x0c1905e5",
  isOpened: "0x8b508494"
} as const;

const ALLOWED_SELECTORS: readonly string[] = [...Object.values(SEL), ...Object.values(SITE_SEL)];

const TAPEOUT_EVAL: TapeOutIdentity = {
  chainId: 196,
  processorAddress: EVAL_PROCESSOR,
  circuitId: "1",
  containerAddress: EVAL_CONTAINER
};
const TAPEOUT_REF: TapeOutIdentity = {
  chainId: 196,
  processorAddress: REF_PROCESSOR,
  circuitId: "1",
  containerAddress: REF_CONTAINER
};

const DECLARATION = {
  policyRef: "policy:sample-verdict-v1",
  inputSchemaRef: "schema:sample-bits-v1",
  verdict: { equivalentOutput: 1 as const }
};
const DECLARATION_WITHOUT_VERDICT = {
  policyRef: "policy:sample-verdict-v1",
  inputSchemaRef: "schema:sample-bits-v1"
};

// A file the registry holds: the declared size, type, and hash, and the bytes that a read returns.
interface SiteFile {
  readonly contentType: string;
  readonly sha256: Hex;
  readonly size: number;
  readonly chunkCount: number;
  readonly updatedAt: number;
  readonly bytes: Hex;
}

interface ChainState {
  chainId: number;
  cpuAt: Record<string, Hex>;
  registered: Record<string, boolean>;
  code: Record<string, Hex>;
  arity: Record<string, readonly [bigint, bigint, bigint, bigint]>;
  containers: Record<string, Hex>;
  opened: Record<string, boolean>;
  evalOutputs: Record<string, Hex>;
  stepOutputs: Record<string, readonly [Hex, Hex]>;
  raw: Record<string, Hex>;
  storage: Record<string, Hex>;
  siteOpened: Record<string, boolean>;
  files: Record<string, SiteFile>;
  failCalls: boolean;
  failStorage: boolean;
}

// The live observations, with the sample evaluation and REF circuits as the chain currently reports them.
const LIVE: ChainState = {
  chainId: 196,
  cpuAt: { "0": EVAL_PROCESSOR, "1": REF_PROCESSOR },
  registered: { [REF_TARGET]: true },
  code: {
    [FACTORY]: RUNTIME,
    [OPENER]: RUNTIME,
    [EVAL_PROCESSOR]: RUNTIME,
    [REF_PROCESSOR]: RUNTIME,
    [REF_TARGET]: RUNTIME,
    [SITE_REGISTRY]: RUNTIME,
    [SITE_REGISTRY_IMPLEMENTATION]: SITE_REGISTRY_DISPATCH
  },
  arity: {
    [EVAL_PROCESSOR]: [2n, 1n, 0n, 4n],
    [REF_PROCESSOR]: [0n, 1n, 2n, 10n]
  },
  containers: { [EVAL_PROCESSOR]: EVAL_CONTAINER, [REF_PROCESSOR]: REF_CONTAINER },
  opened: { [EVAL_PROCESSOR]: true, [REF_PROCESSOR]: false },
  evalOutputs: {
    "0x00": "0x00",
    "0x01": "0x01",
    "0x02": "0x01",
    "0x03": "0x00",
    // The chain answers out-of-range or extra input without error; the adapter must reject it first.
    "0x04": "0x00",
    "0x0000": "0x00"
  },
  stepOutputs: {
    "0x00|0x": ["0x01", "0x01"],
    "0x01|0x": ["0x02", "0x00"],
    "0x04|0x": ["0x01", "0x01"],
    "0x00|0x00": ["0x01", "0x01"]
  },
  raw: {},
  storage: {
    [`${FACTORY}:${IMPLEMENTATION_SLOT}`]: IMPLEMENTATION_WORD,
    [`${SITE_REGISTRY}:${IMPLEMENTATION_SLOT}`]: SITE_REGISTRY_IMPLEMENTATION_WORD
  },
  siteOpened: { [EVAL_CONTAINER]: true },
  files: {},
  failCalls: false,
  failStorage: false
};

// The answer to each read the adapter makes, keyed by selector. An unknown selector answers "0x", as an empty return
// does on chain.
interface ChainCall {
  to: string;
  args: Hex;
}
type ChainAnswer = (state: ChainState, call: ChainCall) => Hex;

const ANSWERS = new Map<string, ChainAnswer>([
  [SEL.cpuAt, cpuAtAnswer],
  [SEL.isCPU, isCpuAnswer],
  [SEL.circuitInfo, circuitInfoAnswer],
  [SEL.accountOf, accountOfAnswer],
  [SEL.isOpened, isOpenedAnswer],
  [SEL.eval, evalAnswer],
  [SEL.step, stepAnswer],
  [SITE_SEL.fileInfo, fileInfoAnswer],
  [SITE_SEL.readRange, readRangeAnswer],
  [SITE_SEL.isOpenedContainer, isOpenedContainerAnswer]
]);

function cpuAtAnswer(state: ChainState, { args }: ChainCall): Hex {
  const [index] = decodeAbiParameters([{ type: "uint256" }], args);
  return encodeAbiParameters([{ type: "address" }], [state.cpuAt[index.toString()] ?? ZERO_ADDRESS]);
}

function isCpuAnswer(state: ChainState, { args }: ChainCall): Hex {
  const [processor] = decodeAbiParameters([{ type: "address" }], args);
  return encodeAbiParameters([{ type: "bool" }], [state.registered[processor.toLowerCase()] ?? false]);
}

function circuitInfoAnswer(state: ChainState, { to }: ChainCall): Hex {
  const info = state.arity[to];
  if (info === undefined) {
    return "0x";
  }
  return encodeAbiParameters(
    [{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }],
    [info[0], info[1], info[2], info[3]]
  );
}

function accountOfAnswer(state: ChainState, { args }: ChainCall): Hex {
  const [processor] = decodeAbiParameters([{ type: "address" }, { type: "uint256" }], args);
  return encodeAbiParameters([{ type: "address" }], [state.containers[processor.toLowerCase()] ?? ZERO_ADDRESS]);
}

function isOpenedAnswer(state: ChainState, { args }: ChainCall): Hex {
  const [processor] = decodeAbiParameters([{ type: "address" }, { type: "uint256" }], args);
  return encodeAbiParameters([{ type: "bool" }], [state.opened[processor.toLowerCase()] ?? false]);
}

function evalAnswer(state: ChainState, { to, args }: ChainCall): Hex {
  const [, input] = decodeAbiParameters([{ type: "uint256" }, { type: "bytes" }], args);
  if (to !== EVAL_PROCESSOR) {
    return "0x";
  }
  return encodeAbiParameters([{ type: "bytes" }], [state.evalOutputs[input] ?? "0x00"]);
}

function stepAnswer(state: ChainState, { to, args }: ChainCall): Hex {
  const [, current, inputs] = decodeAbiParameters([{ type: "uint256" }, { type: "bytes" }, { type: "bytes" }], args);
  if (to !== REF_PROCESSOR) {
    return "0x";
  }
  const [newState, output] = state.stepOutputs[`${current}|${inputs}`] ?? ["0x01", "0x01"];
  return encodeAbiParameters([{ type: "bytes" }, { type: "bytes" }], [newState, output]);
}

const FILE_INFO_PARAMS = [
  { type: "uint32" },
  { type: "string" },
  { type: "bytes32" },
  { type: "uint40" },
  { type: "uint256" }
] as const;

function fileKey(container: string, path: string): string {
  return `${container.toLowerCase()}|${path}`;
}

// A file the registry does not hold reports no size, no type, no hash, no time, and no chunks.
const ABSENT_FILE: SiteFile = { size: 0, contentType: "", sha256: ZERO_WORD, updatedAt: 0, chunkCount: 0, bytes: "0x" };

function fileInfoAnswer(state: ChainState, { args }: ChainCall): Hex {
  const [container, path] = decodeAbiParameters([{ type: "address" }, { type: "string" }], args);
  const file = state.files[fileKey(container, path)] ?? ABSENT_FILE;
  return encodeAbiParameters(FILE_INFO_PARAMS, [
    file.size,
    file.contentType,
    file.sha256,
    file.updatedAt,
    BigInt(file.chunkCount)
  ]);
}

function readRangeAnswer(state: ChainState, { args }: ChainCall): Hex {
  const [container, path, offset, length] = decodeAbiParameters(
    [{ type: "address" }, { type: "string" }, { type: "uint256" }, { type: "uint256" }],
    args
  );
  const data = hexToBytes(state.files[fileKey(container, path)]?.bytes ?? "0x");
  const start = Math.min(Number(offset), data.length);
  const end = Math.min(start + Number(length), data.length);
  return encodeAbiParameters([{ type: "bytes" }], [bytesToHex(data.slice(start, end))]);
}

function isOpenedContainerAnswer(state: ChainState, { args }: ChainCall): Hex {
  const [container] = decodeAbiParameters([{ type: "address" }], args);
  return encodeAbiParameters([{ type: "bool" }], [state.siteOpened[container.toLowerCase()] ?? false]);
}

function answer(state: ChainState, to: string, data: Hex): Hex {
  const selector = data.slice(0, 10);
  const forced = state.raw[selector];
  if (forced !== undefined) {
    return forced;
  }
  const handler = ANSWERS.get(selector);
  return handler === undefined ? "0x" : handler(state, { to, args: `0x${data.slice(10)}` as Hex });
}

// A read-only fake that answers from the observations above. It records every method and selector it sees.
function fakeChain(patch: Partial<ChainState> = {}) {
  const state: ChainState = { ...LIVE, ...patch };
  const reads: string[] = [];
  const client: TapeOutReadClient = {
    async getChainId() {
      reads.push("getChainId");
      if (state.failCalls) {
        throw new Error("unavailable");
      }
      return state.chainId;
    },
    async getCode(address) {
      reads.push("getCode");
      if (state.failCalls) {
        throw new Error("unavailable");
      }
      return state.code[address.toLowerCase()];
    },
    async call(to, data) {
      reads.push(`call:${to.toLowerCase()}:${data.slice(0, 10)}`);
      if (state.failCalls) {
        throw new Error("unavailable");
      }
      return answer(state, to.toLowerCase(), data);
    },
    async getStorageAt(address, slot) {
      const key = `${address.toLowerCase()}:${slot.toLowerCase()}`;
      reads.push(`storage:${key}`);
      if (state.failCalls || state.failStorage) {
        throw new Error("unavailable");
      }
      return state.storage[key] ?? ZERO_WORD;
    }
  };
  return { client, reads };
}

const callReads = (reads: readonly string[]): string[] => reads.filter((read) => read.startsWith("call:"));

// Noema object fixture, the same shape the capsule package tests use.
function fixtureEvidence(): Evidence {
  return {
    id: "ev:issuer-filing",
    type: "FILING",
    source: "src:issuer",
    contentHash: `0x${"ab".repeat(32)}`,
    observedAt: 1700000000000,
    fetchedAt: 1700000001000,
    authority: "PRIMARY_SOURCE",
    metadata: { form: "10-K" }
  };
}

function fixtureObject(): EconomicObject {
  return {
    id: "obj:bond-1",
    version: 1,
    classification: { primary: "BOND", secondary: [], confidence: 0.9, claimRef: "claim:class" },
    identifiers: [],
    representations: [],
    relationships: [],
    parties: [],
    rights: [],
    obligations: [],
    restrictions: [],
    economics: { asOf: 1700000000000, values: {}, claimRefs: [] },
    claims: [],
    evidence: [fixtureEvidence()],
    attestations: [],
    exceptions: [],
    provenance: { edges: [] },
    verification: { status: "PASS", verifierVersion: "noema-verifier-v1", checks: [] },
    status: "RESOLVED",
    createdAt: 1700000002000,
    updatedAt: 1700000003000
  };
}

const matchInput: CapsuleCriterionInput = {
  criterionId: "criterion:maturity-date",
  state: "MATCH",
  expected: "2030-01-01",
  observed: "2030-01-01",
  evidenceRefs: ["ev:issuer-filing"],
  authority: "PRIMARY_SOURCE"
};

// A completed evaluation of input 0x01 whose output bit 1 is the declared equivalence. Its identity follows the capsule's,
// as the adapter's own result does.
function payloadFor(overrides: Partial<EvidenceCapsulePayload> = {}): EvidenceCapsulePayload {
  const roots = computeRoots(fixtureObject());
  const tapeout = overrides.tapeout ?? TAPEOUT_EVAL;
  const result: TapeOutEvaluationResult = {
    policyRef: DECLARATION.policyRef,
    inputSchemaRef: DECLARATION.inputSchemaRef,
    input: "0x01",
    output: "0x01",
    verdict: { equivalentOutput: 1 },
    identity: tapeout
  };
  return {
    schemaVersion: "evidence-capsule/v2",
    object: {
      id: "obj:bond-1",
      version: 1,
      objectRoot: roots.objectRoot,
      evidenceRoot: roots.evidenceRoot
    },
    policy: { policyRef: DECLARATION.policyRef, inputSchemaRef: DECLARATION.inputSchemaRef },
    inputs: [matchInput],
    evaluation: {
      state: "COMPLETED",
      result,
      resultRoot: evaluationResultRoot(result),
      supportsEquivalence: true
    },
    outcome: "EQUIVALENT",
    tapeout,
    ...overrides
  };
}

// Noema checks the fixture object at this time, and each fixture capsule records the verdict Noema gives then.
const VERIFIED_AT = 1700000004000;

// Builds a capsule that names the fixture object, which Noema verifies at VERIFIED_AT.
function buildCapsule(payload: EvidenceCapsulePayload): EvidenceCapsule {
  return buildEvidenceCapsule(payload, { object: fixtureObject(), nowMs: VERIFIED_AT });
}

const HEX32 = /^0x[0-9a-f]{64}$/;

describe("verified ABI and network configuration", () => {
  it("encodes each call with the selector the probe and research verified", () => {
    const selectorOf = (data: Hex): string => data.slice(0, 10);
    expect(selectorOf(encodeFunctionData({ abi: PROCESSOR_ABI, functionName: "eval", args: [1n, "0x00"] }))).toBe(
      SEL.eval
    );
    expect(selectorOf(encodeFunctionData({ abi: PROCESSOR_ABI, functionName: "step", args: [1n, "0x00", "0x"] }))).toBe(
      SEL.step
    );
    expect(selectorOf(encodeFunctionData({ abi: PROCESSOR_ABI, functionName: "circuitInfo", args: [1n] }))).toBe(
      SEL.circuitInfo
    );
    expect(selectorOf(encodeFunctionData({ abi: FACTORY_ABI, functionName: "isCPU", args: [REF_TARGET] }))).toBe(
      SEL.isCPU
    );
    expect(selectorOf(encodeFunctionData({ abi: FACTORY_ABI, functionName: "cpuAt", args: [0n] }))).toBe(SEL.cpuAt);
    expect(
      selectorOf(encodeFunctionData({ abi: OPENER_ABI, functionName: "accountOf", args: [REF_PROCESSOR, 1n] }))
    ).toBe(SEL.accountOf);
    expect(
      selectorOf(encodeFunctionData({ abi: OPENER_ABI, functionName: "isOpened", args: [REF_PROCESSOR, 1n] }))
    ).toBe(SEL.isOpened);
  });

  it("pins the verified X Layer chain, factory, opener, and circuit identities", () => {
    expect(XLAYER_CHAIN_ID).toBe(196);
    expect(XLAYER_FACTORY).toBe(FACTORY);
    expect(XLAYER_OPENER).toBe(OPENER);
    expect(EVALUATION_CIRCUIT).toMatchObject({
      processor: EVAL_PROCESSOR,
      processorIndex: 0,
      circuitId: 1,
      arity: { nIn: 2, nOut: 1, nState: 0, gateCount: 4 }
    });
    expect(REFERENCE_CIRCUIT).toMatchObject({
      processor: REF_PROCESSOR,
      processorIndex: 1,
      circuitId: 1,
      arity: { nIn: 0, nOut: 1, nState: 2, gateCount: 10 },
      target: { processor: REF_TARGET, circuitId: 102 }
    });
  });
});

describe("readTapeOutIdentity", () => {
  it("passes the evaluation circuit with the container its opener derives", async () => {
    const { client } = fakeChain();
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({
      state: "PASS",
      reason: null,
      identity: TAPEOUT_EVAL,
      containerOpened: true
    });
  });

  it("passes the REF circuit with its registered target and derived container", async () => {
    const { client } = fakeChain();
    const result = await readTapeOutIdentity({ client, circuit: REFERENCE_CIRCUIT });
    expect(result).toMatchObject({
      state: "PASS",
      reason: null,
      identity: TAPEOUT_REF,
      containerOpened: false
    });
  });

  it("accepts a checksummed expected identity and compares it in lowercase", async () => {
    const { client } = fakeChain();
    const result = await readTapeOutIdentity({
      client,
      circuit: EVALUATION_CIRCUIT,
      expected: { ...TAPEOUT_EVAL, processorAddress: "0x839bdD6fa7A66416A609A735e11DE5411B98574e" }
    });
    expect(result).toMatchObject({ state: "PASS", identity: TAPEOUT_EVAL });
  });

  it("fails on the wrong chain before reading the registry", async () => {
    const { client, reads } = fakeChain({ chainId: 1952 });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "FAIL", reason: "WRONG_CHAIN", identity: null });
    expect(callReads(reads)).toEqual([]);
  });

  it("blocks when the chain cannot be read", async () => {
    const { client } = fakeChain({ failCalls: true });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "BLOCKED", reason: "READ_FAILED", identity: null });
  });

  it("fails when the factory maps the evaluation index to another processor", async () => {
    const { client } = fakeChain({ cpuAt: { "0": REF_PROCESSOR, "1": REF_PROCESSOR } });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "FAIL", reason: "PROCESSOR_MISMATCH", identity: null });
  });

  it("blocks when the processor has no runtime code", async () => {
    const code = { ...LIVE.code };
    delete code[EVAL_PROCESSOR];
    const { client } = fakeChain({ code });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "BLOCKED", reason: "PROCESSOR_CODE_ABSENT", identity: null });
  });

  it("blocks when the factory has no runtime code", async () => {
    const code = { ...LIVE.code };
    delete code[FACTORY];
    const { client } = fakeChain({ code });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "BLOCKED", reason: "FACTORY_CODE_ABSENT", identity: null });
  });

  it("blocks when the opener has no runtime code", async () => {
    const code = { ...LIVE.code };
    delete code[OPENER];
    const { client } = fakeChain({ code });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "BLOCKED", reason: "OPENER_CODE_ABSENT", identity: null });
  });

  it("fails when the circuit arity differs from the verified profile", async () => {
    const { client } = fakeChain({
      arity: { ...LIVE.arity, [EVAL_PROCESSOR]: [3n, 1n, 0n, 4n] }
    });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "FAIL", reason: "ARITY_MISMATCH", identity: null });
  });

  it("fails when the REF target is not registered with the factory", async () => {
    const { client } = fakeChain({ registered: {} });
    const result = await readTapeOutIdentity({ client, circuit: REFERENCE_CIRCUIT });
    expect(result).toMatchObject({ state: "FAIL", reason: "REF_TARGET_UNREGISTERED", identity: null });
  });

  it("blocks when the registered REF target has no code", async () => {
    const code = { ...LIVE.code };
    delete code[REF_TARGET];
    const { client } = fakeChain({ code });
    const result = await readTapeOutIdentity({ client, circuit: REFERENCE_CIRCUIT });
    expect(result).toMatchObject({ state: "BLOCKED", reason: "REF_TARGET_CODE_ABSENT", identity: null });
  });

  it("fails when the opener derives no container for the circuit", async () => {
    const { client } = fakeChain({ containers: { [EVAL_PROCESSOR]: ZERO_ADDRESS } });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "FAIL", reason: "CONTAINER_UNDERIVED", identity: null });
  });

  it("fails on a malformed circuitInfo return", async () => {
    const { client } = fakeChain({ raw: { [SEL.circuitInfo]: "0x" } });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "FAIL", reason: "MALFORMED_RESULT", identity: null });
  });

  it("fails when a supplied identity names a different container", async () => {
    const { client } = fakeChain();
    const result = await readTapeOutIdentity({
      client,
      circuit: EVALUATION_CIRCUIT,
      expected: { ...TAPEOUT_EVAL, containerAddress: REF_CONTAINER }
    });
    expect(result).toMatchObject({ state: "FAIL", reason: "IDENTITY_MISMATCH", identity: null });
  });

  it("rejects a malformed expected identity before any read", async () => {
    const { client, reads } = fakeChain();
    const result = await readTapeOutIdentity({
      client,
      circuit: EVALUATION_CIRCUIT,
      expected: { ...TAPEOUT_EVAL, processorAddress: "0x12", circuitId: "" }
    });
    expect(result).toMatchObject({ state: "FAIL", reason: "INVALID_EXPECTED_IDENTITY", identity: null });
    expect(reads).toEqual([]);
  });

  it("rejects an expected circuit id that is not a decimal integer before any read", async () => {
    const { client, reads } = fakeChain();
    const result = await readTapeOutIdentity({
      client,
      circuit: EVALUATION_CIRCUIT,
      expected: { ...TAPEOUT_EVAL, circuitId: "01" }
    });
    expect(result).toMatchObject({ state: "FAIL", reason: "INVALID_EXPECTED_IDENTITY", identity: null });
    expect(reads).toEqual([]);
  });

  it("fails a chain id that is not a safe integer as malformed", async () => {
    const { client } = fakeChain({ chainId: Number.NaN });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "FAIL", reason: "MALFORMED_RESULT", identity: null });
  });
});

describe("evaluatePolicy", () => {
  it.each([
    ["0x00", "0x00", false],
    ["0x01", "0x01", true],
    ["0x02", "0x01", true],
    ["0x03", "0x00", false]
  ])(
    "maps input %s through the verified truth table to %s with the declared verdict",
    async (input, output, supportsEquivalence) => {
      const { client } = fakeChain();
      const result = await evaluatePolicy({ client, declaration: DECLARATION, input });
      expect(result.state).toBe("PASS");
      expect(result.observedOutput).toBe(output);
      expect(result.evaluation).toMatchObject({ state: "COMPLETED", supportsEquivalence });
      expect(result.identity).toEqual(TAPEOUT_EVAL);
    }
  );

  it("reports the observed bit but no verdict when the policy declares none", async () => {
    const { client } = fakeChain();
    const result = await evaluatePolicy({
      client,
      declaration: DECLARATION_WITHOUT_VERDICT,
      input: "0x01"
    });
    expect(result).toMatchObject({
      state: "PASS",
      reason: null,
      observedOutput: "0x01",
      evaluation: { state: "UNAVAILABLE", reason: "VERDICT_UNDECLARED" }
    });
  });

  it("binds the declared verdict into the evaluation root", async () => {
    const { client } = fakeChain();
    const asOne = await evaluatePolicy({ client, declaration: DECLARATION, input: "0x01" });
    const asZero = await evaluatePolicy({
      client,
      declaration: { ...DECLARATION, verdict: { equivalentOutput: 0 } },
      input: "0x01"
    });
    const again = await evaluatePolicy({ client, declaration: DECLARATION, input: "0x01" });
    expect(asOne.evaluation.state).toBe("COMPLETED");
    expect(asZero.evaluation.state).toBe("COMPLETED");
    if (asOne.evaluation.state !== "COMPLETED" || asZero.evaluation.state !== "COMPLETED") {
      throw new Error("expected completed evaluations");
    }
    expect(asOne.evaluation.resultRoot).toMatch(HEX32);
    expect(asOne.evaluation.resultRoot).not.toBe(asZero.evaluation.resultRoot);
    expect(again.evaluation).toEqual(asOne.evaluation);
  });

  it.each(["0x04", "0x0000", "0x", "0xzz", "01", "0x0001"])(
    "rejects input %s before any read because the circuit takes two bits",
    async (input) => {
      const { client, reads } = fakeChain();
      const result = await evaluatePolicy({ client, declaration: DECLARATION, input });
      expect(result).toMatchObject({
        state: "FAIL",
        reason: "INPUT_INVALID",
        evaluation: { state: "UNAVAILABLE" }
      });
      expect(reads).toEqual([]);
    }
  );

  it("rejects a declaration with an empty policy reference before any read", async () => {
    const { client, reads } = fakeChain();
    const result = await evaluatePolicy({
      client,
      declaration: { ...DECLARATION, policyRef: "" },
      input: "0x01"
    });
    expect(result).toMatchObject({ state: "FAIL", reason: "INVALID_DECLARATION" });
    expect(reads).toEqual([]);
  });

  it("rejects a verdict that is not a single output bit before any read", async () => {
    const { client, reads } = fakeChain();
    const result = await evaluatePolicy({
      client,
      declaration: { ...DECLARATION, verdict: { equivalentOutput: 2 } as unknown as { equivalentOutput: 0 } },
      input: "0x01"
    });
    expect(result).toMatchObject({ state: "FAIL", reason: "INVALID_DECLARATION" });
    expect(reads).toEqual([]);
  });

  it("rejects a malformed eval return", async () => {
    const { client } = fakeChain({
      raw: { [SEL.eval]: encodeAbiParameters([{ type: "bytes" }], ["0x0001"]) }
    });
    const result = await evaluatePolicy({ client, declaration: DECLARATION, input: "0x01" });
    expect(result).toMatchObject({ state: "FAIL", reason: "MALFORMED_RESULT" });
    expect(result.evaluation.state).toBe("UNAVAILABLE");
  });

  it("rejects an eval return with a bit outside the one output bit", async () => {
    const { client } = fakeChain({ evalOutputs: { ...LIVE.evalOutputs, "0x01": "0x02" } });
    const result = await evaluatePolicy({ client, declaration: DECLARATION, input: "0x01" });
    expect(result).toMatchObject({ state: "FAIL", reason: "MALFORMED_RESULT" });
  });

  it("does not evaluate when the identity check fails", async () => {
    const { client, reads } = fakeChain({
      arity: { ...LIVE.arity, [EVAL_PROCESSOR]: [3n, 1n, 0n, 4n] }
    });
    const result = await evaluatePolicy({ client, declaration: DECLARATION, input: "0x01" });
    expect(result).toMatchObject({ state: "FAIL", reason: "ARITY_MISMATCH" });
    expect(callReads(reads).some((read) => read.endsWith(SEL.eval))).toBe(false);
  });

  it("blocks when the chain cannot be read", async () => {
    const { client } = fakeChain({ failCalls: true });
    const result = await evaluatePolicy({ client, declaration: DECLARATION, input: "0x01" });
    expect(result).toMatchObject({ state: "BLOCKED", reason: "READ_FAILED" });
    expect(result.evaluation.state).toBe("UNAVAILABLE");
  });
});

describe("evaluateRefComposition", () => {
  it("returns the verified REF step result through the verified REF circuit", async () => {
    const { client } = fakeChain();
    const result = await evaluateRefComposition({ client, state: "0x00" });
    expect(result).toMatchObject({
      state: "PASS",
      reason: null,
      newState: "0x01",
      output: "0x01",
      matchedExpected: false,
      identity: TAPEOUT_REF
    });
  });

  it("confirms a reused earlier result when it matches the live composition", async () => {
    const { client } = fakeChain();
    const result = await evaluateRefComposition({
      client,
      state: "0x00",
      expected: { newState: "0x01", output: "0x01" }
    });
    expect(result).toMatchObject({ state: "PASS", matchedExpected: true });
  });

  it("fails when a reused earlier result differs from the live composition", async () => {
    const { client } = fakeChain();
    const result = await evaluateRefComposition({
      client,
      state: "0x00",
      expected: { newState: "0x00", output: "0x01" }
    });
    expect(result).toMatchObject({ state: "FAIL", reason: "REF_RESULT_MISMATCH" });
  });

  it.each(["0x04", "0x", "0x0", "0x0001"])("rejects state %s before any read", async (state) => {
    const { client, reads } = fakeChain();
    const result = await evaluateRefComposition({ client, state });
    expect(result).toMatchObject({ state: "FAIL", reason: "STATE_INVALID" });
    expect(reads).toEqual([]);
  });

  it("rejects extra input bits that the chain would silently ignore", async () => {
    const { client, reads } = fakeChain();
    const result = await evaluateRefComposition({ client, state: "0x00", inputs: "0x00" });
    expect(result).toMatchObject({ state: "FAIL", reason: "INPUT_INVALID" });
    expect(reads).toEqual([]);
  });

  it("rejects a step return with an output bit outside the one output bit", async () => {
    const { client } = fakeChain({
      stepOutputs: { ...LIVE.stepOutputs, "0x00|0x": ["0x01", "0x02"] }
    });
    const result = await evaluateRefComposition({ client, state: "0x00" });
    expect(result).toMatchObject({ state: "FAIL", reason: "MALFORMED_RESULT" });
  });

  it("fails before stepping when the REF target is not registered", async () => {
    const { client, reads } = fakeChain({ registered: {} });
    const result = await evaluateRefComposition({ client, state: "0x00" });
    expect(result).toMatchObject({ state: "FAIL", reason: "REF_TARGET_UNREGISTERED" });
    expect(callReads(reads).some((read) => read.endsWith(SEL.step))).toBe(false);
  });

  it("rejects a malformed expected result before any read", async () => {
    const { client, reads } = fakeChain();
    const result = await evaluateRefComposition({
      client,
      state: "0x00",
      expected: { newState: "0x09", output: "0x01" }
    });
    expect(result).toMatchObject({ state: "FAIL", reason: "INVALID_EXPECTED_RESULT" });
    expect(reads).toEqual([]);
  });
});

describe("prepareCapsulePublication", () => {
  it("withholds steps on live data until factory provenance is recorded", async () => {
    const { client } = fakeChain();
    const capsule = buildCapsule(payloadFor());
    const result = await prepareCapsulePublication({
      client,
      capsule,
      object: fixtureObject(),
      declaration: DECLARATION
    });
    expect(result).toMatchObject({
      state: "BLOCKED",
      reason: "FACTORY_PROVENANCE_UNRECORDED",
      issues: [],
      steps: []
    });
    expect(result.bindingRoot).toMatch(HEX32);
  });

  it("binds the preparation to the capsule deterministically", async () => {
    const { client } = fakeChain();
    const capsule = buildCapsule(payloadFor());
    const first = await prepareCapsulePublication({
      client,
      capsule,
      object: fixtureObject(),
      declaration: DECLARATION
    });
    const second = await prepareCapsulePublication({
      client,
      capsule,
      object: fixtureObject(),
      declaration: DECLARATION
    });
    expect(second.bindingRoot).toBe(first.bindingRoot);
  });

  it("changes the binding when the capsule links a predecessor", async () => {
    const { client } = fakeChain();
    const genesis = buildCapsule(payloadFor());
    const linked = buildCapsule(payloadFor({ predecessorRoot: genesis.capsuleRoot }));
    const alone = await prepareCapsulePublication({
      client,
      capsule: genesis,
      object: fixtureObject(),
      declaration: DECLARATION
    });
    const chained = await prepareCapsulePublication({
      client,
      capsule: linked,
      object: fixtureObject(),
      predecessor: genesis,
      declaration: DECLARATION
    });
    expect(chained.state).toBe("BLOCKED");
    expect(chained.bindingRoot).not.toBe(alone.bindingRoot);
  });

  it("fails a tampered capsule and reports the root mismatch", async () => {
    const { client } = fakeChain();
    const capsule = buildCapsule(payloadFor());
    // Only the capsule root covers this change: the evidence reference is not part of the evaluation binding.
    const tampered: EvidenceCapsule = { ...capsule, inputs: [{ ...matchInput, evidenceRefs: ["ev:other"] }] };
    const result = await prepareCapsulePublication({
      client,
      capsule: tampered,
      object: fixtureObject(),
      declaration: DECLARATION
    });
    expect(result.state).toBe("FAIL");
    expect(result.reason).toBe("CAPSULE_INVALID");
    expect(result.issues.join(" ")).toContain("capsuleRoot");
    expect(result.bindingRoot).toBeNull();
    expect(result.steps).toEqual([]);
  });

  it("fails a capsule whose recorded evaluation the chain does not reproduce", async () => {
    const { client } = fakeChain();
    // The chain returns output 0x01 for input 0x01. This record claims 0x00, and it is consistent with itself.
    const forgedResult: TapeOutEvaluationResult = {
      policyRef: DECLARATION.policyRef,
      inputSchemaRef: DECLARATION.inputSchemaRef,
      input: "0x01",
      output: "0x00",
      verdict: { equivalentOutput: 1 },
      identity: TAPEOUT_EVAL
    };
    const forged = buildCapsule(
      payloadFor({
        evaluation: {
          state: "COMPLETED",
          result: forgedResult,
          resultRoot: evaluationResultRoot(forgedResult),
          supportsEquivalence: false
        },
        outcome: "NOT_EQUIVALENT"
      })
    );
    const result = await prepareCapsulePublication({
      client,
      capsule: forged,
      object: fixtureObject(),
      declaration: DECLARATION
    });
    expect(result).toMatchObject({ state: "FAIL", reason: "EVALUATION_NOT_REPRODUCED", steps: [] });
    expect(result.issues.join(" ")).toContain("evaluation.resultRoot");
  });

  it("fails a capsule for a policy the caller did not declare", async () => {
    const { client } = fakeChain();
    const capsule = buildCapsule(payloadFor());
    const other = { ...DECLARATION, policyRef: "policy:other" };
    const result = await prepareCapsulePublication({
      client,
      capsule,
      object: fixtureObject(),
      declaration: other
    });
    expect(result).toMatchObject({ state: "FAIL", reason: "POLICY_MISMATCH", steps: [] });
  });

  it("blocks a linked capsule until its predecessor is supplied", async () => {
    const { client } = fakeChain();
    const genesis = buildCapsule(payloadFor());
    const linked = buildCapsule(payloadFor({ predecessorRoot: genesis.capsuleRoot }));
    const result = await prepareCapsulePublication({
      client,
      capsule: linked,
      object: fixtureObject(),
      declaration: DECLARATION
    });
    expect(result).toMatchObject({ state: "BLOCKED", reason: "LINKS_UNRESOLVED", steps: [] });
  });

  it("fails a capsule whose predecessor link does not match the supplied predecessor", async () => {
    const { client } = fakeChain();
    const genesis = buildCapsule(payloadFor());
    const other = buildCapsule(
      payloadFor({
        inputs: [{ ...matchInput, criterionId: "criterion:other" }]
      })
    );
    const linked = buildCapsule(payloadFor({ predecessorRoot: genesis.capsuleRoot }));
    const result = await prepareCapsulePublication({
      client,
      capsule: linked,
      object: fixtureObject(),
      predecessor: other,
      declaration: DECLARATION
    });
    expect(result.state).toBe("FAIL");
    expect(result.issues.join(" ")).toContain("predecessor");
  });

  it("fails a capsule that names a container the verified identity does not derive", async () => {
    const { client } = fakeChain();
    const capsule = buildCapsule(payloadFor({ tapeout: { ...TAPEOUT_EVAL, containerAddress: REF_CONTAINER } }));
    const result = await prepareCapsulePublication({
      client,
      capsule,
      object: fixtureObject(),
      declaration: DECLARATION
    });
    expect(result).toMatchObject({ state: "FAIL", reason: "IDENTITY_MISMATCH" });
    expect(result.steps).toEqual([]);
  });
});

describe("canonical returns, provider errors, and unsupported identities", () => {
  const word = (value: number): string => value.toString(16).padStart(64, "0");

  it("fails a returned address whose high padding bits are set", async () => {
    const dirty = `0x${"11".repeat(12)}${EVAL_PROCESSOR.slice(2)}` as Hex;
    const { client } = fakeChain({ raw: { [SEL.cpuAt]: dirty } });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "FAIL", reason: "MALFORMED_RESULT", identity: null });
  });

  it("fails a returned circuit info with trailing bytes", async () => {
    const trailing = `${encodeAbiParameters(
      [{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }],
      [2n, 1n, 0n, 4n]
    )}00` as Hex;
    const { client } = fakeChain({ raw: { [SEL.circuitInfo]: trailing } });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "FAIL", reason: "MALFORMED_RESULT", identity: null });
  });

  it("fails a registry flag that is neither 0 nor 1", async () => {
    const { client } = fakeChain({ raw: { [SEL.isCPU]: `0x${word(2)}` as Hex } });
    const result = await readTapeOutIdentity({ client, circuit: REFERENCE_CIRCUIT });
    expect(result).toMatchObject({ state: "FAIL", reason: "MALFORMED_RESULT", identity: null });
  });

  it("fails an eval return whose padding is not zero", async () => {
    const padded = `0x${word(32)}${word(1)}00${"ff".repeat(31)}` as Hex;
    const { client } = fakeChain({ raw: { [SEL.eval]: padded } });
    const result = await evaluatePolicy({ client, declaration: DECLARATION, input: "0x01" });
    expect(result).toMatchObject({ state: "FAIL", reason: "MALFORMED_RESULT" });
    expect(result.evaluation.state).toBe("UNAVAILABLE");
  });

  it("never returns provider error text, which can carry endpoint credentials", async () => {
    const leaky: TapeOutReadClient = {
      async getChainId() {
        throw new Error("request to https://user:secret-key-123@rpc.example failed");
      },
      async getCode() {
        return undefined;
      },
      async call() {
        return "0x";
      },
      async getStorageAt() {
        return undefined;
      }
    };
    const result = await readTapeOutIdentity({ client: leaky, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "BLOCKED", reason: "READ_FAILED", identity: null });
    expect(JSON.stringify(result)).not.toContain("secret-key-123");
  });

  // Prepares a capsule whose TapeOut identity differs from the verified identity in the given fields.
  async function prepareWithIdentity(override: Partial<TapeOutIdentity>) {
    const { client } = fakeChain();
    const capsule = buildCapsule(payloadFor({ tapeout: { ...TAPEOUT_EVAL, ...override } }));
    return prepareCapsulePublication({ client, capsule, object: fixtureObject(), declaration: DECLARATION });
  }

  it("fails a capsule that names a processor the adapter does not verify", async () => {
    const result = await prepareWithIdentity({ processorAddress: `0x${"ab".repeat(20)}` });
    expect(result).toMatchObject({ state: "FAIL", reason: "UNSUPPORTED_IDENTITY", steps: [] });
  });

  it("fails a capsule that names an unverified circuit on a verified processor", async () => {
    const result = await prepareWithIdentity({ circuitId: "2" });
    expect(result).toMatchObject({ state: "FAIL", reason: "UNSUPPORTED_IDENTITY", steps: [] });
  });
});

describe("factory upgrade detection", () => {
  const slotKey = `${FACTORY}:${IMPLEMENTATION_SLOT}`;

  it("reads the factory implementation slot before any registry read", async () => {
    const { client, reads } = fakeChain();
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result.state).toBe("PASS");
    const slotRead = reads.indexOf(`storage:${slotKey}`);
    expect(slotRead).toBeGreaterThanOrEqual(0);
    expect(slotRead).toBeLessThan(reads.findIndex((read) => read.startsWith("call:")));
  });

  it("fails and makes no registry read when the factory implementation changed", async () => {
    const { client, reads } = fakeChain({ storage: { [slotKey]: OTHER_IMPLEMENTATION_WORD } });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "FAIL", reason: "FACTORY_IMPLEMENTATION_CHANGED", identity: null });
    expect(callReads(reads)).toEqual([]);
  });

  it("fails when the factory implementation slot is empty", async () => {
    const { client } = fakeChain({ storage: { [slotKey]: ZERO_WORD } });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "FAIL", reason: "FACTORY_IMPLEMENTATION_CHANGED", identity: null });
  });

  it("fails when the factory implementation slot holds bits above the address", async () => {
    const dirty = `0x${"11".repeat(12)}${IMPLEMENTATION.slice(2)}` as Hex;
    const { client } = fakeChain({ storage: { [slotKey]: dirty } });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "FAIL", reason: "MALFORMED_RESULT", identity: null });
  });

  it("blocks when the factory implementation slot cannot be read", async () => {
    const { client } = fakeChain({ failStorage: true });
    const result = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
    expect(result).toMatchObject({ state: "BLOCKED", reason: "READ_FAILED", identity: null });
  });

  it("refuses a policy evaluation when the factory implementation changed", async () => {
    const { client, reads } = fakeChain({ storage: { [slotKey]: OTHER_IMPLEMENTATION_WORD } });
    const result = await evaluatePolicy({ client, declaration: DECLARATION, input: "0x01" });
    expect(result).toMatchObject({
      state: "FAIL",
      reason: "FACTORY_IMPLEMENTATION_CHANGED",
      observedOutput: null,
      identity: null
    });
    expect(result.evaluation.state).toBe("UNAVAILABLE");
    expect(callReads(reads)).toEqual([]);
  });

  it("refuses a REF composition when the factory implementation changed", async () => {
    const { client, reads } = fakeChain({ storage: { [slotKey]: OTHER_IMPLEMENTATION_WORD } });
    const result = await evaluateRefComposition({ client, state: "0x00" });
    expect(result).toMatchObject({
      state: "FAIL",
      reason: "FACTORY_IMPLEMENTATION_CHANGED",
      newState: null,
      identity: null
    });
    expect(callReads(reads)).toEqual([]);
  });
});

describe("no write surface", () => {
  it("exports no signing, sending, broadcasting, or deploying function", () => {
    const names = Object.keys(adapter);
    expect(names.filter((name) => /sign|send|broadcast|write|transaction|deploy|submit/i.test(name))).toEqual([]);
  });

  it("contains no signing or broadcast call in the adapter source", () => {
    const sourceDir = fileURLToPath(new URL(".", import.meta.url));
    const forbidden = [
      "sendTransaction",
      "sendRawTransaction",
      "signTransaction",
      "writeContract",
      "eth_sendRawTransaction",
      "privateKeyToAccount",
      "walletClient"
    ];
    const sources = readdirSync(sourceDir)
      .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
      .map((file) => readFileSync(join(sourceDir, file), "utf8"))
      .join("\n");
    for (const token of forbidden) {
      expect(sources).not.toContain(token);
    }
  });

  it("issues only read calls against the verified selectors", async () => {
    const { client, reads } = fakeChain();
    await readTapeOutIdentity({ client, circuit: REFERENCE_CIRCUIT });
    await evaluatePolicy({ client, declaration: DECLARATION, input: "0x01" });
    await evaluateRefComposition({ client, state: "0x00" });
    const selectors = callReads(reads).map((read) => read.split(":")[2] ?? "");
    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors) {
      expect(ALLOWED_SELECTORS).toContain(selector);
    }
  });
});

const OPEN_GATE: PublicationGate = { factoryProvenanceRecorded: true };

function sha256Hex(bytes: Uint8Array): Hex {
  return `0x${createHash("sha256").update(bytes).digest("hex")}`;
}

function utf8(hex: Hex): string {
  return new TextDecoder().decode(hexToBytes(hex));
}

function pathOf(capsule: EvidenceCapsule): string {
  return `capsules/${capsule.capsuleRoot}.json`;
}

// What the registry holds for one file. The declared fields follow the bytes unless a test overrides one.
function storedFile(bytes: Uint8Array, overrides: Partial<SiteFile> = {}): SiteFile {
  return {
    contentType: "application/json; charset=utf-8",
    sha256: sha256Hex(bytes),
    size: bytes.length,
    chunkCount: Math.ceil(bytes.length / 24_000),
    updatedAt: 1789981231,
    bytes: bytesToHex(bytes),
    ...overrides
  };
}

function dataAt(steps: readonly { data: Hex }[], index: number): Hex {
  const step = steps[index];
  if (step === undefined) {
    throw new Error(`no step at index ${index}`);
  }
  return step.data;
}

function putFileArgs(data: Hex) {
  const decoded = decodeFunctionData({ abi: SITE_REGISTRY_ABI, data });
  if (decoded.functionName !== "putFile") {
    throw new Error(`expected putFile, found ${decoded.functionName}`);
  }
  return decoded.args;
}

function appendChunkArgs(data: Hex) {
  const decoded = decodeFunctionData({ abi: SITE_REGISTRY_ABI, data });
  if (decoded.functionName !== "appendChunk") {
    throw new Error(`expected appendChunk, found ${decoded.functionName}`);
  }
  return decoded.args;
}

// A capsule that carries `text` in its one criterion. The text is both expected and observed, so the criterion matches.
function capsuleCarrying(text: string): EvidenceCapsule {
  return buildCapsule(payloadFor({ inputs: [{ ...matchInput, expected: text, observed: text }] }));
}

// A capsule whose canonical JSON runs past two 24,000-byte chunks. Its text is carried twice, as expected and as observed.
function largeCapsule(): EvidenceCapsule {
  return capsuleCarrying("x".repeat(30_000));
}

function prepareOpen(client: TapeOutReadClient, capsule: EvidenceCapsule) {
  return preparePublication({ client, capsule, object: fixtureObject(), declaration: DECLARATION }, OPEN_GATE);
}

function verifyStored(client: TapeOutReadClient, capsule: EvidenceCapsule) {
  return verifyCapsulePublication({ client, capsule, object: fixtureObject() });
}

// The first `chunks` chunks of a capsule's file, stored under the full file's hash: a partly uploaded file.
function partialFile(capsule: EvidenceCapsule, chunks: number, overrides: Partial<SiteFile> = {}): SiteFile {
  const stored = new TextEncoder().encode(canonicalJson(capsule));
  return storedFile(stored.subarray(0, chunks * 24_000), { sha256: sha256Hex(stored), ...overrides });
}

// The large capsule's file with only its first chunk stored.
function partlyUploaded() {
  const capsule = largeCapsule();
  const { client } = fakeChain({ files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: partialFile(capsule, 1) } });
  return { client, capsule };
}

// Applies appendChunk steps to a partly uploaded file the way the registry does: each call must name the chunk count
// the registry holds at that moment, and the file grows by the chunk.
function appliedFile(partial: SiteFile, steps: readonly { data: Hex }[]): SiteFile {
  let bytes: Hex = partial.bytes;
  let chunkCount = partial.chunkCount;
  for (const step of steps) {
    const [, , expectIndex, chunk] = appendChunkArgs(step.data);
    if (expectIndex !== BigInt(chunkCount)) {
      throw new Error(`appendChunk named index ${expectIndex}, but the registry holds ${chunkCount} chunks`);
    }
    bytes = concatHex([bytes, chunk]);
    chunkCount += 1;
  }
  return { ...partial, size: hexToBytes(bytes).length, chunkCount, bytes };
}

describe("publication steps and checks", () => {
  it("prepares one putFile step for a capsule that fits in one chunk", async () => {
    const { client } = fakeChain();
    const capsule = buildCapsule(payloadFor());
    const result = await prepareOpen(client, capsule);
    expect(result).toMatchObject({ state: "PASS", reason: "STEPS_PREPARED", issues: [] });
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0]).toMatchObject({ chainId: 196, to: SITE_REGISTRY });
    const [container, path, contentType, sha256Hash, data] = putFileArgs(dataAt(result.steps, 0));
    expect(container.toLowerCase()).toBe(EVAL_CONTAINER);
    expect(path).toBe(pathOf(capsule));
    expect(contentType).toBe("application/json; charset=utf-8");
    expect(sha256Hash).toBe(sha256Hex(hexToBytes(data)));
    expect(JSON.parse(utf8(data))).toEqual(capsule);
  });

  it("splits a larger capsule into a putFile step and appendChunk steps in contract order", async () => {
    const { client } = fakeChain();
    const capsule = largeCapsule();
    const result = await prepareOpen(client, capsule);
    expect(result.state).toBe("PASS");
    // The text is carried twice, so the file holds 60,000 characters of text, which is past two 24,000-byte chunks.
    expect(result.steps).toHaveLength(3);
    const [, , , , first] = putFileArgs(dataAt(result.steps, 0));
    const [, , firstIndex, second] = appendChunkArgs(dataAt(result.steps, 1));
    const [, , secondIndex, third] = appendChunkArgs(dataAt(result.steps, 2));
    expect(hexToBytes(first)).toHaveLength(24_000);
    expect(hexToBytes(second)).toHaveLength(24_000);
    expect(firstIndex).toBe(1n);
    expect(secondIndex).toBe(2n);
    expect(JSON.parse(utf8(concatHex([first, second, third])))).toEqual(capsule);
  });

  it("refuses to write over a different file at the capsule path", async () => {
    const capsule = buildCapsule(payloadFor());
    const other = new TextEncoder().encode("{}");
    const { client } = fakeChain({
      files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: storedFile(other, { contentType: "text/plain" }) }
    });
    const result = await prepareOpen(client, capsule);
    expect(result).toMatchObject({ state: "BLOCKED", reason: "PATH_OCCUPIED", steps: [] });
  });

  it("reports a capsule already stored byte for byte as published, with no steps", async () => {
    const capsule = buildCapsule(payloadFor());
    const stored = new TextEncoder().encode(canonicalJson(capsule));
    const { client } = fakeChain({ files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: storedFile(stored) } });
    const result = await prepareOpen(client, capsule);
    expect(result).toMatchObject({ state: "PASS", reason: "ALREADY_PUBLISHED", issues: [], steps: [] });
  });

  it("refuses to write into a container the registry has not opened", async () => {
    const { client } = fakeChain({ siteOpened: {} });
    const result = await prepareOpen(client, buildCapsule(payloadFor()));
    expect(result).toMatchObject({ state: "BLOCKED", reason: "CONTAINER_NOT_OPENED", steps: [] });
  });

  it("fails a write preparation when the registry implementation slot changed", async () => {
    const { client } = fakeChain({
      storage: { ...LIVE.storage, [`${SITE_REGISTRY}:${IMPLEMENTATION_SLOT}`]: OTHER_IMPLEMENTATION_WORD }
    });
    const result = await prepareOpen(client, buildCapsule(payloadFor()));
    expect(result).toMatchObject({ state: "FAIL", reason: "SITE_REGISTRY_IMPLEMENTATION_CHANGED", steps: [] });
  });

  it("fails a write preparation when the implementation has no putFile dispatch", async () => {
    const code: Hex = `0x${push4(APPEND_CHUNK)}00`;
    const { client } = fakeChain({ code: { ...LIVE.code, [SITE_REGISTRY_IMPLEMENTATION]: code } });
    const result = await prepareOpen(client, buildCapsule(payloadFor()));
    expect(result).toMatchObject({ state: "FAIL", reason: "SITE_REGISTRY_WRITE_SURFACE_MISSING", steps: [] });
  });

  it("does not count a putFile selector that appears only inside push data", async () => {
    // The appendChunk entry is dispatched. The putFile bytes sit inside a PUSH32 constant, which is not a dispatch entry.
    const hidden: Hex = `0x${push4(APPEND_CHUNK)}7f${push4(PUT_FILE)}${"00".repeat(27)}00`;
    const { client } = fakeChain({ code: { ...LIVE.code, [SITE_REGISTRY_IMPLEMENTATION]: hidden } });
    const result = await prepareOpen(client, buildCapsule(payloadFor()));
    expect(result).toMatchObject({ state: "FAIL", reason: "SITE_REGISTRY_WRITE_SURFACE_MISSING", steps: [] });
  });

  it("reads only verified selectors while preparing, and never calls a write selector", async () => {
    const { client, reads } = fakeChain();
    await prepareOpen(client, buildCapsule(payloadFor()));
    const selectors = callReads(reads).map((read) => read.split(":")[2] ?? "");
    expect(selectors).toContain(SITE_SEL.isOpenedContainer);
    for (const selector of selectors) {
      expect(ALLOWED_SELECTORS).toContain(selector);
    }
    expect(selectors).not.toContain(PUT_FILE);
    expect(selectors).not.toContain(APPEND_CHUNK);
  });

  // Checking an 8.4 MB capsule takes seconds, so this one test gets a longer timeout than the default.
  it("refuses a capsule too large for the site store before any write", async () => {
    const { client } = fakeChain();
    // The text is carried twice, so two copies of 4,200,000 characters make 8,400,000 bytes before any overhead.
    const capsule = capsuleCarrying("x".repeat(4_200_000));
    const result = await prepareOpen(client, capsule);
    expect(result).toMatchObject({ state: "FAIL", reason: "CAPSULE_TOO_LARGE", steps: [] });
  }, 60_000);

  it("resumes a partly uploaded file with only the remaining appendChunk steps", async () => {
    const { client, capsule } = partlyUploaded();
    const result = await prepareOpen(client, capsule);
    expect(result).toMatchObject({ state: "PASS", reason: "STEPS_PREPARED", issues: [] });
    // Chunk 1 is stored, so the steps start at chunk 2 with expectIndex 1. Each appendChunk carries the next 24,000 bytes.
    expect(result.steps).toHaveLength(2);
    const stored = new TextEncoder().encode(canonicalJson(capsule));
    const [, , firstIndex, second] = appendChunkArgs(dataAt(result.steps, 0));
    const [, , secondIndex, third] = appendChunkArgs(dataAt(result.steps, 1));
    expect(firstIndex).toBe(1n);
    expect(secondIndex).toBe(2n);
    expect(second).toBe(bytesToHex(stored.subarray(24_000, 48_000)));
    expect(third).toBe(bytesToHex(stored.subarray(48_000)));
  });

  it("applying the resumed steps completes the file, and verification passes", async () => {
    const capsule = largeCapsule();
    const partial = partialFile(capsule, 1);
    const { client } = fakeChain({ files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: partial } });
    const result = await prepareOpen(client, capsule);
    const completed = appliedFile(partial, result.steps);
    const finished = fakeChain({ files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: completed } });
    const check = await verifyStored(finished.client, capsule);
    expect(check).toMatchObject({ state: "PASS", reason: "PUBLISHED", issues: [] });
  });

  it("resumes with one step when only the last chunk is missing", async () => {
    const capsule = largeCapsule();
    const { client } = fakeChain({ files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: partialFile(capsule, 2) } });
    const result = await prepareOpen(client, capsule);
    expect(result.state).toBe("PASS");
    expect(result.steps).toHaveLength(1);
    const [, , expectIndex, chunk] = appendChunkArgs(dataAt(result.steps, 0));
    expect(expectIndex).toBe(2n);
    expect(chunk).toBe(bytesToHex(new TextEncoder().encode(canonicalJson(capsule)).subarray(48_000)));
  });

  it("withholds resume steps on live data until factory provenance is recorded", async () => {
    const { client, capsule } = partlyUploaded();
    const result = await prepareCapsulePublication({
      client,
      capsule,
      object: fixtureObject(),
      declaration: DECLARATION
    });
    expect(result).toMatchObject({ state: "BLOCKED", reason: "FACTORY_PROVENANCE_UNRECORDED", steps: [] });
  });

  it("refuses to resume a partly uploaded file whose stored bytes differ from the capsule", async () => {
    const capsule = largeCapsule();
    const partial = partialFile(capsule, 1);
    // Byte 1000 changes to zero. The canonical JSON is ASCII text, so a zero byte always differs.
    const altered = hexToBytes(partial.bytes);
    altered[1000] = 0x00;
    const { client } = fakeChain({
      files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: { ...partial, bytes: bytesToHex(altered) } }
    });
    const result = await prepareOpen(client, capsule);
    expect(result).toMatchObject({ state: "BLOCKED", reason: "PATH_OCCUPIED", steps: [] });
    expect(result.issues.join(" ")).toContain("byte 1000");
  });

  it("refuses to resume a partly uploaded file that holds fewer bytes than its chunk count", async () => {
    const capsule = largeCapsule();
    // The registry reports two chunks but holds only the first one.
    const truncated = partialFile(capsule, 1, { chunkCount: 2 });
    const { client } = fakeChain({ files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: truncated } });
    const result = await prepareOpen(client, capsule);
    expect(result).toMatchObject({ state: "BLOCKED", reason: "PATH_OCCUPIED", steps: [] });
    expect(result.issues.join(" ")).toContain("returns 24000 bytes");
  });

  it("refuses to resume a partly uploaded file with a different content type or declared hash", async () => {
    const capsule = largeCapsule();
    const variants = [
      partialFile(capsule, 1, { contentType: "text/plain" }),
      partialFile(capsule, 1, { sha256: `0x${"cd".repeat(32)}` })
    ];
    const results = await Promise.all(
      variants.map((file) => {
        const { client } = fakeChain({ files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: file } });
        return prepareOpen(client, capsule);
      })
    );
    for (const result of results) {
      expect(result).toMatchObject({ state: "BLOCKED", reason: "PATH_OCCUPIED", steps: [] });
    }
  });

  it("refuses to resume into a container the registry has not opened", async () => {
    const capsule = largeCapsule();
    const partial = partialFile(capsule, 1);
    const { client } = fakeChain({ siteOpened: {}, files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: partial } });
    const result = await prepareOpen(client, capsule);
    expect(result).toMatchObject({ state: "BLOCKED", reason: "CONTAINER_NOT_OPENED", steps: [] });
  });

  it("reads only the stored prefix, in 96 KB segments, and resumes at the last chunk", async () => {
    // The text is carried twice, so the file runs past 400,000 bytes and splits into 17 chunks. The first 16 hold 384,000 bytes.
    const capsule = capsuleCarrying("x".repeat(200_000));
    expect(splitIntoChunks(new TextEncoder().encode(canonicalJson(capsule)))).toHaveLength(17);
    const { client, reads } = fakeChain({
      files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: partialFile(capsule, 16) }
    });
    const result = await prepareOpen(client, capsule);
    expect(result.state).toBe("PASS");
    expect(result.steps).toHaveLength(1);
    const [, , expectIndex] = appendChunkArgs(dataAt(result.steps, 0));
    expect(expectIndex).toBe(16n);
    // 384,000 bytes in 98,304-byte segments take four readRange calls.
    expect(callReads(reads).filter((read) => read.endsWith(SITE_SEL.readRange))).toHaveLength(4);
  });
});

describe("capsule file encoding", () => {
  it("stores the capsule as canonical JSON at a root-named path, hashed over those bytes", () => {
    const capsule = buildCapsule(payloadFor());
    const file = capsuleFile(capsule);
    expect(file.path).toBe(pathOf(capsule));
    expect(file.contentType).toBe("application/json; charset=utf-8");
    expect(new TextDecoder().decode(file.bytes)).toBe(canonicalJson(capsule));
    expect(file.sha256).toBe(sha256Hex(file.bytes));
  });

  it("splits file bytes into 24,000-byte chunks and caps a file at 350 chunks", () => {
    expect(splitIntoChunks(new Uint8Array(24_000)).map((chunk) => chunk.length)).toEqual([24_000]);
    expect(splitIntoChunks(new Uint8Array(24_001)).map((chunk) => chunk.length)).toEqual([24_000, 1]);
    const largest = splitIntoChunks(new Uint8Array(8_400_000));
    expect(largest).toHaveLength(350);
    expect(largest[349]?.length).toBe(24_000);
    expect(fitsSiteFile(8_400_000)).toBe(true);
    expect(fitsSiteFile(8_400_001)).toBe(false);
  });

  it("encodes putFile with container, path, content type, hash, and data in contract order", () => {
    const hash: Hex = `0x${"ab".repeat(32)}`;
    const data = encodePutFile({
      container: EVAL_CONTAINER,
      path: "index.html",
      contentType: "text/html; charset=utf-8",
      sha256: hash,
      chunk: new Uint8Array([1, 2, 3])
    });
    expect(data.slice(0, 10)).toBe(PUT_FILE);
    const [container, path, contentType, sha256Hash, chunk] = putFileArgs(data);
    expect(container.toLowerCase()).toBe(EVAL_CONTAINER);
    expect(path).toBe("index.html");
    expect(contentType).toBe("text/html; charset=utf-8");
    expect(sha256Hash).toBe(hash);
    expect(chunk).toBe("0x010203");
  });

  it("encodes appendChunk with the index the contract expects next", () => {
    const data = encodeAppendChunk({
      container: EVAL_CONTAINER,
      path: "index.html",
      expectIndex: 2,
      chunk: new Uint8Array([9])
    });
    expect(data.slice(0, 10)).toBe(APPEND_CHUNK);
    const [container, path, expectIndex, chunk] = appendChunkArgs(data);
    expect(container.toLowerCase()).toBe(EVAL_CONTAINER);
    expect(path).toBe("index.html");
    expect(expectIndex).toBe(2n);
    expect(chunk).toBe("0x09");
  });
});

describe("verifyCapsulePublication", () => {
  it("passes once the stored file matches the capsule byte for byte", async () => {
    const capsule = buildCapsule(payloadFor());
    const stored = new TextEncoder().encode(canonicalJson(capsule));
    const { client } = fakeChain({ files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: storedFile(stored) } });
    const check = await verifyStored(client, capsule);
    expect(check).toMatchObject({ state: "PASS", reason: "PUBLISHED", issues: [] });
  });

  it("is blocked while the path shows no file", async () => {
    const capsule = buildCapsule(payloadFor());
    const { client } = fakeChain();
    const check = await verifyStored(client, capsule);
    expect(check).toMatchObject({ state: "BLOCKED", reason: "FILE_NOT_FOUND" });
  });

  it("fails when the declared hash is not the hash of the capsule bytes", async () => {
    const capsule = buildCapsule(payloadFor());
    const stored = new TextEncoder().encode(canonicalJson(capsule));
    const wrongHash: Hex = `0x${"cd".repeat(32)}`;
    const { client } = fakeChain({
      files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: storedFile(stored, { sha256: wrongHash }) }
    });
    const check = await verifyStored(client, capsule);
    expect(check).toMatchObject({ state: "FAIL", reason: "FILE_HASH_MISMATCH" });
  });

  it("fails when the stored size differs from the capsule bytes", async () => {
    const capsule = buildCapsule(payloadFor());
    const stored = new TextEncoder().encode(canonicalJson(capsule));
    const { client } = fakeChain({
      files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: storedFile(stored, { size: stored.length + 1 }) }
    });
    const check = await verifyStored(client, capsule);
    expect(check).toMatchObject({ state: "FAIL", reason: "FILE_SIZE_MISMATCH" });
  });

  it("fails when the stored content type differs", async () => {
    const capsule = buildCapsule(payloadFor());
    const stored = new TextEncoder().encode(canonicalJson(capsule));
    const { client } = fakeChain({
      files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: storedFile(stored, { contentType: "text/plain" }) }
    });
    const check = await verifyStored(client, capsule);
    expect(check).toMatchObject({ state: "FAIL", reason: "FILE_CONTENT_TYPE_MISMATCH" });
  });

  it("fails when the stored bytes differ although the declared metadata matches", async () => {
    const capsule = buildCapsule(payloadFor());
    const stored = new TextEncoder().encode(canonicalJson(capsule));
    const altered = new Uint8Array(stored);
    altered[altered.length - 1] = 0x0a;
    const { client } = fakeChain({
      files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: storedFile(altered, { sha256: sha256Hex(stored) }) }
    });
    const check = await verifyStored(client, capsule);
    expect(check).toMatchObject({ state: "FAIL", reason: "FILE_BYTES_MISMATCH" });
  });

  it("refuses a tampered capsule before reading the chain", async () => {
    const capsule = buildCapsule(payloadFor());
    const tampered: EvidenceCapsule = { ...capsule, inputs: [{ ...matchInput, evidenceRefs: ["ev:other"] }] };
    const { client, reads } = fakeChain();
    const check = await verifyStored(client, tampered);
    expect(check).toMatchObject({ state: "FAIL", reason: "CAPSULE_INVALID" });
    expect(reads).toEqual([]);
  });

  it("is blocked while a multi-chunk upload is incomplete", async () => {
    const { client, capsule } = partlyUploaded();
    const check = await verifyStored(client, capsule);
    expect(check).toMatchObject({ state: "BLOCKED", reason: "FILE_INCOMPLETE" });
  });

  it("reads a file longer than one 96 KB segment in full, one readRange per segment", async () => {
    // The text is carried twice, so the file runs past 400,000 bytes.
    // Four 98,304-byte segments hold 393,216 bytes, so a fifth readRange reads the rest.
    const capsule = capsuleCarrying("x".repeat(200_000));
    const stored = new TextEncoder().encode(canonicalJson(capsule));
    const { client, reads } = fakeChain({ files: { [fileKey(EVAL_CONTAINER, pathOf(capsule))]: storedFile(stored) } });
    const check = await verifyStored(client, capsule);
    expect(check).toMatchObject({ state: "PASS", reason: "PUBLISHED" });
    expect(callReads(reads).filter((read) => read.endsWith(SITE_SEL.readRange))).toHaveLength(5);
  });
});
