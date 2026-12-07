#!/usr/bin/env node
/**
 * Prove the last leg: tapeout() on a creator-owned (non-evaluation) processor,
 * using the Darwin processor (cpuAt(466), created 2026-12-01) as the live example.
 *
 *   1. Read Darwin creator's Transistors id-0 balance and use it to identify the
 *      new Transistors contract's ERC-1155 balance storage layout (ERC-7201 OZ v5
 *      vs. legacy mapping slots), verified against eth_getStorageAt.
 *   2. Baseline tapeout(AND) on the Darwin CPU from the publishing wallet
 *      (value = TAPEOUT_FEE) -> expect the ERC1155InsufficientBalance custom error.
 *   3. Same call with the publishing wallet's Darwin-Transistors id-0 balance
 *      overridden to 2 -> expect success returning circuit id 10 (= nextId).
 *   4. Gas estimate for the successful path.
 *   5. Selector scan of the new Transistors implementation for creator/owner
 *      mint or price-setting functions (does the creator mint for free?).
 *
 * eth_call / eth_estimateGas / eth_getStorageAt / eth_getCode only, with
 * stateDiff overrides for simulation. Nothing signed or broadcast.
 */
import { createPublicClient, http, keccak256, encodeAbiParameters, toFunctionSelector, toHex } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const DARWIN_CPU = "0xe438c515597a446f305ce52d5aa240ca00db2143";
const DARWIN_TRANSISTORS = "0x70154796718422206e153ddc1913a2e597384b59";
const DARWIN_CREATOR = "0x0b1867f2f78adbc77d6efedb58d7a46533d5484c";
const NEW_TRANSISTORS_IMPL = "0x44ebf3345bcf9aB329e7a28E53fd8EcfAd1a5EFE";
const PUBLISH_WALLET = "0xD8E03769d8620af7a11f485C48FC076Fc15cbf46";
const TAPEOUT_FEE = 1_300_000_000_000_000n;

const client = createPublicClient({ transport: http(RPC_URL) });
const u256 = (v) => BigInt(v).toString(16).padStart(64, "0");

function erc7201BaseSlot(namespaceId) {
  const idHash = keccak256(new TextEncoder().encode(namespaceId));
  const minus1 = BigInt(idHash) - 1n;
  const hashed = keccak256("0x" + minus1.toString(16).padStart(64, "0"));
  return BigInt(hashed) & ~0xffn;
}

function ozV5BalanceSlot(id, account) {
  const base = erc7201BaseSlot("openzeppelin.storage.ERC1155");
  const idKey = keccak256(encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }], [id, base]));
  return keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [account, BigInt(idKey)]));
}

function legacyBalanceSlot(id, account, mappingSlot) {
  const idKey = keccak256(encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }], [id, BigInt(mappingSlot)]));
  return keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [account, BigInt(idKey)]));
}

function tapeoutCalldata() {
  const selector = toFunctionSelector("tapeout(bytes,uint32,uint32)");
  const nl = "0000000200000300000004000004"; // 14 bytes, 2-NAND AND, nIn=2, nOut=1
  const head =
    "0000000000000000000000000000000000000000000000000000000000000060" +
    "0000000000000000000000000000000000000000000000000000000000000002" +
    "0000000000000000000000000000000000000000000000000000000000000001";
  const tail = (nl.length / 2).toString(16).padStart(64, "0") + nl.padEnd(64, "0");
  return selector + head + tail;
}

async function ethCall(tx, stateOverride) {
  const params = [tx, "latest"];
  if (stateOverride) params.push(stateOverride);
  try {
    const result = await client.request({ method: "eth_call", params });
    return { ok: true, result };
  } catch (err) {
    return { ok: false, shortMessage: String(err?.shortMessage ?? "").slice(0, 200), data: err?.cause?.data ?? err?.data ?? null };
  }
}

