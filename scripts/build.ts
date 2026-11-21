/** Builds every package with tsc, in dependency order, each `dist` cleaned first (a removed file leaves nothing behind). */
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const tsc = resolve(root, "node_modules/.bin/tsc");

for (const name of ["fluent", "fluent-hono", "fluent-kit"]) {
  const dir = resolve(root, "packages", name);
  rmSync(resolve(dir, "dist"), { recursive: true, force: true });
  execFileSync(tsc, ["-p", resolve(dir, "tsconfig.json")], { stdio: "inherit" });
  console.log(`built ${name}`);
}
