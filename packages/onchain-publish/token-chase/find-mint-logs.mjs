#!/usr/bin/env node
/**
 * Angle (b): log search. Circuit #1 already exists on the evaluation processor
 * (0x839bdd6fa7a66416a609a735e11de5411b98574e) -- circuitInfo(1) returns real data (Phase 1/2),
 * meaning its tapeout() call already succeeded historically: fee paid, well-formedness passed,
 * and -- per TAP-02 -- the caller's transistor-token balance burned. If we can find that
 * transaction, its receipt will contain the real burn event (an ERC-20 Transfer to the zero
 * address, or whatever event the real token emits), telling us the real token contract address.
 *
 * Read-only: eth_getLogs (ERC-721 Transfer event, topic0 = keccak256("Transfer(address,address,uint256)"),
 * topics[1] = from = address(0) for a mint) + eth_getTransactionReceipt for any hit.
 */
import { createPublicClient, http } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const PROCESSOR = "0x839bdd6fa7a66416a609a735e11de5411b98574e";
const TRANSFER_TOPIC0 = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const ZERO_TOPIC = "0x0000000000000000000000000000000000000000000000000000000000000000".slice(0, 66);

const client = createPublicClient({ transport: http(RPC_URL) });

async function main() {
  const blockHex = await client.request({ method: "eth_blockNumber", params: [] });
  const latest = parseInt(blockHex, 16);

  const report = {
    probeTimestamp: new Date().toISOString(),
    rpcUrl: RPC_URL,
    latestBlock: latest,
    processor: PROCESSOR,
    attempts: []
  };

  // Try progressively smaller windows from genesis-ish to latest, since public RPC nodes often cap
  // eth_getLogs block ranges. Record exactly what each attempt returns or errors with.
  const windows = [
    { label: "full range (0 to latest)", fromBlock: "0x0", toBlock: blockHex },
    { label: "last 1,000,000 blocks", fromBlock: "0x" + Math.max(0, latest - 1_000_000).toString(16), toBlock: blockHex },
    { label: "last 100,000 blocks", fromBlock: "0x" + Math.max(0, latest - 100_000).toString(16), toBlock: blockHex },
    { label: "last 10,000 blocks", fromBlock: "0x" + Math.max(0, latest - 10_000).toString(16), toBlock: blockHex }
  ];

  let mintLogs = null;
  for (const w of windows) {
    try {
      const logs = await client.request({
        method: "eth_getLogs",
        params: [
          {
            address: PROCESSOR,
            fromBlock: w.fromBlock,
            toBlock: w.toBlock,
            topics: [TRANSFER_TOPIC0, ZERO_TOPIC]
          }
        ]
      });
      report.attempts.push({ window: w.label, ok: true, logCount: logs.length, logs });
      if (logs.length > 0 && !mintLogs) mintLogs = logs;
    } catch (err) {
      report.attempts.push({
        window: w.label,
        ok: false,
        error: { shortMessage: err?.shortMessage ?? err?.message ?? String(err) }
      });
    }
  }

  // Also try without the zero-address topic filter, in case the mint event doesn't encode `from`
  // as topic exactly 32-bytes zero-padded in the way we expect, or the circuit NFT isn't a vanilla
  // ERC-721 Transfer.
  try {
    const logsAny = await client.request({
      method: "eth_getLogs",
      params: [
        {
          address: PROCESSOR,
          fromBlock: "0x" + Math.max(0, latest - 10_000).toString(16),
          toBlock: blockHex
        }
      ]
    });
    report.anyLogsLast10k = { ok: true, logCount: logsAny.length, logs: logsAny.slice(0, 20) };
  } catch (err) {
    report.anyLogsLast10k = { ok: false, error: { shortMessage: err?.shortMessage ?? err?.message ?? String(err) } };
  }

  if (mintLogs && mintLogs.length > 0) {
    report.mintTransactions = [];
    for (const log of mintLogs.slice(0, 5)) {
      const receipt = await client.request({ method: "eth_getTransactionReceipt", params: [log.transactionHash] });
      report.mintTransactions.push({ txHash: log.transactionHash, receipt });
    }
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("LOG_SEARCH_FAILED", err);
  process.exit(1);
});
