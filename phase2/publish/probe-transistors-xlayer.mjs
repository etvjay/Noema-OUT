#!/usr/bin/env node
/**
 * Step 2 (read-only): resolve how to acquire Transistors token id 0 on X Layer.
 *
 * The verified BNB Transistors implementation (0x4CAB2266bCbA1033E1784432cB01fF5DdFff0688,
 * behind beacon 0x5E74688d4c4F9a11b0d541Bdf3992B17830bE4D9, per BscScan) exposes a public,
 * non-payable `mint(uint256,uint256)` (selector 0x1b2ef1ca) whose bytecode pulls payment via
 * `transferFrom(msg.sender, transistors, amount)` on a hardcoded ERC-20 (BNB: BEM
 * 0x5ce033B2bFCa3Af30b3e8C8457DeaF776A8b695a), plus getters mintPrice()/supplyCap()/minted()/
 * creator()/protocolFee()/protocolWallet()/owed(address). `burnFrom` is gated "only circuits".
 *
 * This script checks the X Layer Transistors contract (proxy 0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D,
 * implementation 0x265bf10fab9ddec0ee0a649c6b9db845f1b9a06b) for the same interface and values,
 * and finds the hardcoded payment-token address in the X Layer implementation bytecode.
 * eth_call / eth_getCode only. Nothing signed, nothing broadcast.
 */
import { createPublicClient, http, toFunctionSelector } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const TRANSISTORS = "0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D";
const XLAYER_IMPL = "0x265bf10fab9ddec0ee0a649c6b9db845f1b9a06b";
const FRESH_WALLET = "0xD8E03769d8620af7a11f485C48FC076Fc15cbf46";
const BEM_XLAYER = "0x60e62efa9405d6873c5deabd4e6cc91c25363952";

const client = createPublicClient({ transport: http(RPC_URL) });

async function call(to, sig, argsHex = "") {
  const data = toFunctionSelector(sig) + argsHex;
  try {
    const result = await client.request({ method: "eth_call", params: [{ to, data }, "latest"] });
    return { ok: true, result };
  } catch (err) {
    return { ok: false, error: err?.shortMessage ?? String(err?.message ?? err).slice(0, 200) };
  }
}

const u256 = (v) => BigInt(v).toString(16).padStart(64, "0");

async function main() {
  const report = { at: new Date().toISOString(), rpcUrl: RPC_URL, transistors: TRANSISTORS, reads: {}, probes: {} };

  const block = await client.getBlockNumber();
  report.block = block.toString();

  // Named getters discovered from the verified BNB Transistors implementation
  const getters = [
    ["mintPrice", "mintPrice()"],
    ["supplyCap", "supplyCap()"],
    ["minted", "minted()"],
    ["creator", "creator()"],
    ["protocolFee", "protocolFee()"],
    ["protocolWallet", "protocolWallet()"],
  ];
  for (const [name, sig] of getters) {
    const r = await call(TRANSISTORS, sig);
    report.reads[name] = r.ok ? { raw: r.result, asBigInt: BigInt(r.result).toString() } : r;
  }

  report.reads.balanceOf_freshWallet_id0 = await call(TRANSISTORS, "balanceOf(address,uint256)", u256(FRESH_WALLET) + u256(0n));
  report.reads.uri_id0 = await call(TRANSISTORS, "uri(uint256)", u256(0n));
  report.reads.owed_freshWallet = await call(TRANSISTORS, "owed(address)", u256(FRESH_WALLET));

  // Unknown selectors found in the BNB implementation dispatch table; probe with no args.
  for (const sel of ["0x15f47f4f", "0x3bcce6c9", "0x46c922d1", "0x5f48772d", "0x65bcc02b", "0x66209277", "0x700ed104", "0x91254d67"]) {
    try {
      const result = await client.request({ method: "eth_call", params: [{ to: TRANSISTORS, data: sel }, "latest"] });
      report.probes[sel] = { ok: true, result };
    } catch (err) {
      report.probes[sel] = { ok: false, error: (err?.shortMessage ?? "").slice(0, 120) };
    }
  }

  // Implementation bytecode: same family as BNB? Which payment token is hardcoded?
  const xcode = await client.request({ method: "eth_getCode", params: [XLAYER_IMPL, "latest"] });
  report.implCodeLength = (xcode.length - 2) / 2;
  report.implHasMintSelector = xcode.includes("1b2ef1ca");
  report.implHasBurnSelector = xcode.includes("124d91e5");
  report.implHardcodesBEM_XLayer = xcode.toLowerCase().includes(BEM_XLAYER.slice(2).toLowerCase());

  // Extract PUSH20 address-looking literals for the report
  const addrs = new Set();
  for (let i = 2; i < xcode.length - 40; i += 2) {
    if (xcode.slice(i, i + 2) === "73") {
      addrs.add("0x" + xcode.slice(i + 2, i + 42));
    }
  }
  report.implPush20Literals = [...addrs];

  // Confirm the payment-token candidate is a real contract, and check its own mint surface
  for (const a of report.implPush20Literals) {
    try {
      const code = await client.request({ method: "eth_getCode", params: [a, "latest"] });
      report.probes[`code_at_${a}`] = { bytes: (code.length - 2) / 2 };
    } catch (e) {
      report.probes[`code_at_${a}`] = { error: "unreadable" };
    }
  }

  // Simulate mint(0, 2) from the fresh wallet with no funds: expect a payment/balance revert
  const mintArgs = u256(0n) + u256(2n);
  try {
    const r = await client.request({
      method: "eth_call",
      params: [{ from: FRESH_WALLET, to: TRANSISTORS, data: toFunctionSelector("mint(uint256,uint256)") + mintArgs }, "latest"]
    });
    report.mintSimulation_noFunds = { ok: true, result: r };
  } catch (err) {
    report.mintSimulation_noFunds = {
      ok: false,
      shortMessage: err?.shortMessage,
      data: err?.cause?.data ?? err?.data ?? null,
      details: String(err?.details ?? err?.message ?? "").slice(0, 300)
    };
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error("PROBE_FAILED", e); process.exit(1); });
