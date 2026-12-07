#!/usr/bin/env node
/**
 * Hypothesis: "transistor tokens" are not a separate ERC-20 contract at all, but an internal
 * balance mapping(address => uint256) kept directly in the processor contract's own storage
 * (read via delegatecall from the circuit implementation, so storage lives at the processor
 * proxy's address, not the implementation's). This would explain why no external token contract
 * address was found embedded in the implementation's bytecode (bytecode-scan-result.json) and why
 * ~30 getter-name guesses for an external token address all reverted (fee-resolution probe).
 *
 * Test: override the PROCESSOR's own storage (0x839bdd6f...) at keccak256(account, slot) for
 * slot 0..40 (standard mapping(address=>uint256) layout), for the probe account (0x...dEaD), and
 * see whether the tapeout() custom error's "balance" word (currently always 0) changes. Also try
 * a simple non-mapping storage slot pattern: some simpler bespoke accounting might key by
 * `balance[account]` at `keccak256(account) + offset` or pack per-processor-per-account balances
 * differently; the mapping(address=>uint256) scan is the standard-and-most-likely layout, tried
 * first and most broadly here.
 *
 * Read-only eth_call with stateDiff only. No value sent for real, nothing signed or broadcast.
 */
import { encodeFunctionData, keccak256, encodeAbiParameters, toHex } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const PROCESSOR = "0x839bdd6fa7a66416a609a735e11de5411b98574e";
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
  for (let slot = 0; slot <= 40; slot++) {
    const storageSlot = balanceSlotFor(PROBE_ACCOUNT, slot);
    const stateOverride = { [PROCESSOR]: { stateDiff: { [storageSlot]: LARGE_BALANCE } } };
    const result = await rpc("eth_call", [callParams, "latest", stateOverride]);
    attempts.push({ mappingSlotGuess: slot, storageSlotProbed: storageSlot, result });
  }

  // Also try: maybe the "balance" is tracked per-processor at a flat slot keyed only by account
  // (no second mapping level), i.e. slot = keccak256(account) directly (not keccak256(account,N)).
  const flatSlot = keccak256(encodeAbiParameters([{ type: "address" }], [PROBE_ACCOUNT]));
  const flatOverrideResult = await rpc("eth_call", [
    callParams,
    "latest",
    { [PROCESSOR]: { stateDiff: { [flatSlot]: LARGE_BALANCE } } }
  ]);

  console.log(
    JSON.stringify(
      {
        probeTimestamp: new Date().toISOString(),
        rpcUrl: RPC_URL,
        processor: PROCESSOR,
        probeAccount: PROBE_ACCOUNT,
        feeWei: FEE_WEI.toString(),
        baseline,
        attempts,
        flatSlotAttempt: { slot: flatSlot, result: flatOverrideResult }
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
