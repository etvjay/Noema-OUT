#!/usr/bin/env node
/**
 * Step 2b (read-only): pin down the Transistors mint/payment mechanism on X Layer,
 * now that mintPrice=0 and minted==supplyCap are known.
 *
 * 1. Dump proxy storage slots 0..15 and match them against known getter values.
 * 2. Opcode-aware PUSH20 scan of the X Layer implementation bytecode (find any
 *    hardcoded payment-token address; the naive byte scan produced junk).
 * 3. Simulate mint(0, 2) from the fresh wallet with the `minted` counter overridden
 *    below the cap, to observe what the payment step requires (native value?
 *    ERC-20 transferFrom on which token?) — purely an eth_call state override.
 */
import { createPublicClient, http, toFunctionSelector, keccak256, encodeAbiParameters } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const TRANSISTORS = "0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D";
const XLAYER_IMPL = "0x265bf10fab9ddec0ee0a649c6b9db845f1b9a06b";
const FRESH_WALLET = "0xD8E03769d8620af7a11f485C48FC076Fc15cbf46";
const BEM_XLAYER = "0x60e62efa9405d6873c5deabd4e6cc91c25363952";

const client = createPublicClient({ transport: http(RPC_URL) });
const u256 = (v) => BigInt(v).toString(16).padStart(64, "0");

// minimal opcode-aware PUSH20 scan
function push20Literals(code) {
  const out = [];
  let i = 2; // skip 0x
  while (i < code.length - 2) {
    const op = parseInt(code.slice(i, i + 2), 16);
    if (op >= 0x60 && op <= 0x7f) {
      const n = op - 0x5f;
      if (n === 20) out.push("0x" + code.slice(i + 2, i + 2 + 40));
      i += 2 + n * 2;
    } else {
      i += 2;
    }
  }
  return out;
}

async function main() {
  const report = { at: new Date().toISOString(), rpcUrl: RPC_URL };

  // 1. storage slots 0..15
  report.storage = {};
  for (let slot = 0; slot <= 15; slot++) {
    const v = await client.request({
      method: "eth_getStorageAt",
      params: [TRANSISTORS, "0x" + slot.toString(16), "latest"]
    });
    report.storage[slot] = v;
  }

  // 2. proper PUSH20 scan of implementation
  const code = await client.request({ method: "eth_getCode", params: [XLAYER_IMPL, "latest"] });
  report.implPush20 = push20Literals(code);
  report.implHardcodesBEM = code.toLowerCase().includes(BEM_XLAYER.slice(2).toLowerCase());
  for (const a of report.implPush20) {
    const c = await client.request({ method: "eth_getCode", params: [a, "latest"] });
    report[`codeBytes_at_${a}`] = (c.length - 2) / 2;
  }

  // 3. find the `minted` slot by matching value 100000 against the slot dump
  const candidates = Object.entries(report.storage)
    .filter(([, v]) => BigInt(v) === 100000n)
    .map(([s]) => Number(s));
  report.mintedSlotCandidates = candidates;

  // Simulate mint(0,2) with each candidate slot pushed down by 2 (so cap+2 headroom exists
  // if that slot is the `minted` counter). Watch what happens next.
  report.mintSimulations = [];
  for (const slot of candidates.length ? candidates : [null]) {
    const stateOverride = slot === null ? undefined : {
      [TRANSISTORS]: { stateDiff: { ["0x" + slot.toString(16).padStart(64, "0")]: "0x" + (99998n).toString(16).padStart(64, "0") } }
    };
    const call = {
      from: FRESH_WALLET,
      to: TRANSISTORS,
      data: toFunctionSelector("mint(uint256,uint256)") + u256(0n) + u256(2n),
      value: "0x0"
    };
    try {
      const params = [call, "latest"];
      if (stateOverride) params.push(stateOverride);
      const r = await client.request({ method: "eth_call", params });
      report.mintSimulations.push({ slotOverridden: slot, ok: true, result: r });
    } catch (err) {
      report.mintSimulations.push({
        slotOverridden: slot,
        ok: false,
        shortMessage: err?.shortMessage,
        data: err?.cause?.data ?? err?.data ?? null,
        details: String(err?.details ?? err?.message ?? "").slice(0, 300)
      });
    }
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("ANALYZE_FAILED", e); process.exit(1); });
