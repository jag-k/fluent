/**
 * Claude Code `Stop` hook (.claude/settings.json): before an agent finishes, run the fast checks
 * (`lefthook run agent-check`: format, lint, typecheck, unit tests) and, if they fail, block the stop
 * with the output so the agent fixes it.
 *
 * Claude Code blocks only on exit code 2 (stderr goes to the agent); lefthook exits 1, hence this
 * wrapper. Nothing changed in the working tree: nothing to check. `stop_hook_active` (the agent
 * already continued once because of this hook): report but don't block again, so a check the agent
 * can't fix never loops.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

let stopHookActive = false;
try {
  const input = readFileSync(0, "utf8");
  stopHookActive = Boolean((JSON.parse(input || "{}") as { stop_hook_active?: boolean }).stop_hook_active);
} catch (error) {
  console.error("[agent-check] hook input is not JSON:", error instanceof Error ? error.message : String(error));
}

const changes = spawnSync("git", ["status", "--porcelain"], { encoding: "utf8" });
if (!changes.stdout.trim()) process.exit(0);

const run = spawnSync("pnpm", ["exec", "lefthook", "run", "agent-check", "--no-tty"], { encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } });
if (run.status === 0) process.exit(0);

// oxlint-disable-next-line no-control-regex -- strips ANSI colours (ESC sequences) for the agent
const ansi = /\u001b\[[0-9;]*m/g;
const output = `${run.stdout}\n${run.stderr}`.replace(ansi, "").trim().slice(-6000);
console.error(`Project checks failed (pnpm exec lefthook run agent-check). Fix these before finishing:\n\n${output}`);
process.exit(stopHookActive ? 0 : 2);
