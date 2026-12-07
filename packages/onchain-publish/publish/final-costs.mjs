#!/usr/bin/env node
/**
 * Step 2d + Step 3 prep (read-only):
 *  a) Pin the exact native-OKB cost of Transistors.mint(0, n) with the wallet balance
 *     and the minted counter overridden (payment step reachable).
 *  b) Read nextId() on the evaluation processor (expected next circuitId).
 *  c) Simulate the real tapeout(AND netlist, 2, 1) from the fresh wallet with
 *     balance + ERC-1155 id-0 balance overridden, and estimate its gas.
 * All eth_call / eth_estimateGas with state overrides. Nothing signed or broadcast.
 */
import { createPublicClient, http, toFunctionSelector, keccak256, encodeAbiParameters } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const TRANSISTORS = "0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D";
const EVAL_PROCESSOR = "0x839bdd6fa7a66416a609a735e11de5411b98574e";
const FRESH_WALLET = "0xD8E03769d8620af7a11f485C48FC076Fc15cbf46";
const TAPEOUT_FEE = 1300000000000000n;
const AND_NETLIST = "0x0000000200000300000004000004"; // 14-byte, 2-NAND AND (phase2/and-circuit-netlist.json)

const client = createPublicClient({ transport: http(RPC_URL) });
const u256 = (v) => BigInt(v).toString(16).padStart(64, "0");

function erc7201BaseSlot(namespaceId) {
  const idHash = keccak256(new TextEncoder().encode(namespaceId));
  const encoded = "0x" + (BigInt(idHash) - 1n).toString(16).padStart(64, "0");
  return BigInt(keccak256(encoded)) & ~0xffn;
}
function balanceSlot1155(id, account) {
  const base = erc7201BaseSlot("openzeppelin.storage.ERC1155");
  const idKeySlot = keccak256(encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }], [BigInt(id), base]));
  return keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [account, BigInt(idKeySlot)]));
}

async function ethCall(params) {
  return client.request({ method: "eth_call", params });
}

async function main() {
  const report = { at: new Date().toISOString() };

  // (a) mint cost: override fresh-wallet OKB balance + minted counter below cap
  const walletFunded = { balance: "0x" + (10n ** 17n).toString(16) };
  const mintOverrides = {
    [FRESH_WALLET]: walletFunded,
    [TRANSISTORS]: { stateDiff: { ["0x" + (6).toString(16).padStart(64, "0")]: u256(99998n) } }
  };
  report.mintCostSweep = {};
  for (const [amount, value] of [[1, 0n], [1, 660000000000000n], [2, 660000000000000n], [2, 1320000000000000n], [2, 2640000000000000n]]) {
    const call = {
      from: FRESH_WALLET,
      to: TRANSISTORS,
      data: toFunctionSelector("mint(uint256,uint256)") + u256(0n) + u256(BigInt(amount)),
      value: "0x" + BigInt(value).toString(16)
    };
    try {
      const r = await ethCall([call, "latest", mintOverrides]);
      report.mintCostSweep[`mint(0,${amount})_value_${value}`] = { ok: true, result: r };
    } catch (err) {
      report.mintCostSweep[`mint(0,${amount})_value_${value}`] = {
        ok: false, data: err?.cause?.data ?? err?.data ?? null,
        details: String(err?.details ?? err?.message ?? "").slice(0, 160)
      };
    }
  }

  // (b) nextId on the processor
  const nextId = await ethCall([{ to: EVAL_PROCESSOR, data: toFunctionSelector("nextId()") }, "latest"]);
  report.nextCircuitId = BigInt(nextId).toString();

  // (c) full tapeout simulation + gas estimate, fresh wallet funded + 2 transistors id 0
  const tapeoutCalldata = toFunctionSelector("tapeout(bytes,uint32,uint32)") +
    u256(0x60n) + u256(2n) + u256(1n) +
    u256(14n) + AND_NETLIST.slice(2).padEnd(64, "0");
  const tapeoutOverrides = {
    [FRESH_WALLET]: { balance: "0x" + (10n ** 17n).toString(16) },
    [TRANSISTORS]: { stateDiff: { [balanceSlot1155(0n, FRESH_WALLET)]: u256(2n) } }
  };
  const tapeoutCall = { from: FRESH_WALLET, to: EVAL_PROCESSOR, data: tapeoutCalldata, value: "0x" + TAPEOUT_FEE.toString(16) };
  try {
    const r = await ethCall([tapeoutCall, "latest", tapeoutOverrides]);
    report.tapeoutSimulation = { ok: true, returnedCircuitId: BigInt(r).toString(), raw: r };
  } catch (err) {
    report.tapeoutSimulation = { ok: false, data: err?.cause?.data ?? err?.data ?? null, details: String(err?.details ?? err?.message ?? "").slice(0, 300) };
  }
  try {
    const gas = await client.request({ method: "eth_estimateGas", params: [tapeoutCall, "latest", tapeoutOverrides] });
    report.tapeoutGasEstimate = BigInt(gas).toString();
  } catch (err) {
    report.tapeoutGasEstimate = { error: String(err?.shortMessage ?? err?.message ?? "").slice(0, 200) };
  }

  // (c2) also estimate the mint gas the same way (in case cap were ever lifted)
  try {
    const gas = await client.request({
      method: "eth_estimateGas",
      params: [{ from: FRESH_WALLET, to: TRANSISTORS, data: toFunctionSelector("mint(uint256,uint256)") + u256(0n) + u256(2n), value: "0x" + (1320000000000000n).toString(16) }, "latest", mintOverrides]
    });
    report.mintGasEstimate = BigInt(gas).toString();
  } catch (err) {
    report.mintGasEstimate = { error: String(err?.shortMessage ?? err?.message ?? "").slice(0, 200) };
  }

  const gasPrice = await client.request({ method: "eth_gasPrice", params: [] });
  report.gasPriceWei = BigInt(gasPrice).toString();
  const block = await client.getBlockNumber();
  report.block = block.toString();

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("COSTS_FAILED", e); process.exit(1); });
