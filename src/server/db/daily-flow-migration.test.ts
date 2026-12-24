import { describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { count, DIR, fullTag, migrateTo, runMigration } from "./migration-helpers";

describe("daily flow migration", () => {
  it("only creates tables and adds columns", () => {
    const sql = fs.readFileSync(path.join(DIR, `${fullTag("0006")}.sql`), "utf8");
    expect(sql).not.toMatch(/DROP TABLE|__new_|DELETE FROM/i);
  });

  it("keeps every existing row and value, including a running timer", () => {
    const sqlite = new Database(":memory:");
    sqlite.pragma("foreign_keys = ON");
    migrateTo(sqlite, "0005");
    sqlite.exec(`
      INSERT INTO projects (id, name, created_at, updated_at) VALUES ('p1', 'Indkom', 1, 1);
      INSERT INTO project_entries (id, project_id, kind, text, created_at, updated_at) VALUES ('e1', 'p1', 'learning', 'L', 1, 1);
      INSERT INTO tasks (id, title, actual_min, timer_started_at, scheduled_for, project_id, created_at, updated_at)
        VALUES ('t1', 'Run', 40, 123, '2026-12-07', 'p1', 1, 1);
    `);
    runMigration(sqlite, "0006");
    expect(
      sqlite.prepare("SELECT title, actual_min, timer_started_at, scheduled_for, project_id, end_date, include_weekends, moved_count FROM tasks").get(),
    ).toEqual({
      title: "Run",
      actual_min: 40,
      timer_started_at: 123,
      scheduled_for: "2026-12-07",
      project_id: "p1",
      end_date: null,
      include_weekends: 0,
      moved_count: 0,
    });
    expect(count(sqlite, "project_entries")).toBe(1);
    expect(sqlite.prepare("SELECT is_personal FROM projects").get()).toEqual({ is_personal: 0 });
  });
});
