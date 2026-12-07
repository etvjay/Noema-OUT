// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// A fake X Layer for offline tests. It answers the six read methods from a fixed state and can be told to fail.
import { decodeFunctionData, encodeAbiParameters, type Hex } from "viem";
import { CIRCUIT_INFO_ABI, EVAL_ABI } from "../../src/encoding";
import * as recorded from "../../src/recorded";

export const FAKE_BLOCK_NUMBER = 77435240;
export const FAKE_BLOCK_TIME_SECONDS = 1796138757;

export interface FakeChain {
  readonly chainId: number;
  readonly blockNumber: number;
  readonly factoryCode: string;
  readonly processorCode: string;
  readonly implementationWord: string;
  readonly arity: readonly bigint[];
  readonly truthTable: readonly (readonly [number, number])[];
  readonly revertingInputs: readonly number[];
}

export const RECORDED_CHAIN: FakeChain = {
  chainId: 196,
  blockNumber: FAKE_BLOCK_NUMBER,
  factoryCode: "0x6080604052",
  processorCode: "0x6080604052",
  implementationWord: `0x${"0".repeat(24)}${recorded.FACTORY_IMPLEMENTATION.slice(2)}`,
  arity: [2n, 1n, 0n, 4n],
  truthTable: [
    [0, 0],
    [1, 1],
    [2, 1],
    [3, 0]
  ],
  revertingInputs: []
};

export interface FakeNetworkOptions {
  readonly down?: readonly string[];
  readonly rateLimited?: readonly string[];
}

export interface NetworkCall {
  readonly host: string;
  readonly method: string;
}

export interface FakeNetwork {
  readonly fetchImpl: typeof fetch;
  readonly calls: NetworkCall[];
}

interface RpcBody {
  readonly id: number;
  readonly method: string;
  readonly params: unknown[];
}

type Reply = { readonly result: unknown } | { readonly error: { readonly code: number; readonly message: string } };

export function fakeNetwork(chain: FakeChain, options: FakeNetworkOptions = {}): FakeNetwork {
  const calls: NetworkCall[] = [];
  const handler = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const host = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url).host;
    const body = JSON.parse(String(init?.body ?? "{}")) as RpcBody;
    calls.push({ host, method: body.method });
    if (options.down?.includes(host) === true) {
      throw new TypeError("fetch failed");
    }
    if (options.rateLimited?.includes(host) === true) {
      return new Response("rate limited", { status: 429 });
    }
    const reply = answer(chain, body.method, body.params);
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, ...reply }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  return { fetchImpl: handler as typeof fetch, calls };
}

function answer(chain: FakeChain, method: string, params: readonly unknown[]): Reply {
  switch (method) {
    case "eth_chainId":
      return { result: hexQuantity(chain.chainId) };
    case "eth_blockNumber":
      return { result: hexQuantity(chain.blockNumber) };
    case "eth_getBlockByNumber":
      return { result: { number: params[0], timestamp: hexQuantity(FAKE_BLOCK_TIME_SECONDS) } };
    case "eth_getCode": {
      const address = String(params[0]).toLowerCase();
      if (address === recorded.FACTORY_PROXY) return { result: chain.factoryCode };
      if (address === recorded.EVAL_PROCESSOR) return { result: chain.processorCode };
      return { result: "0x" };
    }
    case "eth_getStorageAt": {
      const isImplementationSlot =
        String(params[0]).toLowerCase() === recorded.FACTORY_PROXY &&
        String(params[1]).toLowerCase() === recorded.EIP1967_IMPLEMENTATION_SLOT;
      return { result: isImplementationSlot ? chain.implementationWord : `0x${"0".repeat(64)}` };
    }
    case "eth_call":
      return answerCall(chain, params[0]);
    default:
      return { error: { code: -32601, message: "method not found" } };
  }
}

function answerCall(chain: FakeChain, call: unknown): Reply {
  const { to, data } = call as { to: string; data: Hex };
  if (to.toLowerCase() !== recorded.EVAL_PROCESSOR) {
    return { error: { code: -32000, message: "no such contract" } };
  }
  if (isSelector(CIRCUIT_INFO_ABI, data)) {
    const [nIn, nOut, nState, gateCount] = chain.arity as [bigint, bigint, bigint, bigint];
    return {
      result: encodeAbiParameters(
        [{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }],
        [nIn, nOut, nState, gateCount]
      )
    };
  }
  if (!isSelector(EVAL_ABI, data)) {
    return { error: { code: -32000, message: "unknown function" } };
  }
  const args = decodeFunctionData({ abi: EVAL_ABI, data }).args as readonly unknown[];
  const input = Number.parseInt(String(args[1]).slice(2), 16);
  if (chain.revertingInputs.includes(input)) {
    return { error: { code: 3, message: "execution reverted" } };
  }
  const output = chain.truthTable.find(([row]) => row === input)?.[1] ?? 0;
  return { result: encodeAbiParameters([{ type: "bytes" }], [hexByte(output)]) };
}

function isSelector(abi: typeof CIRCUIT_INFO_ABI | typeof EVAL_ABI, data: Hex): boolean {
  try {
    decodeFunctionData({ abi, data });
    return true;
  } catch {
    return false;
  }
}

function hexQuantity(value: number): string {
  return `0x${value.toString(16)}`;
}

function hexByte(value: number): Hex {
  return `0x${value.toString(16).padStart(2, "0")}`;
}
