// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Read-only JSON-RPC only: eth_chainId, eth_blockNumber, eth_getBlockByNumber, eth_getProof. No keys, no signing, no transactions.
// Why the tag 'latest': the dRPC endpoint answered eth_getProof only for 'latest' in rpc-recheck-output.json (an explicit block
// returned "Unknown state"). A node does not say which block it used, so the proof is checked against the headers of every
// block in the window between the heads seen before and after the proof call. Headers are fetched from every endpoint.
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, "proof-latest-output.json");
const ENDPOINTS = [
  { name: "rpc.xlayer.tech", operator: "OKX", url: "https://rpc.xlayer.tech" },
  { name: "xlayerrpc.okx.com", operator: "OKX", url: "https://xlayerrpc.okx.com" },
  { name: "xlayer.drpc.org", operator: "dRPC", url: "https://xlayer.drpc.org" }
];
const FACTORY = "0x1f09DAeFA827f02CBb40967cc91b259763760761";
const IMPL_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
const WINDOW_LIMIT = 12;
let nextId = 1;

async function rpc(ep, method, params) {
  const entry = { endpoint: ep.name, operator: ep.operator, method, params };
  try {
    const res = await fetch(ep.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
      signal: AbortSignal.timeout(30000)
    });
    entry.httpStatus = res.status;
    const parsed = JSON.parse(await res.text());
    if (parsed.error) entry.error = { code: parsed.error.code, message: String(parsed.error.message).slice(0, 200) };
    else entry.result = parsed.result ?? null;
  } catch (error) {
    entry.transportError = String(error?.cause?.message ?? error?.message ?? error).slice(0, 160);
  }
  return entry;
}

async function readHeads() {
  const calls = [];
  const heads = {};
  for (const ep of ENDPOINTS) {
    const bn = await rpc(ep, "eth_blockNumber", []);
    calls.push(bn);
    heads[ep.name] = typeof bn.result === "string" ? Number.parseInt(bn.result, 16) : null;
  }
  return { calls, heads };
}

const chainIdCalls = [];
for (const ep of ENDPOINTS) chainIdCalls.push(await rpc(ep, "eth_chainId", []));
const before = await readHeads();
const proofCalls = [];
for (const ep of ENDPOINTS) proofCalls.push(await rpc(ep, "eth_getProof", [FACTORY, [IMPL_SLOT], "latest"]));
const after = await readHeads();

const beforeHeads = Object.values(before.heads).filter((v) => typeof v === "number");
const afterHeads = Object.values(after.heads).filter((v) => typeof v === "number");
if (beforeHeads.length !== ENDPOINTS.length || afterHeads.length !== ENDPOINTS.length) {
  throw new Error("an endpoint did not report a head block");
}
const windowFrom = Math.min(...beforeHeads);
const windowTo = Math.max(...afterHeads);
const windowSize = windowTo - windowFrom + 1;
const headers = [];
if (windowSize <= WINDOW_LIMIT) {
  for (let block = windowFrom; block <= windowTo; block += 1) {
    for (const ep of ENDPOINTS) {
      const call = await rpc(ep, "eth_getBlockByNumber", [`0x${block.toString(16)}`, false]);
      headers.push({
        block,
        endpoint: ep.name,
        operator: ep.operator,
        stateRoot: call.result?.stateRoot ?? null,
        hash: call.result?.hash ?? null,
        call
      });
    }
  }
}
const out = {
  schemaVersion: "phase4-proof-latest/v1",
  label: "Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).",
  runAt: new Date().toISOString(),
  chainId: 196,
  method: "Read-only JSON-RPC: eth_chainId, eth_blockNumber, eth_getBlockByNumber, eth_getProof (no keys, no signing, no transactions)",
  proofTag: "latest",
  target: { address: FACTORY, slot: IMPL_SLOT, what: "factory EIP-1967 implementation slot" },
  chainIdCalls,
  headsBefore: before.heads,
  headsAfter: after.heads,
  window: { from: windowFrom, to: windowTo, size: windowSize, limit: WINDOW_LIMIT, fetched: windowSize <= WINDOW_LIMIT },
  proofCalls,
  headers
};
writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify({ window: out.window, headsBefore: before.heads, headsAfter: after.heads, proof: proofCalls.map((p) => ({ endpoint: p.endpoint, error: p.error ?? null, served: p.result != null })) }));
