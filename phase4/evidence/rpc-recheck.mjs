// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Phase 4 read-only recheck of X Layer (chain 196) and of the Sourcify registry. It sends only read
// calls: eth_chainId, eth_blockNumber, eth_getBlockByNumber, eth_getCode, eth_getStorageAt, eth_call,
// eth_getProof, eth_getTransactionReceipt and eth_getLogs. Sourcify is read with HTTP GET. It holds no
// keys, signs nothing, and sends no transaction. It writes only evidence/rpc-recheck-output.json.
// Endpoints are recorded as scheme and host only. Run from phase4/: npm run rpc:recheck
import { keccak256, toHex } from "viem";
import { writeFileSync } from "node:fs";

const OUT_FILE = new URL("./rpc-recheck-output.json", import.meta.url);
const ENDPOINTS = [
  { name: "rpc.xlayer.tech", operator: "OKX", url: "https://rpc.xlayer.tech" },
  { name: "xlayerrpc.okx.com", operator: "OKX", url: "https://xlayerrpc.okx.com" },
  { name: "xlayer.drpc.org", operator: "dRPC", url: "https://xlayer.drpc.org" }
];
const MAX_PIN_LAG = 300; // TAP-10 §2.1, X Layer
const FACTORY = "0x1f09DAeFA827f02CBb40967cc91b259763760761";
const SITE_STORE = "0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6";
const EVAL_PROCESSOR = "0x839bdd6fa7a66416a609a735e11de5411b98574e";
const CIRCUIT_BEACON = "0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C";
const IMPL_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc"; // ERC-1967 implementation
const BEACON_SLOT = "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50"; // ERC-1967 beacon
const SLOT0 = "0x" + "0".repeat(64);
const SLOT1 = "0x" + "0".repeat(63) + "1";
const UPGRADE_TX = "0xdc1e1dd122e0fe295958067f0c924c01a5999715e8f5be0659f20ba56acc6368";
const DEPLOY_TX = "0xda6d1d2fe1fb76bbaac89813de10d6deef177e676c85e461c2f18ca0eb9baafd";
const HISTORY = [
  { label: "block before the factory upgrade", block: 75368047 },
  { label: "factory upgrade block", block: 75368048 },
  { label: "TAP-21 test block", block: 72010735 }
];
const UPGRADED_TOPIC = keccak256(toHex("Upgraded(address)"));
const SELECTORS = { "owner()": "0x8da5cb5b", "isSealed()": "0x631f9852" }; // as listed in TAP-10 §13 and its Deployments
const SOURCIFY_ADDRESS = "0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a";
const SOURCIFY_URLS = {
  chains: "https://sourcify.dev/server/chains",
  fullMatchMetadata: `https://repo.sourcify.dev/contracts/full_match/196/${SOURCIFY_ADDRESS}/metadata.json`,
  partialMatchMetadata: `https://repo.sourcify.dev/contracts/partial_match/196/${SOURCIFY_ADDRESS}/metadata.json`
};

const hexOf = (n) => "0x" + n.toString(16);
const asWord = (v) => (typeof v === "string" ? v : undefined);
const normalize = (v) => (typeof v === "string" ? v.toLowerCase() : v);
const calls = [];
let nextId = 1;

async function rpc(ep, method, params) {
  const started = performance.now();
  const entry = { id: nextId++, endpoint: ep.name, operator: ep.operator, method, params };
  try {
    const res = await fetch(ep.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: entry.id, method, params }),
      signal: AbortSignal.timeout(30000)
    });
    entry.httpStatus = res.status;
    const body = await res.text();
    try {
      const parsed = JSON.parse(body);
      if (parsed.error) entry.error = { code: parsed.error.code, message: String(parsed.error.message).slice(0, 200) };
      else entry.result = parsed.result ?? null;
    } catch {
      entry.nonJson = body.slice(0, 120);
    }
  } catch (error) {
    entry.transportError = String(error?.cause?.message ?? error?.message ?? error).slice(0, 160);
  }
  entry.ms = Math.round(performance.now() - started);
  calls.push(entry);
  return entry;
}

function answerFrom(ep, entry, pick) {
  const base = { endpoint: ep.name, operator: ep.operator };
  if (!entry) return { ...base, error: "not called" };
  if (entry.error) return { ...base, error: `rpc ${entry.error.code}: ${entry.error.message}` };
  if (entry.transportError) return { ...base, error: `transport: ${entry.transportError}` };
  const value = pick(entry.result);
  if (value === undefined || value === null) return { ...base, error: "no value" };
  return { ...base, value: normalize(value) };
}

