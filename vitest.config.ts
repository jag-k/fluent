import { defineConfig } from "vitest/config";

export default defineConfig({
  // Tests run against the sources: the packages resolve to `src` through this condition.
  resolve: { conditions: ["@jag-k/source"] },
  ssr: { resolve: { conditions: ["@jag-k/source"] } },
  test: { include: ["packages/*/test/**/*.test.{ts,tsx}", "tests/skills.test.ts"] },
});
