// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Proof availability for the factory implementation slot. TAP-21 section 8.2 outcomes apply to a read at the TAP-10 pinned block:
// a read is proven only when a proof verifies against a header that two operators agree on (section 3). The latest-tag answer is
// kept apart as an observation, because the node does not state which block it used.
import type { Hex } from "viem";
import { PHASE4_LABEL, PIN_RULE } from "./constants";
import type { FileRef } from "./io";
import { verifySlotProof, type EthProofResponse } from "./mpt";
import {
  agreedValue,
  parseHeaderValue,
  pinnedFromHeads,
  recordedProofFor,
  type ProofAttemptRecord,
  type ProofLatestEvidence,
  type RecheckOutput
} from "./rpc-evidence";

/**
 * TAP-21 section 8.2 outcomes for a read at the pinned block. Only proof-unavailable and not-assigned are assigned here.
 * Proven and proof-mismatch need a verifier that meets TAP-21 (PHASE4.md section 6), so this module never assigns them.
 */
export type Tap21Outcome = "proof-unavailable" | "not-assigned";

export interface PinnedAttempt {
  endpoint: string;
  operator: string;
  status: string;
  errorCode: number | null;
  errorMessage: string | null;
}

/** What the served answers for one pinned target show. None of these is a TAP-21 outcome. */
export type PinnedObservation =
  | "not-served"
  | "served-unverified"
  | "verified-no-agreed-value"
  | "verified-at-agreed-header"
  | "verified-value-differs";

export interface PinnedTargetSummary {
  target: string;
  address: string;
  slots: string[];
  attempts: PinnedAttempt[];
  servedBy: string[];
  /** Endpoints whose served answer is for the requested address and verifies against the adopted state root. */
  verifiedBy: string[];
  observation: PinnedObservation;
  tap21Outcome: Tap21Outcome;
  detail: string;
}

/** A recorded attempt, with the eth_getProof answer that the recheck kept for it when one was served. */
export type ServedAttempt = ProofAttemptRecord & { response?: EthProofResponse | null };

/** What a served answer is checked against: the header that two operators agree on, and each target's agreed value. */
export interface PinnedVerification {
  /** The state root of the adopted pinned header, or null when it is not adopted. */
  stateRoot: Hex | null;
  /** Agreed value of each target's slot, keyed by target id. Null when no value is agreed. */
  agreed: Record<string, string | null>;
}

export type LatestObservation = "not-served" | "served-unverified" | "verified-at-agreed-header" | "conflicting-verified-values";

export interface LatestVerdict {
  observation: LatestObservation;
  servedBy: string[];
  agreedBlocks: number[];
  verifiedBlocks: number[];
  stateRoots: Hex[];
  values: Hex[];
  detail: string;
}

export interface ProofAvailabilityReceipt {
  schemaVersion: "phase4-proof-availability/v1";
  label: string;
  policy: string;
  inputs: { rpcRecheck: FileRef & { runAt: string }; proofLatest: FileRef & { runAt: string } };
  endpoints: Array<{ name: string; operator: string; scheme: string; host: string }>;
  target: { address: string; slot: string; what: string };
  pinnedBlock: {
    number: number;
    hex: string;
    ruleCheck: { operatorHeads: Record<string, number>; quorum: number; offset: number; computed: number; recorded: number; match: boolean };
    header: { adopted: boolean; operators: number; blockHex: string | null; stateRoot: string | null; hash: string | null; blockMatchesPinned: boolean };
    proofAttempts: number;
    proofsServed: number;
    proofsVerified: number;
    targets: PinnedTargetSummary[];
  };
  latestObservation: LatestVerdict & {
    tag: "latest";
    window: ProofLatestEvidence["window"];
    headsBefore: ProofLatestEvidence["headsBefore"];
    headsAfter: ProofLatestEvidence["headsAfter"];
    proofAttempts: number;
    tap21Outcome: "not-assigned";
  };
  allowedClaims: string[];
  disallowedClaims: string[];
}

interface TargetGroup {
  address: string;
  slots: string[];
  rows: ServedAttempt[];
}

/**
 * Groups the recorded attempts for one requested block by target, and checks each target's served answers against the
 * adopted state root and the agreed value. A target with no verified answer is proof-unavailable under TAP-21 section 8.2.
 */
