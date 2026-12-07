#!/usr/bin/env node
/**
 * Angle (a): static bytecode analysis of the X Layer circuit implementation
 * (0x977f217887E085D298Cb3819cDAD5A0ee35F29B2), read-only (eth_getCode only).
 *
 * Looks for:
 *  - PUSH20 (0x73) opcodes followed by a 20-byte literal -- the standard way a Solidity contract
 *    embeds a constant/immutable address into its runtime bytecode (e.g. `constant address X = ...`
 *    or an immutable set in the constructor and inlined by the optimizer).
 *  - PUSH4 (0x63) opcodes followed by a 4-byte literal that matches a known ERC-20 selector
 *    (balanceOf, transfer, transferFrom, approve, totalSupply, name, symbol, decimals, Transfer
 *    event topic) -- the standard way a Solidity dispatcher or a low-level `.call` site encodes a
 *    call to an external token.
 *  - Any 20-byte run that LOOKS like an address (non-zero, not all-0xff) anywhere in the bytecode,
 *    regardless of surrounding opcode, as a looser secondary pass -- reported separately and
 *    labeled "unconfirmed opcode context" since this can have false positives (e.g. part of a
 *    PUSH32 constant, a jump table, metadata).
 *
 * This script does NOT guess an address. It only reports addresses/selectors that are literally
 * present in the fetched bytecode, with their byte offset, for manual/evidentiary follow-up.
 */
import { createPublicClient, http } from "viem";

const RPC_URL = process.env.TAPEOUT_RPC_URL ?? "https://rpc.xlayer.tech";
const CIRCUIT_IMPLEMENTATION = "0x977f217887E085D298Cb3819cDAD5A0ee35F29B2";
const CIRCUIT_BEACON = "0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C";
const EVALUATION_PROCESSOR = "0x839bdd6fa7a66416a609a735e11de5411b98574e";
const PROCESSOR_FACTORY = "0x1f09DAeFA827f02CBb40967cc91b259763760761";

const KNOWN_SELECTORS = {
  "70a08231": "balanceOf(address)",
  a9059cbb: "transfer(address,uint256)",
  "23b872dd": "transferFrom(address,address,uint256)",
  "095ea7b3": "approve(address,uint256)",
  dd62ed3e: "allowance(address,address)",
  "18160ddd": "totalSupply()",
  "06fdde03": "name()",
  "95d89b41": "symbol()",
  "313ce567": "decimals()",
  "42966c68": "burn(uint256)",
  "9dc29fac": "burn(address,uint256)",
  "79cc6790": "burnFrom(address,uint256)",
  "40c10f19": "mint(address,uint256)"
};
// keccak256("Transfer(address,address,uint256)") -- the ERC-20 Transfer event topic0, as a 32-byte
// constant a contract might push if it manually emits/checks for Transfer logs.
const TRANSFER_TOPIC0 = "ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

function hexToBytes(hex) {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16);
  return out;
}

function toHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function isZero(bytes) {
  return bytes.every((b) => b === 0);
}
function isAllOnes(bytes) {
  return bytes.every((b) => b === 0xff);
}

