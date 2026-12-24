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
