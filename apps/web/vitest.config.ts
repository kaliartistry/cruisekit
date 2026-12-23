import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // Freshness checks depend on today's date, so they run on their own:
    // pnpm --filter web test:price-freshness
    exclude: [...configDefaults.exclude, "**/*.freshness.test.ts"],
  },
});
