import { errorResult, toResult, type Result } from "./result";
import { watchWorker, type Runner } from "./session";

/** Runs before any setup or owner SQL: no files, URLs or extension loads, and no way to switch that back on. */
export const DUCKDB_PREAMBLE: string[] = [
  "SET enable_external_access = false",
  "SET autoinstall_known_extensions = false",
  "SET autoload_known_extensions = false",
  "SET lock_configuration = true",
];

const CAP = 200;

/** Preamble first (a failure throws before setup runs), then setup; a setup error is returned so the lab stays usable. */
export async function bootSql(conn: { query(sql: string): Promise<unknown> }, setupCode: string | null): Promise<string | undefined> {
  for (const s of DUCKDB_PREAMBLE) await conn.query(s);
  try {
    if (setupCode?.trim()) await conn.query(setupCode);
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

export type SqlLab = Runner;

/** DuckDB runs in its own worker (same-origin vendor files); only Arrow rows come back to this thread. */
export async function openSqlLab(setupCode: string | null, signal?: AbortSignal): Promise<SqlLab> {
  const duckdb = await import("@duckdb/duckdb-wasm");
  const base = new URL("/vendor/duckdb/", location.href).href;
  const bundle = await duckdb.selectBundle({
    mvp: { mainModule: `${base}duckdb-mvp.wasm`, mainWorker: `${base}duckdb-browser-mvp.worker.js` },
    eh: { mainModule: `${base}duckdb-eh.wasm`, mainWorker: `${base}duckdb-browser-eh.worker.js` },
  });
  const worker = new Worker(/* turbopackIgnore: true */ bundle.mainWorker!);
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  let stop!: (r: Result) => void;
  const stopped = new Promise<Result>((res) => (stop = res));
  let dead: string | null = null;
  // Stop or a crash: pending runs end with `why` (AsyncDuckDB drops pending requests on a worker error without settling them).
  const close = (why = "Stopped") => {
    if (dead) return;
    dead = why;
    stop(errorResult(why));
    worker.terminate();
    try {
      void Promise.resolve(db.terminate()).catch(() => {});
    } catch {
      // worker already gone
    }
  };
  const aborted = stopped.then((r) => Promise.reject(new Error(r.error)));
  aborted.catch(() => {});
  signal?.addEventListener("abort", () => close(), { once: true });
  if (signal?.aborted) close();
  watchWorker(worker, "SQL", close);
  // A terminated worker never answers, so every boot step races the Stop signal.
  const boot = async () => {
    await db.instantiate(bundle.mainModule);
    await db.open({ query: { castTimestampToDate: true, castDecimalToDouble: true } });
    const conn = await db.connect();
    return { conn, setupError: await bootSql(conn, setupCode) };
  };
  const booting = boot();
  booting.catch(() => {}); // a late failure after Stop is not an error
  try {
    const { conn, setupError } = await Promise.race([booting, aborted]);
    const run = async (sql: string): Promise<Result> => {
      try {
        const t = await conn.query(sql);
        const cols = t.schema.fields.map((_, i) => t.getChildAt(i));
        // DATE and (cast) TIMESTAMP columns arrive as epoch ms.
        const isDate = t.schema.fields.map((f) => String(f.type).startsWith("Date"));
        const cell = (v: unknown, i: number) => (isDate[i] && typeof v === "number" ? new Date(v) : v);
        const rows = Array.from({ length: Math.min(t.numRows, CAP + 1) }, (_, r) => cols.map((c, i) => cell(c?.get(r), i)));
        return toResult(t.schema.fields.map((f) => f.name), rows, CAP);
      } catch (e) {
        return errorResult(e);
      }
    };
    return { run: (sql) => Promise.race([run(sql), stopped]), close: () => close(), alive: () => dead === null, setupError };
  } catch (e) {
    close();
    throw e;
  }
}
