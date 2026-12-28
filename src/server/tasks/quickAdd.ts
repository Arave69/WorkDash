import { parseMinutes } from "@/lib/format";

const ESTIMATE = /\s~((?:\d+(?:\.\d+)?h)?(?:\d+m)?)$/;
const MAX_MIN = 24 * 60;

/** "Fix ETL ~1h30m" → { title: "Fix ETL", estimateMin: 90 }. Invalid estimates stay in the title. */
export function parseQuickAdd(input: string): { title: string; estimateMin: number | null } {
  const text = input.trim();
  const m = ` ${text}`.match(ESTIMATE);
  if (m && m[1]) {
    const minutes = parseMinutes(m[1]);
    const title = text.slice(0, text.length - (m[0].length - 1)).trim();
    if (!title) throw new Error("Task needs a title");
    if (minutes !== null && minutes <= MAX_MIN) return { title, estimateMin: minutes };
  }
  if (!text) throw new Error("Task needs a title");
  return { title: text, estimateMin: null };
}
