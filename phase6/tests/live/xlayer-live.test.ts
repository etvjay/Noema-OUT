// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
// Live suite. Needs network access to the public X Layer endpoints. Run with: npm run test:live
import { describe, expect, it } from "vitest";
import { XLAYER_ENDPOINTS } from "../../src/recorded";
import { READ_ONLY_METHODS, createReadOnlyRpc } from "../../src/rpc";
import { runReadOnlyCheck } from "../../src/xlayer-readonly";

describe("live read-only check against X Layer mainnet", () => {
  it("reads the chain and the TapeOut contracts without sending anything", async () => {
    const rpc = createReadOnlyRpc({ endpoints: XLAYER_ENDPOINTS, timeoutMs: 15_000 });
    const receipt = await runReadOnlyCheck({ rpc, now: new Date() });
    expect(receipt.checks.find((item) => item.id === "chain-id")?.status).toBe("PASS");
    expect(["PASS", "DIFFERS"]).toContain(receipt.overall);
    for (const method of receipt.methodsSent) {
      expect((READ_ONLY_METHODS as readonly string[]).includes(method)).toBe(true);
    }
  }, 120_000);
});
