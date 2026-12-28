import { and, asc, desc, eq, exists, getTableColumns, inArray, max, ne, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "@/server/db/client";
import { todayKL } from "@/lib/dates";
import {
  dayNotes,
  projectEntries,
  projectLinks,
  projectSnippets,
  projectTags,
  projects,
  snippetTags,
  snippets,
  tags,
  tasks,
  workLog,
  type Project,
  type ProjectEntry,
  type ProjectLink,
  type ProjectStatus,
  type Snippet,
  type Tag,
  type Task,
} from "@/server/db/schema";
import type { entryInput, linkInput, projectInput, projectPatchInput } from "./schemas";
import { removeProjectUploads } from "./screenshots";

export type ProjectDetail = {
  project: Project;
  entries: ProjectEntry[];
  links: ProjectLink[];
  tags: Tag[];
  snippets: Snippet[];
  tasks: Task[];
};

const KIND_ORDER = { learning: 0, problem: 1, outcome: 2 } as const;

function get(db: Db, id: string): Project {
  const p = db.select().from(projects).where(eq(projects.id, id)).get();
  if (!p) throw new Error(`Project ${id} not found`);
  return p;
}

function getEntry(db: Db, id: string): ProjectEntry {
  const e = db.select().from(projectEntries).where(eq(projectEntries.id, id)).get();
  if (!e) throw new Error(`Project entry ${id} not found`);
  return e;
}

export function createProject(db: Db, input: z.input<typeof projectInput>): Project {
  return db.insert(projects).values(input).returning().get();
}

export function updateProject(db: Db, id: string, patch: z.input<typeof projectPatchInput>): Project {
  get(db, id);
  return db.transaction((tx) => {
    // Snippets of a hidden project stay hidden even after the project is deleted.
    if (patch.hiddenFromClaude === true) {
      const ids = tx.select({ id: projectSnippets.snippetId }).from(projectSnippets).where(eq(projectSnippets.projectId, id)).all();
      if (ids.length) tx.update(snippets).set({ hiddenFromClaude: true }).where(inArray(snippets.id, ids.map((r) => r.id))).run();
    }
    return tx.update(projects).set(patch).where(eq(projects.id, id)).returning().get();
  });
}

/** The parts of a learning or outcome entry that it keeps as a note without a project. */
export function entryNote(e: ProjectEntry) {
  return {
    id: e.id,
    day: e.loggedOn ?? todayKL(new Date(e.createdAt)),
    kind: e.kind === "learning" ? ("learning" as const) : ("result" as const),
    text: e.text,
    url: e.url,
    createdAt: e.createdAt,
  };
}

/** `keepNotes` keeps its learnings and results as notes without a project, and its name on them and on the logged time. */
export function deleteProject(db: Db, id: string, keepNotes: boolean): void {
  const p = get(db, id);
  db.transaction((tx) => {
    if (keepNotes) {
      const kept = tx.select().from(projectEntries).where(and(eq(projectEntries.projectId, p.id), ne(projectEntries.kind, "problem"))).all();
      if (kept.length) tx.insert(dayNotes).values(kept.map((e) => ({ ...entryNote(e), projectName: p.name }))).run();
    }
    // Also cleared, because time moved here from a deleted project can still hold that project's name.
    tx.update(workLog).set({ projectName: keepNotes ? p.name : null }).where(eq(workLog.projectId, p.id)).run();
    tx.delete(projects).where(eq(projects.id, p.id)).run(); // rows go by FK cascade
  });
  removeProjectUploads(p.id);
}

export function getProject(db: Db, id: string): ProjectDetail | null {
  const project = db.select().from(projects).where(eq(projects.id, id)).get();
  if (!project) return null;
  const entries = db.select().from(projectEntries).where(eq(projectEntries.projectId, id)).orderBy(asc(projectEntries.sortOrder)).all();
  entries.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]); // stable: keeps sort_order within a kind
  return {
    project,
    entries,
    links: db.select().from(projectLinks).where(eq(projectLinks.projectId, id)).orderBy(asc(projectLinks.sortOrder)).all(),
    tags: db
      .select(getTableColumns(tags))
      .from(projectTags)
      .innerJoin(tags, eq(tags.id, projectTags.tagId))
      .where(eq(projectTags.projectId, id))
      .orderBy(asc(tags.name))
      .all(),
    snippets: db
      .select(getTableColumns(snippets))
      .from(projectSnippets)
      .innerJoin(snippets, eq(snippets.id, projectSnippets.snippetId))
      .where(eq(projectSnippets.projectId, id))
      .orderBy(asc(snippets.title))
      .all(),
    tasks: db.select().from(tasks).where(eq(tasks.projectId, id)).all(),
  };
}

