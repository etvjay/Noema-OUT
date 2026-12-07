#!/usr/bin/env node
/**
 * Gas estimates for the two BEM approvals the create-own-processor path needs
 * (read-only, eth_estimateGas with a stateDiff BEM-balance override so the
 * estimate reflects the real execution path).
 */
import { createPublicClient, http, keccak256, encodeAbiParameters, toFunctionSelector } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const FACTORY = "0x1f09DAeFA827f02CBb40967cc91b259763760761";
const BEM = "0x60e62efa9405d6873c5deabd4e6cc91c25363952";
const DARWIN_TRANSISTORS = "0x70154796718422206e153ddc1913a2e597384b59"; // stand-in for "our new Transistors"
const PUBLISH_WALLET = "0xD8E03769d8620af7a11f485C48FC076Fc15cbf46";

const client = createPublicClient({ transport: http(RPC_URL) });
const u256 = (v) => BigInt(v).toString(16).padStart(64, "0");
const balanceSlot = keccak256(encodeAbiParameters(
  [{ type: "address" }, { type: "uint256" }],
  [PUBLISH_WALLET, 5n]
));
const override = { [BEM]: { stateDiff: { [balanceSlot]: u256(10_000_000_000n) } } };

async function main() {
  const report = { at: new Date().toISOString(), block: (await client.getBlockNumber()).toString() };
  const approveSel = toFunctionSelector("approve(address,uint256)");

  for (const [label, spender, amount] of [
    ["approve_factory_0.1BEM", FACTORY, 10_000_000n],
    ["approve_transistors_0.01BEM", DARWIN_TRANSISTORS, 1_000_000n]
  ]) {
    const tx = { from: PUBLISH_WALLET, to: BEM, data: approveSel + u256(spender) + u256(amount) };
    try {
      const gas = await client.request({ method: "eth_estimateGas", params: [tx, "latest", override] });
      report[label] = { gasEstimate: parseInt(gas, 16) };
    } catch (err) {
      report[label] = { error: String(err?.shortMessage ?? "").slice(0, 200) };
    }
  }

  const gasPrice = await client.request({ method: "eth_gasPrice", params: [] });
  report.gasPriceWei = BigInt(gasPrice).toString();
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("FAILED", e); process.exit(1); });
