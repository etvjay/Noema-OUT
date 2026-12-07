#!/usr/bin/env node
/**
 * Read-only X Layer probe for TAP-02's TAPEOUT_FEE and "transistor token" mechanism.
 *
 * Methods used: eth_chainId, eth_blockNumber, eth_getCode, eth_call only. No value is sent,
 * nothing is signed, nothing is broadcast. This script is purely exploratory: TAP-02 §6 does not
 * list a public getter for TAPEOUT_FEE or for any transistor-token contract, so this probes a list
 * of plausible function-name guesses (computed as real 4-byte selectors via viem's keccak256) and
 * records every result -- a revert, a return value, or "function does not exist" -- exactly as
 * observed. No result is invented or assumed; an empty/0x return for an unknown selector reads as
 * "no code path for this selector" unless the ABI decode genuinely succeeds.
 *
 * Run from phase2/: `node fee-resolution/probe-fee.mjs`
 */
import { createPublicClient, http, toFunctionSelector, decodeAbiParameters } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";

// Addresses under investigation, all read live from this repo's own prior findings
// (phase0/PHASE0.md, phase1/PHASE1.md, phase2/PHASE2.md, tapeout/docs/RESEARCH_LEDGER.md),
// re-verified here rather than assumed.
const ADDRESSES = {
  // The already-registered evaluation processor contract (circuit 1), used in Phase 1/2's live reads.
  evaluationProcessor: "0x839bdd6fa7a66416a609a735e11de5411b98574e",
  // X Layer circuit implementation behind the circuit beacon (TAP-10 Deployments, confirmed live
  // by tapeout/docs/RESEARCH_LEDGER.md's 2026-11-22 compatibility check).
  circuitImplementation: "0x977f217887E085D298Cb3819cDAD5A0ee35F29B2",
  // X Layer circuit beacon.
  circuitBeacon: "0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C",
  // X Layer processor factory proxy (live implementation 0x336e... per RESEARCH_LEDGER; WAIVED not PASS).
  processorFactory: "0x1f09DAeFA827f02CBb40967cc91b259763760761",
  // The "BEM" token RESEARCH_LEDGER found wired into the factory's 2026-11-08 upgrade (initializeV2).
  // This is a *factory*-level deploy/protocol-fee token, not confirmed to be TAP-02's circuit-level
  // "transistor token" -- probed here to settle whether it is the same thing or a different mechanism.
  bemTokenXLayer: "0x60e62efa9405d6873c5deabd4e6cc91c25363952"
};

// Candidate read-only function signatures. Each is a *guess*: TAP-02 §6 lists no getter for
// TAPEOUT_FEE or for any token used in the "transistor token" burn, so these are not drawn from a
// verified ABI -- they are the most likely public-constant / public-getter names a Solidity author
// would use, given TAP-02's own prose ("the constant TAPEOUT_FEE", "transistor tokens"). A
// selector that returns 3 (execution reverted) or resolves against a function that does not exist
// looks the same over JSON-RPC: both report as a revert with no further information, and this
// script records that distinction only when the RPC error text itself is informative.
const CANDIDATES = [
  "TAPEOUT_FEE()",
  "tapeoutFee()",
  "TAPE_OUT_FEE()",
  "FEE()",
  "fee()",
  "getFee()",
  "deployFee()",
  "DEPLOY_FEE()",
  "MAX_DEPLOY_FEE()",
  "MAX_PROTOCOL_FEE()",
  "MAX_MINT_PRICE()",
  "protocolFee()",
  "mintPrice()",
  "transistorToken()",
  "TRANSISTOR_TOKEN()",
  "transistorTokenAddress()",
  "gateToken()",
  "GATE_TOKEN()",
  "nandToken()",
  "tokenAddress()",
  "bem()",
  "BEM()",
  "transistorBalance(address)",
  "balanceOf(address)"
];

const client = createPublicClient({ transport: http(RPC_URL) });

function selectorFor(signature) {
  return toFunctionSelector(signature);
}