async function main() {
  const report = { at: new Date().toISOString(), block: (await client.getBlockNumber()).toString() };

  // --- 1. Find the new Transistors' balance storage layout ---
  const balSel = toFunctionSelector("balanceOf(address,uint256)");
  const creatorBal = await ethCall({ to: DARWIN_TRANSISTORS, data: balSel + u256(DARWIN_CREATOR) + u256(0n) });
  report.creatorId0Balance = creatorBal.ok ? BigInt(creatorBal.result).toString() : creatorBal;
  const creatorBalBig = creatorBal.ok ? BigInt(creatorBal.result) : 0n;

  report.slotDiscovery = { ozV5: null, legacy: {} };
  if (creatorBalBig > 0n) {
    // Candidate A: OZ v5 ERC-7201
    const slotV5 = ozV5BalanceSlot(0n, DARWIN_CREATOR);
    const storedV5 = await client.request({ method: "eth_getStorageAt", params: [DARWIN_TRANSISTORS, slotV5, "latest"] });
    report.slotDiscovery.ozV5 = { slot: slotV5, stored: BigInt(storedV5).toString(), matches: BigInt(storedV5) === creatorBalBig };
    // Candidate B: legacy mapping(uint=>mapping(address=>uint)) at slots 0..80
    for (let s = 0; s <= 80; s++) {
      const slot = legacyBalanceSlot(0n, DARWIN_CREATOR, s);
      const stored = await client.request({ method: "eth_getStorageAt", params: [DARWIN_TRANSISTORS, slot, "latest"] });
      if (BigInt(stored) === creatorBalBig) {
        report.slotDiscovery.legacy[s] = { slot, stored: BigInt(stored).toString(), matches: true };
      }
    }
  }

  // --- 2. Baseline tapeout on Darwin CPU ---
  const tapeoutTx = { from: PUBLISH_WALLET, to: DARWIN_CPU, data: tapeoutCalldata(), value: "0x" + TAPEOUT_FEE.toString(16) };
  report.tapeout_baseline = await ethCall(tapeoutTx);

  // --- 3. Overridden tapeout: publish wallet holds 2 of Darwin's Transistors id 0 ---
  // Use whichever layout matched; try OZ v5 first, else legacy hit.
  let targetSlot = null;
  let layout = null;
  if (report.slotDiscovery.ozV5?.matches) {
    targetSlot = ozV5BalanceSlot(0n, PUBLISH_WALLET);
    layout = "ozV5-erc7201";
  } else {
    const legacyHit = Object.keys(report.slotDiscovery.legacy)[0];
    if (legacyHit !== undefined) {
      targetSlot = legacyBalanceSlot(0n, PUBLISH_WALLET, Number(legacyHit));
      layout = `legacy-slot-${legacyHit}`;
    }
  }
  report.balanceLayout = layout ?? "NOT_FOUND";

  if (targetSlot) {
    const override = { [DARWIN_TRANSISTORS]: { stateDiff: { [targetSlot]: u256(2n) } } };
    report.tapeout_withTransistorBalance = await ethCall(tapeoutTx, override);
    try {
      const gas = await client.request({ method: "eth_estimateGas", params: [tapeoutTx, "latest", override] });
      report.tapeout_gasEstimate = parseInt(gas, 16);
    } catch (err) {
      report.tapeout_gasEstimate = { error: String(err?.shortMessage ?? "").slice(0, 200) };
    }
  }

  // --- 4. Selector scan of the new Transistors implementation ---
  const code = await client.request({ method: "eth_getCode", params: [NEW_TRANSISTORS_IMPL, "latest"] });
  report.implCodeBytes = (code.length - 2) / 2;
  const push4 = new Set();
  const bytes = code.slice(2);
  let i = 0;
  while (i < bytes.length - 2) {
    const op = parseInt(bytes.slice(i, i + 2), 16);
    if (op >= 0x60 && op <= 0x7f) {
      const n = op - 0x5f;
      if (n === 4) push4.add("0x" + bytes.slice(i + 2, i + 2 + 8));
      i = i + 2 + n * 2;
    } else {
      i += 2;
    }
  }
  const GUESSES = [
    "mint(uint256,uint256)", "mint(address,uint256,uint256)", "creatorMint(uint256,uint256)",
    "ownerMint(uint256,uint256)", "airdrop(address,uint256,uint256)", "setMintPrice(uint256)",
    "setProtocolFee(uint256)", "setSupplyCap(uint256)", "withdraw()", "withdrawBEM()",
    "claimProceeds()", "proceeds()", "owed(address)", "setUri(string)", "setURI(string)",
    "grantMinter(address)", "burnFrom(address,uint256,uint256)", "initialize(address,address,uint256,uint256,address)",
    "creator()", "protocolFee()", "mintPrice()", "supplyCap()", "minted()", "circuits()", "protocolWallet()"
  ];
  report.implMatchedSelectors = GUESSES
    .map((g) => ({ sig: g, selector: keccak256(toHex(g)).slice(0, 10) }))
    .filter((x) => push4.has(x.selector));

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("FAILED", e); process.exit(1); });
