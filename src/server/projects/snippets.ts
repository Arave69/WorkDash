import { and, asc, desc, eq, getTableColumns } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "@/server/db/client";
import { projectSnippets, projects, snippetTags, snippets, tags, type Snippet, type Tag } from "@/server/db/schema";
import type { snippetInput, snippetPatchInput } from "./schemas";
import { isSnippetVisible, linkSnippet, upsertTags } from "./service";

export type SnippetSummary = { snippet: Snippet; tags: Tag[]; projects: { id: string; name: string }[] };
export type SnippetDetail = SnippetSummary & { visible: boolean };

function get(db: Db, id: string): Snippet {
  const s = db.select().from(snippets).where(eq(snippets.id, id)).get();
  if (!s) throw new Error(`Snippet ${id} not found`);
  return s;
}

export function createSnippet(db: Db, input: z.output<typeof snippetInput>, projectId?: string): Snippet {
  return db.transaction((tx) => {
    const s = tx.insert(snippets).values(input).returning().get();
    if (projectId) linkSnippet(tx as unknown as Db, projectId, s.id);
    // linkSnippet may have set the hidden flag; re-read.
    return projectId ? get(tx as unknown as Db, s.id) : s;
  });
}

export function updateSnippet(db: Db, id: string, patch: z.output<typeof snippetPatchInput>): Snippet {
  get(db, id);
  return db.update(snippets).set(patch).where(eq(snippets.id, id)).returning().get();
}

export function deleteSnippet(db: Db, id: string): void {
  get(db, id);
  db.delete(snippets).where(eq(snippets.id, id)).run(); // links and tag rows cascade
}

function summary(db: Db, snippet: Snippet): SnippetSummary {
  return {
    snippet,
    tags: db
      .select(getTableColumns(tags))
      .from(snippetTags)
      .innerJoin(tags, eq(tags.id, snippetTags.tagId))
      .where(eq(snippetTags.snippetId, snippet.id))
      .orderBy(asc(tags.name))
      .all(),
    projects: db
      .select({ id: projects.id, name: projects.name })
      .from(projectSnippets)
      .innerJoin(projects, eq(projects.id, projectSnippets.projectId))
      .where(eq(projectSnippets.snippetId, snippet.id))
      .orderBy(asc(projects.name))
      .all(),
  };
}

export function getSnippet(db: Db, id: string): SnippetDetail | null {
  const s = db.select().from(snippets).where(eq(snippets.id, id)).get();
  return s ? { ...summary(db, s), visible: isSnippetVisible(db, id) } : null;
}

export function setSnippetTags(db: Db, id: string, names: string[]): Tag[] {
  get(db, id);
  return db.transaction((tx) => {
    const result = upsertTags(tx, names);
    tx.delete(snippetTags).where(eq(snippetTags.snippetId, id)).run();
    if (result.length) tx.insert(snippetTags).values(result.map((t) => ({ snippetId: id, tagId: t.id }))).run();
    return result;
  });
}

/** Removes the link only. The snippet and its own hidden flag stay as they are. */
export function unlinkSnippet(db: Db, projectId: string, snippetId: string): void {
  db.delete(projectSnippets).where(and(eq(projectSnippets.projectId, projectId), eq(projectSnippets.snippetId, snippetId))).run();
}

export function listSnippets(db: Db, filter: { q?: string; language?: string }): SnippetSummary[] {
  const lang = filter.language?.trim().toLowerCase();
  // Matched in JS: SQLite LIKE only folds ASCII case. Fine at personal-DB scale.
  const q = filter.q?.trim().toLowerCase();
  const rows = db
    .select()
    .from(snippets)
    .where(lang ? eq(snippets.language, lang) : undefined)
    .orderBy(desc(snippets.updatedAt))
    .all();
  const out: SnippetSummary[] = [];
  for (const s of rows) {
    const sum = summary(db, s);
    if (q) {
      const has = (v: string | null) => !!v && v.toLowerCase().includes(q);
      if (!(has(s.title) || has(s.adaptNotes) || has(s.code) || sum.tags.some((t) => has(t.name)))) continue;
    }
    out.push(sum);
  }
  return out;
}

export function snippetLanguages(db: Db): string[] {
  const set = new Set<string>();
  for (const r of db.select({ l: snippets.language }).from(snippets).all()) if (r.l) set.add(r.l);
  return [...set].sort();
}