export function summarizePinnedAttempts(
  attempts: readonly ServedAttempt[],
  block: string,
  verification: PinnedVerification = { stateRoot: null, agreed: {} }
): PinnedTargetSummary[] {
  const groups = new Map<string, TargetGroup>();
  for (const attempt of attempts) {
    if (attempt.requestedBlock !== block) {
      continue;
    }
    const group = groups.get(attempt.target) ?? { address: attempt.address.toLowerCase(), slots: attempt.slots, rows: [] };
    group.rows.push(attempt);
    groups.set(attempt.target, group);
  }
  return [...groups.entries()].map(([target, group]): PinnedTargetSummary => {
    const verdict = verifyPinnedTarget(group, target, verification);
    return {
      target,
      address: group.address,
      slots: group.slots,
      attempts: group.rows.map((row) => ({
        endpoint: row.endpoint,
        operator: row.operator,
        status: row.status,
        errorCode: row.errorCode,
        errorMessage: row.errorMessage
      })),
      servedBy: group.rows.filter((row) => row.status === "served").map((row) => row.endpoint),
      verifiedBy: verdict.verifiedBy,
      observation: verdict.observation,
      tap21Outcome: verdict.verifiedBy.length > 0 ? "not-assigned" : "proof-unavailable",
      detail: verdict.detail
    };
  });
}

/** The word a proof shows for the slot when it verifies against the state root, otherwise null. Malformed input is not a value. */
function provenWord(stateRoot: Hex, response: EthProofResponse, slot: Hex): Hex | null {
  try {
    const verdict = verifySlotProof(stateRoot, response, slot);
    if (!verdict.ok || verdict.value === null) {
      return null;
    }
    return `0x${verdict.value.toString(16).padStart(64, "0")}` as Hex;
  } catch {
    return null;
  }
}

/** Checks one target's served answers. An answer counts only when it is for the requested address and verifies against the adopted root. */
function verifyPinnedTarget(
  group: TargetGroup,
  target: string,
  verification: PinnedVerification
): { observation: PinnedObservation; verifiedBy: string[]; detail: string } {
  const served = group.rows.filter((row) => row.status === "served");
  if (served.length === 0) {
    return { observation: "not-served", verifiedBy: [], detail: "no endpoint served eth_getProof at this block" };
  }
  const slot = group.slots[0];
  const stateRoot = verification.stateRoot;
  if (stateRoot === null || slot === undefined) {
    return {
      observation: "served-unverified",
      verifiedBy: [],
      detail: "answers were served, but the header is not adopted at this block, so no state root checks them (TAP-21 section 3)"
    };
  }
  const verified: Array<{ endpoint: string; value: Hex }> = [];
  for (const row of served) {
    const response = row.response;
    if (response === undefined || response === null || String(response.address).toLowerCase() !== group.address) {
      continue;
    }
    const word = provenWord(stateRoot, response, slot as Hex);
    if (word !== null) {
      verified.push({ endpoint: row.endpoint, value: word });
    }
  }
  if (verified.length === 0) {
    return {
      observation: "served-unverified",
      verifiedBy: [],
      detail: "answers were served, but none verifies against the adopted state root"
    };
  }
  const verifiedBy = verified.map((item) => item.endpoint);
  const agreed = verification.agreed[target] ?? null;
  if (agreed === null) {
    return {
      observation: "verified-no-agreed-value",
      verifiedBy,
      detail: "a served answer verifies against the adopted state root, but no value is agreed for this slot to compare it with"
    };
  }
  const differing = [...new Set(verified.map((item) => item.value).filter((value) => value.toLowerCase() !== agreed.toLowerCase()))];
  if (differing.length > 0) {
    return {
      observation: "verified-value-differs",
      verifiedBy,
      detail: `a served answer verifies against the adopted state root, but its value (${differing.join(", ")}) differs from the agreed value (${agreed}). Recorded as an observation, not a TAP-21 proof-mismatch, because the verifier does not yet meet TAP-21 conformance`
    };
  }
  return {
    observation: "verified-at-agreed-header",
    verifiedBy,
    detail: `a served answer verifies against the state root that two operators agree on, and its value equals the agreed value (${agreed}). No TAP-21 outcome is assigned, because the verifier does not yet meet TAP-21 conformance`
  };
}

/**
 * Block number to the state roots that two operators agree on for that block. Agreement covers the header hash and
 * the state root together (TAP-10 section 5.2 agreement on the header).
 */
