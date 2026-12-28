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

/** A running clock: 754 → "12:34", 72046 → "20:00:46". */
export function fmtClock(sec: number): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(sec / 3600);
  const rest = `${two(Math.floor(sec / 60) % 60)}:${two(sec % 60)}`;
  return h ? `${h}:${rest}` : rest;
}

/** "1h30m", "45m" or "1.5h" → minutes. Null when it is not a time, or is under a minute. */
export function parseMinutes(text: string): number | null {
  const m = text.trim().match(/^(?:(\d+(?:\.\d+)?)h)?(?:(\d+)m)?$/);
  const minutes = m ? Math.round(Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) : 0;
  return minutes >= 1 ? minutes : null;
}

const inWords = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** "2026-12-28" → "Monday, 28 December 2026". */
export function longDay(day: string): string {
  return inWords.format(new Date(`${day}T12:00:00Z`));
}

/** What a day holds, in one line. Parts that are zero are left out. */
export function loggedSummary(finished: number, steps: number, minutes: number): string {
  const parts = [
    finished && `${finished} ${finished === 1 ? "task" : "tasks"} finished`,
    steps && `${steps} ${steps === 1 ? "step" : "steps"} done`,
    minutes && `${fmtMin(minutes)} logged`,
  ].filter(Boolean);
  return parts.length ? `${parts.join(", ")}.` : "Nothing was logged this day.";
}
