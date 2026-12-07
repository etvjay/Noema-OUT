#!/usr/bin/env node
/**
 * Recover the exact createCPU signature, argument layout, and payment flow.
 *
 * - Hashes candidate signatures to match the observed selector 0x47f9b5fd.
 * - ABI-decodes the observed Darwin createCPU calldata.
 * - Pulls the transaction receipt to see every log (BEM Transfer: from/to/amount,
 *   processor-created events) and the gas actually used.
 *
 * eth_getTransactionReceipt / offline keccak only. Nothing signed or broadcast.
 */
import { createPublicClient, http, keccak256, toHex, decodeFunctionData, parseAbi } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const CREATE_CPU_TX = "0xe752fd38fd3a7bfb39578382ee8f87c511c481ece6fce53041eb349d90c5ca79";
const client = createPublicClient({ transport: http(RPC_URL) });

const candidates = [
  "createCPU(string,string,string,uint256,uint256)",
  "createCPU(string,string,uint256,uint256)",
  "createCPU(string,string,string,uint256)",
  "createCpu(string,string,string,uint256,uint256)",
  "createCPU(string,string,string,string,uint256,uint256)",
  "createCPU(string,string,uint256)",
  "createProcessor(string,string,string,uint256,uint256)"
];

async function main() {
  const report = { at: new Date().toISOString() };

  report.selectorMatch = candidates.map((sig) => ({
    sig,
    selector: keccak256(toHex(sig)).slice(0, 10),
    matches: keccak256(toHex(sig)).slice(0, 10) === "0x47f9b5fd"
  }));

  const tx = await client.request({ method: "eth_getTransactionByHash", params: [CREATE_CPU_TX] });
  report.txValueWei = BigInt(tx.value).toString();
  report.txFrom = tx.from;

  // Decode against the matching signature once known
  const match = report.selectorMatch.find((c) => c.matches);
  if (match) {
    try {
      const abi = parseAbi([`function ${match.sig}`]);
      const decoded = decodeFunctionData({ abi, data: tx.input });
      report.decodedCalldata = {
        functionName: decoded.functionName,
        args: decoded.args.map((a) => (typeof a === "bigint" ? a.toString() : a))
      };
    } catch (err) {
      report.decodeError = String(err?.message ?? err).slice(0, 300);
    }
  }

  const receipt = await client.request({ method: "eth_getTransactionReceipt", params: [CREATE_CPU_TX] });
  report.receipt = {
    status: receipt.status,
    gasUsed: parseInt(receipt.gasUsed, 16),
    effectiveGasPriceWei: BigInt(receipt.effectiveGasPrice ?? "0x0").toString(),
    logs: receipt.logs.map((l) => ({
      address: l.address,
      topics: l.topics,
      data: l.data,
      // Convenience decode for ERC-20/721 Transfer
      transfer:
        l.topics[0] === "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
          ? {
              from: "0x" + l.topics[1].slice(26),
              to: "0x" + l.topics[2].slice(26),
              amountOrId: BigInt(l.data === "0x" ? l.topics[3] : l.data).toString()
            }
          : undefined
    }))
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("FAILED", e); process.exit(1); });
