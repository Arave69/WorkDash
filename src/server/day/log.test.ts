import { beforeEach, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import { createProject, deleteProject, updateProject } from "@/server/projects/service";
import { addLog, totalLogged } from "@/server/tasks/log";
import { createTask, deleteTask, setTaskStatus, updateTask } from "@/server/tasks/service";
import { addStep } from "@/server/tasks/steps";
import { dayDone, rangeLog, searchLog } from "./log";
import { markPlanned, markWrapped } from "./marks";
import { createNote } from "./notes";

const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+08:00`);
const D = "2026-12-07"; // Monday

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
});

it("lists everything done on a day, deleted tasks included", () => {
  const [a, b, c, d] = ["ticked", "worked", "stepped", "gone"].map((title) => createTask(db, { title }));
  setTaskStatus(db, a.id, "done", at(D, "10:00"));
  addLog(db, b.id, { day: D, minutes: 40 });
  addLog(db, b.id, { day: "2026-12-08", minutes: 5 });
  addStep(db, c.id, "Map the columns", at(D, "11:00"));
  addLog(db, d.id, { day: D, minutes: 15 });
  addLog(db, d.id, { day: D, minutes: 5 });
  deleteTask(db, d.id, at(D, "12:00"));
  expect(dayDone(db, D).map((i) => [i.title, i.finished, i.minutes, i.steps, i.logs.length, i.task !== null])).toEqual([
    ["ticked", true, 0, [], 0, true],
    ["worked", false, 40, [], 1, true],
    ["gone", false, 20, [], 2, false],
    ["stepped", false, 0, ["Map the columns"], 0, true],
  ]);
});
it("names the project of each item, and keeps deleted tasks of different projects apart", () => {
  const [p, q] = ["ETL", "BI"].map((name) => createProject(db, { name }));
  const add = (title: string, projectId: string, minutes: number) => {
    const t = createTask(db, { title, projectId });
    addLog(db, t.id, { day: D, minutes });
    return t;
  };
  const [, moved, ...gone] = [add("live", p.id, 40), add("moved", q.id, 30), add("same", p.id, 20), add("same", q.id, 10)];
  for (const t of gone) deleteTask(db, t.id, 0);
  deleteProject(db, q.id, true);
  updateProject(db, p.id, { name: "ETL 2" });
  const names = () => dayDone(db, D).map((i) => [i.title, i.projectName, i.minutes]);
  expect(names()).toEqual([["live", "ETL 2", 40], ["moved", "BI", 30], ["same", "ETL 2", 20], ["same", "BI", 10]]);
  updateTask(db, moved.id, { projectId: p.id });
  expect(names()[1]).toEqual(["moved", "ETL 2", 30]);
  expect(dayDone(db, D).reduce((n, i) => n + i.minutes, 0)).toBe(totalLogged(db, D));
});
it("adds up hours per project, a deleted one included", () => {
  const [p, q] = [createProject(db, { name: "Own", isPersonal: true }), createProject(db, { name: "Old" })];
  for (const [projectId, minutes] of [[p.id, 30], [q.id, 50], [null, 10]] as const) addLog(db, createTask(db, { title: "T", projectId }).id, { day: D, minutes });
  deleteProject(db, q.id, true);
  const r = rangeLog(db, D, "2026-12-13");
  expect(r.totalMin).toBe(90);
  expect(r.projects).toEqual([
    { id: null, name: "Old", personal: false, minutes: 50 },
    { id: p.id, name: "Own", personal: true, minutes: 30 },
    { id: null, name: null, personal: false, minutes: 10 },
  ]);
  expect(r.days).toHaveLength(7);
  expect(r.days[0]).toEqual({ day: D, minutes: 90, finished: 0, notes: 0, wrapped: false });
});
it("lists a range by Kuala Lumpur day, both ends included", () => {
  const SUN = "2026-12-13";
  const finish = (title: string, ms: number) => setTaskStatus(db, createTask(db, { title }).id, "done", ms);
  finish("before", at(D, "00:00") - 1);
  finish("last", at(SUN, "23:59"));
  finish("first", at(D, "00:00")); // still 6 Dec in UTC
  finish("after", at("2026-12-14", "00:00"));
  const t = createTask(db, { title: "T" });
  addStep(db, t.id, "S2", at(SUN, "23:59"));
  addStep(db, t.id, "S1", at(D, "00:00"));
  addStep(db, t.id, "after", at("2026-12-14", "00:00"));
  addStep(db, t.id, "open");
  for (const day of ["2026-12-06", D, SUN, "2026-12-14"]) {
    addLog(db, t.id, { day, minutes: 10 });
    for (const kind of ["learning", "result"] as const) createNote(db, { day, kind, text: `${kind} ${day}`, url: null, projectId: null, taskId: null });
  }
  markPlanned(db, D, 1);
  markWrapped(db, SUN, 1);
  const r = rangeLog(db, D, SUN);
  expect(r.totalMin).toBe(20);
  expect(r.finished).toMatchObject([{ title: "last", day: SUN }, { title: "first", day: D }]);
  expect(r.steps).toEqual([{ text: "S2", title: "T", day: SUN }, { text: "S1", title: "T", day: D }]);
  expect(r.learnings.map((n) => n.text)).toEqual([`learning ${SUN}`, `learning ${D}`]);
  expect(r.results.map((n) => n.text)).toEqual([`result ${SUN}`, `result ${D}`]);
  expect(r.days.map((d) => d.day)).toEqual([D, "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", SUN]);
  expect(r.days[0]).toEqual({ day: D, minutes: 10, finished: 1, notes: 2, wrapped: false });
  expect(r.days[1]).toEqual({ day: "2026-12-08", minutes: 0, finished: 0, notes: 0, wrapped: false });
  expect(r.days[6]).toEqual({ day: SUN, minutes: 10, finished: 1, notes: 2, wrapped: true });
});
it("searches titles, notes and links over all time", () => {
  addLog(db, createTask(db, { title: "CAFÉ report" }).id, { day: D, minutes: 5 });
  createNote(db, { day: "2025-01-02", kind: "learning", text: "Partitions", url: "https://x.test/cafés", projectId: null, taskId: null });
  expect(searchLog(db, "café").map((h) => [h.kind, h.day])).toEqual([["task", D], ["learning", "2025-01-02"]]);
  expect(searchLog(db, " ")).toEqual([]);
});
it("finds each task once with its latest day, deleted ones included, and tasks without a day last", () => {
  createTask(db, { title: "x never" });
  const [a, b, gone] = ["x finished", "x worked", "x gone"].map((title) => createTask(db, { title }));
  setTaskStatus(db, a.id, "done", at("2026-12-10", "00:30")); // still 9 Dec in UTC
  addLog(db, a.id, { day: D, minutes: 5 });
  for (const t of [b, gone]) for (const day of [D, t === b ? "2026-12-11" : "2026-12-08"]) addLog(db, t.id, { day, minutes: 5 });
  deleteTask(db, gone.id, 0);
  createNote(db, { day: "2026-12-09", kind: "result", text: "x", url: "https://x.test/", projectId: null, taskId: null });
  expect(searchLog(db, " X ")).toEqual([
    { kind: "task", text: "x worked", url: null, day: "2026-12-11" },
    { kind: "task", text: "x finished", url: null, day: "2026-12-10" },
    { kind: "result", text: "x", url: "https://x.test/", day: "2026-12-09" },
    { kind: "task", text: "x gone", url: null, day: "2026-12-08" },
    { kind: "task", text: "x never", url: null, day: null },
  ]);
  for (let i = 0; i < 100; i++) createTask(db, { title: "x more" });
  expect(searchLog(db, "x")).toHaveLength(100);
  expect(searchLog(db, "x")[0].text).toBe("x worked");
});