export function agreedRoots(evidence: ProofLatestEvidence): Map<number, Hex[]> {
  const byBlock = new Map<number, Map<string, Set<string>>>();
  for (const header of evidence.headers) {
    if (header.stateRoot === null || header.hash === null) {
      continue;
    }
    const key = `${header.hash.toLowerCase()}|${header.stateRoot.toLowerCase()}`;
    const byKey = byBlock.get(header.block) ?? new Map<string, Set<string>>();
    const operators = byKey.get(key) ?? new Set<string>();
    operators.add(header.operator);
    byKey.set(key, operators);
    byBlock.set(header.block, byKey);
  }
  const agreed = new Map<number, Hex[]>();
  for (const [block, byKey] of byBlock) {
    const roots: Hex[] = [];
    for (const [key, operators] of byKey) {
      const root = key.split("|")[1];
      if (operators.size >= 2 && root !== undefined) {
        roots.push(root as Hex);
      }
    }
    if (roots.length > 0) {
      agreed.set(block, roots);
    }
  }
  return agreed;
}

/**
 * Checks every served latest-tag answer against the state root of each window block that two operators agree on.
 * The node does not say which block it used, so the result describes the window and is not a TAP-21 outcome.
 */
export function verifyLatestProof(evidence: ProofLatestEvidence, slot: Hex): LatestVerdict {
  const served = evidence.proofCalls.flatMap((call) =>
    call.result === undefined ? [] : [{ endpoint: call.endpoint, response: call.result }]
  );
  const servedBy = served.map((item) => item.endpoint);
  const roots = agreedRoots(evidence);
  const agreedBlocks = [...roots.keys()].sort((a, b) => a - b);
  if (served.length === 0) {
    return {
      observation: "not-served",
      servedBy,
      agreedBlocks,
      verifiedBlocks: [],
      stateRoots: [],
      values: [],
      detail: "no endpoint served eth_getProof for the latest tag"
    };
  }
  const verifiedBlocks = new Set<number>();
  const stateRoots = new Set<Hex>();
  const values = new Set<Hex>();
  for (const item of served) {
    for (const block of agreedBlocks) {
      for (const root of roots.get(block) ?? []) {
        const word = provenWord(root, item.response, slot);
        if (word !== null) {
          verifiedBlocks.add(block);
          stateRoots.add(root);
          values.add(word);
        }
      }
    }
  }
  const verified = [...verifiedBlocks].sort((a, b) => a - b);
  if (verified.length === 0) {
    return {
      observation: "served-unverified",
      servedBy,
      agreedBlocks,
      verifiedBlocks: [],
      stateRoots: [],
      values: [],
      detail: `served proof verifies against no state root that two operators agree on (${agreedBlocks.length} agreed blocks in the window)`
    };
  }
  if (values.size > 1) {
    return {
      observation: "conflicting-verified-values",
      servedBy,
      agreedBlocks,
      verifiedBlocks: verified,
      stateRoots: [...stateRoots],
      values: [...values],
      detail: "verified answers show different values for the slot; no single value can be reported"
    };
  }
  return {
    observation: "verified-at-agreed-header",
    servedBy,
    agreedBlocks,
    verifiedBlocks: verified,
    stateRoots: [...stateRoots],
    values: [...values],
    detail: `served proof verifies against the state root that two operators agree on for block ${verified.join(", ")}`
  };
}

export interface ProofAvailabilityInput {
  recheck: RecheckOutput;
  latest: ProofLatestEvidence;
  files: { rpcRecheck: FileRef; proofLatest: FileRef };
  target: { address: string; slot: Hex; what: string };
}

