#!/usr/bin/env node
/**
 * Step 2c (read-only): determine the native-value cost of Transistors.mint(id, amount)
 * on X Layer, with the `minted` counter (slot 6) overridden below the supply cap so the
 * payment step is reached. Also checks the deployer's id-0 balance (possible holder).
 * eth_call with stateDiff overrides only; nothing signed or broadcast.
 */
import { createPublicClient, http, toFunctionSelector } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const TRANSISTORS = "0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D";
const FRESH_WALLET = "0xD8E03769d8620af7a11f485C48FC076Fc15cbf46";
const DEPLOYER = "0x571d447f4f24688ec35ccf07f1d6993655f6af15";
const EVAL_PROCESSOR = "0x839bdd6fa7a66416a609a735e11de5411b98574e";

const client = createPublicClient({ transport: http(RPC_URL) });
const u256 = (v) => BigInt(v).toString(16).padStart(64, "0");
const slot6BelowCap = { [TRANSISTORS]: { stateDiff: { ["0x" + (6).toString(16).padStart(64, "0")]: "0x" + (99998n).toString(16).padStart(64, "0") } } };

async function simMint(from, amount, valueWei) {
  const call = {
    from,
    to: TRANSISTORS,
    data: toFunctionSelector("mint(uint256,uint256)") + u256(0n) + u256(BigInt(amount)),
    value: "0x" + BigInt(valueWei).toString(16)
  };
  try {
    const r = await client.request({ method: "eth_call", params: [call, "latest", slot6BelowCap] });
    return { ok: true, result: r };
  } catch (err) {
    return { ok: false, shortMessage: err?.shortMessage, data: err?.cause?.data ?? err?.data ?? null, details: String(err?.details ?? err?.message ?? "").slice(0, 200) };
  }
}

async function balanceOf(account, id) {
  const data = toFunctionSelector("balanceOf(address,uint256)") + u256(account) + u256(BigInt(id));
  const r = await client.request({ method: "eth_call", params: [{ to: TRANSISTORS, data }, "latest"] });
  return BigInt(r).toString();
}

async function main() {
  const report = { at: new Date().toISOString() };

  // Value sweep: is the cost per-token (2 * 0.00066) or flat (0.00066), or zero?
  report.sweeps = {};
  for (const v of [0n, 660000000000000n, 2n * 660000000000000n, 1300000000000000n, 2n * 1300000000000000n]) {
    report.sweeps[`mint(0,2)_value_${v}`] = await simMint(FRESH_WALLET, 2, v);
  }
  // single-token sanity at one fee unit
  report.sweeps[`mint(0,1)_value_660000000000000`] = await simMint(FRESH_WALLET, 1, 660000000000000n);
  report.sweeps[`mint(0,1)_value_0`] = await simMint(FRESH_WALLET, 1, 0n);

  // Who holds id 0? Check the obvious candidates.
  report.balances = {
    deployer_id0: await balanceOf(DEPLOYER, 0),
    deployer_id1: await balanceOf(DEPLOYER, 1),
    evalProcessor_id0: await balanceOf(EVAL_PROCESSOR, 0),
    freshWallet_id0: await balanceOf(FRESH_WALLET, 0),
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("SWEEP_FAILED", e); process.exit(1); });
