#!/usr/bin/env node
/**
 * Simulate, read-only via eth_call stateDiff overrides, the full "create our own
 * processor" path from the publishing wallet:
 *
 *   1. Find BEM's balance and allowance storage slots (balance slot 5 is known
 *      from phase2/token-chase; the allowance slot is found by sweeping).
 *   2. Baseline createCPU("Noema", "NOEMA", desc, 1_000_000, 0) from the
 *      publishing wallet with no overrides -> expect a BEM payment revert.
 *   3. The same call with BEM balance + allowance overridden -> expect success;
 *      capture the returned processor address.
 *   4. eth_estimateGas for the same call under the same overrides.
 *   5. Baseline vs overridden mint(0,2) on the Darwin Transistors contract,
 *      to prove a creator-priced (mintPrice=0) processor's mint costs exactly
 *      the 0.01 BEM protocolFee and nothing else.
 *
 * Everything below is eth_call / eth_estimateGas with stateDiff overrides:
 * simulation only, nothing signed, nothing broadcast, no state changes on chain.
 */
import { createPublicClient, http, keccak256, encodeAbiParameters, toFunctionSelector, encodeFunctionData, parseAbi } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const FACTORY = "0x1f09DAeFA827f02CBb40967cc91b259763760761";
const BEM = "0x60e62efa9405d6873c5deabd4e6cc91c25363952";
const DARWIN_TRANSISTORS = "0x70154796718422206e153ddc1913a2e597384b59";
const PUBLISH_WALLET = "0xD8E03769d8620af7a11f485C48FC076Fc15cbf46";

const client = createPublicClient({ transport: http(RPC_URL) });
const u256 = (v) => BigInt(v).toString(16).padStart(64, "0");
const mapSlot = (key, slot) =>
  keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [key, BigInt(slot)]));

const factoryAbi = parseAbi(["function createCPU(string name, string symbol, string description, uint256 supplyCap, uint256 mintPrice) returns (address)"]);
const NOEMA_ARGS = ["Noema", "NOEMA", "Noema: mandate-eligibility CPU for custodied Economic Objects", 1_000_000n, 0n];
const createCpuData = encodeFunctionData({ abi: factoryAbi, functionName: "createCPU", args: NOEMA_ARGS });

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

  // --- 1. BEM storage slots ---
  // Balance mapping slot: token-chase found slot 5. Verify quickly.
  const BALANCE_SLOT = 5n;
  const publishBalanceSlot = mapSlot(PUBLISH_WALLET, BALANCE_SLOT);
  const checkBalance = await ethCall({ to: BEM, data: toFunctionSelector("balanceOf(address)") + u256(PUBLISH_WALLET) }, {
    [BEM]: { stateDiff: { [publishBalanceSlot]: u256(123456789n) } }
  });
  report.bemBalanceSlotCheck = { slot: 5, overrideReturned: checkBalance.ok ? BigInt(checkBalance.result).toString() : checkBalance };

  // Allowance mapping slot: sweep 0..12. allowance[owner][spender] at
  // keccak(spender, keccak(owner, slot)) for mapping(address=>mapping(address=>uint)).
  report.allowanceSlotSweep = {};
  let allowanceSlot = null;
  const allowanceSel = toFunctionSelector("allowance(address,address)") + u256(PUBLISH_WALLET) + u256(FACTORY);
  for (let s = 0n; s <= 12n; s++) {
    const inner = mapSlot(PUBLISH_WALLET, s);
    const slot = keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [FACTORY, BigInt(inner)]));
    const r = await ethCall({ to: BEM, data: allowanceSel }, { [BEM]: { stateDiff: { [slot]: u256(987654321n) } } });
    const val = r.ok ? BigInt(r.result) : 0n;
    report.allowanceSlotSweep[s.toString()] = val.toString();
    if (val === 987654321n) allowanceSlot = s;
  }
  report.bemAllowanceSlot = allowanceSlot?.toString() ?? "NOT_FOUND";

  // --- 2/3. createCPU simulation ---
  const createTx = { from: PUBLISH_WALLET, to: FACTORY, data: createCpuData, value: "0x0" };
  report.createCpu_baseline = await ethCall(createTx);

  if (allowanceSlot !== null) {
    const inner = mapSlot(PUBLISH_WALLET, allowanceSlot);
    const factoryAllowanceSlot = keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [FACTORY, BigInt(inner)]));
    const override = {
      [BEM]: {
        stateDiff: {
          [publishBalanceSlot]: u256(10_000_000_000n), // 100 BEM
          [factoryAllowanceSlot]: u256(10_000_000_000n)
        }
      }
    };
    report.createCpu_withBemOverrides = await ethCall(createTx, override);

    // --- 4. gas estimate under the same overrides ---
    try {
      const gas = await client.request({ method: "eth_estimateGas", params: [createTx, "latest", override] });
      report.createCpu_gasEstimate = parseInt(gas, 16);
    } catch (err) {
      report.createCpu_gasEstimate = { error: String(err?.shortMessage ?? "").slice(0, 200), data: err?.cause?.data ?? err?.data ?? null };
    }
  }

  // --- 5. mint(0,2) on Darwin's Transistors: baseline vs overridden ---
  const mintData = toFunctionSelector("mint(uint256,uint256)") + u256(0n) + u256(2n);
  const mintTx = { from: PUBLISH_WALLET, to: DARWIN_TRANSISTORS, data: mintData, value: "0x0" };
  report.darwinMint_baseline = await ethCall(mintTx);

  if (allowanceSlot !== null) {
    const inner = mapSlot(PUBLISH_WALLET, allowanceSlot);
    const darwinAllowanceSlot = keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [DARWIN_TRANSISTORS, BigInt(inner)]));
    const override = {
      [BEM]: {
        stateDiff: {
          [publishBalanceSlot]: u256(10_000_000_000n),
          [darwinAllowanceSlot]: u256(10_000_000_000n)
        }
      }
    };
    report.darwinMint_withBemOverrides = await ethCall(mintTx, override);
    try {
      const gas = await client.request({ method: "eth_estimateGas", params: [mintTx, "latest", override] });
      report.darwinMint_gasEstimate = parseInt(gas, 16);
    } catch (err) {
      report.darwinMint_gasEstimate = { error: String(err?.shortMessage ?? "").slice(0, 200) };
    }
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("FAILED", e); process.exit(1); });
