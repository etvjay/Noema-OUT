#!/usr/bin/env node
/**
 * Scan all 467 X Layer processors for Chess Arena and other reference points
 * (read-only). For every processor: cpuAt(i) + name(). For Chess Arena and the
 * newest few: the Transistors economics (supplyCap, minted, mintPrice,
 * protocolFee, creator). Also re-reads Darwin nextId() and runs a mint(0,1000)
 * baseline probe to confirm the protocolFee is flat per mint call.
 *
 * eth_call only. Nothing signed or broadcast.
 */
import { createPublicClient, http, toFunctionSelector } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const FACTORY = "0x1f09DAeFA827f02CBb40967cc91b259763760761";
const DARWIN_CPU = "0xe438c515597a446f305ce52d5aa240ca00db2143";
const DARWIN_TRANSISTORS = "0x70154796718422206e153ddc1913a2e597384b59";
const PUBLISH_WALLET = "0xD8E03769d8620af7a11f485C48FC076Fc15cbf46";

const client = createPublicClient({ transport: http(RPC_URL) });
const u256 = (v) => BigInt(v).toString(16).padStart(64, "0");

async function rawCall(to, data) {
  try {
    const result = await client.request({ method: "eth_call", params: [{ to, data }, "latest"] });
    return { ok: true, result };
  } catch (err) {
    return { ok: false, error: String(err?.shortMessage ?? "").slice(0, 120), data: err?.cause?.data ?? err?.data ?? null };
  }
}

function decodeString(hex) {
  try {
    const len = Number(BigInt("0x" + hex.slice(66, 130)));
    return Buffer.from(hex.slice(130, 130 + len * 2), "hex").toString("utf8");
  } catch {
    return null;
  }
}

async function main() {
  const report = { at: new Date().toISOString(), block: (await client.getBlockNumber()).toString() };

  const countHex = await rawCall(FACTORY, toFunctionSelector("cpuCount()"));
  const count = Number(BigInt(countHex.result));
  report.cpuCount = count;

  // First pass: addresses + names, batched
  const cpuAtSel = toFunctionSelector("cpuAt(uint256)");
  const nameSel = toFunctionSelector("name()");
  const transistorsSel = toFunctionSelector("transistors()");
  const processors = [];
  const BATCH = 25;
  for (let start = 0; start < count; start += BATCH) {
    const idxs = Array.from({ length: Math.min(BATCH, count - start) }, (_, k) => start + k);
    const results = await Promise.all(idxs.map(async (i) => {
      const addr = await rawCall(FACTORY, cpuAtSel + u256(i));
      if (!addr.ok) return { i, error: addr.error };
      const address = "0x" + addr.result.slice(26);
      const nm = await rawCall(address, nameSel);
      return { i, address, name: nm.ok ? decodeString(nm.result) : null };
    }));
    processors.push(...results);
  }
  report.processorsScanned = processors.length;

  // Interesting entries
  const chess = processors.filter((p) => (p.name ?? "").toLowerCase().includes("chess"));
  report.chessArena = chess;
  report.nameIndex = processors.map((p) => ({ i: p.i, name: p.name, address: p.address }));

  // For Chess Arena (if found) read full economics
  report.economics = {};
  for (const p of chess) {
    const t = await rawCall(p.address, transistorsSel);
    if (!t.ok) { report.economics[p.name] = { error: t.error }; continue; }
    const tAddr = "0x" + t.result.slice(26);
    const econ = { cpu: p.address, transistors: tAddr };
    for (const [k, sig] of [["supplyCap", "supplyCap()"], ["minted", "minted()"], ["mintPrice", "mintPrice()"], ["protocolFee", "protocolFee()"], ["creator", "creator()"]]) {
      const r = await rawCall(tAddr, toFunctionSelector(sig));
      econ[k] = r.ok ? BigInt(r.result).toString() : { error: r.error };
    }
    report.economics[`${p.name}#${p.i}`] = econ;
  }

  // Darwin nextId re-check (did it advance from 10 to 11?)
  const nextId = await rawCall(DARWIN_CPU, toFunctionSelector("nextId()"));
  report.darwinNextId = nextId.ok ? BigInt(nextId.result).toString() : nextId;

  // protocolFee flat-per-call check: mint(0,1000) baseline should need the same 0xf4240
  const mintBig = await rawCall(DARWIN_TRANSISTORS, toFunctionSelector("mint(uint256,uint256)") + u256(0n) + u256(1000n));
  report.darwinMint1000_baseline = mintBig.ok ? mintBig : { error: mintBig.error, data: mintBig.data };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("FAILED", e); process.exit(1); });
