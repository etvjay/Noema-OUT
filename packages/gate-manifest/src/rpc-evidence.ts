// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Typed access to the recorded RPC evidence in phase4/evidence. Every value here was read by a read-only call.
import { readJson } from "./io";
import type { EthProofResponse } from "./mpt";

export interface RecheckEndpoint {
  name: string;
  operator: string;
  scheme: string;
  host: string;
}

export interface AgreedRead {
  state: string;
  value?: string;
  operators: number;
  perEndpoint: Array<{ endpoint: string; operator: string; value?: string; error: string | null }>;
}

export interface ProofAttemptRecord {
  target: string;
  address: string;
  slots: string[];
  requestedBlock: string;
  endpoint: string;
  operator: string;
  status: string;
  errorCode: number | null;
  errorMessage: string | null;
  accountProofNodes: number | null;
  storageProofEntries: number | null;
}

/** One JSON-RPC call in the recheck. The full result is kept, so a served eth_getProof answer can be checked. */
export interface RecheckCall {
  id: number;
  endpoint: string;
  operator: string;
  method: string;
  params: unknown[];
  httpStatus?: number;
  error?: { code: number; message: string };
  transportError?: string;
  nonJson?: string;
  result?: unknown;
  ms: number;
}

export interface RecheckOutput {
  schemaVersion: string;
  label: string;
  runAt: string;
  chainId: number;
  method: string;
  endpoints: RecheckEndpoint[];
  heads: Record<string, { chainId: number; head: number }>;
  operatorHeads: Record<string, number>;
  pinned: { block: number; hex: string; lag: number; q: number; configuredOperators: number; maxPinLag: number; rule: string };
  selectorCheck: Record<string, { declared: string; computed: string; match: boolean }>;
  reads: {
    headerAtPinned: AgreedRead;
    factoryImplementationSlot: AgreedRead;
    factoryOwner: AgreedRead;
    factoryIsSealed: AgreedRead;
    processorCodeHash: AgreedRead;
    processorBeaconSlot: AgreedRead;
    beaconCodeHash: AgreedRead;
    beaconOwnerSlot0: AgreedRead;
    beaconImplementationSlot1: AgreedRead;
    siteStoreImplementationSlot: AgreedRead;
    historical: Array<{ label: string; block: number; factoryImplementationSlot: AgreedRead }>;
    upgradeReceipt: AgreedRead;
    deployReceipt: AgreedRead;
    upgradedLogs: AgreedRead;
  };
  proofAttempts: ProofAttemptRecord[];
  offChain: { sourcify: unknown };
  calls: RecheckCall[];
}

export interface SourcifyCall {
  id: string;
  scheme: string;
  host: string;
  path: string;
  httpStatus: number | null;
  error: string | null;
  bodyBytes: number | null;
  chain196Listed: boolean | null;
}

export interface SourcifyRecheck {
  schemaVersion: string;
  runAt: string;
  chainId: number;
  address: string;
  calls: SourcifyCall[];
}

export interface ProofLatestWindow {
  from: number;
  to: number;
  size: number;
  limit: number;
  fetched: boolean;
}

export interface ProofLatestEvidence {
  schemaVersion: string;
  runAt: string;
  chainId: number;
  proofTag: string;
  target: { address: string; slot: string; what: string };
  window: ProofLatestWindow;
  headsBefore: Record<string, number | null>;
  headsAfter: Record<string, number | null>;
  proofCalls: Array<{
    endpoint: string;
    operator: string;
    method: string;
    error?: { code: number; message: string };
    result?: import("./mpt").EthProofResponse;
  }>;
  headers: Array<{ block: number; endpoint: string; operator: string; stateRoot: string | null; hash: string | null }>;
}

export function loadRecheck(absolutePath: string): RecheckOutput {
  const value = readJson<RecheckOutput>(absolutePath);
  if (value.schemaVersion !== "phase4-rpc-recheck/v1" || typeof value.reads !== "object") {
    throw new Error(`not a Phase 4 RPC recheck: ${absolutePath}`);
  }
  return value;
}

export function loadSourcify(absolutePath: string): SourcifyRecheck {
  const value = readJson<SourcifyRecheck>(absolutePath);
  if (value.schemaVersion !== "phase4-sourcify-recheck/v1") {
    throw new Error(`not a Phase 4 Sourcify recheck: ${absolutePath}`);
  }
  return value;
}

