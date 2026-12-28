import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import { dayNotes, projectEntries, workLog } from "@/server/db/schema";
import { addEntry, createProject, deleteProject, getProject, updateProject } from "@/server/projects/service";
import { addLog } from "@/server/tasks/log";
import { createTask, deleteTask, updateTask } from "@/server/tasks/service";
import { createNote, deleteNote, listNotes, updateNote } from "./notes";

const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+08:00`);
const D = "2026-12-07"; // Monday

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
});

describe("notes", () => {
  it("keeps one copy of a note wherever it moves", () => {
    const [p, q] = ["ETL", "BI"].map((name) => createProject(db, { name }));
    const n = createNote(db, { day: D, kind: "result", text: "20 to 3 minutes", url: null, projectId: null, taskId: null });
    const copies = () => [db.select().from(dayNotes).all().length, getProject(db, p.id)!.entries.length, getProject(db, q.id)!.entries.length];
    expect(copies()).toEqual([1, 0, 0]);
    updateNote(db, n.id, { projectId: p.id });
    expect(copies()).toEqual([0, 1, 0]);
    expect(getProject(db, p.id)!.entries[0]).toMatchObject({ kind: "outcome", loggedOn: D, createdAt: n.createdAt });
    updateNote(db, n.id, { projectId: q.id });
    expect(copies()).toEqual([0, 0, 1]);
    updateNote(db, n.id, { text: "20 to 2 minutes" }); // a tab that does not know it moved
    expect(updateNote(db, n.id, { projectId: null })).toEqual({ ...n, text: "20 to 2 minutes" });
    expect(copies()).toEqual([1, 0, 0]);
    expect(listNotes(db, { from: D, to: D })).toHaveLength(1);
  });
  it("lists an entry added on the project page on the Kuala Lumpur day it was added", () => {
    const p = createProject(db, { name: "ETL" });
    const e = addEntry(db, p.id, { kind: "learning", text: "L" });
    db.update(projectEntries).set({ createdAt: at("2026-12-08", "00:30") }).run(); // still 7 Dec in UTC
    expect(listNotes(db, { from: "2026-12-08", to: "2026-12-08" })).toMatchObject([{ id: e.id, projectName: "ETL" }]);
    expect(listNotes(db, { from: D, to: D })).toEqual([]);
  });
  it("a problem is not a note", () => {
    const e = addEntry(db, createProject(db, { name: "ETL" }).id, { kind: "problem", text: "P" });
    expect(listNotes(db)).toEqual([]);
    expect(() => updateNote(db, e.id, { text: "x" })).toThrow("Note not found");
    expect(() => deleteNote(db, e.id)).toThrow("Note not found");
    expect(db.select().from(projectEntries).all()).toEqual([e]);
  });
  it("goes last in the new project, with its text and link", () => {
    const p = createProject(db, { name: "ETL" });
    addEntry(db, p.id, { kind: "learning", text: "first" });
    const n = createNote(db, { day: D, kind: "learning", text: "old", url: "https://x.test/", projectId: null, taskId: null });
    expect(updateNote(db, n.id, { projectId: p.id, text: "last" })).toEqual({ ...n, text: "last", projectId: p.id, projectName: "ETL" });
    expect(getProject(db, p.id)!.entries.map((e) => e.text)).toEqual(["first", "last"]);
  });
  it("stays where it is when the move fails", () => {
    const n = createNote(db, { day: D, kind: "learning", text: "L", url: null, projectId: null, taskId: null });
    expect(() => updateNote(db, n.id, { projectId: "gone" })).toThrow("not found");
    expect(listNotes(db)).toEqual([n]);
  });
  it("keeps its task, and is saved without one when the task is gone", () => {
    const t = createTask(db, { title: "A" });
    const add = () => createNote(db, { day: D, kind: "learning", text: "L", url: null, projectId: null, taskId: t.id });
    add();
    expect(db.select().from(dayNotes).all()).toMatchObject([{ taskId: t.id }]);
    deleteTask(db, t.id, 0);
    add();
    expect(db.select().from(dayNotes).all()).toMatchObject([{ taskId: null }, { taskId: null }]);
  });
  it("lists the newest day first, then the newest note, and deletes from either table", () => {
    const p = createProject(db, { name: "ETL" });
    const add = (day: string, text: string, projectId: string | null) => createNote(db, { day, kind: "learning", text, url: null, projectId, taskId: null });
    const old = add("2026-12-04", "old", null);
    const a = add(D, "a", p.id);
    const b = add(D, "b", null);
    db.update(projectEntries).set({ createdAt: 1 }).run();
    expect(listNotes(db).map((n) => n.text)).toEqual(["b", "a", "old"]);
    for (const n of [a, b]) deleteNote(db, n.id);
    expect(listNotes(db)).toEqual([old]);
  });
});

describe("deleting a project", () => {
  it.each([true, false])("deleting a project with keepNotes %s", (keep) => {
    const p = createProject(db, { name: "ETL" });
    const t = createTask(db, { title: "A", projectId: p.id });
    addLog(db, t.id, { day: D, minutes: 30 });
    createNote(db, { day: D, kind: "learning", text: "L", url: "https://x.test/", projectId: p.id, taskId: null });
    addEntry(db, p.id, { kind: "problem", text: "P" });
    deleteProject(db, p.id, keep);
    expect(listNotes(db)).toMatchObject(keep ? [{ day: D, text: "L", url: "https://x.test/", projectId: null, projectName: "ETL" }] : []);
    expect(db.select().from(workLog).all()).toMatchObject([{ minutes: 30, projectId: null, projectName: keep ? "ETL" : null }]);
  });
  it("does not bring back the name of an earlier project on time that moved", () => {
    const [p, q] = ["ETL", "BI"].map((name) => createProject(db, { name }));
    const t = createTask(db, { title: "A", projectId: p.id });
    addLog(db, t.id, { day: D, minutes: 30 });
    deleteProject(db, p.id, true);
    updateTask(db, t.id, { projectId: q.id });
    deleteProject(db, q.id, false);
    expect(db.select().from(workLog).all()).toMatchObject([{ projectId: null, projectName: null }]);
  });
  it("keeps the old name on logged time until the task gets another project", () => {
    const [p, q] = ["ETL", "BI"].map((name) => createProject(db, { name }));
    const t = createTask(db, { title: "A", projectId: p.id });
    addLog(db, t.id, { day: D, minutes: 30 });
    deleteProject(db, p.id, true);
    updateTask(db, t.id, { title: "B" });
    expect(db.select().from(workLog).all()).toMatchObject([{ title: "B", projectId: null, projectName: "ETL" }]);
    updateTask(db, t.id, { projectId: q.id });
    expect(db.select().from(workLog).all()).toMatchObject([{ title: "B", projectId: q.id, projectName: null }]);
  });
  it("keeps the id, the added day and the project's name as it was at the end", () => {
    const p = createProject(db, { name: "Old name" });
    const e = addEntry(db, p.id, { kind: "outcome", text: "R" });
    db.update(projectEntries).set({ createdAt: at("2026-12-08", "00:30") }).run();
    updateProject(db, p.id, { name: "ETL" });
    deleteProject(db, p.id, true);
    const kept = { id: e.id, day: "2026-12-08", kind: "result", text: "R", url: null, projectId: null, projectName: "ETL", createdAt: at("2026-12-08", "00:30") };
    expect(listNotes(db)).toEqual([kept]);
    expect(updateNote(db, e.id, { text: "R2", projectId: null })).toEqual({ ...kept, text: "R2" });
  });
});
