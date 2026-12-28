import type Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export type Sqlite = InstanceType<typeof Database>;

export const DIR = path.join(process.cwd(), "drizzle");
const journal = JSON.parse(fs.readFileSync(path.join(DIR, "meta/_journal.json"), "utf8")) as {
  entries: { tag: string }[];
};
const migrationTags = journal.entries.map((e) => e.tag);

/** Full tag for a prefix like "0003"; throws if that migration does not exist yet. */
export function fullTag(prefix: string) {
  const tag = migrationTags.find((t) => t.startsWith(prefix));
  if (!tag) throw new Error(`No migration ${prefix}`);
  return tag;
}

export function runMigration(sqlite: Sqlite, prefix: string) {
  const sql = fs.readFileSync(path.join(DIR, `${fullTag(prefix)}.sql`), "utf8");
  for (const stmt of sql.split("--> statement-breakpoint")) if (stmt.trim()) sqlite.exec(stmt);
}

/** Run every migration up to and including `lastTag`. */
export function migrateTo(sqlite: Sqlite, lastTag: string) {
  const last = migrationTags.indexOf(fullTag(lastTag));
  for (const tag of migrationTags.slice(0, last + 1)) runMigration(sqlite, tag);
}

export const count = (sqlite: Sqlite, table: string) =>
  (sqlite.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
