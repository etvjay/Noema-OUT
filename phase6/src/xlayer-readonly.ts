// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
/**
 * Live, read-only check of the X Layer TapeOut contracts that this submission names. It asks the public endpoints for
 * the recorded facts and reports whether each one still holds. It sends only the read methods in rpc.ts. It does not
 * change the Economic Object, its roots, or any recorded value. A PASS shows what the endpoints returned at the
 * observed blocks. It does not show that the contracts are correct or safe.
 */
import {
  addressFromWord,
  circuitInfoCalldata,
  codeByteLength,
  decodeCircuitInfo,
  decodeEvalOutput,
  evalCalldata,
  MalformedResultError,
  parseHexQuantity
} from "./encoding";
import * as recorded from "./recorded";
import { RpcError, RpcUnavailableError, type ReadOnlyRpc, type RpcAttempt } from "./rpc";

export type CheckStatus = "PASS" | "DIFFERS" | "FAIL" | "UNAVAILABLE";

export interface CheckResult {
  readonly id: string;
  readonly what: string;
  readonly status: CheckStatus;
  readonly recorded: string;
  readonly observed: string;
  readonly source: string;
  readonly reason: string | null;
}

export interface ReadOnlyReceipt {
  readonly schema: "phase6-xlayer-readonly/v1";
  readonly label: string;
  readonly observedAtUtc: string;
  readonly readTag: "latest";
  readonly blocks: {
    readonly before: string | null;
    readonly after: string | null;
    readonly timestampUtc: string | null;
  };
  readonly endpointHosts: readonly string[];
  readonly endpointAttempts: readonly RpcAttempt[];
  readonly methodsSent: readonly string[];
  readonly checks: readonly CheckResult[];
  readonly overall: CheckStatus;
  readonly notClaimed: readonly string[];
}

export const RECEIPT_LABEL =
  "LIVE READ-ONLY. Chain reads only: eth_chainId, eth_blockNumber, eth_getBlockByNumber, eth_getCode, eth_getStorageAt, eth_call. No signing, no transaction, no fee.";

export const NOT_CLAIMED: readonly string[] = [
  "The Economic Object does not use this result. Its roots, status, and decisions are unchanged by it.",
  "A PASS shows what the endpoints returned at the observed blocks. It does not show that the contracts are correct or safe.",
  "Factory provenance stays WAIVED, not PASS. Nothing here checks the factory's source code.",
  "Circuit 1 on the evaluation processor is read, not used. Its recorded behavior is XOR, not AND.",
  "No circuit of ours is published. Circuit 107 is simulated only."
];

interface Outcome {
  readonly status: CheckStatus;
  readonly observed: string;
  readonly reason: string | null;
}

interface Spec {
  readonly id: string;
  readonly what: string;
  readonly recorded: string;
  readonly source: string;
}

interface RunState {
  readonly rpc: ReadOnlyRpc;
  readonly checks: CheckResult[];
  unavailableReason: string | null;
}

export interface ReadOnlyCheckOptions {
  readonly rpc: ReadOnlyRpc;
  readonly now: Date;
}

const CHAIN_ID: Spec = {
  id: "chain-id",
  what: "X Layer chain id (eth_chainId)",
  recorded: String(recorded.XLAYER_CHAIN_ID),
  source: recorded.RECORDED_SOURCES.chainId
};
const FACTORY_CODE: Spec = {
  id: "factory-code",
  what: "TapeOut factory proxy has code (eth_getCode)",
  recorded: "code present",
  source: recorded.RECORDED_SOURCES.factoryProxy
};
const FACTORY_IMPLEMENTATION: Spec = {
  id: "factory-implementation",
  what: "factory EIP-1967 implementation slot (eth_getStorageAt)",
  recorded: recorded.FACTORY_IMPLEMENTATION,
  source: recorded.RECORDED_SOURCES.factoryImplementation
};
const PROCESSOR_CODE: Spec = {
  id: "processor-code",
  what: "evaluation processor has code (eth_getCode)",
  recorded: "code present",
  source: recorded.RECORDED_SOURCES.evalProcessor
};
const ARITY: Spec = {
  id: "circuit-1-arity",
  what: "circuit 1 arity (circuitInfo, eth_call)",
  recorded: "nIn=2 nOut=1 nState=0 gateCount=4",
  source: recorded.RECORDED_SOURCES.evalArity
};
const TRUTH_TABLE: Spec = {
  id: "circuit-1-truth-table",
  what: "circuit 1 outputs for inputs 0 to 3 (eval, eth_call)",
  recorded: "0x00>0x00 0x01>0x01 0x02>0x01 0x03>0x00 (XOR)",
  source: recorded.RECORDED_SOURCES.evalTruthTable
};

