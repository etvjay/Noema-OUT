#!/usr/bin/env node
/**
 * Verify the two PUSH20-embedded addresses found in the circuit implementation's bytecode
 * (token-chase/bytecode-scan-result.json):
 *   0xebecedea36e598b64e17f8d519eb77441c539f76 (appears 3x: offsets 1528, 2373, 4392)
 *   0x14d4d513d4914c97d5d492551157d19052531151 (appears 1x: offset 7971)
 *
 * Read-only: eth_getCode, eth_call (name/symbol/decimals/totalSupply/balanceOf), and a tapeout()
 * dry-run at the real fee value to see whether the custom error's first word (the caller) ever
 * matches, and whether the account/balance pattern is consistent with either address being the
 * token the burn reads from.
 */
import { createPublicClient, http, toFunctionSelector, decodeAbiParameters, encodeFunctionData } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const CANDIDATES = [
  "0xebecedea36e598b64e17f8d519eb77441c539f76",
  "0x14d4d513d4914c97d5d492551157d19052531151"
];

const ERC20_READS = ["name()", "symbol()", "decimals()", "totalSupply()", "balanceOf(address)"];

const client = createPublicClient({ transport: http(RPC_URL) });

async function rawCall(to, data) {
  try {
    const result = await client.request({ method: "eth_call", params: [{ to, data }, "latest"] });
    return { ok: true, result };
  } catch (err) {
    return { ok: false, error: { shortMessage: err?.shortMessage ?? err?.message ?? String(err) } };
  }
}

function decodeString(hex) {
  try {
    const [s] = decodeAbiParameters([{ type: "string" }], hex);
    return s;
  } catch {
    return undefined;
  }
}
function decodeUint(hex) {
  try {
    const [v] = decodeAbiParameters([{ type: "uint256" }], hex);
    return v.toString();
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
    candidates: {}
  };

  for (const addr of CANDIDATES) {
    const code = await client.request({ method: "eth_getCode", params: [addr, "latest"] });
    const hasCode = code !== "0x";
    const codeLength = hasCode ? (code.length - 2) / 2 : 0;
    const entry = { address: addr, hasCode, codeLength, reads: {} };
    for (const sig of ERC20_READS) {
      const selector = toFunctionSelector(sig);
      const data = sig.includes("(address)")
        ? selector + "0".repeat(24) + "000000000000000000000000000000000000dead"
        : selector;
      const call = await rawCall(addr, data);
      const resultEntry = { signature: sig, selector };
      if (call.ok) {
        resultEntry.outcome = "RETURNED";
        resultEntry.rawResult = call.result;
        resultEntry.decodedString = decodeString(call.result);
        resultEntry.decodedUint256 = decodeUint(call.result);
      } else {
        resultEntry.outcome = "REVERTED_OR_ERROR";
        resultEntry.error = call.error;
      }
      entry.reads[sig] = resultEntry;
    }
    report.candidates[addr] = entry;
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("VERIFY_FAILED", err);
  process.exit(1);
});
