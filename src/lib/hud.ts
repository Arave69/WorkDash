export function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n)));
}

export function ringDashOffset(pct: number, circumference: number): number {
  return circumference * (1 - clampPct(pct) / 100);
}
