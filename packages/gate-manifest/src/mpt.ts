// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Checks an eth_getProof response against a state root: the account leaf, then one storage slot.
// Merkle-Patricia rules: Ethereum yellow paper, appendix D. Node references are keccak256 of the node bytes when
// the node is 32 bytes or longer, and inline lists otherwise.
import { fromRlp, hexToBytes, keccak256, type Hex } from "viem";

/** A decoded RLP item: a byte string as 0x-hex, or a list of items. */
export type RlpItem = Hex | RlpItem[];

export interface AccountFields {
  nonce: bigint;
  balance: bigint;
  storageRoot: Hex;
  codeHash: Hex;
}

export interface StorageProofEntry {
  key: Hex;
  value: Hex;
  proof: Hex[];
}

/** The fields of an eth_getProof result that this module reads. */
export interface EthProofResponse {
  address: Hex;
  accountProof: Hex[];
  balance: Hex;
  codeHash: Hex;
  nonce: Hex;
  storageHash: Hex;
  storageProof: StorageProofEntry[];
}

export interface SlotVerdict {
  ok: boolean;
  value: bigint | null;
  reason: string;
}

type Ref = { kind: "hash"; hash: Hex } | { kind: "inline"; node: RlpItem };
type Step = { done: true; value: Hex | null } | { done: false; ref: Ref; offset: number };

const MAX_STEPS = 256;

export function decodeRlp(encoded: Hex): RlpItem {
  return fromRlp(encoded) as unknown as RlpItem;
}

function quantity(hex: Hex): bigint {
  return hex === "0x" ? 0n : BigInt(hex);
}

function nibblesOf(bytes: Uint8Array): number[] {
  const nibbles: number[] = [];
  for (const byte of bytes) {
    nibbles.push(byte >> 4, byte & 0x0f);
  }
  return nibbles;
}

function compactPath(encoded: Hex): { nibbles: number[]; isLeaf: boolean } {
  const [first, ...rest] = hexToBytes(encoded);
  if (first === undefined) {
    throw new Error("empty compact path");
  }
  const flag = first >> 4;
  if (flag > 3) {
    throw new Error(`invalid compact path flag ${flag}`);
  }
  const head = flag % 2 === 1 ? [first & 0x0f] : [];
  return { nibbles: [...head, ...nibblesOf(Uint8Array.from(rest))], isLeaf: flag >= 2 };
}

function refTo(item: RlpItem): Ref {
  return Array.isArray(item) ? { kind: "inline", node: item } : { kind: "hash", hash: item };
}

function branchStep(node: RlpItem[], path: number[], offset: number): Step {
  if (offset === path.length) {
    const value = node[16];
    return { done: true, value: typeof value === "string" && value !== "0x" ? value : null };
  }
  const nibble = path[offset];
  const child = nibble === undefined ? undefined : node[nibble];
  if (child === undefined || child === "0x") {
    return { done: true, value: null };
  }
  return { done: false, ref: refTo(child), offset: offset + 1 };
}

function pathStep(node: RlpItem[], path: number[], offset: number): Step {
  if (node.length !== 2) {
    throw new Error(`trie node has ${node.length} items`);
  }
  const [encodedPath, value] = node;
  if (typeof encodedPath !== "string" || value === undefined) {
    throw new Error("two-item trie node is malformed");
  }
  const { nibbles, isLeaf } = compactPath(encodedPath);
  if (!nibbles.every((nibble, i) => path[offset + i] === nibble)) {
    return { done: true, value: null };
  }
  const next = offset + nibbles.length;
  if (!isLeaf) {
    return { done: false, ref: refTo(value), offset: next };
  }
  if (typeof value !== "string") {
    throw new Error("leaf value is not a byte string");
  }
  if (next !== path.length) {
    return { done: true, value: null };
  }
  return { done: true, value: value === "0x" ? null : value };
}

/**
 * Walks a trie proof from `root` along `key`. Returns the leaf value, or null when the proof shows the key is absent.
 * Throws when a node does not hash to its reference, when the proof runs out, or when it has unused nodes.
 */
