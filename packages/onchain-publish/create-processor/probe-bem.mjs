#!/usr/bin/env node
/**
 * What is BEM on X Layer, and can the publishing wallet get any? (read-only)
 *
 * - Dumps BEM's bytecode and extracts PUSH4 (candidate function selectors) and
 *   PUSH20 (candidate hardcoded addresses) literals.
 * - Matches the PUSH4 literals against a list of guessed signatures (keccak).
 * - Calls plausible no-arg getters and probes public mint/buy/faucet surfaces.
 * - Reads BEM balances of known holders (deployer, dead probe address).
 *
 * eth_call / eth_getCode only. Nothing signed or broadcast.
 */
import { createPublicClient, http, keccak256, toHex } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const BEM = "0x60e62efa9405d6873c5deabd4e6cc91c25363952";
const PUBLISH_WALLET = "0xD8E03769d8620af7a11f485C48FC076Fc15cbf46";
const DEPLOYER = "0x571d447f4f24688ec35ccf07f1d6993655f6af15";
const DEAD = "0x000000000000000000000000000000000000dEaD";

const client = createPublicClient({ transport: http(RPC_URL) });
const u256 = (v) => BigInt(v).toString(16).padStart(64, "0");

const GUESSES = [
  "mint(address,uint256)", "mint(uint256)", "publicMint(uint256)", "buy()", "buy(uint256)",
  "purchase(uint256)", "claim()", "faucet()", "drip()", "airdrop()", "price()", "cost()",
  "buyPrice()", "tokenPrice()", "mintPrice()", "exchangeRate()", "maxSupply()", "MAX_SUPPLY()",
  "cap()", "minter()", "MINTER_ROLE()", "DEFAULT_ADMIN_ROLE()", "paused()", "pause()",
  "burn(uint256)", "burnFrom(address,uint256)", "deposit()", "withdraw()", "sell(uint256)",
  "redeem(uint256)", "getPrice()", "quote(uint256)", "treasury()", "wallet()", "fund()",
  "saleActive()", "mintActive()", "totalMinted()", "remaining()", "supply()", "bridge()",
  "lock(uint256)", "unlock(uint256)", "wrap()", "unwrap()", "stake()", "rewards()",
  "transferOwnership(address)", "renounceOwnership()", "setPrice(uint256)", "setMinter(address)"
];

async function main() {
  const report = { at: new Date().toISOString(), block: (await client.getBlockNumber()).toString() };

  const code = await client.request({ method: "eth_getCode", params: [BEM, "latest"] });
  report.codeBytes = (code.length - 2) / 2;

  // Extract PUSH4 and PUSH20 literals with an opcode-aware walk
  const push4 = new Set();
  const push20 = new Set();
  const bytes = code.slice(2);
  let i = 0;
  while (i < bytes.length - 2) {
    const op = parseInt(bytes.slice(i, i + 2), 16);
    if (op >= 0x60 && op <= 0x7f) {
      const n = op - 0x5f;
      const dataStart = i + 2;
      const data = bytes.slice(dataStart, dataStart + n * 2);
      if (n === 4) push4.add("0x" + data);
      if (n === 20) push20.add("0x" + data);
      i = dataStart + n * 2;
    } else {
      i += 2;
    }
  }
  report.push4Count = push4.size;
  report.push20Literals = [...push20];

  // Match PUSH4 literals against guessed signatures
  const selToSigs = {};
  for (const g of GUESSES) {
    const sel = keccak256(toHex(g)).slice(0, 10);
    (selToSigs[sel] ??= []).push(g);
  }
  report.matchedSelectors = [...push4]
    .filter((p) => selToSigs[p])
    .map((p) => ({ selector: p, signatures: selToSigs[p] }));

  // Try every matched guess as a live no-arg call where plausible
  report.getterProbes = {};
  const noArgCandidates = ["price()", "cost()", "buyPrice()", "tokenPrice()", "mintPrice()", "exchangeRate()",
    "maxSupply()", "MAX_SUPPLY()", "cap()", "minter()", "paused()", "saleActive()", "mintActive()",
    "totalMinted()", "remaining()", "supply()", "treasury()", "wallet()"];
  for (const sig of noArgCandidates) {
    const sel = keccak256(toHex(sig)).slice(0, 10);
    if (!push4.has(sel)) continue;
    try {
      const result = await client.request({ method: "eth_call", params: [{ to: BEM, data: sel }, "latest"] });
      report.getterProbes[sig] = { ok: true, result, asBigInt: BigInt(result).toString() };
    } catch (err) {
      report.getterProbes[sig] = { ok: false, error: String(err?.shortMessage ?? "").slice(0, 120) };
    }
  }

  // Balances of known parties
  report.balances = {};
  for (const [label, addr] of [["deployer", DEPLOYER], ["deadProbe", DEAD], ["publishWallet", PUBLISH_WALLET]]) {
    const data = keccak256(toHex("balanceOf(address)")).slice(0, 10) + u256(addr);
    try {
      const result = await client.request({ method: "eth_call", params: [{ to: BEM, data }, "latest"] });
      const raw = BigInt(result);
      report.balances[label] = { baseUnits: raw.toString(), bem: Number(raw) / 1e8 };
    } catch (err) {
      report.balances[label] = { error: String(err?.shortMessage ?? "").slice(0, 120) };
    }
  }

  // Simulate public mint/buy attempts from the publishing wallet (small values)
  report.writeSimulations = {};
  const attempts = [
    ["mint(address,uint256)", keccak256(toHex("mint(address,uint256)")).slice(0, 10) + u256(PUBLISH_WALLET) + u256(1000000n), 0n],
    ["mint(uint256)", keccak256(toHex("mint(uint256)")).slice(0, 10) + u256(1000000n), 0n],
    ["buy()", keccak256(toHex("buy()")).slice(0, 10), 1000000000000000n],
    ["claim()", keccak256(toHex("claim()")).slice(0, 10), 0n],
    ["faucet()", keccak256(toHex("faucet()")).slice(0, 10), 0n]
  ];
  for (const [label, data, value] of attempts) {
    const sel = data.slice(0, 10);
    if (!push4.has(sel)) { report.writeSimulations[label] = { skipped: "selector not in bytecode" }; continue; }
    try {
      const result = await client.request({
        method: "eth_call",
        params: [{ from: PUBLISH_WALLET, to: BEM, data, value: "0x" + value.toString(16) }, "latest"]
      });
      report.writeSimulations[label] = { ok: true, result };
    } catch (err) {
      report.writeSimulations[label] = {
        ok: false,
        shortMessage: String(err?.shortMessage ?? "").slice(0, 160),
        data: err?.cause?.data ?? err?.data ?? null
      };
    }
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("FAILED", e); process.exit(1); });
