// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { defineConfig } from "vitest/config";

// Live suite: one read-only check against the public X Layer endpoints. Needs network access.
// Run with: npx vitest run --config vitest.live.config.ts
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/live/**/*.test.ts"],
    testTimeout: 120000
  }
});
