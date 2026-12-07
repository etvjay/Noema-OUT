/**
 * Phase 2 live, read-only X Layer mainnet (chain 196) checks, reusing the unmodified adapter
 * (tapeout/adapters/tapeout/) exactly as phase1/xlayer-read.ts does, plus the new Path A dry-run
 * check (publish-dry-run.ts). Every call here is eth_chainId / eth_getCode / eth_getStorageAt /
 * eth_call / eth_blockNumber. Nothing is signed, broadcast, or paid for.
 */
import { createHttpReadClient, evaluatePolicy, readTapeOutIdentity, EVALUATION_CIRCUIT } from "@tapeout/adapter";
import { attemptPublicationDryRun, type DryRunResult } from "./publish-dry-run.js";
import { AND_CIRCUIT } from "./tap02-netlist.js";

const PRIMARY_RPC = "https://rpc.xlayer.tech";
const FALLBACK_RPCS = ["https://xlayerrpc.okx.com", "https://xlayer.drpc.org"];

async function probe(rpcUrl: string, timeoutMs = 8000): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] })
    });
    await response.json();
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function selectRpc(): Promise<string | null> {
  for (const url of [PRIMARY_RPC, ...FALLBACK_RPCS]) {
    if (await probe(url)) {
      return url;
    }
  }
  return null;
}

export interface Phase2LiveReadRow {
  readonly input: string;
  readonly output: string | null;
  readonly state: string;
  readonly reason?: string | null;
}

export interface Phase2LiveResult {
  readonly rpcUrl: string | null;
  readonly chainId: number | null;
  readonly xorTruthTable: Phase2LiveReadRow[];
  readonly dryRun: DryRunResult | null;
}

/** Re-reads all 4 inputs of the already-deployed evaluation circuit, for Path B's independent confirmation. */
export async function runPhase2LiveChecks(): Promise<Phase2LiveResult> {
  const rpcUrl = await selectRpc();
  if (rpcUrl === null) {
    return { rpcUrl: null, chainId: null, xorTruthTable: [], dryRun: null };
  }
  const client = createHttpReadClient(rpcUrl);
  const identity = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
  const chainId = identity.state === "PASS" ? identity.identity.chainId : null;

  const xorTruthTable: Phase2LiveReadRow[] = [];
  for (const i of [0, 1, 2, 3]) {
    const input = `0x0${i}`;
    const evaluation = await evaluatePolicy({
      client,
      declaration: {
        policyRef: "policy:phase2-xor-truth-table",
        inputSchemaRef: "schema:phase2-2bit-input",
        verdict: { equivalentOutput: 1 }
      },
      input
    });
    xorTruthTable.push({
      input,
      output: evaluation.observedOutput,
      state: evaluation.state,
      reason: evaluation.reason
    });
  }

  const dryRun = await attemptPublicationDryRun({
    rpcUrl,
    processor: EVALUATION_CIRCUIT.processor,
    circuit: AND_CIRCUIT
  });

  return { rpcUrl, chainId, xorTruthTable, dryRun };
}
