// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { describe, expect, it } from "vitest";
import { evalCalldata } from "../src/encoding";
import * as recorded from "../src/recorded";
import {
  createReadOnlyRpc,
  isReadOnlyMethod,
  MethodRefusedError,
  READ_ONLY_METHODS,
  RpcError,
  RpcUnavailableError
} from "../src/rpc";
import { fakeNetwork, RECORDED_CHAIN } from "./support/fake-chain";

const ENDPOINTS = ["https://rpc.primary.test", "https://rpc.secondary.test"];

describe("read-only JSON-RPC transport", () => {
  it("allows only the six read methods", () => {
    expect([...READ_ONLY_METHODS].sort()).toEqual([
      "eth_blockNumber",
      "eth_call",
      "eth_chainId",
      "eth_getBlockByNumber",
      "eth_getCode",
      "eth_getStorageAt"
    ]);
    expect(isReadOnlyMethod("eth_sendRawTransaction")).toBe(false);
  });

  it.each([
    "eth_sendRawTransaction",
    "eth_sendTransaction",
    "eth_signTransaction",
    "eth_sign",
    "personal_sign",
    "eth_accounts"
  ])("refuses %s before any request is sent", async (method) => {
    const network = fakeNetwork(RECORDED_CHAIN);
    const rpc = createReadOnlyRpc({ endpoints: ENDPOINTS, fetchImpl: network.fetchImpl });
    await expect(rpc.request(method, [])).rejects.toBeInstanceOf(MethodRefusedError);
    expect(network.calls).toHaveLength(0);
  });

  it("requires https endpoints and at least one endpoint", () => {
    expect(() => createReadOnlyRpc({ endpoints: ["http://rpc.primary.test"] })).toThrow(/https/);
    expect(() => createReadOnlyRpc({ endpoints: [] })).toThrow(/at least one/);
  });

  it("keeps only the host of each endpoint, never the path or query", () => {
    const rpc = createReadOnlyRpc({ endpoints: ["https://rpc.primary.test/v1/some-path?key=abc"] });
    expect(rpc.hosts).toEqual(["rpc.primary.test"]);
  });

  it("moves to the next endpoint after a network failure and records both attempts", async () => {
    const network = fakeNetwork(RECORDED_CHAIN, { down: ["rpc.primary.test"] });
    const rpc = createReadOnlyRpc({ endpoints: ENDPOINTS, fetchImpl: network.fetchImpl });
    await expect(rpc.request("eth_chainId", [])).resolves.toBe("0xc4");
    expect(rpc.attempts.map((attempt) => [attempt.host, attempt.outcome])).toEqual([
      ["rpc.primary.test", "TRANSPORT_ERROR"],
      ["rpc.secondary.test", "OK"]
    ]);
  });

  it("moves to the next endpoint after HTTP 429", async () => {
    const network = fakeNetwork(RECORDED_CHAIN, { rateLimited: ["rpc.primary.test"] });
    const rpc = createReadOnlyRpc({ endpoints: ENDPOINTS, fetchImpl: network.fetchImpl });
    await expect(rpc.request("eth_blockNumber", [])).resolves.toBe("0x49d9168");
    expect(rpc.attempts[0]).toMatchObject({ host: "rpc.primary.test", outcome: "TRANSPORT_ERROR", detail: "HTTP 429" });
  });

  it("does not move to another endpoint after a JSON-RPC error", async () => {
    const network = fakeNetwork({ ...RECORDED_CHAIN, revertingInputs: [1] });
    const rpc = createReadOnlyRpc({ endpoints: ENDPOINTS, fetchImpl: network.fetchImpl });
    const data = evalCalldata(recorded.EVAL_CIRCUIT_ID, 1);
    const reverted = rpc.request("eth_call", [{ to: recorded.EVAL_PROCESSOR, data }, "latest"]);
    await expect(reverted).rejects.toBeInstanceOf(RpcError);
    await expect(reverted).rejects.toMatchObject({ code: 3 });
    expect(network.calls).toHaveLength(1);
  });

  it("throws RpcUnavailableError after every endpoint fails", async () => {
    const network = fakeNetwork(RECORDED_CHAIN, { down: ["rpc.primary.test", "rpc.secondary.test"] });
    const rpc = createReadOnlyRpc({ endpoints: ENDPOINTS, fetchImpl: network.fetchImpl });
    await expect(rpc.request("eth_blockNumber", [])).rejects.toBeInstanceOf(RpcUnavailableError);
    expect(network.calls).toHaveLength(2);
  });
});
