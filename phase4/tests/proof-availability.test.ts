// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import type { Hex } from "viem";
import { ADDRESS, ERC1967_IMPLEMENTATION_SLOT, INPUT, OUTPUT } from "../src/constants";
import { loadGateInputs } from "../src/gate-inputs";
import { fileRef, readJson } from "../src/io";
import type { EthProofResponse } from "../src/mpt";
import { repoPath } from "../src/paths";
import {
  buildProofAvailability,
  summarizePinnedAttempts,
  verifyLatestProof,
  type PinnedVerification,
  type ProofAvailabilityReceipt,
  type ServedAttempt
} from "../src/proof";
import { loadProofLatest, loadRecheck, recordedProofFor, type ProofAttemptRecord } from "../src/rpc-evidence";

const saved = readJson<ProofAvailabilityReceipt>(repoPath(OUTPUT.proofAvailability));
const recheck = loadRecheck(repoPath(INPUT.rpcRecheck));
const latest = loadProofLatest(repoPath(INPUT.proofLatest));
const SLOT = ERC1967_IMPLEMENTATION_SLOT as Hex;
/** A block no recorded run used. The fixtures below do not depend on any recorded block number. */
const FIXTURE_BLOCK = "0x100";
const FACTORY_TARGET = "factory-implementation-slot";

/**
 * A served answer from the recorded latest-tag run, with the state root and value that two operators agree on for its
 * block. The pinned-block tests check this real answer against those values.
 */
const latestVerdict = verifyLatestProof(latest, SLOT);
const servedProof = latest.proofCalls.find((call) => call.result !== undefined);
const fixtureRoot = latestVerdict.stateRoots[0];
const fixtureValue = latestVerdict.values[0];
if (servedProof === undefined || servedProof.result === undefined || fixtureRoot === undefined || fixtureValue === undefined) {
  throw new Error("the recorded latest-tag evidence has no served proof to check");
}
const FIXTURE = {
  endpoint: servedProof.endpoint,
  operator: servedProof.operator,
  response: servedProof.result,
  root: fixtureRoot,
  value: fixtureValue
};

function flipLastNibble(hex: string): string {
  const last = hex.slice(-1);
  return `${hex.slice(0, -1)}${last === "0" ? "1" : "0"}`;
}

function attempt(overrides: Partial<ProofAttemptRecord>): ProofAttemptRecord {
  return {
    target: "factory-implementation-slot",
    address: ADDRESS.factoryProxy,
    slots: [ERC1967_IMPLEMENTATION_SLOT],
    requestedBlock: FIXTURE_BLOCK,
    endpoint: "rpc.xlayer.tech",
    operator: "OKX",
    status: "rpc-error",
    errorCode: -32601,
    errorMessage: "rpc method is not whitelisted",
    accountProofNodes: null,
    storageProofEntries: null,
    ...overrides
  };
}

/** A pinned-block attempt served by the endpoint that served the recorded latest-tag proof. */
function servedAttempt(response: EthProofResponse | null, overrides: Partial<ServedAttempt> = {}): ServedAttempt {
  return {
    ...attempt({ endpoint: FIXTURE.endpoint, operator: FIXTURE.operator, status: "served", errorCode: null, errorMessage: null }),
    response,
    ...overrides
  };
}

/** The recorded evidence, with one pinned factory attempt served by the fixture endpoint, and its eth_getProof answer. */
function withServedPinnedFactory(headerValue?: string): ProofAvailabilityReceipt {
  const fixture = structuredClone(recheck);
  const pinnedHex = fixture.pinned.hex.toLowerCase();
  const row = fixture.proofAttempts.find(
    (item) => item.target === FACTORY_TARGET && item.requestedBlock === pinnedHex && item.endpoint === FIXTURE.endpoint
  );
  if (row === undefined) {
    throw new Error(`no pinned factory attempt recorded for ${FIXTURE.endpoint}`);
  }
  row.status = "served";
  row.errorCode = null;
  row.errorMessage = null;
  row.accountProofNodes = FIXTURE.response.accountProof.length;
  row.storageProofEntries = FIXTURE.response.storageProof.length;
  fixture.calls.push({
    id: 10_000,
    endpoint: FIXTURE.endpoint,
    operator: FIXTURE.operator,
    method: "eth_getProof",
    params: [ADDRESS.factoryProxy, [ERC1967_IMPLEMENTATION_SLOT], pinnedHex],
    result: FIXTURE.response,
    ms: 1
  });
  if (headerValue !== undefined) {
    fixture.reads.headerAtPinned = { ...fixture.reads.headerAtPinned, value: headerValue };
  }
  return buildProofAvailability({
    recheck: fixture,
    latest,
    files: { rpcRecheck: fileRef(INPUT.rpcRecheck), proofLatest: fileRef(INPUT.proofLatest) },
    target: { address: ADDRESS.factoryProxy, slot: SLOT, what: "factory EIP-1967 implementation slot" }
  });
}

