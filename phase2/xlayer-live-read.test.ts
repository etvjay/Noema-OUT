/**
 * Live, network-dependent checks against X Layer mainnet (chain 196). Excluded from the default
 * offline `npm test` (see vitest.live.config.ts), same pattern as phase1/xlayer-live-read.test.ts.
 * Run explicitly with: npx vitest run --config vitest.live.config.ts
 *
 * Writes its results to xlayer-live-result.json so the exact observed outcome is checked in, not
 * just asserted in a test run that could pass or fail silently without a durable record.
 */
import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { runPhase2LiveChecks } from "./xlayer-live.js";

describe("Phase 2 live X Layer checks (read-only)", () => {
  it("re-confirms the deployed evaluation circuit's XOR truth table, and dry-runs the AND circuit's publication", async () => {
    const result = await runPhase2LiveChecks();
    writeFileSync(new URL("./xlayer-live-result.json", import.meta.url), JSON.stringify(result, null, 2) + "\n");

    if (result.rpcUrl === null) {
      // Recorded as BLOCKED (no reachable RPC), not silently skipped.
      expect(result.xorTruthTable).toEqual([]);
      return;
    }

    expect(result.chainId).toBe(196);
    expect(result.xorTruthTable.map((r) => r.output)).toEqual(["0x00", "0x01", "0x01", "0x00"]);
    expect(result.dryRun).not.toBeNull();
  }, 60_000);
});