// TAP-10 §5.2 default agreement: at least two operators, and every answer equal after normalization.
function agree(answers) {
  const ok = answers.filter((a) => a.value !== undefined);
  const operators = new Set(ok.map((a) => a.operator));
  const perEndpoint = answers.map((a) => ({ endpoint: a.endpoint, operator: a.operator, value: a.value ?? null, error: a.error ?? null }));
  if (ok.length === 0) return { state: "unavailable", value: null, operators: 0, perEndpoint };
  const distinct = new Set(ok.map((a) => JSON.stringify(a.value)));
  if (distinct.size > 1) return { state: "disagree", value: null, operators: operators.size, perEndpoint };
  const value = ok[0].value;
  if (operators.size < 2) return { state: "insufficient", value, operators: operators.size, perEndpoint };
  return { state: "agreed", value, operators: operators.size, perEndpoint };
}

function trim(entry) {
  const { result, ...rest } = entry;
  if (result === undefined) return rest;
  if (entry.method === "eth_getBlockByNumber" && result && typeof result === "object") {
    return { ...rest, result: { number: result.number, hash: result.hash, stateRoot: result.stateRoot, timestamp: result.timestamp } };
  }
  if (entry.method === "eth_getTransactionReceipt" && result && typeof result === "object") {
    return { ...rest, result: { status: result.status, blockNumber: result.blockNumber, from: result.from, to: result.to, logCount: result.logs?.length ?? 0 } };
  }
  if (entry.method === "eth_getLogs" && Array.isArray(result)) {
    return { ...rest, result: result.map((l) => ({ address: l.address, blockNumber: l.blockNumber, transactionHash: l.transactionHash, topics: l.topics })) };
  }
  return { ...rest, result };
}

async function httpGet(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    return { url, httpStatus: res.status, body: await res.text() };
  } catch (error) {
    return { url, error: String(error?.cause?.message ?? error?.message ?? error).slice(0, 160) };
  }
}

// 1. Chain identity and heads.
const heads = {};
const operatorHeads = {};
const headRows = await Promise.all(
  ENDPOINTS.map(async (ep) => ({ ep, chain: await rpc(ep, "eth_chainId", []), head: await rpc(ep, "eth_blockNumber", []) }))
);
for (const { ep, chain, head } of headRows) {
  const chainId = chain.result ? parseInt(chain.result, 16) : null;
  const h = head.result ? parseInt(head.result, 16) : null;
  if (chainId !== 196) throw new Error(`${ep.name} answered chainId ${chainId}`);
  heads[ep.name] = { chainId, head: h };
  if (h !== null) operatorHeads[ep.operator] = Math.min(operatorHeads[ep.operator] ?? Infinity, h);
}

// 2. Pinned block, TAP-10 §5.3: Q = min(2, configured operators); B = Q-th highest operator head - 2.
const configuredOperators = new Set(ENDPOINTS.map((e) => e.operator)).size;
const Q = Math.min(2, configuredOperators);
const ranked = Object.values(operatorHeads).sort((a, b) => b - a);
if (ranked.length < Q) throw new Error("fewer operator heads than Q");
const B = ranked[Q - 1] - 2;
const pinLag = ranked[0] - B;
if (pinLag > MAX_PIN_LAG) throw new Error(`stale-block: pin lag ${pinLag}`);
const hexB = hexOf(B);

