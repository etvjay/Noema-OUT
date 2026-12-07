#!/usr/bin/env node
/**
 * Direct test: is BEM (0x60e62efa9405d6873c5deabd4e6cc91c25363952) the token tapeout()'s custom
 * error (0x03dee4c5(account, balance, required)) reads its "balance" word from?
 *
 * Read-only eth_call with an EIP-1898/geth-style stateOverride: for each of several candidate
 * storage slots N (0..24), override BEM's storage at keccak256(abi.encode(account, N)) -- the
 * standard Solidity layout for `mapping(address => uint256) _balances` at slot N -- to a large
 * value for the probe account (0x...dEaD), then re-run the exact-fee tapeout() dry-run. If BEM is
 * really the token, at the correct slot N the custom error's "balance" word (currently always 0
 * for this account) should change to the overridden value, or the call should get past the burn
 * check entirely (a different revert, or success). No value is sent for real, nothing is signed or
 * broadcast: this is a pure eth_call simulation.
 */
import { createPublicClient, http, encodeFunctionData, keccak256, encodeAbiParameters, pad, toHex } from "viem";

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
const NETLIST_HEX = "0x0000000200000300000004000004"; // 2-gate AND circuit

const client = createPublicClient({ transport: http(RPC_URL) });

function balanceSlotFor(account, mappingSlot) {
  // keccak256(abi.encode(address account, uint256 slot)) -- standard Solidity mapping layout.
  const encoded = encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [account, BigInt(mappingSlot)]);
  return keccak256(encoded);
}

async function tryCall(params, stateOverride) {
  try {
    const result = await client.request({
      method: "eth_call",
      params: stateOverride ? [params, "latest", stateOverride] : [params, "latest"]
    });
    return { ok: true, result };
  } catch (err) {
    return {
      ok: false,
      error: { shortMessage: err?.shortMessage ?? err?.message ?? String(err), details: err?.details ?? err?.cause?.details }
    };
  }
}

async function main() {
  const data = encodeFunctionData({ abi: TAPEOUT_ABI, functionName: "tapeout", args: [NETLIST_HEX, 2, 1] });
  const chainIdHex = await client.request({ method: "eth_chainId", params: [] });
  const blockHex = await client.request({ method: "eth_blockNumber", params: [] });

  const callParams = {
    to: PROCESSOR,
    data,
    value: "0x" + FEE_WEI.toString(16),
    from: PROBE_ACCOUNT
  };

  // Baseline: no override, should reproduce the 0x03dee4c5(dead, 0, 2) custom error.
  const baseline = await tryCall(callParams);

  const LARGE_BALANCE = toHex(1_000_000n, { size: 32 }); // 1,000,000 base units, well above gateCount=2

  const attempts = [];
  for (let slot = 0; slot <= 24; slot++) {
    const storageSlot = balanceSlotFor(PROBE_ACCOUNT, slot);
    const stateOverride = {
      [BEM]: {
        stateDiff: {
          [storageSlot]: LARGE_BALANCE
        }
      }
    };
    const result = await tryCall(callParams, stateOverride);
    attempts.push({ mappingSlotGuess: slot, storageSlotProbed: storageSlot, result });
  }

  console.log(
    JSON.stringify(
      {
        probeTimestamp: new Date().toISOString(),
        rpcUrl: RPC_URL,
        chainId: parseInt(chainIdHex, 16),
        blockNumber: parseInt(blockHex, 16),
        processor: PROCESSOR,
        bemToken: BEM,
        probeAccount: PROBE_ACCOUNT,
        feeWei: FEE_WEI.toString(),
        calldata: data,
        baseline,
        note:
          "If any attempt's result differs from the baseline's 0x03dee4c5(...,0,2) custom error (balance " +
          "word changes from 0, or a different revert/success appears), that is direct evidence BEM's " +
          "storage at that slot guess is read by tapeout()'s burn check. If every attempt is identical to " +
          "baseline, BEM's balance is not what the burn check reads (at least not at these 25 slot guesses).",
        attempts
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("BEM_OVERRIDE_TEST_FAILED", err);
  process.exit(1);
});
