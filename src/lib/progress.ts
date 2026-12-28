import { fmtMin } from "./format";

export const MAX_BLOCKS = 12;

type Input = { estimateMin: number | null; totalMin: number; steps: { text: string; doneAt: number | null }[] };

export type Progress =
  | { kind: "none" }
  | { kind: "steps"; done: number; open: number; next: string | null }
  | { kind: "time"; pct: number; overMin: number };

/** Steps win over time. */
export function progressOf({ estimateMin, totalMin, steps }: Input): Progress {
  if (steps.length) {
    const open = steps.filter((s) => s.doneAt === null);
    return { kind: "steps", done: steps.length - open.length, open: open.length, next: open[0]?.text ?? null };
  }
  if (!estimateMin || estimateMin < 0) return { kind: "none" };
  return { kind: "time", pct: Math.min(100, Math.round((totalMin / estimateMin) * 100)), overMin: Math.max(0, totalMin - estimateMin) };
}

/** The words beside the bar. Never a percentage. */
export function progressText(p: Exclude<Progress, { kind: "none" }>, totalMin: number, estimateMin: number | null): string {
  if (p.kind === "time") return p.overMin ? `${fmtMin(p.overMin)} over ${fmtMin(estimateMin!)}` : `${fmtMin(totalMin)} of ${fmtMin(estimateMin!)}`;
  const count = p.done + p.open;
  return `${p.done} done${p.next ? ` · next: ${p.next}` : ""}${count > MAX_BLOCKS ? ` · ${count} steps` : ""}`;
}