describe("proof availability", () => {
  it("matches a fresh build from the recorded evidence", () => {
    expect(loadGateInputs().proof).toEqual(saved);
  });

  it("adopts the pinned header and serves no proof at the pinned block", () => {
    expect(saved.pinnedBlock.number).toBe(recheck.pinned.block);
    expect(saved.pinnedBlock.hex).toBe(recheck.pinned.hex.toLowerCase());
    expect(saved.pinnedBlock.ruleCheck.match).toBe(true);
    expect(saved.pinnedBlock.header.adopted).toBe(true);
    expect(saved.pinnedBlock.proofAttempts).toBe(12);
    expect(saved.pinnedBlock.proofsServed).toBe(0);
  });

  it("labels every pinned target proof-unavailable, and none as proven", () => {
    const outcomes = saved.pinnedBlock.targets.map((target) => target.tap21Outcome);
    expect(outcomes.length).toBeGreaterThan(0);
    expect(outcomes.every((outcome) => outcome === "proof-unavailable")).toBe(true);
    expect(saved.pinnedBlock.targets.flatMap((target) => target.servedBy)).toEqual([]);
  });

  it("records no verified answer at the pinned block", () => {
    expect(saved.pinnedBlock.proofsVerified).toBe(0);
    expect(saved.pinnedBlock.targets.every((target) => target.verifiedBy.length === 0)).toBe(true);
  });

  it("keeps the latest-tag observation apart from the pinned block", () => {
    const { latestObservation } = saved;
    expect(latestObservation.tag).toBe("latest");
    expect(latestObservation.tap21Outcome).toBe("not-assigned");
    expect(latestObservation.verifiedBlocks.length).toBeGreaterThan(0);
    for (const block of latestObservation.verifiedBlocks) {
      expect(block).toBeGreaterThanOrEqual(latestObservation.window.from);
      expect(block).toBeLessThanOrEqual(latestObservation.window.to);
    }
  });

  it("verifies the served latest-tag proof against the state root two operators agree on", () => {
    const verdict = verifyLatestProof(latest, SLOT);
    expect(verdict.observation).toBe("verified-at-agreed-header");
    expect(verdict.verifiedBlocks).toEqual(saved.latestObservation.verifiedBlocks);
    expect(verdict.values).toEqual(["0x000000000000000000000000336e9f0f4c3fee7c8c803377e4dea00293f4ae2a"]);
  });

  it("does not report a proof as verified once its nodes stop hashing to the state root", () => {
    const tampered = structuredClone(latest);
    let changed = 0;
    for (const call of tampered.proofCalls) {
      const entry = call.result?.storageProof[0];
      if (entry === undefined) {
        continue;
      }
      const last = entry.proof.length - 1;
      const node = entry.proof[last];
      if (node !== undefined) {
        entry.proof[last] = flipLastNibble(node) as Hex;
        changed += 1;
      }
    }
    expect(changed).toBeGreaterThan(0);
    const verdict = verifyLatestProof(tampered, SLOT);
    expect(verdict.observation).toBe("served-unverified");
    expect(verdict.verifiedBlocks).toEqual([]);
  });

  it("treats nothing served at the pinned block as proof-unavailable", () => {
    const rows = [
      attempt({}),
      attempt({ endpoint: "xlayer.drpc.org", operator: "dRPC", errorCode: null, errorMessage: "First available state is 1" })
    ];
    const summary = summarizePinnedAttempts(rows, FIXTURE_BLOCK);
    expect(summary).toHaveLength(1);
    expect(summary[0]?.servedBy).toEqual([]);
    expect(summary[0]?.tap21Outcome).toBe("proof-unavailable");
    expect(summary[0]?.attempts).toHaveLength(2);
  });

  it("ignores attempts made for other blocks", () => {
    expect(summarizePinnedAttempts([attempt({ requestedBlock: "0x1" })], FIXTURE_BLOCK)).toEqual([]);
  });
});

