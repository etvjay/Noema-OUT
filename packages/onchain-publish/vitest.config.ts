import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths({ projects: ["./tsconfig.json", "../object-model/tsconfig.json"] })],
  test: {
    environment: "node",
    include: ["*.test.ts"],
    // xlayer-live-read.test.ts performs a real network call against X Layer mainnet. It is
    // deliberately excluded from the default `vitest run` / `npm test` (deterministic, offline)
    // suite; run it explicitly with `npx vitest run --config vitest.live.config.ts`.
    exclude: ["node_modules/**", "xlayer-live-read.test.ts"]
  }
});
