import { defineConfig } from "vitest/config";

/** The packed packages, installed as a user installs them (`pnpm test:packages`): slow, so apart from `pnpm test`. */
export default defineConfig({
  test: { include: ["tests/packages.test.ts"], testTimeout: 300_000, hookTimeout: 300_000, fileParallelism: false },
});
