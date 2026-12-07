#!/usr/bin/env node
/**
 * Step 2e (read-only): confirm ERC-1155 transfers are enabled on Transistors, i.e.
 * safeTransferFrom(deployer -> fresh wallet, id 0, 2, "") succeeds in simulation.
 * If so, the only remaining acquisition route (mint is capped) is a plain transfer.
 */
import { createPublicClient, http, toFunctionSelector } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const TRANSISTORS = "0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D";
const FRESH_WALLET = "0xD8E03769d8620af7a11f485C48FC076Fc15cbf46";
const DEPLOYER = "0x571d447f4f24688ec35ccf07f1d6993655f6af15";

const client = createPublicClient({ transport: http(RPC_URL) });
const u256 = (v) => BigInt(v).toString(16).padStart(64, "0");

async function main() {
  const report = { at: new Date().toISOString() };

  // safeTransferFrom(address from, address to, uint256 id, uint256 amount, bytes data)
  const data = toFunctionSelector("safeTransferFrom(address,address,uint256,uint256,bytes)") +
    u256(DEPLOYER) + u256(FRESH_WALLET) + u256(0n) + u256(2n) +
    u256(0xa0n) + u256(0n); // empty bytes

  try {
    const r = await client.request({ method: "eth_call", params: [{ from: DEPLOYER, to: TRANSISTORS, data }, "latest"] });
    report.simulatedTransfer_deployerToFreshWallet_id0_amount2 = { ok: true, result: r };
  } catch (err) {
    report.simulatedTransfer_deployerToFreshWallet_id0_amount2 = {
      ok: false, data: err?.cause?.data ?? err?.data ?? null,
      details: String(err?.details ?? err?.message ?? "").slice(0, 200)
    };
  }

  // and its gas cost, if enabled
  try {
    const gas = await client.request({ method: "eth_estimateGas", params: [{ from: DEPLOYER, to: TRANSISTORS, data }, "latest"] });
    report.transferGasEstimate = BigInt(gas).toString();
  } catch (err) {
    report.transferGasEstimate = { error: String(err?.shortMessage ?? err?.message ?? "").slice(0, 200) };
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("TRANSFER_ROUTE_FAILED", e); process.exit(1); });
