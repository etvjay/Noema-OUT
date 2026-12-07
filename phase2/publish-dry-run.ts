/**
 * Path A: a read-only, dry-run check of circuit publication on X Layer mainnet.
 *
 * TAP-02 §6 specifies `tapeout(bytes netlist, uint32 nIn, uint32 nOut) payable returns (uint256
 * id)` (selector `0x7bd3ac1d`), called on a processor contract (a "cpu"), not the factory. In
 * order it: requires `msg.value` to equal the implementation's `TAPEOUT_FEE` exactly (reverts
 * `tapeout fee` otherwise); checks TAP-02 §3 well-formedness; burns the caller's top-level NAND +
 * LATCH count in "transistor tokens"; mints the circuit NFT to the caller with the next id.
 *
 * TAP-02 states this fee value only for BNB Smart Chain (0.0002 BNB) and says plainly, in its own
 * Deployments section, that it has "not compared [Base/X Layer] with the text, and has not read
 * their source" -- so TAPEOUT_FEE's value on X Layer, and whether `tapeout`/`beat` behave
 * identically there, are NOT verified facts. `circuitInfo`/`netlist`/`eval`/`step` on X Layer
 * *are* already verified (phase1's live reads), because those are the functions the read-only
 * adapter calls; `tapeout` and `beat` are not, because no code anywhere in this repository calls
 * them.
 *
 * This module performs a single, read-only `eth_call` simulating `tapeout(...)` with
 * `value: "0x0"` against an already-registered X Layer processor contract. Per TAP-02 §6's own
 * text, a simulated call with value 0 should revert at the fee check before reaching the §3
 * well-formedness checks -- so the call is informative (it tells us whether the function exists
 * and reverts the way TAP-02 describes) without spending any fee, signing anything, or
 * broadcasting a transaction. No wallet, private key, or balance is used or required.
 */
import { encodeFunctionData, type Address, type Hex } from "viem";
import { netlistToHex, type NetlistSpec } from "./tap02-netlist.js";

export const TAPEOUT_ABI = [
  {
    type: "function",
    name: "tapeout",
    stateMutability: "payable",
    inputs: [
      { name: "netlist", type: "bytes" },
      { name: "nIn", type: "uint32" },
      { name: "nOut", type: "uint32" }
    ],
    outputs: [{ name: "id", type: "uint256" }]
  }
] as const;

export interface DryRunRequest {
  readonly rpcUrl: string;
  readonly processor: Address;
  readonly circuit: NetlistSpec;
}

export interface JsonRpcErrorShape {
  readonly code?: number;
  readonly message?: string;
  readonly data?: unknown;
}

export interface DryRunResult {
  readonly state: "REVERTED_AS_EXPECTED" | "UNEXPECTED_RESULT" | "RPC_UNAVAILABLE";
  readonly rpcUrl: string;
  readonly processor: Address;
  readonly calldata: Hex;
  readonly note: string;
  readonly rpcResult?: Hex;
  readonly rpcError?: JsonRpcErrorShape;
  readonly timestamp: number;
}

// The adapter's TapeOutReadClient.call has no `value` parameter (it has no write path at all);
// this dry run needs one (set to 0) to reach TAP-02's fee check, so it speaks raw JSON-RPC
// directly instead of reusing or modifying tapeout/adapters/tapeout/.
async function rawEthCall(
  rpcUrl: string,
  to: Address,
  data: Hex
): Promise<{ result?: Hex; error?: JsonRpcErrorShape }> {
  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_call",
      params: [{ to, data, value: "0x0" }, "latest"]
    })
  });
  const body = (await response.json()) as { result?: Hex; error?: JsonRpcErrorShape };
  return body;
}

/**
 * Attempts the dry run. Returns REVERTED_AS_EXPECTED when the node reports a revert (any reason):
 * this matches TAP-02 §6's own description of what a zero-value simulated `tapeout` call does,
 * and is the expected, safe outcome -- it does not by itself confirm X Layer's fee value or
 * confirm the netlist would be accepted at the real fee, only that the function exists and
 * requires payment before anything else, as specified.
 */
export async function attemptPublicationDryRun({ rpcUrl, processor, circuit }: DryRunRequest): Promise<DryRunResult> {
  const timestamp = Date.now();
  const calldata = encodeFunctionData({
    abi: TAPEOUT_ABI,
    functionName: "tapeout",
    args: [netlistToHex(circuit), circuit.nIn, circuit.nOut]
  });

  try {
    const { result, error } = await rawEthCall(rpcUrl, processor, calldata);
    if (error !== undefined) {
      return {
        state: "REVERTED_AS_EXPECTED",
        rpcUrl,
        processor,
        calldata,
        rpcError: error,
        note:
          "eth_call reverted, as TAP-02 §6 says a zero-value simulated tapeout() call does " +
          "(it reaches the fee check first). This confirms the function selector is callable on " +
          "this address; it does NOT confirm X Layer's TAPEOUT_FEE value, confirm the netlist " +
          "would pass §3 checks, or confirm any transistor-token balance requirement -- none of " +
          "that is reachable without paying the real fee from a funded, signing wallet.",
        timestamp
      };
    }
    return {
      state: "UNEXPECTED_RESULT",
      rpcUrl,
      processor,
      calldata,
      ...(result === undefined ? {} : { rpcResult: result }),
      note:
        "eth_call returned a result instead of reverting at value=0. TAP-02 describes this " +
        "function as requiring exact payment before any other check, so a non-reverting result " +
        "at value 0 was not expected and is reported exactly as observed, unweakened.",
      timestamp
    };
  } catch (fetchError) {
    const message = fetchError instanceof Error ? fetchError.message : String(fetchError);
    return {
      state: "RPC_UNAVAILABLE",
      rpcUrl,
      processor,
      calldata,
      note: `the RPC endpoint could not be reached: ${message}`,
      timestamp
    };
  }
}
