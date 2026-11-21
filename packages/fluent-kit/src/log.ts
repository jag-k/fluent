/**
 * No silent catch (repo rule): a caught error leaves a trace. The tools
 * are standalone (no plugin SDK), so a small local helper; `debug` lines
 * print only with `L10N_DEBUG=1`.
 */
export function logCaught(where: string, error: unknown, level: "warn" | "debug" = "warn"): void {
  if (level === "debug" && !process.env.L10N_DEBUG) return;
  console[level === "debug" ? "debug" : "warn"](`[l10n] ${where}:`, error instanceof Error ? error.message : error);
}