type NewEntry = z.input<typeof entryInput> & Partial<Pick<ProjectEntry, "id" | "url" | "loggedOn" | "createdAt">>;

export function addEntry(db: Db, projectId: string, input: NewEntry): ProjectEntry {
  get(db, projectId);
  const top = db
    .select({ m: max(projectEntries.sortOrder) })
    .from(projectEntries)
    .where(and(eq(projectEntries.projectId, projectId), eq(projectEntries.kind, input.kind)))
    .get();
  return db
    .insert(projectEntries)
    .values({ ...input, projectId, sortOrder: (top?.m ?? -1) + 1 })
    .returning()
    .get();
}

export function updateEntry(db: Db, id: string, patch: { text?: string; solution?: string | null }): ProjectEntry {
  getEntry(db, id);
  return db.update(projectEntries).set(patch).where(eq(projectEntries.id, id)).returning().get();
}

export function deleteEntry(db: Db, id: string): void {
  getEntry(db, id);
  db.delete(projectEntries).where(eq(projectEntries.id, id)).run();
}

export function moveEntry(db: Db, id: string, dir: "up" | "down"): void {
  const e = getEntry(db, id);
  const same = db
    .select()
    .from(projectEntries)
    .where(and(eq(projectEntries.projectId, e.projectId), eq(projectEntries.kind, e.kind)))
    .orderBy(asc(projectEntries.sortOrder), asc(projectEntries.createdAt))
    .all();
  const i = same.findIndex((x) => x.id === id);
  const other = same[dir === "up" ? i - 1 : i + 1];
  if (!other) return;
  db.transaction((tx) => {
    tx.update(projectEntries).set({ sortOrder: other.sortOrder }).where(eq(projectEntries.id, e.id)).run();
    tx.update(projectEntries).set({ sortOrder: e.sortOrder }).where(eq(projectEntries.id, other.id)).run();
  });
}

export function addLink(db: Db, projectId: string, input: z.output<typeof linkInput>): ProjectLink {
  get(db, projectId);
  const top = db.select({ m: max(projectLinks.sortOrder) }).from(projectLinks).where(eq(projectLinks.projectId, projectId)).get();
  return db
    .insert(projectLinks)
    .values({ ...input, projectId, sortOrder: (top?.m ?? -1) + 1 })
    .returning()
    .get();
}

export function deleteLink(db: Db, id: string): void {
  const l = db.select().from(projectLinks).where(eq(projectLinks.id, id)).get();
  if (!l) throw new Error(`Project link ${id} not found`);
  db.delete(projectLinks).where(eq(projectLinks.id, id)).run();
}

export function tagKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Finds or creates tags by key; first spelling in `names` wins. Shared by projects and snippets. */
export function upsertTags(tx: Tx | Db, names: string[]): Tag[] {
  const byKey = new Map<string, string>(); // key -> first display spelling in input
  for (const raw of names) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (name && !byKey.has(name.toLowerCase())) byKey.set(name.toLowerCase(), name);
  }
  const result: Tag[] = [];
  for (const [key, name] of byKey) {
    const existing = tx.select().from(tags).where(eq(tags.key, key)).get();
    result.push(existing ?? tx.insert(tags).values({ name, key }).returning().get());
  }
  return result;
}

/** Replaces the project's tag set. Tags are shared, matched by key; the first spelling stored wins. */
export function setProjectTags(db: Db, projectId: string, names: string[]): Tag[] {
  get(db, projectId);
  return db.transaction((tx) => {
    const result = upsertTags(tx, names);
    tx.delete(projectTags).where(eq(projectTags.projectId, projectId)).run();
    if (result.length) tx.insert(projectTags).values(result.map((t) => ({ projectId, tagId: t.id }))).run();
    return result;
  });
}

export function isProjectVisible(p: Pick<Project, "hiddenFromClaude">): boolean {
  return !p.hiddenFromClaude;
}

export function visibleProjectIds(db: Db): Set<string> {
  return new Set(
    db
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.hiddenFromClaude, false))
      .all()
      .map((r) => r.id),
  );
}

export function isSnippetVisible(db: Db, snippetId: string): boolean {
  const s = db.select().from(snippets).where(eq(snippets.id, snippetId)).get();
  if (!s || s.hiddenFromClaude) return false;
  const hidden = db
    .select({ id: projects.id })
    .from(projectSnippets)
    .innerJoin(projects, eq(projects.id, projectSnippets.projectId))
    .where(and(eq(projectSnippets.snippetId, snippetId), eq(projects.hiddenFromClaude, true)))
    .get();
  return !hidden;
}

