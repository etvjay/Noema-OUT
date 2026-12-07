import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

/**
 * Config for the live, network-dependent X Layer read only. Separate from vitest.config.ts so
 * the default `npm test` stays deterministic and offline. Run with:
 *   npx vitest run --config vitest.live.config.ts
 */
export default defineConfig({
  plugins: [tsconfigPaths({ projects: ["./tsconfig.json"] })],
  test: {
    environment: "node",
    include: ["xlayer-live-read.test.ts"]
  }
});
