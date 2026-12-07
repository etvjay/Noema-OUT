/**
 * Phase 1 X Layer read: a real read-only TapeOut adapter call against X Layer mainnet (chain 196).
 *
 * Reuses the existing read-only adapter pattern from tapeout/adapters/tapeout/ unmodified
 * (createHttpReadClient, createTapeOutReadClient, readTapeOutIdentity, evaluatePolicy) against the
 * verified evaluation circuit (processor 0x839bdd6fa7a66416a609a735e11de5411b98574e, circuit 1).
 *
 * This file performs eth_chainId / eth_getCode / eth_getStorageAt / eth_call / eth_blockNumber
 * reads only. It never signs, broadcasts, deploys, opens a container, or spends fees -- the
 * adapter it calls has no write method at all.
 *
 * RPC endpoint note: phase0/PHASE0.md §1.3 pins https://rpc.xlayer.tech as the primary X Layer
 * mainnet RPC. An earlier connectivity probe from this same sandbox using `curl` through its
 * forward egress proxy saw the TLS handshake complete and then time out with no HTTP response;
 * a later probe using this file's own `fetch`-based reachability check against the same host
 * succeeded. Both probes are recorded in RESEARCH_LEDGER-style form in PHASE1.md; this file does
 * not assume either behavior and always re-probes before reading, recording every attempt in
 * `attemptedEndpoints` so nothing is hidden regardless of which endpoint answers on a given run.
 *
 * IMPORTANT VERIFIED FINDING: this file's live read against the real deployed circuit found its
 * input/output behavior is NOT the AND gate this Phase 1 demo's own `circuit-evaluation.ts` /
 * `circuit-replay.ts` assume. The observed on-chain truth table for circuit 1 on the eval
 * processor is 0x00->0x00, 0x01->0x01, 0x02->0x01, 0x03->0x00 (XOR of the two input bits), not
 * 0x00->0x00, 0x01->0x00, 0x02->0x00, 0x03->0x01 (AND). No verified source (TAP-02, TAP-10, or
 * the adapter's own ABI comments) documents this circuit's gate netlist beyond its arity
 * (nIn=2, nOut=1, nState=0, gateCount=4), so there was no way to know this without executing the
 * live read -- which is exactly why Phase 1 requires it. See PHASE1.md §4/§5/§7 for the full
 * writeup and PHASE1-EXIT.md for how this affects the exit criteria.
 */
import { createHttpReadClient, evaluatePolicy, readTapeOutIdentity, EVALUATION_CIRCUIT } from "@tapeout/adapter";
import type { TapeOutIdentity } from "@tapeout/evidence-capsules";

export interface XLayerEndpointAttempt {
  rpcUrl: string;
  outcome: "REACHABLE" | "UNREACHABLE";
  detail: string;
}

export interface XLayerReadRequest {
  rpcUrl: string; // X Layer RPC endpoint actually used (read-only)
  chainId: number; // Expected chain: 196
  processorAddress: string; // Circuit processor address
  circuitId: number; // Circuit ID: 1 for EVAL_PROCESSOR
  input: string; // Packed 2-bit input (0x00-0x03)
}

export interface XLayerReadResult {
  state: "PASS" | "BLOCKED" | "FAIL";
  chainId: number | null;
  blockNumber: string | null; // decimal string; block the read was observed at (best-effort, same RPC call batch)
  processorAddress: string;
  circuitId: number;
  input: string;
  output: string | null;
  identity: TapeOutIdentity | null;
  timestamp: number;
  rpcUrlUsed?: string;
  attemptedEndpoints: XLayerEndpointAttempt[];
  reason?: string;
  // The adapter's `verdict` maps an output bit to ALLOW/BLOCK by caller declaration only; it is
  // never verified against the circuit's actual (unknown) netlist. This field states plainly that
  // this capsule's verdict is a declaration, not a verified fact, matching tapeout/adapters'
  // own "VERDICT_UNDECLARED" stance for an undeclared verdict.
  verdictVerified: false;
}

/**
 * X Layer configuration. Addresses and chain ID match the pinned record in phase0/PHASE0.md §1.3-1.4
 * and tapeout/adapters/tapeout/src/abi.ts (XLAYER_CHAIN_ID, XLAYER_FACTORY, EVALUATION_CIRCUIT).
 */
export const XLAYER_CONFIG = {
  chainId: 196,
  primaryRpcUrl: "https://rpc.xlayer.tech", // pinned primary endpoint (unreachable from this sandbox)
  fallbackRpcUrls: ["https://xlayerrpc.okx.com", "https://xlayer.drpc.org"],
  factory: "0x1f09daefa827f02cbb40967cc91b259763760761",
  factoryImplementation: "0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a",
  evalProcessor: EVALUATION_CIRCUIT.processor,
  evalCircuitId: EVALUATION_CIRCUIT.circuitId,
  evaluationCircuitArity: EVALUATION_CIRCUIT.arity
};

async function readBlockNumber(rpcUrl: string, timeoutMs: number): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }),
      signal: controller.signal
    });
    const body: unknown = await response.json();
    const result = (body as { result?: unknown }).result;
    return typeof result === "string" && /^0x[0-9a-fA-F]+$/.test(result) ? String(BigInt(result)) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function probeEndpoint(rpcUrl: string, timeoutMs: number): Promise<XLayerEndpointAttempt> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
      signal: controller.signal
    });
    const body: unknown = await response.json();
    const result = (body as { result?: unknown }).result;
    return { rpcUrl, outcome: "REACHABLE", detail: `eth_chainId -> ${String(result)}` };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { rpcUrl, outcome: "UNREACHABLE", detail: message };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Pick the first reachable RPC endpoint, trying the pinned primary endpoint first, then the
 * documented fallbacks in order. Records every attempt (host only; no credentials are ever in
 * these URLs) so the capsule and report can state exactly what was tried.
 */