describe("served pinned-block answers", () => {
  const verification: PinnedVerification = { stateRoot: FIXTURE.root, agreed: { [FACTORY_TARGET]: FIXTURE.value } };

  it("verifies a served answer against the adopted root, as an observation with no TAP-21 outcome", () => {
    const [row] = summarizePinnedAttempts([servedAttempt(FIXTURE.response)], FIXTURE_BLOCK, verification);
    expect(row?.observation).toBe("verified-at-agreed-header");
    expect(row?.verifiedBy).toEqual([FIXTURE.endpoint]);
    expect(row?.tap21Outcome).toBe("not-assigned");
  });

  it("treats an answer whose nodes no longer hash to the root as served-unverified", () => {
    const tampered = structuredClone(FIXTURE.response);
    const entry = tampered.storageProof[0];
    if (entry === undefined || entry.proof.length === 0) {
      throw new Error("the recorded answer has no storage proof to alter");
    }
    const last = entry.proof.length - 1;
    entry.proof[last] = flipLastNibble(entry.proof[last] ?? "0x") as Hex;
    const [row] = summarizePinnedAttempts([servedAttempt(tampered)], FIXTURE_BLOCK, verification);
    expect(row?.observation).toBe("served-unverified");
    expect(row?.verifiedBy).toEqual([]);
    expect(row?.tap21Outcome).toBe("proof-unavailable");
  });

  it("reports a verified value that differs from the agreed value", () => {
    const other = `0x${"0".repeat(63)}1`;
    const [row] = summarizePinnedAttempts([servedAttempt(FIXTURE.response)], FIXTURE_BLOCK, {
      stateRoot: FIXTURE.root,
      agreed: { [FACTORY_TARGET]: other }
    });
    expect(row?.observation).toBe("verified-value-differs");
    expect(row?.verifiedBy).toEqual([FIXTURE.endpoint]);
    expect(row?.tap21Outcome).toBe("not-assigned");
  });

  it("reports a verified answer as verified-no-agreed-value when no value is agreed", () => {
    const [row] = summarizePinnedAttempts([servedAttempt(FIXTURE.response)], FIXTURE_BLOCK, {
      stateRoot: FIXTURE.root,
      agreed: { [FACTORY_TARGET]: null }
    });
    expect(row?.observation).toBe("verified-no-agreed-value");
    expect(row?.tap21Outcome).toBe("not-assigned");
  });

  it("does not use an answer for a different address", () => {
    const elsewhere = { ...FIXTURE.response, address: "0x0000000000000000000000000000000000000001" as Hex };
    const [row] = summarizePinnedAttempts([servedAttempt(elsewhere)], FIXTURE_BLOCK, verification);
    expect(row?.observation).toBe("served-unverified");
  });

  it("checks nothing when the header is not adopted at the block", () => {
    const [row] = summarizePinnedAttempts([servedAttempt(FIXTURE.response)], FIXTURE_BLOCK, {
      stateRoot: null,
      agreed: { [FACTORY_TARGET]: FIXTURE.value }
    });
    expect(row?.observation).toBe("served-unverified");
    expect(row?.verifiedBy).toEqual([]);
  });

  it("does not count a served status when no proof was recorded", () => {
    const [row] = summarizePinnedAttempts([servedAttempt(null)], FIXTURE_BLOCK, verification);
    expect(row?.observation).toBe("served-unverified");
  });

  it("does not reuse a recorded answer for another endpoint, address, or block", () => {
    const fixture = structuredClone(recheck);
    const pinnedHex = fixture.pinned.hex.toLowerCase();
    fixture.calls.push({
      id: 10_000,
      endpoint: FIXTURE.endpoint,
      operator: FIXTURE.operator,
      method: "eth_getProof",
      params: [ADDRESS.factoryProxy, [ERC1967_IMPLEMENTATION_SLOT], pinnedHex],
      result: FIXTURE.response,
      ms: 1
    });
    expect(recordedProofFor(fixture, attempt({ endpoint: FIXTURE.endpoint, requestedBlock: pinnedHex }))).toEqual(FIXTURE.response);
    expect(recordedProofFor(fixture, attempt({ endpoint: "other.example", requestedBlock: pinnedHex }))).toBeNull();
    expect(recordedProofFor(fixture, attempt({ endpoint: FIXTURE.endpoint, requestedBlock: "0x1" }))).toBeNull();
    expect(
      recordedProofFor(
        fixture,
        attempt({ endpoint: FIXTURE.endpoint, requestedBlock: pinnedHex, address: "0x0000000000000000000000000000000000000002" })
      )
    ).toBeNull();
  });

  it("does not verify a served answer at the pinned block against the root of another block", () => {
    const receipt = withServedPinnedFactory();
    const factory = receipt.pinnedBlock.targets.find((item) => item.target === FACTORY_TARGET);
    expect(receipt.pinnedBlock.proofsServed).toBe(1);
    expect(receipt.pinnedBlock.proofsVerified).toBe(0);
    expect(factory?.observation).toBe("served-unverified");
    expect(factory?.tap21Outcome).toBe("proof-unavailable");
  });

  it("carries a served pinned answer into the receipt, given the root two operators agree on for the pinned block", () => {
    // The header value is synthetic: it places the served root at the pinned block, so the test exercises the wiring.
    const pinnedHex = recheck.pinned.hex.toLowerCase();
    const receipt = withServedPinnedFactory(`${pinnedHex}|${FIXTURE.root}|0x${"1".repeat(64)}`);
    const factory = receipt.pinnedBlock.targets.find((item) => item.target === FACTORY_TARGET);
    expect(factory?.observation).toBe("verified-at-agreed-header");
    expect(factory?.verifiedBy).toEqual([FIXTURE.endpoint]);
    expect(factory?.tap21Outcome).toBe("not-assigned");
    expect(receipt.pinnedBlock.proofsVerified).toBe(1);
    expect(receipt.allowedClaims.join(" ")).toContain("1 of 1 served attempts");
  });
});
