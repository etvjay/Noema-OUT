#!/usr/bin/env node
/**
 * Confirmation step: re-run Phase 2's tapeout() dry-run, but this time with
 * `value = 0xadfb2b69's discovered TAPEOUT_FEE()` instead of value 0.
 *
 * Still read-only: a single eth_call, no signing, no broadcast, no real balance spent (the `from`
 * address is a throwaway address with real, possibly-zero chain balance; some RPC nodes check
 * balance for eth_call and some do not -- this script records whichever happens, honestly, rather
 * than assuming either).
 *
 * If TAP-02 §6 is right that the fee check comes first, and 0xadfb2b69 really is TAPEOUT_FEE,
 * paying exactly that value should move the revert reason from "tapeout fee" to a §3
 * well-formedness reason or to a transistor-token/balance-related revert -- or succeed outright if
 * well-formedness and the burn both somehow pass for a zero/placeholder balance (unlikely, but
 * recorded exactly as observed either way).
 */
import { createPublicClient, http, encodeFunctionData } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const PROCESSOR = "0x839bdd6fa7a66416a609a735e11de5411b98574e";
const DISCOVERED_FEE_WEI = 1300000000000000n; // from TAPEOUT_FEE() == 0xadfb2b69, this probe

const TAPEOUT_ABI = [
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
];

const NETLIST_HEX = "0x0000000200000300000004000004"; // the AND circuit, phase2/and-circuit-netlist.json

const client = createPublicClient({ transport: http(RPC_URL) });

async function tryCall(label, params) {
  try {
    const result = await client.request({ method: "eth_call", params: [params, "latest"] });
    return { label, ok: true, result };
  } catch (err) {
    return {
      label,
      ok: false,
      error: { shortMessage: err?.shortMessage ?? err?.message ?? String(err), details: err?.details ?? err?.cause?.details }
    };
  }
}

async function main() {
  const data = encodeFunctionData({ abi: TAPEOUT_ABI, functionName: "tapeout", args: [NETLIST_HEX, 2, 1] });
  const chainIdHex = await client.request({ method: "eth_chainId", params: [] });
  const blockHex = await client.request({ method: "eth_blockNumber", params: [] });

  const zeroValueCall = await tryCall("value=0 (Phase 2 baseline repeat)", {
    to: PROCESSOR,
    data,
    value: "0x0"
  });

  const feeValueHex = "0x" + DISCOVERED_FEE_WEI.toString(16);
  const feeValueCall = await tryCall("value=TAPEOUT_FEE (0.0013 native units, discovered)", {
    to: PROCESSOR,
    data,
    value: feeValueHex,
    from: "0x000000000000000000000000000000000000dEaD"
  });

  // One probe below and one above the discovered fee, to see whether the check is an exact-match
  // (TAP-02 says "exactly") or a >= threshold.
  const belowFeeCall = await tryCall("value=TAPEOUT_FEE-1 wei", {
    to: PROCESSOR,
    data,
    value: "0x" + (DISCOVERED_FEE_WEI - 1n).toString(16),
    from: "0x000000000000000000000000000000000000dEaD"
  });
  const aboveFeeCall = await tryCall("value=TAPEOUT_FEE+1 wei", {
    to: PROCESSOR,
    data,
    value: "0x" + (DISCOVERED_FEE_WEI + 1n).toString(16),
    from: "0x000000000000000000000000000000000000dEaD"
  });

  console.log(
    JSON.stringify(
      {
        probeTimestamp: new Date().toISOString(),
        rpcUrl: RPC_URL,
        chainId: parseInt(chainIdHex, 16),
        blockNumber: parseInt(blockHex, 16),
        processor: PROCESSOR,
        discoveredFeeWei: DISCOVERED_FEE_WEI.toString(),
        calldata: data,
        results: { zeroValueCall, feeValueCall, belowFeeCall, aboveFeeCall }
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("CONFIRM_FAILED", err);
  process.exit(1);
});
