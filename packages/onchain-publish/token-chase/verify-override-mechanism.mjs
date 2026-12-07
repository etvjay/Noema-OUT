#!/usr/bin/env node
/**
 * Sanity check for bem-override-test-raw.mjs: does this RPC node even support eth_call
 * stateOverride (the 3rd positional param), and does our slot-guessing find BEM's real balance
 * mapping slot? Calls BEM.balanceOf(0x...dEaD) directly under each of the same 25 slot overrides.
 * If none changes balanceOf's return from 0, either the node ignores stateOverride, or none of
 * slots 0-24 is BEM's real mapping slot -- distinguishing these matters for how much the
 * bem-override-test-raw.mjs negative result can be trusted.
 */
import { encodeFunctionData, keccak256, encodeAbiParameters, toHex, decodeAbiParameters } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const BEM = "0x60e62efa9405d6873c5deabd4e6cc91c25363952";
const PROBE_ACCOUNT = "0x000000000000000000000000000000000000dEaD";

function balanceSlotFor(account, mappingSlot) {
  const encoded = encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [account, BigInt(mappingSlot)]);
  return keccak256(encoded);
}

let reqId = 1;
async function rpc(method, params) {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: reqId++, method, params })
  });
  return res.json();
}

async function main() {
  const balanceOfData = encodeFunctionData({
    abi: [
      {
        type: "function",
        name: "balanceOf",
        stateMutability: "view",
        inputs: [{ name: "account", type: "address" }],
        outputs: [{ type: "uint256" }]
      }
    ],
    functionName: "balanceOf",
    args: [PROBE_ACCOUNT]
  });

  const callParams = { to: BEM, data: balanceOfData };
  const baseline = await rpc("eth_call", [callParams, "latest"]);

  const LARGE_BALANCE = toHex(1_000_000n, { size: 32 });
  const attempts = [];
  for (let slot = 0; slot <= 24; slot++) {
    const storageSlot = balanceSlotFor(PROBE_ACCOUNT, slot);
    const stateOverride = { [BEM]: { stateDiff: { [storageSlot]: LARGE_BALANCE } } };
    const result = await rpc("eth_call", [callParams, "latest", stateOverride]);
    let decoded;
    if (result.result) {
      try {
        [decoded] = decodeAbiParameters([{ type: "uint256" }], result.result);
        decoded = decoded.toString();
      } catch {
        decoded = undefined;
      }
    }
    attempts.push({ mappingSlotGuess: slot, storageSlotProbed: storageSlot, rpcResult: result.result, decoded, error: result.error });
  }

  console.log(JSON.stringify({ probeTimestamp: new Date().toISOString(), rpcUrl: RPC_URL, baseline, attempts }, null, 2));
}

main().catch((err) => {
  console.error("FAILED", err);
  process.exit(1);
});
