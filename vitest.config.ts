import { defineConfig } from "vitest/config";

const alias = { "@": new URL("./src", import.meta.url).pathname, "server-only": new URL("./tests/server-only.ts", import.meta.url).pathname };

export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["src/**/*.test.ts"] } },
      {
        resolve: { alias },
        // These share one real database, so files run one after another.
        test: { name: "database", include: ["tests/db/**/*.test.ts"], fileParallelism: false, testTimeout: 20_000 },
      },
    ],
  },
});