// 3. Reads and proof requests, all at the pinned block except where marked.
const byEp = {};
await Promise.all(
  ENDPOINTS.map(async (ep) => {
    const r = {};
    r.header = await rpc(ep, "eth_getBlockByNumber", [hexB, false]);
    r.factorySlot = await rpc(ep, "eth_getStorageAt", [FACTORY, IMPL_SLOT, hexB]);
    r.factoryOwner = await rpc(ep, "eth_call", [{ to: FACTORY, data: SELECTORS["owner()"] }, hexB]);
    r.factorySealed = await rpc(ep, "eth_call", [{ to: FACTORY, data: SELECTORS["isSealed()"] }, hexB]);
    r.processorCode = await rpc(ep, "eth_getCode", [EVAL_PROCESSOR, hexB]);
    r.processorBeaconSlot = await rpc(ep, "eth_getStorageAt", [EVAL_PROCESSOR, BEACON_SLOT, hexB]);
    r.beaconCode = await rpc(ep, "eth_getCode", [CIRCUIT_BEACON, hexB]);
    r.beaconSlot0 = await rpc(ep, "eth_getStorageAt", [CIRCUIT_BEACON, SLOT0, hexB]);
    r.beaconSlot1 = await rpc(ep, "eth_getStorageAt", [CIRCUIT_BEACON, SLOT1, hexB]);
    r.siteStoreSlot = await rpc(ep, "eth_getStorageAt", [SITE_STORE, IMPL_SLOT, hexB]);
    r.proofFactory = await rpc(ep, "eth_getProof", [FACTORY, [IMPL_SLOT], hexB]);
    r.proofSiteStore = await rpc(ep, "eth_getProof", [SITE_STORE, [IMPL_SLOT], hexB]);
    r.proofProcessor = await rpc(ep, "eth_getProof", [EVAL_PROCESSOR, [BEACON_SLOT], hexB]);
    r.proofBeacon = await rpc(ep, "eth_getProof", [CIRCUIT_BEACON, [SLOT1], hexB]);
    r.proofFactoryLatest = await rpc(ep, "eth_getProof", [FACTORY, [IMPL_SLOT], "latest"]);
    for (const h of HISTORY) r[`hist_${h.block}`] = await rpc(ep, "eth_getStorageAt", [FACTORY, IMPL_SLOT, hexOf(h.block)]);
    r.upgradeReceipt = await rpc(ep, "eth_getTransactionReceipt", [UPGRADE_TX]);
    r.deployReceipt = await rpc(ep, "eth_getTransactionReceipt", [DEPLOY_TX]);
    r.upgradedLogs = await rpc(ep, "eth_getLogs", [{ address: FACTORY, fromBlock: hexOf(75368028), toBlock: hexOf(75368068), topics: [UPGRADED_TOPIC] }]);
    byEp[ep.name] = r;
  })
);

const collect = (key, pick) => agree(ENDPOINTS.map((ep) => answerFrom(ep, byEp[ep.name][key], pick)));
const codeHash = (c) => (typeof c === "string" ? keccak256(c) : undefined);
const reads = {
  headerAtPinned: agree(ENDPOINTS.map((ep) => answerFrom(ep, byEp[ep.name].header, (r) => (r ? `${r.number}|${r.hash}|${r.stateRoot}` : undefined)))),
  factoryImplementationSlot: collect("factorySlot", asWord),
  factoryOwner: collect("factoryOwner", asWord),
  factoryIsSealed: collect("factorySealed", asWord),
  processorCodeHash: collect("processorCode", codeHash),
  processorBeaconSlot: collect("processorBeaconSlot", asWord),
  beaconCodeHash: collect("beaconCode", codeHash),
  beaconOwnerSlot0: collect("beaconSlot0", asWord),
  beaconImplementationSlot1: collect("beaconSlot1", asWord),
  siteStoreImplementationSlot: collect("siteStoreSlot", asWord),
  historical: HISTORY.map((h) => ({ label: h.label, block: h.block, factoryImplementationSlot: collect(`hist_${h.block}`, asWord) })),
  upgradeReceipt: collect("upgradeReceipt", (r) => (r ? `${r.status}|${r.blockNumber}|${r.from}|${r.to}` : undefined)),
  deployReceipt: collect("deployReceipt", (r) => (r ? `${r.status}|${r.blockNumber}|${r.from}|${r.to}` : undefined)),
  upgradedLogs: collect("upgradedLogs", (logs) => (Array.isArray(logs) ? JSON.stringify(logs.map((l) => [l.blockNumber, l.transactionHash, l.topics[1]])) : undefined))
};

const proofTargets = [
  { id: "factory-implementation-slot", key: "proofFactory", address: FACTORY, slots: [IMPL_SLOT], block: "pinned" },
  { id: "site-store-implementation-slot", key: "proofSiteStore", address: SITE_STORE, slots: [IMPL_SLOT], block: "pinned" },
  { id: "processor-beacon-slot", key: "proofProcessor", address: EVAL_PROCESSOR, slots: [BEACON_SLOT], block: "pinned" },
  { id: "beacon-implementation-slot", key: "proofBeacon", address: CIRCUIT_BEACON, slots: [SLOT1], block: "pinned" },
  { id: "factory-implementation-slot", key: "proofFactoryLatest", address: FACTORY, slots: [IMPL_SLOT], block: "latest" }
];
const proofAttempts = [];
for (const t of proofTargets) {
  for (const ep of ENDPOINTS) {
    const e = byEp[ep.name][t.key];
    const served = Boolean(e && e.result && typeof e.result === "object" && Array.isArray(e.result.accountProof));
    proofAttempts.push({
      target: t.id,
      address: t.address,
      slots: t.slots,
      requestedBlock: t.block === "pinned" ? hexB : "latest",
      endpoint: ep.name,
      operator: ep.operator,
      status: served ? "served" : e?.error ? "rpc-error" : e?.transportError ? "transport-error" : "no-result",
      errorCode: e?.error?.code ?? null,
      errorMessage: e?.error?.message ?? null,
      accountProofNodes: served ? e.result.accountProof.length : null,
      storageProofEntries: served && Array.isArray(e.result.storageProof) ? e.result.storageProof.length : null
    });
  }
}