export function loadProofLatest(absolutePath: string): ProofLatestEvidence {
  const value = readJson<ProofLatestEvidence>(absolutePath);
  if (value.schemaVersion !== "phase4-proof-latest/v1") {
    throw new Error(`not a Phase 4 latest-tag proof record: ${absolutePath}`);
  }
  return value;
}

/** True when a recorded JSON-RPC result has the fields of an eth_getProof answer that the verifier reads. */
function isProofResponse(value: unknown): value is EthProofResponse {
  return (
    typeof value === "object" &&
    value !== null &&
    Array.isArray((value as { accountProof?: unknown }).accountProof) &&
    Array.isArray((value as { storageProof?: unknown }).storageProof)
  );
}

/**
 * The eth_getProof answer that the recheck kept for a served attempt, or null when none was kept. The match uses the
 * endpoint, address, slot, and block of the attempt, so one recorded answer is never used for another request.
 */
export function recordedProofFor(recheck: RecheckOutput, attempt: ProofAttemptRecord): EthProofResponse | null {
  for (const item of recheck.calls) {
    const [address, slots, block] = item.params;
    if (
      item.method === "eth_getProof" &&
      item.endpoint === attempt.endpoint &&
      typeof address === "string" &&
      address.toLowerCase() === attempt.address.toLowerCase() &&
      JSON.stringify(slots) === JSON.stringify(attempt.slots) &&
      block === attempt.requestedBlock &&
      isProofResponse(item.result)
    ) {
      return item.result;
    }
  }
  return null;
}

/** The 20-byte address in a 32-byte storage word, lowercase 0x-hex. */
export function addressOfWord(word: string): string {
  const hex = word.replace(/^0x/, "").padStart(64, "0");
  return `0x${hex.slice(-40).toLowerCase()}`;
}

/** The 32-byte word as a bigint. */
export function wordValue(word: string): bigint {
  return BigInt(word.startsWith("0x") ? word : `0x${word}`);
}

/** The read's value when at least two operators agreed on it, otherwise null. Lowercase. */
export function agreedValue(read: AgreedRead): string | null {
  if (read.state !== "agreed" || read.value === undefined || read.operators < 2) {
    return null;
  }
  return read.value.toLowerCase();
}

/** Fields of a header read recorded as "block|stateRoot|hash" (the order used by the recheck script). */
export interface HeaderFields {
  blockHex: string;
  stateRoot: string;
  hash: string;
}

export function parseHeaderValue(value: string): HeaderFields {
  const [blockHex, stateRoot, hash, ...rest] = value.split("|");
  if (blockHex === undefined || stateRoot === undefined || hash === undefined || rest.length > 0) {
    throw new Error(`malformed header value: ${value}`);
  }
  return { blockHex: blockHex.toLowerCase(), stateRoot: stateRoot.toLowerCase(), hash: hash.toLowerCase() };
}

/** Fields of a receipt read recorded as "status|block|from|to". `to` is null for a contract creation. */
export interface ReceiptFields {
  status: number;
  blockHex: string;
  from: string;
  to: string | null;
}

export function parseReceiptValue(value: string): ReceiptFields {
  const [status, blockHex, from, to, ...rest] = value.split("|");
  if (status === undefined || blockHex === undefined || from === undefined || to === undefined || rest.length > 0) {
    throw new Error(`malformed receipt value: ${value}`);
  }
  return { status: Number(status), blockHex: blockHex.toLowerCase(), from: from.toLowerCase(), to: to === "null" ? null : to.toLowerCase() };
}

/**
 * TAP-10 section 5.3: the pinned block is the Q-th highest operator head minus a fixed offset.
 * Q is the lesser of the quorum and the number of operators configured.
 */
export function pinnedFromHeads(operatorHeads: Record<string, number>, quorum: number, offset: number): number {
  const sorted = Object.values(operatorHeads).sort((a, b) => b - a);
  const q = Math.min(quorum, sorted.length);
  const rank = sorted[q - 1];
  if (rank === undefined) {
    throw new Error("no operator heads");
  }
  return rank - offset;
}