/** Builds the proof-availability receipt from the recorded evidence. Makes no network calls. */
export function buildProofAvailability(input: ProofAvailabilityInput): ProofAvailabilityReceipt {
  const { recheck, latest, files, target } = input;
  const pinnedHex = recheck.pinned.hex.toLowerCase();
  const headerValue = agreedValue(recheck.reads.headerAtPinned);
  const header = headerValue === null ? null : parseHeaderValue(headerValue);
  const computed = pinnedFromHeads(recheck.operatorHeads, PIN_RULE.operatorQuorum, PIN_RULE.offset);
  const attemptsAtPinned = recheck.proofAttempts.filter((attempt) => attempt.requestedBlock === pinnedHex);
  const latestAttempts = recheck.proofAttempts.filter((attempt) => attempt.requestedBlock === "latest");
  const verdict = verifyLatestProof(latest, target.slot);
  const verification: PinnedVerification = {
    stateRoot: header !== null && header.blockHex === pinnedHex ? (header.stateRoot as Hex) : null,
    agreed: {
      "factory-implementation-slot": agreedValue(recheck.reads.factoryImplementationSlot),
      "site-store-implementation-slot": agreedValue(recheck.reads.siteStoreImplementationSlot),
      "processor-beacon-slot": agreedValue(recheck.reads.processorBeaconSlot),
      "beacon-implementation-slot": agreedValue(recheck.reads.beaconImplementationSlot1)
    }
  };
  const targets = summarizePinnedAttempts(
    recheck.proofAttempts.map((attempt) => ({ ...attempt, response: recordedProofFor(recheck, attempt) })),
    pinnedHex,
    verification
  );
  const servedAtPinned = attemptsAtPinned.filter((attempt) => attempt.status === "served").length;
  const verifiedAtPinned = targets.reduce((count, item) => count + item.verifiedBy.length, 0);
  const verifiedTargets = targets.filter((item) => item.verifiedBy.length > 0).map((item) => item.target);
  const adoptedClaim =
    verification.stateRoot !== null
      ? `At block ${recheck.pinned.block} the header is adopted: ${recheck.reads.headerAtPinned.operators} operators agree on state root ${header?.stateRoot ?? "(none)"} (TAP-21 section 3).`
      : `At block ${recheck.pinned.block} the header is not adopted, so no read at that block is proven (TAP-21 section 3).`;
  const latestClaim =
    verdict.observation === "verified-at-agreed-header"
      ? `The factory implementation slot at latest verifies against the state root that two operators agree on for block ${verdict.verifiedBlocks.join(", ")} (served by ${verdict.servedBy.join(", ")}). This describes the window, not the pinned block.`
      : `No latest-tag proof verified against an agreed header (observation: ${verdict.observation}).`;
  const pinnedClaim =
    servedAtPinned === 0
      ? `No endpoint served eth_getProof at block ${recheck.pinned.block} (${servedAtPinned} of ${attemptsAtPinned.length} attempts). Each pinned target is proof-unavailable under TAP-21 section 8.2.`
      : verifiedAtPinned === 0
        ? `${servedAtPinned} of ${attemptsAtPinned.length} attempts at block ${recheck.pinned.block} were served, and none verifies against the adopted state root. Each pinned target is proof-unavailable under TAP-21 section 8.2.`
        : `${verifiedAtPinned} of ${servedAtPinned} served attempts at block ${recheck.pinned.block} verify against the adopted state root (${verifiedTargets.join(", ")}). These are observations: no TAP-21 outcome is assigned while the verifier does not yet meet TAP-21 conformance.`;
  return {
    schemaVersion: "phase4-proof-availability/v1",
    label: PHASE4_LABEL,
    policy:
      "TAP-21 section 8.2: an outcome is proven only when a proof verifies against the header that two operators agree on, at the block of the read. Anything else is proof-unavailable; proof-mismatch needs a verified proof that contradicts the agreed answer.",
    inputs: {
      rpcRecheck: { ...input.files.rpcRecheck, runAt: recheck.runAt },
      proofLatest: { ...input.files.proofLatest, runAt: latest.runAt }
    },
    endpoints: recheck.endpoints.map((endpoint) => ({ name: endpoint.name, operator: endpoint.operator, scheme: endpoint.scheme, host: endpoint.host })),
    target: { address: target.address.toLowerCase(), slot: target.slot, what: target.what },
    pinnedBlock: {
      number: recheck.pinned.block,
      hex: pinnedHex,
      ruleCheck: {
        operatorHeads: recheck.operatorHeads,
        quorum: PIN_RULE.operatorQuorum,
        offset: PIN_RULE.offset,
        computed,
        recorded: recheck.pinned.block,
        match: computed === recheck.pinned.block
      },
      header: {
        adopted: header !== null,
        operators: recheck.reads.headerAtPinned.operators,
        blockHex: header?.blockHex ?? null,
        stateRoot: header?.stateRoot ?? null,
        hash: header?.hash ?? null,
        blockMatchesPinned: header !== null && header.blockHex === pinnedHex
      },
      proofAttempts: attemptsAtPinned.length,
      proofsServed: servedAtPinned,
      proofsVerified: verifiedAtPinned,
      targets
    },
    latestObservation: {
      ...verdict,
      tag: "latest",
      window: latest.window,
      headsBefore: latest.headsBefore,
      headsAfter: latest.headsAfter,
      proofAttempts: latestAttempts.length,
      tap21Outcome: "not-assigned"
    },
    allowedClaims: [adoptedClaim, pinnedClaim, latestClaim],
    disallowedClaims: [
      `Presenting any read at block ${recheck.pinned.block} as proof-verified (a TAP-21 proven outcome). This receipt assigns none.`,
      "Presenting the latest-tag observation as the proof for the pinned block.",
      "Presenting one operator's answer as proof-verified on its own: TAP-21 section 3 item 3 requires two operators for the state root."
    ]
  };
}