export async function selectReachableEndpoint(
  candidates: string[],
  timeoutMs = 8000
): Promise<{ rpcUrl: string | null; attempts: XLayerEndpointAttempt[] }> {
  const attempts: XLayerEndpointAttempt[] = [];
  for (const rpcUrl of candidates) {
    const attempt = await probeEndpoint(rpcUrl, timeoutMs);
    attempts.push(attempt);
    if (attempt.outcome === "REACHABLE") {
      return { rpcUrl, attempts };
    }
  }
  return { rpcUrl: null, attempts };
}

/**
 * Execute the real read-only X Layer call: verify identity (chain ID, factory code, EIP-1967
 * implementation slot, processor address, circuit arity) via readTapeOutIdentity, then evaluate
 * the circuit via evaluatePolicy (processor.eval, an eth_call, never broadcast).
 */
export async function executeXLayerRead(input: string): Promise<XLayerReadResult> {
  const timestamp = Date.now();
  const { rpcUrl, attempts } = await selectReachableEndpoint([
    XLAYER_CONFIG.primaryRpcUrl,
    ...XLAYER_CONFIG.fallbackRpcUrls
  ]);

  if (rpcUrl === null) {
    return {
      state: "BLOCKED",
      chainId: null,
      blockNumber: null,
      processorAddress: XLAYER_CONFIG.evalProcessor,
      circuitId: XLAYER_CONFIG.evalCircuitId,
      input,
      output: null,
      identity: null,
      timestamp,
      attemptedEndpoints: attempts,
      reason: "NO_REACHABLE_RPC_ENDPOINT",
      verdictVerified: false
    };
  }

  const blockNumber = await readBlockNumber(rpcUrl, 8000);
  const client = createHttpReadClient(rpcUrl);

  const identityResult = await readTapeOutIdentity({ client, circuit: EVALUATION_CIRCUIT });
  if (identityResult.state !== "PASS") {
    return {
      state: identityResult.state,
      chainId: null,
      blockNumber,
      processorAddress: XLAYER_CONFIG.evalProcessor,
      circuitId: XLAYER_CONFIG.evalCircuitId,
      input,
      output: null,
      identity: null,
      timestamp,
      rpcUrlUsed: rpcUrl,
      attemptedEndpoints: attempts,
      reason: identityResult.reason,
      verdictVerified: false
    };
  }

  // The verdict declared here (output bit 1 = ALLOW) is this Phase 1 record's own policy
  // declaration, same as the adapter's own PolicyDeclaration type requires. It is NOT verified
  // against the circuit's actual netlist -- see the file-level comment for the observed truth
  // table, which is XOR, not the AND this Phase 1 demo's mandate circuit assumes.
  const evaluation = await evaluatePolicy({
    client,
    declaration: {
      policyRef: "policy:phase1-mandate-circuit",
      inputSchemaRef: "schema:phase1-mandate-inputs",
      verdict: { equivalentOutput: 1 }
    },
    input
  });

  return {
    state: evaluation.state,
    chainId: identityResult.identity.chainId,
    blockNumber,
    processorAddress: XLAYER_CONFIG.evalProcessor,
    circuitId: XLAYER_CONFIG.evalCircuitId,
    input,
    output: evaluation.observedOutput,
    identity: evaluation.identity,
    timestamp,
    rpcUrlUsed: rpcUrl,
    attemptedEndpoints: attempts,
    verdictVerified: false,
    ...(evaluation.reason === null ? {} : { reason: evaluation.reason })
  };
}

/**
 * Documentation: Phase 1 X Layer read scope
 *
 * Per phase0/PHASE1-ENTRY.md §6, the Phase 1 read is READ-ONLY ONLY.
 *
 * ALLOWED operations (all eth_call / eth_getCode / eth_getStorageAt / eth_chainId reads):
 * - eth_chainId: verify chain 196 (X Layer) -- via readTapeOutIdentity
 * - eth_getCode: verify factory and processor contracts have code -- via readTapeOutIdentity
 * - eth_getStorageAt: verify EIP-1967 implementation slot -- via readTapeOutIdentity
 * - eth_call to factory.cpuAt(0): verify processor address -- via readTapeOutIdentity
 * - eth_call to processor.circuitInfo(1): verify circuit arity -- via readTapeOutIdentity
 * - eth_call to processor.eval(circuitId, inputs): evaluate circuit -- via evaluatePolicy
 *
 * NOT ALLOWED (explicitly forbidden in Phase 1, and absent from the adapter entirely):
 * - Any write operation (transaction signing, broadcasting, fee spending)
 * - opener.accountOf or opener.isOpened calls (would require container state)
 * - eth_sendTransaction or eth_signTransaction
 * - Deployment or container opening
 *
 * PROVENANCE GATE:
 * Per phase0/PHASE0.md §1.5:
 * - Factory provenance gate is WAIVED, not PASS
 * - Waiver covers: factoryImplementationSourceVerification, factoryInitializerNumericSemantics
 * - Waiver does NOT authorize writes or any state mutation
 * - Every artifact must label: state="WAIVED", verified=false, scope="factory provenance only"
 */