export function walkTrie(root: Hex, key: Uint8Array, proof: readonly Hex[]): Hex | null {
  const path = nibblesOf(key);
  let ref: Ref = { kind: "hash", hash: root };
  let offset = 0;
  let used = 0;
  for (let step = 0; step < MAX_STEPS; step += 1) {
    let node: RlpItem;
    if (ref.kind === "inline") {
      node = ref.node;
    } else {
      const raw = proof[used];
      if (raw === undefined) {
        throw new Error("proof ends before the key is resolved");
      }
      if (keccak256(raw).toLowerCase() !== ref.hash.toLowerCase()) {
        throw new Error("proof node does not hash to its reference");
      }
      used += 1;
      node = decodeRlp(raw);
    }
    if (!Array.isArray(node)) {
      throw new Error("trie node is not a list");
    }
    const next: Step = node.length === 17 ? branchStep(node, path, offset) : pathStep(node, path, offset);
    if (next.done) {
      if (used !== proof.length) {
        throw new Error("proof contains nodes the key does not use");
      }
      return next.value;
    }
    ref = next.ref;
    offset = next.offset;
  }
  throw new Error("trie walk did not finish");
}

/** The account at `address` under `stateRoot`, or null when the proof shows no such account. */
export function accountAt(stateRoot: Hex, address: Hex, accountProof: readonly Hex[]): AccountFields | null {
  const key = hexToBytes(keccak256(hexToBytes(address)));
  const leaf = walkTrie(stateRoot, key, accountProof);
  if (leaf === null) {
    return null;
  }
  const fields = decodeRlp(leaf);
  if (!Array.isArray(fields) || fields.length !== 4) {
    throw new Error("account leaf is not a four-field list");
  }
  const [nonce, balance, storageRoot, codeHash] = fields;
  if (typeof nonce !== "string" || typeof balance !== "string" || typeof storageRoot !== "string" || typeof codeHash !== "string") {
    throw new Error("account leaf fields are malformed");
  }
  return { nonce: quantity(nonce), balance: quantity(balance), storageRoot, codeHash };
}

/** The value of one storage slot under `storageRoot`. Zero when the proof shows the slot is empty. */
export function storageValueAt(storageRoot: Hex, slot: Hex, storageProof: readonly Hex[]): bigint {
  const slotWord = hexToBytes(`0x${slot.slice(2).padStart(64, "0")}`);
  const leaf = walkTrie(storageRoot, hexToBytes(keccak256(slotWord)), storageProof);
  if (leaf === null) {
    return 0n;
  }
  const decoded = decodeRlp(leaf);
  if (typeof decoded !== "string") {
    throw new Error("storage leaf is not a byte string");
  }
  return quantity(decoded);
}

/** Verifies the account and one storage slot of an eth_getProof response against a state root. */
export function verifySlotProof(stateRoot: Hex, response: EthProofResponse, slot: Hex): SlotVerdict {
  const account = accountAt(stateRoot, response.address, response.accountProof);
  if (account === null) {
    return { ok: false, value: null, reason: "account is not proven present at this state root" };
  }
  if (account.storageRoot.toLowerCase() !== response.storageHash.toLowerCase()) {
    return { ok: false, value: null, reason: "storageHash in the response differs from the proven storage root" };
  }
  if (account.codeHash.toLowerCase() !== response.codeHash.toLowerCase()) {
    return { ok: false, value: null, reason: "codeHash in the response differs from the proven account" };
  }
  if (account.nonce !== quantity(response.nonce) || account.balance !== quantity(response.balance)) {
    return { ok: false, value: null, reason: "nonce or balance in the response differs from the proven account" };
  }
  const entry = response.storageProof.find((item) => quantity(item.key) === quantity(slot));
  if (entry === undefined) {
    return { ok: false, value: null, reason: "response has no storage proof for the slot" };
  }
  const value = storageValueAt(account.storageRoot, slot, entry.proof);
  if (value !== quantity(entry.value)) {
    return { ok: false, value, reason: "proven storage value differs from the value in the response" };
  }
  return { ok: true, value, reason: "account and storage proofs verify against the state root" };
}
