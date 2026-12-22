import { expect, test } from "vitest";
import { relativePath, slashed } from "../src/files.js";

test("paths are /-separated whatever the system", () => {
  expect(slashed("src\\ui\\main.tsx")).toBe("src/ui/main.tsx");
  expect(slashed("src/ui/main.tsx")).toBe("src/ui/main.tsx");
  expect(relativePath("/app", "/app/src/ui/main.tsx")).toBe("src/ui/main.tsx");
});