// 4. Off-chain: Sourcify (HTTP GET only).
const chainsRes = await httpGet(SOURCIFY_URLS.chains);
let chainListed = null;
if (chainsRes.httpStatus === 200) {
  try {
    const list = JSON.parse(chainsRes.body);
    chainListed = Array.isArray(list) && list.some((c) => Number(c.chainId) === 196);
  } catch {
    chainListed = "unparseable";
  }
}
const sourcify = {
  address: SOURCIFY_ADDRESS,
  chainId: 196,
  chainsEndpoint: { host: "sourcify.dev", path: "/server/chains", httpStatus: chainsRes.httpStatus ?? null, error: chainsRes.error ?? null, chainId196Listed: chainListed },
  fullMatch: await (async () => { const r = await httpGet(SOURCIFY_URLS.fullMatchMetadata); return { host: "repo.sourcify.dev", path: new URL(SOURCIFY_URLS.fullMatchMetadata).pathname, httpStatus: r.httpStatus ?? null, error: r.error ?? null }; })(),
  partialMatch: await (async () => { const r = await httpGet(SOURCIFY_URLS.partialMatchMetadata); return { host: "repo.sourcify.dev", path: new URL(SOURCIFY_URLS.partialMatchMetadata).pathname, httpStatus: r.httpStatus ?? null, error: r.error ?? null }; })()
};

// 5. Selector cross-check against the TAP-10 table.
const selectorCheck = Object.fromEntries(
  Object.entries(SELECTORS).map(([sig, declared]) => {
    const computed = keccak256(toHex(sig)).slice(0, 10);
    return [sig, { declared, computed, match: computed === declared }];
  })
);

const out = {
  schemaVersion: "phase4-rpc-recheck/v1",
  label: "Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).",
  runAt: new Date().toISOString(),
  chainId: 196,
  method: "Read-only JSON-RPC (eth_chainId, eth_blockNumber, eth_getBlockByNumber, eth_getCode, eth_getStorageAt, eth_call, eth_getProof, eth_getTransactionReceipt, eth_getLogs) and HTTP GET to Sourcify. No keys, no signing, no transactions.",
  endpoints: ENDPOINTS.map((e) => ({ name: e.name, operator: e.operator, scheme: new URL(e.url).protocol.replace(":", ""), host: new URL(e.url).host })),
  heads,
  operatorHeads,
  pinned: { block: B, hex: hexB, lag: pinLag, q: Q, configuredOperators, maxPinLag: MAX_PIN_LAG, rule: "TAP-10 §5.3" },
  selectorCheck,
  reads,
  proofAttempts,
  offChain: { sourcify },
  calls: calls.map(trim)
};
writeFileSync(OUT_FILE, JSON.stringify(out, null, 2) + "\n");

// Console summary for the operator.
const show = (k, r) => console.log(`${k}: ${r.state} value=${r.value ?? "-"} operators=${r.operators}`);
console.log(`heads ${JSON.stringify(heads)}`);
console.log(`operatorHeads ${JSON.stringify(operatorHeads)} pinned=${B} lag=${pinLag} Q=${Q}`);
show("header@pinned", reads.headerAtPinned);
for (const k of ["factoryImplementationSlot", "factoryOwner", "factoryIsSealed", "processorCodeHash", "processorBeaconSlot", "beaconCodeHash", "beaconOwnerSlot0", "beaconImplementationSlot1", "siteStoreImplementationSlot"]) show(k, reads[k]);
for (const h of reads.historical) show(`historical ${h.block}`, h.factoryImplementationSlot);
for (const p of proofAttempts) console.log(`proof ${p.target} @${p.endpoint} block=${p.requestedBlock} -> ${p.status} ${p.errorCode ?? ""} ${p.errorMessage ?? ""}`);
console.log(`sourcify chains=${sourcify.chainsEndpoint.httpStatus} listed196=${chainListed} full=${sourcify.fullMatch.httpStatus ?? sourcify.fullMatch.error} partial=${sourcify.partialMatch.httpStatus ?? sourcify.partialMatch.error}`);
console.log(`selectors ${JSON.stringify(selectorCheck)}`);
console.log(`wrote ${calls.length} calls to evidence/rpc-recheck-output.json`);