// `balanceOf(address)` and `transistorBalance(address)` take one address arg; every other
// candidate here is a bare 0-arg getter. For the 1-arg ones we probe with the zero address (no
// wallet/account is used or implied) just to see whether the function exists at all.
function calldataFor(signature) {
  const selector = selectorFor(signature);
  if (signature.includes("(address)")) {
    return selector + "0".repeat(64 - 40) + "0".repeat(40); // address(0) padded to 32 bytes
  }
  return selector;
}

async function rawCall(to, data) {
  try {
    const result = await client.request({
      method: "eth_call",
      params: [{ to, data }, "latest"]
    });
    return { ok: true, result };
  } catch (err) {
    const shortMessage = err?.shortMessage ?? err?.message ?? String(err);
    const details = err?.details ?? err?.cause?.details ?? undefined;
    return { ok: false, error: { shortMessage, details } };
  }
}

function decodeIfLooksLikeUint(hex) {
  if (!hex || hex === "0x") return undefined;
  try {
    const [value] = decodeAbiParameters([{ type: "uint256" }], hex);
    return value.toString();
  } catch {
    return undefined;
  }
}

async function main() {
  const chainIdHex = await client.request({ method: "eth_chainId", params: [] });
  const chainId = parseInt(chainIdHex, 16);
  const blockHex = await client.request({ method: "eth_blockNumber", params: [] });
  const blockNumber = parseInt(blockHex, 16);

  const codeChecks = {};
  for (const [name, addr] of Object.entries(ADDRESSES)) {
    const code = await client.request({ method: "eth_getCode", params: [addr, "latest"] });
    codeChecks[name] = { address: addr, hasCode: code !== "0x", codeLength: code === "0x" ? 0 : (code.length - 2) / 2 };
  }

  const probeTargets = ["evaluationProcessor", "circuitImplementation", "processorFactory", "bemTokenXLayer"];
  const results = {};
  for (const targetName of probeTargets) {
    const addr = ADDRESSES[targetName];
    results[targetName] = { address: addr, calls: {} };
    for (const signature of CANDIDATES) {
      const data = calldataFor(signature);
      const call = await rawCall(addr, data);
      const entry = { signature, selector: selectorFor(signature), data };
      if (call.ok) {
        entry.outcome = "RETURNED";
        entry.rawResult = call.result;
        const decoded = decodeIfLooksLikeUint(call.result);
        if (decoded !== undefined) entry.decodedUint256 = decoded;
      } else {
        entry.outcome = "REVERTED_OR_ERROR";
        entry.error = call.error;
      }
      results[targetName].calls[signature] = entry;
    }
  }

  // A bare-selector call to tapeout(bytes,uint32,uint32), value 0, no ABI-encoded args. Phase 2's
  // own `publish-dry-run.ts` already ran the fully-encoded version with a real AND netlist and
  // recorded "execution reverted: tapeout fee" (phase2/xlayer-live-result.json); this bare call is
  // a second, independent confirmation that the selector itself is live and fee-gated, without
  // depending on that script's encoder.
  const tapeoutSelector = "0x7bd3ac1d";
  const tapeoutDryRun = await rawCall(ADDRESSES.evaluationProcessor, tapeoutSelector);

  const output = {
    probeTimestamp: new Date().toISOString(),
    rpcUrl: RPC_URL,
    chainId,
    blockNumber,
    codeChecks,
    functionProbeResults: results,
    tapeoutBareSelectorCall: {
      note:
        "Calling just the 4-byte tapeout(bytes,uint32,uint32) selector with no ABI-encoded args, " +
        "value 0 -- expected to revert either on fee (TAP-02 says fee check is first) or on an ABI " +
        "decode/calldata-length issue inside the contract before reaching the fee check. Recorded " +
        "exactly as returned.",
      selector: tapeoutSelector,
      result: tapeoutDryRun
    }
  };

  console.log(JSON.stringify(output, null, 2));
}

main().catch((err) => {
  console.error("PROBE_FAILED", err);
  process.exit(1);
});