export async function runReadOnlyCheck({ rpc, now }: ReadOnlyCheckOptions): Promise<ReadOnlyReceipt> {
  const state: RunState = { rpc, checks: [], unavailableReason: null };

  await runCheck(state, CHAIN_ID, async () => {
    const chainId = parseHexQuantity(await rpc.request("eth_chainId", []));
    return chainId === BigInt(recorded.XLAYER_CHAIN_ID)
      ? pass(chainId.toString())
      : fail(chainId.toString(), "CHAIN_ID_MISMATCH");
  });
  const before = await observe(state, () => readBlockNumber(rpc));
  await runCheck(state, FACTORY_CODE, () => codeOutcome(rpc, recorded.FACTORY_PROXY, "NO_CODE_AT_FACTORY"));
  await runCheck(state, FACTORY_IMPLEMENTATION, () => implementationOutcome(rpc));
  await runCheck(state, PROCESSOR_CODE, () => codeOutcome(rpc, recorded.EVAL_PROCESSOR, "NO_CODE_AT_PROCESSOR"));
  await runCheck(state, ARITY, () => arityOutcome(rpc));
  await runCheck(state, TRUTH_TABLE, () => truthTableOutcome(rpc));
  const after = await observe(state, () => readBlockNumber(rpc));
  const timestampUtc = after === null ? null : await observe(state, () => readBlockTimestamp(rpc, after));

  return {
    schema: "phase6-xlayer-readonly/v1",
    label: RECEIPT_LABEL,
    observedAtUtc: now.toISOString(),
    readTag: "latest",
    blocks: { before, after, timestampUtc },
    endpointHosts: rpc.hosts,
    endpointAttempts: [...rpc.attempts],
    methodsSent: [...new Set(rpc.attempts.map((attempt) => attempt.method))],
    checks: state.checks,
    overall: overallOf(state.checks),
    notClaimed: NOT_CLAIMED
  };
}

/** FAIL beats UNAVAILABLE, which beats DIFFERS, which beats PASS. */
export function overallOf(checks: readonly CheckResult[]): CheckStatus {
  if (checks.some((check) => check.status === "FAIL")) return "FAIL";
  if (checks.some((check) => check.status === "UNAVAILABLE")) return "UNAVAILABLE";
  if (checks.some((check) => check.status === "DIFFERS")) return "DIFFERS";
  return "PASS";
}

function pass(observed: string): Outcome {
  return { status: "PASS", observed, reason: null };
}

function fail(observed: string, reason: string): Outcome {
  return { status: "FAIL", observed, reason };
}

function differs(observed: string, reason: string): Outcome {
  return { status: "DIFFERS", observed, reason };
}

async function runCheck(state: RunState, spec: Spec, body: () => Promise<Outcome>): Promise<void> {
  const base = { id: spec.id, what: spec.what, recorded: spec.recorded, source: spec.source };
  if (state.unavailableReason !== null) {
    state.checks.push({
      ...base,
      status: "UNAVAILABLE",
      observed: "not read",
      reason: `SKIPPED: ${state.unavailableReason}`
    });
    return;
  }
  try {
    state.checks.push({ ...base, ...(await body()) });
  } catch (error) {
    state.checks.push({ ...base, ...failureOutcome(state, error) });
  }
}

function failureOutcome(state: RunState, error: unknown): Outcome {
  if (error instanceof MalformedResultError) {
    return fail("malformed", `MALFORMED_RESULT: ${error.what}`);
  }
  if (error instanceof RpcUnavailableError) {
    state.unavailableReason = "no endpoint answered";
    return { status: "UNAVAILABLE", observed: "not read", reason: "NO_ENDPOINT_ANSWERED" };
  }
  if (error instanceof RpcError) {
    return { status: "UNAVAILABLE", observed: "not read", reason: `RPC_ERROR_${error.code}` };
  }
  throw error;
}

/** Runs a read that is not a check (block numbers). A failure leaves the field null and does not change a check. */
async function observe<T>(state: RunState, read: () => Promise<T>): Promise<T | null> {
  if (state.unavailableReason !== null) {
    return null;
  }
  try {
    return await read();
  } catch (error) {
    if (error instanceof RpcUnavailableError) {
      state.unavailableReason = "no endpoint answered";
      return null;
    }
    if (error instanceof RpcError || error instanceof MalformedResultError) {
      return null;
    }
    throw error;
  }
}

