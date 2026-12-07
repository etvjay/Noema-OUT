#!/usr/bin/env node
/**
 * Same test as bem-override-test.mjs, but makes the JSON-RPC eth_call request directly with
 * fetch() so we capture the full raw error.data (the ABI-encoded revert/custom-error payload)
 * instead of viem's trimmed shortMessage. Read-only, no signing, no broadcast.
 */
import { encodeFunctionData, keccak256, encodeAbiParameters, toHex } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const PROCESSOR = "0x839bdd6fa7a66416a609a735e11de5411b98574e";
const BEM = "0x60e62efa9405d6873c5deabd4e6cc91c25363952";
const PROBE_ACCOUNT = "0x000000000000000000000000000000000000dEaD";
const FEE_WEI = 1300000000000000n;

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
const NETLIST_HEX = "0x0000000200000300000004000004";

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
  const data = encodeFunctionData({ abi: TAPEOUT_ABI, functionName: "tapeout", args: [NETLIST_HEX, 2, 1] });
  const callParams = { to: PROCESSOR, data, value: "0x" + FEE_WEI.toString(16), from: PROBE_ACCOUNT };

  const baseline = await rpc("eth_call", [callParams, "latest"]);

  const LARGE_BALANCE = toHex(1_000_000n, { size: 32 });
  const attempts = [];
  for (let slot = 0; slot <= 24; slot++) {
    const storageSlot = balanceSlotFor(PROBE_ACCOUNT, slot);
    const stateOverride = { [BEM]: { stateDiff: { [storageSlot]: LARGE_BALANCE } } };
    const result = await rpc("eth_call", [callParams, "latest", stateOverride]);
    attempts.push({ mappingSlotGuess: slot, storageSlotProbed: storageSlot, result });
  }

  console.log(
    JSON.stringify(
      {
        probeTimestamp: new Date().toISOString(),
        rpcUrl: RPC_URL,
        processor: PROCESSOR,
        bemToken: BEM,
        probeAccount: PROBE_ACCOUNT,
        feeWei: FEE_WEI.toString(),
        baseline,
        attempts
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("FAILED", err);
  process.exit(1);
});
