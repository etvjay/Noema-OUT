// Proposed Noema artifact, NOT an official TapeOut standard. Factory provenance: WAIVED (not PASS).
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths({ projects: ["./tsconfig.json", "../capsule-replay/tsconfig.json"] })],
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    exclude: ["node_modules/**"],
    testTimeout: 30000
  }
});