async function codeOutcome(rpc: ReadOnlyRpc, address: string, missingReason: string): Promise<Outcome> {
  const bytes = codeByteLength(await rpc.request("eth_getCode", [address, "latest"]));
  return bytes > 0 ? pass(`${bytes} bytes of code`) : fail("0 bytes of code", missingReason);
}

async function implementationOutcome(rpc: ReadOnlyRpc): Promise<Outcome> {
  const word = await rpc.request("eth_getStorageAt", [
    recorded.FACTORY_PROXY,
    recorded.EIP1967_IMPLEMENTATION_SLOT,
    "latest"
  ]);
  const implementation = addressFromWord(word);
  return implementation === recorded.FACTORY_IMPLEMENTATION
    ? pass(implementation)
    : differs(implementation, "IMPLEMENTATION_DIFFERS_FROM_RECORDED");
}

async function arityOutcome(rpc: ReadOnlyRpc): Promise<Outcome> {
  const call = await callOrRevert(rpc, recorded.EVAL_PROCESSOR, circuitInfoCalldata(recorded.EVAL_CIRCUIT_ID));
  if (call.kind === "reverted") {
    return differs("call reverted", "CALL_REVERTED");
  }
  const [nIn, nOut, nState, gateCount] = decodeCircuitInfo(call.raw);
  const observed = `nIn=${nIn} nOut=${nOut} nState=${nState} gateCount=${gateCount}`;
  return sameValues([nIn, nOut, nState, gateCount], recorded.EVAL_ARITY)
    ? pass(observed)
    : differs(observed, "ARITY_DIFFERS_FROM_RECORDED");
}

async function truthTableOutcome(rpc: ReadOnlyRpc): Promise<Outcome> {
  const observed: [number, number][] = [];
  for (const [input] of recorded.EVAL_TRUTH_TABLE) {
    const call = await callOrRevert(rpc, recorded.EVAL_PROCESSOR, evalCalldata(recorded.EVAL_CIRCUIT_ID, input));
    if (call.kind === "reverted") {
      return differs(`call reverted at input ${hexByte(input)}`, "CALL_REVERTED");
    }
    observed.push([input, decodeEvalOutput(call.raw)]);
  }
  const text = observed.map(([input, output]) => `${hexByte(input)}>${hexByte(output)}`).join(" ");
  const expected = new Map<number, number>(recorded.EVAL_TRUTH_TABLE);
  const same = observed.every(([input, output]) => expected.get(input) === output);
  return same ? pass(text) : differs(text, "TRUTH_TABLE_DIFFERS_FROM_RECORDED");
}

async function readBlockNumber(rpc: ReadOnlyRpc): Promise<string> {
  return parseHexQuantity(await rpc.request("eth_blockNumber", [])).toString();
}

async function readBlockTimestamp(rpc: ReadOnlyRpc, blockNumber: string): Promise<string> {
  const block = await rpc.request("eth_getBlockByNumber", [`0x${BigInt(blockNumber).toString(16)}`, false]);
  if (typeof block !== "object" || block === null || !("timestamp" in block)) {
    throw new MalformedResultError("block");
  }
  const seconds = parseHexQuantity(block.timestamp);
  return new Date(Number(seconds) * 1000).toISOString();
}

type CallResult = { readonly kind: "ok"; readonly raw: string } | { readonly kind: "reverted" };

/** eth_call that reports a contract revert (JSON-RPC code 3) as a result. Other errors propagate. */
async function callOrRevert(rpc: ReadOnlyRpc, to: string, data: string): Promise<CallResult> {
  try {
    const raw = await rpc.request("eth_call", [{ to, data }, "latest"]);
    if (typeof raw !== "string") {
      throw new MalformedResultError("eth_call");
    }
    return { kind: "ok", raw };
  } catch (error) {
    if (error instanceof RpcError && error.code === 3) {
      return { kind: "reverted" };
    }
    throw error;
  }
}

function sameValues(actual: readonly bigint[], expected: readonly bigint[]): boolean {
  return actual.length === expected.length && actual.every((value, index) => value === expected[index]);
}

function hexByte(value: number): string {
  return `0x${value.toString(16).padStart(2, "0")}`;
}
