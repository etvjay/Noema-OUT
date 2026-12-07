#!/usr/bin/env node
/**
 * Final 3-way verification that the "transistor token" tapeout() burns against is the
 * Transistors contract at 0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D (X Layer), found via
 * transistors()/transistorsContract() on the circuit implementation, cross-checked against
 * the verified BNB Circuits.sol source (bscscan.com/address/0x8E1D125Def6d3826C278299273a0760D47626068#code).
 *
 * Check 1 (shape): ERC-1155 (supportsInterface(0xd9b67a26) == true), not ERC-20. Done separately.
 * Check 2 (plausible balanceOf): balanceOf(dead, id) == 0 for id 0..3. Done separately.
 * Check 3 (this script): override the real OZ v5 ERC1155 namespaced-storage balance slot for
 * the probe account and show it changes the `required`-vs-`balance` outcome of tapeout()'s
 * custom error 0x03dee4c5, proving tapeout() actually reads from THIS contract's balance state.
 *
 * Read-only throughout: eth_call with stateDiff overrides only, no signing/broadcast.
 */
import { createPublicClient, http, keccak256, encodeAbiParameters, toFunctionSelector } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const EVALUATION_PROCESSOR = "0x839bdd6fa7a66416a609a735e11de5411b98574e";
const TRANSISTORS = "0xbe0eeE424C49d44592e4D498740F5B031Ef8e26D";
const DEAD = "0x000000000000000000000000000000000000dEaD";
const TAPEOUT_FEE = 1300000000000000n; // confirmed exact fee, FEE-RESOLUTION.md
const AND_NETLIST = "0x0000000200000300000004000004"; // nIn=2, nOut=1, 2-gate construction

const client = createPublicClient({ transport: http(RPC_URL) });

// OZ v5 ERC-7201 namespaced storage base slot for "openzeppelin.storage.ERC1155"
function erc7201BaseSlot(namespaceId) {
  const idHash = keccak256(new TextEncoder().encode(namespaceId));
  const idHashMinus1 = BigInt(idHash) - 1n;
  const encoded = "0x" + idHashMinus1.toString(16).padStart(64, "0");
  const hashed = keccak256(encoded);
  const masked = BigInt(hashed) & ~0xffn;
  return masked;
}

// mapping(uint256 id => mapping(address account => uint256)) _balances; is struct member 0
function balanceSlot(baseSlot, id, account) {
  const balancesMappingSlot = baseSlot; // member 0 of the struct
  const idKeySlot = keccak256(
    encodeAbiParameters(
      [{ type: "uint256" }, { type: "uint256" }],
      [id, balancesMappingSlot]
    )
  );
  const acctKeySlot = keccak256(
    encodeAbiParameters(
      [{ type: "address" }, { type: "uint256" }],
      [account, BigInt(idKeySlot)]
    )
  );
  return acctKeySlot;
}

function tapeoutCalldata() {
  const selector = toFunctionSelector("tapeout(bytes,uint32,uint32)");
  const nl = AND_NETLIST;
  // encode (bytes nl, uint32 nIn, uint32 nOut) manually to avoid pulling in abi machinery mismatches
  const nlBytes = nl.slice(2);
  const nlLenBytes = (nlBytes.length / 2);
  const nlPadded = nlBytes.padEnd(Math.ceil(nlBytes.length / 64) * 64, "0");
  const head =
    "0000000000000000000000000000000000000000000000000000000000000060" + // offset to bytes (3 words head: offset, nIn, nOut -> bytes at 0x60)
    "0000000000000000000000000000000000000000000000000000000000000002" + // nIn = 2
    "0000000000000000000000000000000000000000000000000000000000000001"; // nOut = 1
  const tail = nlLenBytes.toString(16).padStart(64, "0") + nlPadded;
  return selector + head + tail;
}

async function dryRunTapeout(stateOverride) {
  const data = tapeoutCalldata();
  const params = [
    { from: DEAD, to: EVALUATION_PROCESSOR, data, value: "0x" + TAPEOUT_FEE.toString(16) },
    "latest"
  ];
  if (stateOverride) params.push(stateOverride);
  try {
    const res = await client.request({ method: "eth_call", params });
    return { reverted: false, result: res };
  } catch (err) {
    // viem surfaces revert data in err.cause?.data or err.details
    const data = err?.cause?.data ?? err?.data ?? null;
    return { reverted: true, shortMessage: err?.shortMessage ?? err?.message, data };
  }
}

function decodeCustomError(errHex) {
  if (!errHex || !errHex.startsWith("0x03dee4c5")) return null;
  const body = errHex.slice(10);
  const words = body.match(/.{1,64}/g) ?? [];
  return {
    account: "0x" + words[0]?.slice(24),
    balance: words[1] ? BigInt("0x" + words[1]).toString() : undefined,
    required: words[2] ? BigInt("0x" + words[2]).toString() : undefined,
    rawWordCount: words.length
  };
}

async function main() {
  const report = { probeTimestamp: new Date().toISOString(), rpcUrl: RPC_URL, steps: [] };

  const baseSlot = erc7201BaseSlot("openzeppelin.storage.ERC1155");
  report.erc1155BaseSlot = "0x" + baseSlot.toString(16);

  // Baseline: no override
  const baseline = await dryRunTapeout(undefined);
  report.steps.push({ name: "baseline_no_override", ...baseline, decoded: decodeCustomError(baseline.data) });

  // Override id=0 and id=1 balance slots for DEAD to a large value, one at a time
  for (const id of [0n, 1n, 2n]) {
    const slot = balanceSlot(baseSlot, id, DEAD);
    const overrideValue = "0x" + (1000000n).toString(16).padStart(64, "0");
    const stateOverride = {
      [TRANSISTORS]: {
        stateDiff: {
          [slot]: overrideValue
        }
      }
    };
    const res = await dryRunTapeout(stateOverride);
    report.steps.push({
      name: `override_id_${id}_balance_to_1000000`,
      slot,
      ...res,
      decoded: decodeCustomError(res.data)
    });
  }

  // Sanity: confirm override mechanism itself works by reading balanceOf(DEAD, id) with same override
  const balSelector = toFunctionSelector("balanceOf(address,uint256)");
  for (const id of [0n, 1n]) {
    const slot = balanceSlot(baseSlot, id, DEAD);
    const overrideValue = "0x" + (1000000n).toString(16).padStart(64, "0");
    const data = balSelector + DEAD.slice(2).padStart(64, "0") + id.toString(16).padStart(64, "0");
    const stateOverride = { [TRANSISTORS]: { stateDiff: { [slot]: overrideValue } } };
    try {
      const res = await client.request({ method: "eth_call", params: [{ to: TRANSISTORS, data }, "latest", stateOverride] });
      report.steps.push({ name: `sanity_balanceOf_with_override_id_${id}`, result: res, decoded: BigInt(res).toString() });
    } catch (e) {
      report.steps.push({ name: `sanity_balanceOf_with_override_id_${id}`, error: e?.shortMessage ?? e?.message });
    }
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("VERIFY_FAILED", err);
  process.exit(1);
});
