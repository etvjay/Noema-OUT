// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import { createReadOnlyRpc, READ_ONLY_METHODS } from "../src/rpc";
import { runReadOnlyCheck, type CheckResult, type ReadOnlyReceipt } from "../src/xlayer-readonly";
import {
  FAKE_BLOCK_TIME_SECONDS,
  fakeNetwork,
  FAKE_BLOCK_NUMBER,
  RECORDED_CHAIN,
  type FakeChain,
  type FakeNetworkOptions
} from "./support/fake-chain";

const ENDPOINTS = ["https://rpc.primary.test", "https://rpc.secondary.test"];
const NOW = new Date("2026-12-02T10:00:00.000Z");
const OTHER_ADDRESS = "0x1111111111111111111111111111111111111111";

async function runAgainst(chain: FakeChain, options: FakeNetworkOptions = {}) {
  const network = fakeNetwork(chain, options);
  const rpc = createReadOnlyRpc({ endpoints: ENDPOINTS, fetchImpl: network.fetchImpl });
  const receipt = await runReadOnlyCheck({ rpc, now: NOW });
  return { receipt, network };
}

function check(receipt: ReadOnlyReceipt, id: string): CheckResult {
  const found = receipt.checks.find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`no check named ${id}`);
  }
  return found;
}

describe("live read-only check against the recorded X Layer state", () => {
  it("passes every check when the endpoints return the recorded state", async () => {
    const { receipt } = await runAgainst(RECORDED_CHAIN);
    expect(receipt.overall).toBe("PASS");
    expect(receipt.checks.map((item) => [item.id, item.status])).toEqual([
      ["chain-id", "PASS"],
      ["factory-code", "PASS"],
      ["factory-implementation", "PASS"],
      ["processor-code", "PASS"],
      ["circuit-1-arity", "PASS"],
      ["circuit-1-truth-table", "PASS"]
    ]);
    expect(check(receipt, "circuit-1-truth-table").observed).toBe("0x00>0x00 0x01>0x01 0x02>0x01 0x03>0x00");
    expect(check(receipt, "factory-implementation").observed).toBe("0x336e9f0f4c3fee7c8c803377e4dea00293f4ae2a");
  });

  it("records the blocks, the chain time, and the endpoint hosts", async () => {
    const { receipt } = await runAgainst(RECORDED_CHAIN);
    expect(receipt.blocks).toEqual({
      before: String(FAKE_BLOCK_NUMBER),
      after: String(FAKE_BLOCK_NUMBER),
      timestampUtc: new Date(FAKE_BLOCK_TIME_SECONDS * 1000).toISOString()
    });
    expect(receipt.observedAtUtc).toBe("2026-12-02T10:00:00.000Z");
    expect(receipt.endpointHosts).toEqual(["rpc.primary.test", "rpc.secondary.test"]);
  });

  it("sends only read methods during a full run", async () => {
    const { receipt, network } = await runAgainst(RECORDED_CHAIN);
    expect(network.calls.length).toBeGreaterThan(10);
    for (const call of network.calls) {
      expect((READ_ONLY_METHODS as readonly string[]).includes(call.method)).toBe(true);
    }
    expect(receipt.methodsSent.every((method) => (READ_ONLY_METHODS as readonly string[]).includes(method))).toBe(true);
  });

  it("reports a changed factory implementation as DIFFERS and shows the address it found", async () => {
    const { receipt } = await runAgainst({
      ...RECORDED_CHAIN,
      implementationWord: `0x${"0".repeat(24)}${OTHER_ADDRESS.slice(2)}`
    });
    expect(check(receipt, "factory-implementation")).toMatchObject({
      status: "DIFFERS",
      observed: OTHER_ADDRESS,
      reason: "IMPLEMENTATION_DIFFERS_FROM_RECORDED"
    });
    expect(receipt.overall).toBe("DIFFERS");
  });

  it("reports a different chain id as FAIL", async () => {
    const { receipt } = await runAgainst({ ...RECORDED_CHAIN, chainId: 1 });
    expect(check(receipt, "chain-id")).toMatchObject({ status: "FAIL", reason: "CHAIN_ID_MISMATCH" });
    expect(receipt.overall).toBe("FAIL");
  });

  it("reports missing code at the factory as FAIL", async () => {
    const { receipt } = await runAgainst({ ...RECORDED_CHAIN, factoryCode: "0x" });
    expect(check(receipt, "factory-code")).toMatchObject({ status: "FAIL", reason: "NO_CODE_AT_FACTORY" });
    expect(receipt.overall).toBe("FAIL");
  });

  it("reports an AND-shaped truth table as DIFFERS and shows the table it read", async () => {
    const { receipt } = await runAgainst({
      ...RECORDED_CHAIN,
      truthTable: [
        [0, 0],
        [1, 0],
        [2, 0],
        [3, 1]
      ]
    });
    expect(check(receipt, "circuit-1-truth-table")).toMatchObject({
      status: "DIFFERS",
      observed: "0x00>0x00 0x01>0x00 0x02>0x00 0x03>0x01",
      reason: "TRUTH_TABLE_DIFFERS_FROM_RECORDED"
    });
    expect(check(receipt, "circuit-1-arity").status).toBe("PASS");
    expect(receipt.overall).toBe("DIFFERS");
  });

  it("reports a reverted eval as DIFFERS, not PASS", async () => {
    const { receipt } = await runAgainst({ ...RECORDED_CHAIN, revertingInputs: [1] });
    expect(check(receipt, "circuit-1-truth-table")).toMatchObject({ status: "DIFFERS", reason: "CALL_REVERTED" });
    expect(receipt.overall).toBe("DIFFERS");
  });

  it("reports a changed arity as DIFFERS", async () => {
    const { receipt } = await runAgainst({ ...RECORDED_CHAIN, arity: [2n, 1n, 0n, 5n] });
    expect(check(receipt, "circuit-1-arity")).toMatchObject({
      status: "DIFFERS",
      reason: "ARITY_DIFFERS_FROM_RECORDED"
    });
  });

  it("reports a malformed storage word as FAIL, not PASS", async () => {
    const { receipt } = await runAgainst({ ...RECORDED_CHAIN, implementationWord: `0x1${"0".repeat(63)}` });
    const implementation = check(receipt, "factory-implementation");
    expect(implementation.status).toBe("FAIL");
    expect(implementation.reason).toMatch(/^MALFORMED_RESULT/);
    expect(receipt.overall).toBe("FAIL");
  });

  it("marks every check UNAVAILABLE and stops after both endpoints fail", async () => {
    const { receipt, network } = await runAgainst(RECORDED_CHAIN, {
      down: ["rpc.primary.test", "rpc.secondary.test"]
    });
    expect(receipt.overall).toBe("UNAVAILABLE");
    expect(receipt.checks[0]).toMatchObject({ id: "chain-id", status: "UNAVAILABLE", reason: "NO_ENDPOINT_ANSWERED" });
    expect(
      receipt.checks.slice(1).every((item) => item.status === "UNAVAILABLE" && item.reason === "SKIPPED: no endpoint answered")
    ).toBe(true);
    expect(network.calls).toHaveLength(2);
    expect(receipt.blocks).toEqual({ before: null, after: null, timestampUtc: null });
  });

  it("still passes when the primary endpoint is down, and records the fallback", async () => {
    const { receipt } = await runAgainst(RECORDED_CHAIN, { down: ["rpc.primary.test"] });
    expect(receipt.overall).toBe("PASS");
    expect(receipt.endpointAttempts.some((attempt) => attempt.host === "rpc.primary.test" && attempt.outcome === "TRANSPORT_ERROR")).toBe(true);
    expect(receipt.endpointAttempts.some((attempt) => attempt.host === "rpc.secondary.test" && attempt.outcome === "OK")).toBe(true);
  });

  it("keeps full URLs out of the receipt and states what it does not claim", async () => {
    const { receipt } = await runAgainst(RECORDED_CHAIN);
    expect(JSON.stringify(receipt)).not.toContain("https://");
    expect(receipt.label).toContain("No signing");
    expect(receipt.notClaimed.length).toBeGreaterThanOrEqual(4);
  });
});
