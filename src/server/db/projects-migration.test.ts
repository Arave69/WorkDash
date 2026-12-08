import { describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { createDb } from "./client";
import {
  goals,
  projectEntries,
  projectLinks,
  projectSnippets,
  projects,
  projectTags,
  resumeBullets,
  snippets,
  snippetTags,
  tags,
  tasks,
} from "./schema";

type Sqlite = InstanceType<typeof Database>;

const DIR = path.join(process.cwd(), "drizzle");
const journal = JSON.parse(fs.readFileSync(path.join(DIR, "meta/_journal.json"), "utf8")) as {
  entries: { tag: string }[];
};
const migrationTags = journal.entries.map((e) => e.tag);

/** Full tag for a prefix like "0003"; throws if that migration does not exist yet. */
function fullTag(prefix: string) {
  const tag = migrationTags.find((t) => t.startsWith(prefix));
  if (!tag) throw new Error(`No migration ${prefix}`);
  return tag;
}

function runMigration(sqlite: Sqlite, prefix: string) {
  const sql = fs.readFileSync(path.join(DIR, `${fullTag(prefix)}.sql`), "utf8");
  for (const stmt of sql.split("--> statement-breakpoint")) if (stmt.trim()) sqlite.exec(stmt);
}

/** Run every migration up to and including `lastTag`. */
function migrateTo(sqlite: Sqlite, lastTag: string) {
  const last = migrationTags.indexOf(fullTag(lastTag));
  for (const tag of migrationTags.slice(0, last + 1)) runMigration(sqlite, tag);
}

function freshDb() {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  migrateTo(sqlite, "0003");
  return sqlite;
}

const NOW = 1_700_000_000_000;
const DONE_AT = Date.UTC(2025, 2, 1, 20); // 2025-03-01 20:00 UTC = 2025-03-02 04:00 in Kuala Lumpur

function seedSuggestion(sqlite: Sqlite, id: string, type: string, payload: object) {
  sqlite
    .prepare("INSERT INTO suggestions (id, message_id, type, payload, created_at, updated_at) VALUES (?, 'm1', ?, ?, ?, ?)")
    .run(id, type, JSON.stringify({ type, payload }), NOW, NOW);
}

const count = (sqlite: Sqlite, table: string) =>
  (sqlite.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;

describe("projects migration", () => {
  it("moves project plan items into projects, keeping ids", () => {
    const sqlite = freshDb();
    sqlite.exec(`
      INSERT INTO goals (id, title, horizon, created_at, updated_at) VALUES ('g1', 'Senior DE', 'long', ${NOW}, ${NOW});
      INSERT INTO plan_items (id, kind, title, description, status, url, goal_id, completed_at, created_at, updated_at)
        VALUES ('p1', 'project', 'OEE', 'OEE dashboard', 'done', 'https://x.test', 'g1', ${DONE_AT}, ${NOW}, ${NOW});
      INSERT INTO plan_items (id, kind, title, status, target_date, created_at, updated_at)
        VALUES ('p2', 'project', 'Lakehouse', 'planned', '2026-12-31', ${NOW}, ${NOW});
      INSERT INTO plan_items (id, kind, title, created_at, updated_at) VALUES ('s1', 'skill', 'dbt', ${NOW}, ${NOW});
      INSERT INTO plan_items (id, kind, title, status, completed_at, created_at, updated_at)
        VALUES ('c1', 'certification', 'AWS DE', 'done', ${DONE_AT}, ${NOW}, ${NOW});
      INSERT INTO plan_items (id, kind, title, description, created_at, updated_at) VALUES ('a1', 'achievement', 'Award', 'Top DE', ${NOW}, ${NOW});
      INSERT INTO tasks (id, title, plan_item_id, created_at, updated_at) VALUES ('t1', 'Ship it', 'p1', ${NOW}, ${NOW});
      INSERT INTO resume_bullets (id, text, plan_item_id, created_at, updated_at) VALUES ('b1', 'Built OEE', 'p1', ${NOW}, ${NOW});
      INSERT INTO chat_threads (id, title, created_at, updated_at) VALUES ('th1', 'Chat', ${NOW}, ${NOW});
      INSERT INTO chat_messages (id, thread_id, role, mode, content, created_at, updated_at)
        VALUES ('m1', 'th1', 'assistant', 'advice', 'Hi', ${NOW}, ${NOW});
    `);
    seedSuggestion(sqlite, "sg-task", "task.create", { title: "Demo", planItemId: "p1" });
    seedSuggestion(sqlite, "sg-bullet", "resume_bullet.create", { text: "Cut OEE time", planItemId: "p1" });
    seedSuggestion(sqlite, "sg-update", "plan_item.update", { id: "p2", status: "in_progress" });

    const untouched = sqlite.prepare("SELECT * FROM plan_items WHERE kind <> 'project' ORDER BY id").all();

    runMigration(sqlite, "0004");

    const projects = sqlite.prepare("SELECT * FROM projects ORDER BY id").all() as Record<string, unknown>[];
    expect(projects).toHaveLength(2);
    expect(projects[0]).toMatchObject({
      id: "p1",
      name: "OEE",
      summary: "OEE dashboard",
      status: "done",
      end_date: "2025-03-02",
      goal_id: "g1",
      hidden_from_claude: 0,
    });
    expect(projects[1]).toMatchObject({ id: "p2", name: "Lakehouse", status: "planned", target_date: "2026-12-31", end_date: null });

    expect(sqlite.prepare("SELECT project_id, label, url FROM project_links").all()).toEqual([
      { project_id: "p1", label: "Link", url: "https://x.test" },
    ]);
    expect(sqlite.prepare("SELECT * FROM plan_items ORDER BY id").all()).toEqual(untouched);
    expect(untouched.map((r) => (r as { kind: string }).kind)).toEqual(["achievement", "certification", "skill"]);
    expect(sqlite.prepare("SELECT project_id, plan_item_id FROM tasks WHERE id = 't1'").get()).toEqual({
      project_id: "p1",
      plan_item_id: null,
    });
    expect(sqlite.prepare("SELECT project_id, plan_item_id FROM resume_bullets WHERE id = 'b1'").get()).toEqual({
      project_id: "p1",
      plan_item_id: null,
    });

    const suggestion = (id: string) =>
      sqlite.prepare("SELECT status, error, resolved_at, payload FROM suggestions WHERE id = ?").get(id) as {
        status: string;
        error: string | null;
        resolved_at: number | null;
        payload: string;
      };
    for (const id of ["sg-task", "sg-bullet"]) {
      const s = suggestion(id);
      expect(s.status).toBe("pending");
      const inner = JSON.parse(s.payload).payload;
      expect(inner.projectId).toBe("p1");
      expect(inner).not.toHaveProperty("planItemId");
    }
    const update = suggestion("sg-update");
    expect(update).toMatchObject({ status: "failed", error: "Moved to Projects" });
    expect(update.resolved_at).toEqual(expect.any(Number));
  });

  it("leaves resolved suggestions and other kinds alone", () => {
    const sqlite = freshDb();
    sqlite.exec(`
      INSERT INTO plan_items (id, kind, title, created_at, updated_at) VALUES ('p1', 'project', 'OEE', ${NOW}, ${NOW});
      INSERT INTO plan_items (id, kind, title, created_at, updated_at) VALUES ('s1', 'skill', 'dbt', ${NOW}, ${NOW});
      INSERT INTO chat_threads (id, title, created_at, updated_at) VALUES ('th1', 'Chat', ${NOW}, ${NOW});
      INSERT INTO chat_messages (id, thread_id, role, mode, content, created_at, updated_at)
        VALUES ('m1', 'th1', 'assistant', 'advice', 'Hi', ${NOW}, ${NOW});
    `);
    seedSuggestion(sqlite, "sg-done", "task.create", { title: "Old", planItemId: "p1" });
    seedSuggestion(sqlite, "sg-skill", "task.create", { title: "Learn", planItemId: "s1" });
    seedSuggestion(sqlite, "sg-upd-skill", "plan_item.update", { id: "s1", status: "done" });
    sqlite.exec("UPDATE suggestions SET status = 'accepted' WHERE id = 'sg-done'");
    const before = sqlite.prepare("SELECT * FROM suggestions ORDER BY id").all();

    runMigration(sqlite, "0004");

    expect(sqlite.prepare("SELECT * FROM suggestions ORDER BY id").all()).toEqual(before);
    expect(sqlite.prepare("SELECT url FROM project_links").all()).toEqual([]);
  });

  it("migration is a no-op without Growth projects", () => {
    const sqlite = freshDb();
    sqlite.exec(`
      INSERT INTO plan_items (id, kind, title, created_at, updated_at) VALUES ('s1', 'skill', 'dbt', ${NOW}, ${NOW});
      INSERT INTO tasks (id, title, plan_item_id, created_at, updated_at) VALUES ('t1', 'Read docs', 's1', ${NOW}, ${NOW});
    `);

    runMigration(sqlite, "0004");

    for (const [table, n] of [["plan_items", 1], ["tasks", 1], ["projects", 0], ["project_links", 0]] as const) {
      expect(count(sqlite, table)).toBe(n);
    }
    expect(sqlite.prepare("SELECT plan_item_id, project_id FROM tasks").get()).toEqual({ plan_item_id: "s1", project_id: null });
  });

  it("createDb still applies every migration in order", () => {
    expect(() => createDb(":memory:")).not.toThrow();
  });

  it("deleting a project clears task and bullet links and cascades its rows", () => {
    const db = createDb(":memory:");
    const g = db.insert(goals).values({ title: "Senior DE", horizon: "long" }).returning().get();
    const p = db.insert(projects).values({ name: "OEE", goalId: g.id }).returning().get();
    const s = db.insert(snippets).values({ title: "Upsert", code: "MERGE ..." }).returning().get();
    const t = db.insert(tags).values({ name: "Python", key: "python" }).returning().get();
    db.insert(tasks).values({ title: "Ship", projectId: p.id }).run();
    db.insert(resumeBullets).values({ text: "Built OEE", projectId: p.id }).run();
    db.insert(projectEntries).values({ projectId: p.id, kind: "problem", text: "Slow", solution: "Index" }).run();
    db.insert(projectLinks).values({ projectId: p.id, label: "Repo", url: "https://x.test" }).run();
    db.insert(projectSnippets).values({ projectId: p.id, snippetId: s.id }).run();
    db.insert(projectTags).values({ projectId: p.id, tagId: t.id }).run();
    db.insert(snippetTags).values({ snippetId: s.id, tagId: t.id }).run();

    db.delete(goals).where(eq(goals.id, g.id)).run();
    expect(db.select().from(projects).get()!.goalId).toBeNull();

    db.delete(projects).where(eq(projects.id, p.id)).run();
    expect(db.select().from(tasks).get()!.projectId).toBeNull();
    expect(db.select().from(resumeBullets).get()!.projectId).toBeNull();
    for (const table of [projectEntries, projectLinks, projectSnippets, projectTags]) {
      expect(db.select().from(table).all()).toEqual([]);
    }
    expect(db.select().from(snippetTags).all()).toHaveLength(1);

    db.delete(tags).where(eq(tags.id, t.id)).run();
    expect(db.select().from(snippetTags).all()).toEqual([]);
  });
});
