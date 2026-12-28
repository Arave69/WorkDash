import { eq } from "drizzle-orm";
import { beforeEach, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import { projects, resumeBullets, tasks } from "@/server/db/schema";
import { createProject } from "@/server/projects/service";
import { addLog } from "@/server/tasks/log";
import { createTask, setTaskStatus, updateTask } from "@/server/tasks/service";
import { adviceFacts } from "./advice";
import { createNote } from "./notes";

const at = (day: string) => Date.parse(`${day}T12:00:00+08:00`);
const TODAY = "2026-12-18"; // Friday

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
});

const facts = () => adviceFacts(db, TODAY);

function finish(day: string, estimateMin: number | null, minutes: number) {
  const t = createTask(db, { title: "T", estimateMin });
  if (minutes) addLog(db, t.id, { day: "2026-11-01", minutes });
  setTaskStatus(db, t.id, "done", at(day));
  return t;
}

it("estimates: the 14 days start on 5 December, not 4", () => {
  finish("2026-12-05", 60, 90);
  finish("2026-12-04", 60, 120);
  expect(facts().ratios).toEqual([1.5]);
});
it("estimates: needs an estimate and time, and counts earlier minutes too", () => {
  finish(TODAY, null, 90);
  finish(TODAY, 60, 0);
  const t = finish(TODAY, 60, 30);
  db.update(tasks).set({ actualMin: 60 }).where(eq(tasks.id, t.id)).run();
  expect(facts().ratios).toEqual([1.5]);
});

it("keeps moving: 3 moves and not 2, with a start day, unfinished", () => {
  const add = (title: string, movedCount: number, scheduledFor: string | null) => {
    const t = createTask(db, { title, scheduledFor });
    db.update(tasks).set({ movedCount }).where(eq(tasks.id, t.id)).run();
    return t;
  };
  add("three", 3, TODAY);
  add("two", 2, TODAY);
  add("no start day", 3, null);
  setTaskStatus(db, add("done", 3, TODAY).id, "done", at(TODAY));
  expect(facts().moved).toEqual([{ title: "three", times: 3 }]);
});

it("over: 2 days and not 1, unfinished", () => {
  const add = (title: string, endDate: string) => {
    const t = createTask(db, { title, scheduledFor: "2026-12-07" });
    updateTask(db, t.id, { endDate });
    return t;
  };
  add("two", "2026-12-16");
  add("one", "2026-12-17");
  setTaskStatus(db, add("done", "2026-12-16").id, "done", at(TODAY));
  expect(facts().over).toEqual([{ title: "two", days: 2 }]);
});

function project(name: string, created: string, personal = true) {
  const p = createProject(db, { name, isPersonal: personal, status: "in_progress" });
  db.update(projects).set({ createdAt: at(created) }).where(eq(projects.id, p.id)).run();
  return p;
}
const work = (projectId: string | null, day: string) => addLog(db, createTask(db, { title: "W", projectId }).id, { day, minutes: 10 });

it("personal project: time on 14 December is inside the 5 working days", () => {
  work(project("P", "2026-12-01").id, "2026-12-14");
  expect(facts().idlePersonal).toEqual([]);
});
it("personal project: time on 11 December is outside, and so is time on another project", () => {
  work(project("P", "2026-12-01").id, "2026-12-11");
  work(project("Job", "2026-12-01", false).id, TODAY);
  expect(facts().idlePersonal).toEqual(["P"]);
});
it("personal project: one created on 14 December is too new, one not in progress is left out", () => {
  project("new", "2026-12-14");
  project("old", "2026-12-13");
  createProject(db, { name: "planned", isPersonal: true });
  db.update(projects).set({ createdAt: at("2026-12-01") }).where(eq(projects.name, "planned")).run();
  expect(facts().idlePersonal).toEqual(["old"]);
});

const note = (day: string, kind: "learning" | "result", projectId: string | null = null) =>
  createNote(db, { day, kind, text: "N", url: null, projectId, taskId: null });
const WORKED = ["2026-12-17", "2026-12-15", "2026-12-12", "2026-12-09", "2026-12-07"];

it("no learnings: one on the fifth latest worked day is enough", () => {
  for (const day of WORKED) work(null, day);
  note("2026-12-07", "learning");
  expect(facts().noLearning).toBe(false);
});
it("no learnings: one on the day before the fifth latest worked day is too old", () => {
  for (const day of [...WORKED, "2026-12-01"]) work(null, day);
  note("2026-12-06", "learning");
  note(TODAY, "result");
  expect(facts().noLearning).toBe(true);
});
it("no learnings: says nothing with only 4 worked days", () => {
  for (const day of WORKED.slice(1)) work(null, day);
  work(null, "2026-12-15");
  expect(facts().noLearning).toBe(false);
});

const bullet = (projectId: string, createdAt: number) => db.insert(resumeBullets).values({ text: "B", projectId, createdAt }).run();

it("resume: an outcome on 19 November is inside the 30 days, on 18 November outside", () => {
  note("2026-11-19", "result", project("in", "2026-11-01").id);
  note("2026-11-18", "result", project("out", "2026-11-01").id);
  note(TODAY, "learning", project("learned", "2026-11-01").id);
  note(TODAY, "result");
  expect(facts().unusedResults).toEqual(["in"]);
});
it("resume: only a bullet created after the outcome counts", () => {
  const [before, after] = ["before", "after"].map((name) => project(name, "2026-11-01"));
  const n = note(TODAY, "result", before.id);
  bullet(before.id, n.createdAt - 1);
  bullet(after.id, note(TODAY, "result", after.id).createdAt + 1);
  note(TODAY, "result", before.id);
  expect(facts().unusedResults).toEqual(["before"]);
});
