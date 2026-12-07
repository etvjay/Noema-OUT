#!/usr/bin/env node
/**
 * The BNB Smart Chain circuit implementation (0x8E1D125Def6d3826C278299273a0760D47626068) is
 * source-verified on BscScan (fetched 2026-12-01). Its real, verified ABI includes functions this
 * task's earlier ~30 name guesses never tried:
 *   - transistors() -> address
 *   - transistorsContract() -> contract Transistors (address)
 *   - TREASURY() -> address
 *   - initialize(string,string,address transistors_,address factory_)
 *   - event TapedOut(uint256 indexed circuitId, address indexed author, uint32 gateCount, uint32 nState)
 *   - event FeeHeld(uint256 indexed circuitId, uint256 amount)
 * Source files: src/Circuits.sol, src/Transistors.sol, src/interfaces/ICPU.sol,
 * src/.../NetlistVM.sol, src/.../SSTORE2.sol.
 *
 * This probes transistors() and transistorsContract() against the X Layer processor
 * (0x839bdd6fa7a66416a609a735e11de5411b98574e, a beacon proxy -> circuit implementation
 * 0x977f217887E085D298Cb3819cDAD5A0ee35F29B2) and the implementation directly, read-only
 * (eth_call only).
 */
import { createPublicClient, http, toFunctionSelector, decodeAbiParameters } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const TARGETS = {
  evaluationProcessor: "0x839bdd6fa7a66416a609a735e11de5411b98574e",
  circuitImplementation: "0x977f217887E085D298Cb3819cDAD5A0ee35F29B2"
};

const SIGNATURES = ["transistors()", "transistorsContract()", "TREASURY()", "factory()"];

const client = createPublicClient({ transport: http(RPC_URL) });

async function rawCall(to, data) {
  try {
    const result = await client.request({ method: "eth_call", params: [{ to, data }, "latest"] });
    return { ok: true, result };
  } catch (err) {
    return { ok: false, error: { shortMessage: err?.shortMessage ?? err?.message ?? String(err) } };
  }
}

function decodeAddress(hex) {
  try {
    const [addr] = decodeAbiParameters([{ type: "address" }], hex);
    return addr;
  } catch {
    return undefined;
  }
}

async function main() {
  const chainIdHex = await client.request({ method: "eth_chainId", params: [] });
  const blockHex = await client.request({ method: "eth_blockNumber", params: [] });

  const report = {
    probeTimestamp: new Date().toISOString(),
    rpcUrl: RPC_URL,
    chainId: parseInt(chainIdHex, 16),
    blockNumber: parseInt(blockHex, 16),
    source: "Verified ABI read from https://bscscan.com/address/0x8E1D125Def6d3826C278299273a0760D47626068#code",
    targets: {}
  };

  for (const [name, addr] of Object.entries(TARGETS)) {
    report.targets[name] = { address: addr, calls: {} };
    for (const sig of SIGNATURES) {
      const selector = toFunctionSelector(sig);
      const call = await rawCall(addr, selector);
      const entry = { signature: sig, selector };
      if (call.ok) {
        entry.outcome = "RETURNED";
        entry.rawResult = call.result;
        entry.decodedAddress = decodeAddress(call.result);
      } else {
        entry.outcome = "REVERTED_OR_ERROR";
        entry.error = call.error;
      }
      report.targets[name].calls[sig] = entry;
    }
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("TRANSISTORS_PROBE_FAILED", err);
  process.exit(1);
});
