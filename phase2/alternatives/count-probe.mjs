#!/usr/bin/env node
/**
 * Scale probe (read-only): how many processors on X Layer, and how many circuits each.
 * eth_call only.
 */
import { createPublicClient, http, toFunctionSelector } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const FACTORY = "0x1f09DAeFA827f02CBb40967cc91b259763760761";
const client = createPublicClient({ transport: http(RPC_URL) });
const u256 = (v) => BigInt(v).toString(16).padStart(64, "0");

async function call(to, sig, argsHex = "") {
  const data = toFunctionSelector(sig) + argsHex;
  return client.request({ method: "eth_call", params: [{ to, data }, "latest"] });
}

async function main() {
  const report = { at: new Date().toISOString(), rpcUrl: RPC_URL };
  report.block = (await client.getBlockNumber()).toString();
  const cpuCount = BigInt(await call(FACTORY, "cpuCount()"));
  report.cpuCount = cpuCount.toString();

  const processors = [];
  for (let i = 0n; i < cpuCount; i++) {
    const addrRaw = await call(FACTORY, "cpuAt(uint256)", u256(i));
    const addr = "0x" + addrRaw.slice(-40);
    let nextId = null;
    try {
      nextId = BigInt(await call(addr, "nextId()")).toString();
    } catch (e) {
      nextId = "ERROR: " + String(e?.shortMessage ?? e?.message ?? e).slice(0, 80);
    }
    let name = null;
    try {
      const raw = await call(addr, "name()");
      // ABI string decode (offset, len, bytes)
      const len = Number(BigInt("0x" + raw.slice(66, 130)));
      name = Buffer.from(raw.slice(130, 130 + len * 2), "hex").toString("utf8");
    } catch { name = null; }
    processors.push({ index: Number(i), address: addr, nextId, name });
  }
  report.processors = processors;
  report.totalCircuits = processors.reduce((s, p) => s + (typeof p.nextId === "string" && !p.nextId.startsWith("ERROR") ? Number(p.nextId) - 1 : 0), 0);
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("FAILED", e); process.exit(1); });
