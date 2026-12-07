#!/usr/bin/env node
/**
 * Verify what a freshly created processor looks like (read-only), using the
 * Darwin processor created by tx 0xe752fd38...:
 *   CPU (Circuits proxy):  0xe438c515597a446f305ce52d5aa240ca00db2143
 *   Transistors proxy:     0x70154796718422206e153ddc1913a2e597384b59
 *
 * - Confirms cpuAt(466) is the Darwin CPU and reads its name/symbol/transistors.
 * - Reads the new Transistors contract's economics: supplyCap, minted,
 *   mintPrice, protocolFee, creator, protocolWallet, and its beacon.
 * - Sweeps msg.value on a simulated mint(0,2) from the publishing wallet to
 *   find the exact mint cost on a creator-priced processor.
 *
 * eth_call only (no state overrides here). Nothing signed or broadcast.
 */
import { createPublicClient, http, toFunctionSelector } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const FACTORY = "0x1f09DAeFA827f02CBb40967cc91b259763760761";
const DARWIN_CPU = "0xe438c515597a446f305ce52d5aa240ca00db2143";
const DARWIN_TRANSISTORS = "0x70154796718422206e153ddc1913a2e597384b59";
const PUBLISH_WALLET = "0xD8E03769d8620af7a11f485C48FC076Fc15cbf46";

const client = createPublicClient({ transport: http(RPC_URL) });
const u256 = (v) => BigInt(v).toString(16).padStart(64, "0");

async function call(to, sig, argsHex = "") {
  const data = toFunctionSelector(sig) + argsHex;
  try {
    const result = await client.request({ method: "eth_call", params: [{ to, data }, "latest"] });
    return { ok: true, result, asBigInt: BigInt(result).toString() };
  } catch (err) {
    return { ok: false, error: String(err?.shortMessage ?? err?.message ?? err).slice(0, 160) };
  }
}

function decodeString(hex) {
  try {
    const len = Number(BigInt("0x" + hex.slice(66, 130)));
    const bytes = Buffer.from(hex.slice(130, 130 + len * 2), "hex");
    return bytes.toString("utf8");
  } catch {
    return null;
  }
}

async function main() {
  const report = { at: new Date().toISOString(), block: (await client.getBlockNumber()).toString() };

  // 1. Factory registration: is Darwin the latest CPU?
  report.cpuAt_466 = await call(FACTORY, "cpuAt(uint256)", u256(466n));
  report.isCPU_darwin = await call(FACTORY, "isCPU(address)", u256(DARWIN_CPU));

  // 2. The Darwin CPU contract itself
  report.darwinCpu = {};
  for (const [name, sig] of [
    ["name", "name()"],
    ["symbol", "symbol()"],
    ["transistors", "transistors()"],
    ["transistorsContract", "transistorsContract()"],
    ["TAPEOUT_FEE", "TAPEOUT_FEE()"],
    ["nextId", "nextId()"],
    ["factory", "factory()"],
    ["TREASURY", "TREASURY()"]
  ]) {
    const r = await call(DARWIN_CPU, sig);
    if (r.ok && (name === "name" || name === "symbol")) r.asString = decodeString(r.result);
    report.darwinCpu[name] = r;
  }

  // 3. The Darwin Transistors contract economics
  report.darwinTransistors = {};
  for (const [name, sig, args] of [
    ["supplyCap", "supplyCap()", ""],
    ["minted", "minted()", ""],
    ["mintPrice", "mintPrice()", ""],
    ["protocolFee", "protocolFee()", ""],
    ["creator", "creator()", ""],
    ["protocolWallet", "protocolWallet()", ""],
    ["name", "name()", ""],
    ["symbol", "symbol()", ""],
    ["circuits", "circuits()", ""],
    ["balanceOf_publishWallet_id0", "balanceOf(address,uint256)", u256(PUBLISH_WALLET) + u256(0n)]
  ]) {
    const r = await call(DARWIN_TRANSISTORS, sig, args);
    if (r.ok && (name === "name" || name === "symbol")) r.asString = decodeString(r.result);
    report.darwinTransistors[name] = r;
  }

  // 4. Mint cost sweep: mint(0, 2) at several msg.value levels, no balance overrides.
  //    The publishing wallet holds 0.0025 OKB, so values above that fail on funds —
  //    which is itself informative (native-OKB payment vs. other failure).
  report.mintSweep = {};
  const mintData = toFunctionSelector("mint(uint256,uint256)") + u256(0n) + u256(2n);
  for (const [label, value] of [
    ["0", 0n],
    ["0.00066_OKB", 660_000_000_000_000n],
    ["0.00132_OKB", 1_320_000_000_000_000n],
    ["0.002_OKB", 2_000_000_000_000_000n]
  ]) {
    try {
      const r = await client.request({
        method: "eth_call",
        params: [{ from: PUBLISH_WALLET, to: DARWIN_TRANSISTORS, data: mintData, value: "0x" + value.toString(16) }, "latest"]
      });
      report.mintSweep[label] = { ok: true, result: r };
    } catch (err) {
      report.mintSweep[label] = {
        ok: false,
        shortMessage: String(err?.shortMessage ?? "").slice(0, 160),
        data: err?.cause?.data ?? err?.data ?? null
      };
    }
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("FAILED", e); process.exit(1); });