export function linkSnippet(db: Db, projectId: string, snippetId: string): void {
  const p = get(db, projectId);
  if (!db.select().from(snippets).where(eq(snippets.id, snippetId)).get()) throw new Error(`Snippet ${snippetId} not found`);
  db.transaction((tx) => {
    tx.insert(projectSnippets).values({ projectId, snippetId }).onConflictDoNothing().run();
    if (p.hiddenFromClaude) tx.update(snippets).set({ hiddenFromClaude: true }).where(eq(snippets.id, snippetId)).run();
  });
}

export function countCurrentProjects(db: Db): number {
  return db.select({ id: projects.id }).from(projects).where(eq(projects.status, "in_progress")).all().length;
}

export type ProjectSummary = { project: Project; tags: Tag[]; years: string | null; match: string | null };

const year = (d: string) => d.slice(0, 4);

export function yearsLabel(p: Pick<Project, "startDate" | "endDate" | "targetDate" | "status">): string | null {
  const from = p.startDate ? year(p.startDate) : null;
  const to = p.endDate ? year(p.endDate) : p.status === "in_progress" && from ? "now" : from;
  if (!from) return to && to !== "now" ? to : null;
  return to && to !== from ? `${from}–${to}` : from;
}

export function listProjects(db: Db, filter: { status?: ProjectStatus; q?: string; tagKey?: string }): ProjectSummary[] {
  const where = [];
  if (filter.status) where.push(eq(projects.status, filter.status));
  if (filter.tagKey) {
    where.push(
      exists(
        db
          .select({ x: sql`1` })
          .from(projectTags)
          .innerJoin(tags, eq(tags.id, projectTags.tagId))
          .where(and(eq(projectTags.projectId, projects.id), eq(tags.key, filter.tagKey))),
      ),
    );
  }
  // Matched in JS: SQLite LIKE only folds ASCII case, so it would miss "CAFÉ" for "café". Fine at personal-DB scale.
  const q = filter.q?.trim().toLowerCase();
  const rows = db.select().from(projects).where(and(...where)).orderBy(desc(projects.updatedAt)).all();
  const out: ProjectSummary[] = [];
  for (const project of rows) {
    const d = getProject(db, project.id)!;
    let match: string | null = null;
    if (q) {
      const has = (s: string | null | undefined) => !!s && s.toLowerCase().includes(q);
      const hit = d.entries.find((e) => e.kind === "problem" && (has(e.text) || has(e.solution)));
      const found =
        has(project.name) || has(project.summary) || has(project.context) || d.tags.some((t) => has(t.name)) || d.entries.some((e) => has(e.text) || has(e.solution));
      const snip = d.snippets.find((s) => has(s.title));
      if (!found && !snip) continue;
      match = hit ? `Problem: ${hit.text}` : snip ? `Code: ${snip.title}` : null;
    }
    out.push({ project, tags: d.tags, years: yearsLabel(project), match });
  }
  return out;
}

export function toolPage(db: Db, key: string) {
  const tag = db.select().from(tags).where(eq(tags.key, key)).get();
  if (!tag) return null;
  const found = listProjects(db, { tagKey: key });
  const starts = found.flatMap((s) => (s.project.startDate ? [s.project.startDate] : []));
  const ends = found.flatMap((s) => [s.project.endDate ?? s.project.startDate].filter((x): x is string => !!x));
  const years = yearsLabel({
    startDate: starts.sort()[0] ?? null,
    endDate: ends.sort().at(-1) ?? null,
    targetDate: null,
    status: found.some((s) => s.project.status === "in_progress" && !s.project.endDate) ? "in_progress" : "done",
  });
  const snips = db
    .select(getTableColumns(snippets))
    .from(snippetTags)
    .innerJoin(snippets, eq(snippets.id, snippetTags.snippetId))
    .where(eq(snippetTags.tagId, tag.id))
    .orderBy(asc(snippets.title))
    .all();
  return { tag, projects: found, snippets: snips, years };
}

/** New planned project that reuses the source's context, tags, hidden flag and personal mark, and links the same snippets (sticky hiding applies). */
export function startFrom(db: Db, sourceId: string, name: string): Project {
  const src = getProject(db, sourceId);
  if (!src) throw new Error(`Project ${sourceId} not found`);
  return db.transaction(() => {
    const { context, hiddenFromClaude, isPersonal } = src.project;
    const p = createProject(db, { name, context, hiddenFromClaude, isPersonal });
    setProjectTags(db, p.id, src.tags.map((t) => t.name));
    for (const s of src.snippets) linkSnippet(db, p.id, s.id);
    return p;
  });
}
