#!/usr/bin/env node
/**
 * Probe the X Layer processor factory for the createCPU surface (read-only).
 *
 * - Reads every known factory getter (cpuCount, deployFee, protocolFee, MAX_*,
 *   bem, owner, isSealed).
 * - Fetches the known createCPU transaction
 *   0xe752fd38fd3a7bfb39578382ee8f87c511c481ece6fce53041eb349d90c5ca79
 *   (from phase2/token-chase) and dumps its sender, value, and full calldata so
 *   the exact function signature and argument layout can be recovered.
 * - Reads the BEM token's shape (decimals, symbol, name, totalSupply, owner)
 *   and the publishing wallet's BEM balance.
 *
 * eth_call / eth_getTransactionByHash only. Nothing signed, nothing broadcast.
 */
import { createPublicClient, http, toFunctionSelector } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const FACTORY = "0x1f09DAeFA827f02CBb40967cc91b259763760761";
const BEM = "0x60e62efa9405d6873c5deabd4e6cc91c25363952";
const PUBLISH_WALLET = "0xD8E03769d8620af7a11f485C48FC076Fc15cbf46";
const CREATE_CPU_TX = "0xe752fd38fd3a7bfb39578382ee8f87c511c481ece6fce53041eb349d90c5ca79";

const client = createPublicClient({ transport: http(RPC_URL) });
const u256 = (v) => BigInt(v).toString(16).padStart(64, "0");

async function call(to, sig, argsHex = "") {
  const data = toFunctionSelector(sig) + argsHex;
  try {
    const result = await client.request({ method: "eth_call", params: [{ to, data }, "latest"] });
    return { ok: true, result, asBigInt: BigInt(result).toString() };
  } catch (err) {
    return { ok: false, error: String(err?.shortMessage ?? err?.message ?? err).slice(0, 160) };
  }
}

async function main() {
  const report = { at: new Date().toISOString(), rpcUrl: RPC_URL, factory: FACTORY };
  report.block = (await client.getBlockNumber()).toString();

  // --- Factory getters ---
  report.factoryReads = {};
  for (const [name, sig] of [
    ["cpuCount", "cpuCount()"],
    ["deployFee", "deployFee()"],
    ["protocolFee", "protocolFee()"],
    ["MAX_DEPLOY_FEE", "MAX_DEPLOY_FEE()"],
    ["MAX_PROTOCOL_FEE", "MAX_PROTOCOL_FEE()"],
    ["MAX_MINT_PRICE", "MAX_MINT_PRICE()"],
    ["bem", "bem()"],
    ["owner", "owner()"],
    ["isSealed", "isSealed()"],
    ["mintPrice", "mintPrice()"]
  ]) {
    report.factoryReads[name] = await call(FACTORY, sig);
  }

  // --- The known createCPU transaction: recover the exact signature/calldata ---
  try {
    const tx = await client.request({ method: "eth_getTransactionByHash", params: [CREATE_CPU_TX] });
    report.createCpuTx = tx
      ? {
          hash: tx.hash,
          from: tx.from,
          to: tx.to,
          valueWei: BigInt(tx.value).toString(),
          blockNumber: parseInt(tx.blockNumber, 16),
          gas: parseInt(tx.gas, 16),
          gasPriceWei: BigInt(tx.gasPrice ?? "0x0").toString(),
          selector: tx.input.slice(0, 10),
          calldataLengthBytes: (tx.input.length - 2) / 2,
          input: tx.input
        }
      : { notFound: true };
  } catch (err) {
    report.createCpuTx = { error: String(err?.message ?? err).slice(0, 200) };
  }

  // --- BEM token shape + publishing wallet balance ---
  report.bemReads = {};
  for (const [name, sig, args] of [
    ["decimals", "decimals()", ""],
    ["symbol", "symbol()", ""],
    ["name", "name()", ""],
    ["totalSupply", "totalSupply()", ""],
    ["owner", "owner()", ""],
    ["balanceOf_publishWallet", "balanceOf(address)", u256(PUBLISH_WALLET)],
    ["allowance_publishWallet_factory", "allowance(address,address)", u256(PUBLISH_WALLET) + u256(FACTORY)]
  ]) {
    report.bemReads[name] = await call(BEM, sig, args);
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("PROBE_FAILED", e); process.exit(1); });
