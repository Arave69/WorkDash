export type Result = { columns: string[]; rows: unknown[][]; truncated: boolean; stdout?: string; error?: string };

export const toResult = (columns: string[], rows: unknown[][], cap = 200): Result => ({
  columns,
  rows: rows.slice(0, cap),
  truncated: rows.length > cap,
});

export const errorResult = (e: unknown, stdout?: string): Result => ({
  columns: [],
  rows: [],
  truncated: false,
  stdout,
  error: e instanceof Error ? e.message : String(e),
});

/** Display text for one cell. Values are only ever rendered as text, never as HTML. */
export function cellText(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    try {
      return JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? String(x) : x));
    } catch {
      return String(v);
    }
  }
  return String(v);
}

/** Plain-text table for the review prompt, cut to at most maxChars. */
export function resultSample(r: Result, maxChars = 4000): string {
  const lines = [
    ...(r.error ? [`Error: ${r.error}`] : []),
    ...(r.stdout ? [r.stdout.trimEnd()] : []),
    ...(r.columns.length ? [r.columns.join(" | "), ...r.rows.map((row) => row.map(cellText).join(" | "))] : []),
    ...(r.truncated ? ["(more rows not shown)"] : []),
  ];
  const text = lines.join("\n");
  const cut = "\n… (cut)";
  return text.length <= maxChars ? text : text.slice(0, maxChars - cut.length) + cut;
}