// Walk the bytecode as a simplistic EVM disassembler: only tracks PUSH1..PUSH32 (0x60-0x7f) to
// correctly skip over immediate data so we don't misinterpret push data as opcodes, and to find
// PUSH4/PUSH20 immediates specifically. Does not attempt full control-flow/jumpdest analysis.
function scanPushImmediates(bytes) {
  const push20Addrs = []; // { offset, address }
  const push4Selectors = []; // { offset, selector }
  const push32Matches = []; // { offset, value, label }

  let i = 0;
  while (i < bytes.length) {
    const op = bytes[i];
    if (op >= 0x60 && op <= 0x7f) {
      const len = op - 0x5f; // PUSH1=0x60 -> len 1 ... PUSH32=0x7f -> len 32
      const start = i + 1;
      const end = start + len;
      if (end <= bytes.length) {
        const imm = bytes.slice(start, end);
        if (len === 20 && !isZero(imm) && !isAllOnes(imm)) {
          push20Addrs.push({ offset: start, address: "0x" + toHex(imm) });
        }
        if (len === 4) {
          const sel = toHex(imm);
          if (KNOWN_SELECTORS[sel]) {
            push4Selectors.push({ offset: start, selector: "0x" + sel, name: KNOWN_SELECTORS[sel] });
          }
        }
        if (len === 32) {
          const hex = toHex(imm);
          if (hex === TRANSFER_TOPIC0) {
            push32Matches.push({ offset: start, value: "0x" + hex, label: "Transfer(address,address,uint256) topic0" });
          }
        }
      }
      i = end;
    } else {
      i += 1;
    }
  }
  return { push20Addrs, push4Selectors, push32Matches };
}

// Secondary, looser pass: slide a 20-byte window across every byte offset (not opcode-aligned) and
// report runs that look address-shaped. This WILL catch the PUSH20-aligned ones again (reported as
// duplicates, expected) plus anything embedded in non-push data (e.g. inside a PUSH32 constant, or
// swarm/ipfs metadata at the tail). Flagged as unconfirmed opcode context.
function scanRawAddressLikeRuns(bytes) {
  const found = [];
  for (let i = 0; i + 20 <= bytes.length; i++) {
    const window = bytes.slice(i, i + 20);
    if (isZero(window) || isAllOnes(window)) continue;
    // Heuristic: real addresses are high-entropy; require at least 8 distinct byte values in the
    // 20-byte window to cut down on false positives from repetitive non-address data.
    const distinct = new Set(window).size;
    if (distinct < 8) continue;
    found.push({ offset: i, address: "0x" + toHex(window) });
  }
  return found;
}

async function main() {
  const client = createPublicClient({ transport: http(RPC_URL) });
  const chainIdHex = await client.request({ method: "eth_chainId", params: [] });
  const blockHex = await client.request({ method: "eth_blockNumber", params: [] });

  const targets = {
    circuitImplementation: CIRCUIT_IMPLEMENTATION,
    circuitBeacon: CIRCUIT_BEACON,
    evaluationProcessor: EVALUATION_PROCESSOR,
    processorFactory: PROCESSOR_FACTORY
  };

  const report = {
    probeTimestamp: new Date().toISOString(),
    rpcUrl: RPC_URL,
    chainId: parseInt(chainIdHex, 16),
    blockNumber: parseInt(blockHex, 16),
    note:
      "Read-only eth_getCode only. push20Addrs/push4Selectors/push32Matches come from a PUSH-opcode-aware " +
      "scan (reliable). rawAddressLikeRuns come from an unaligned sliding-window scan over the same bytes " +
      "(unconfirmed opcode context -- may include false positives, e.g. parts of hash constants or metadata).",
    targets: {}
  };

  for (const [name, addr] of Object.entries(targets)) {
    const code = await client.request({ method: "eth_getCode", params: [addr, "latest"] });
    const bytes = hexToBytes(code);
    const codeLength = code === "0x" ? 0 : bytes.length;
    const { push20Addrs, push4Selectors, push32Matches } = scanPushImmediates(bytes);
    const rawAddressLikeRuns = scanRawAddressLikeRuns(bytes);
    report.targets[name] = {
      address: addr,
      codeLength,
      push20Addrs,
      push4Selectors,
      push32Matches,
      rawAddressLikeRunsCount: rawAddressLikeRuns.length,
      // Only keep unique addresses from the raw scan (dedupe sliding-window overlaps), capped so the
      // report stays readable; the full count is above.
      rawAddressLikeRunsSample: Array.from(new Set(rawAddressLikeRuns.map((r) => r.address))).slice(0, 50)
    };
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("BYTECODE_SCAN_FAILED", err);
  process.exit(1);
});
