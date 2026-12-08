/** 90 → "1h30m", 45 → "45m", 120 → "2h". */
export function fmtMin(min: number): string {
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  return min % 60 ? `${h}h${min % 60}m` : `${h}h`;
}

/** Elapsed milliseconds → "just now", "5m ago", "3h ago", "2d ago". */
export function timeAgo(ms: number): string {
  const m = Math.floor(ms / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
}
