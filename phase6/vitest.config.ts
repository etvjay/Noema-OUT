// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { defineConfig } from "vitest/config";

// Offline suite. The live X Layer read lives in tests/live and runs with vitest.live.config.ts.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    exclude: ["node_modules/**", "tests/live/**"],
    testTimeout: 60000
  }
});
