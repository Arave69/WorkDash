import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import { tasks } from "@/server/db/schema";
import { createProject } from "@/server/projects/service";
import { listLog } from "./log";
import { parseQuickAdd } from "./quickAdd";
import { dateInput, emailTasksInput, taskPatchInput } from "./schemas";
import {
  countOpenToday,
  countOverdue,
  createEmailTasks,
  createTask,
  deleteTask,
  extendTask,
  listTasks,
  listTasksForDay,
  listUnfinishedBefore,
  setDuration,
  setTaskStatus,
  startTimer,
  stopTimer,
  updateTask,
} from "./service";

const MIN = 60_000;

describe("parseQuickAdd", () => {
  it("reads minutes", () => expect(parseQuickAdd("Fix ETL job ~30m")).toEqual({ title: "Fix ETL job", estimateMin: 30 }));
  it("reads decimal hours", () => expect(parseQuickAdd("Review PR ~1.5h")).toEqual({ title: "Review PR", estimateMin: 90 }));
  it("reads hours and minutes", () => expect(parseQuickAdd("Design ~1h30m")).toEqual({ title: "Design", estimateMin: 90 }));
  it("keeps a bare ~ in the title", () => expect(parseQuickAdd("Fix ETL ~")).toEqual({ title: "Fix ETL ~", estimateMin: null }));
  it("rejects a zero estimate", () => expect(parseQuickAdd("Fix ~0m")).toEqual({ title: "Fix ~0m", estimateMin: null }));
  it("rejects a non-numeric estimate", () => expect(parseQuickAdd("Fix ~abc")).toEqual({ title: "Fix ~abc", estimateMin: null }));
  it("rejects an estimate over a day", () => expect(parseQuickAdd("Fix ~25h")).toEqual({ title: "Fix ~25h", estimateMin: null }));
  it("throws when only an estimate is given", () => expect(() => parseQuickAdd("~30m")).toThrow());
  it("throws on blank input", () => expect(() => parseQuickAdd("   ")).toThrow());
});

describe("task service", () => {
  let db: Db;
  beforeEach(() => {
    db = createDb(":memory:");
  });

  it("updateTask sets and clears projectId", () => {
    const p = createProject(db, { name: "Pipeline" });
    const t = createTask(db, { title: "x" });
    expect(updateTask(db, t.id, { projectId: p.id }).projectId).toBe(p.id);
    expect(updateTask(db, t.id, { projectId: null }).projectId).toBeNull();
  });

  it("logs timer minutes when a running task is marked done", () => {
    const t = createTask(db, { title: "A", scheduledFor: "2026-12-02" });
    startTimer(db, t.id, 0);
    const done = setTaskStatus(db, t.id, "done", 25 * MIN);
    expect(listLog(db, t.id).map((l) => l.minutes)).toEqual([25]);
    expect(done.timerStartedAt).toBeNull();
    expect(done.completedAt).toBe(25 * MIN);
  });

  it("starting the timer moves a todo task to in_progress", () => {
    const t = createTask(db, { title: "A" });
    expect(startTimer(db, t.id, 0).status).toBe("in_progress");
  });

  it("clears completedAt when a task leaves done", () => {
    const t = createTask(db, { title: "A" });
    setTaskStatus(db, t.id, "done", 1_000);
    expect(setTaskStatus(db, t.id, "todo", 2_000).completedAt).toBeNull();
  });

  it("deletes a task whose timer is running", () => {
    const t = createTask(db, { title: "A" });
    startTimer(db, t.id, 0);
    expect(() => deleteTask(db, t.id, 10 * MIN)).not.toThrow();
    expect(db.select().from(tasks).all()).toHaveLength(0);
  });

  it("adds minutes only once when stopTimer is called twice", () => {
    const t = createTask(db, { title: "A" });
    startTimer(db, t.id, 0);
    stopTimer(db, t.id, 10 * MIN);
    stopTimer(db, t.id, 20 * MIN);
    expect(listLog(db, t.id).map((l) => l.minutes)).toEqual([10]);
  });

  it("does not restart a running timer", () => {
    const t = createTask(db, { title: "A" });
    startTimer(db, t.id, 0);
    startTimer(db, t.id, 5 * MIN);
    stopTimer(db, t.id, 10 * MIN);
    expect(listLog(db, t.id).map((l) => l.minutes)).toEqual([10]);
  });

  it("lists in_progress first, then todo by priority, then done", () => {
    const day = "2026-12-02";
    const done = createTask(db, { title: "done", scheduledFor: day, priority: 1 });
    setTaskStatus(db, done.id, "done", 1);
    createTask(db, { title: "low", scheduledFor: day, priority: 3 });
    createTask(db, { title: "high", scheduledFor: day, priority: 1 });
    const wip = createTask(db, { title: "wip", scheduledFor: day, priority: 3 });
    startTimer(db, wip.id, 0);
    expect(listTasksForDay(db, day).map((t) => t.title)).toEqual(["wip", "high", "low", "done"]);
  });
});

describe("listTasks range", () => {
  it("keeps tasks scheduled or due inside the range", () => {
    const db = createDb(":memory:");
    createTask(db, { title: "scheduled in", scheduledFor: "2026-12-08" });
    createTask(db, { title: "due in", dueDate: "2026-12-13" });
    createTask(db, { title: "outside", scheduledFor: "2026-12-14", dueDate: "2026-12-06" });
    createTask(db, { title: "backlog" });
    const got = listTasks(db, { range: ["2026-12-07", "2026-12-13"] }).map((t) => t.title).sort();
    expect(got).toEqual(["due in", "scheduled in"]);
  });
  it("keeps a multi-day task whose days overlap the range", () => {
    const db = createDb(":memory:");
    const t = createTask(db, { title: "A", scheduledFor: "2026-12-04" });
    setDuration(db, t.id, 7, false, "2026-12-04"); // Friday 4 to Monday 14
    const found = (from: string, to: string) => listTasks(db, { range: [from, to] }).length;
    expect(found("2026-12-07", "2026-12-13")).toBe(1); // inside the task
    expect(found("2026-12-01", "2026-12-04")).toBe(1);
    expect(found("2026-12-14", "2026-12-20")).toBe(1);
    expect(found("2026-12-01", "2026-12-03")).toBe(0);
    expect(found("2026-12-15", "2026-12-20")).toBe(0);
  });
});

describe("listUnfinishedBefore", () => {
  it("keeps not-done tasks from earlier days, oldest first", () => {
    const db = createDb(":memory:");
    createTask(db, { title: "yesterday", scheduledFor: "2026-12-06" });
    createTask(db, { title: "last week", scheduledFor: "2026-11-30" });
    const done = createTask(db, { title: "done earlier", scheduledFor: "2026-12-05" });
    setTaskStatus(db, done.id, "done", 1);
    createTask(db, { title: "today", scheduledFor: "2026-12-07" });
    createTask(db, { title: "backlog" });
    const week = createTask(db, { title: "multi-day", scheduledFor: "2026-12-04" });
    setDuration(db, week.id, 5, false, "2026-12-04");
    expect(listUnfinishedBefore(db, "2026-12-07").map((t) => t.title)).toEqual(["last week", "yesterday"]);
  });
});

describe("countOpenToday", () => {
  it("counts unfinished tasks scheduled or due by the day", () => {
    const db = createDb(":memory:");
    createTask(db, { title: "today", scheduledFor: "2026-12-07" });
    createTask(db, { title: "carried over", scheduledFor: "2026-12-01" });
    createTask(db, { title: "due today, unscheduled", dueDate: "2026-12-07" });
    createTask(db, { title: "overdue, planned later", scheduledFor: "2026-12-09", dueDate: "2026-12-05" });
    createTask(db, { title: "tomorrow", scheduledFor: "2026-12-08" });
    createTask(db, { title: "backlog" });
    const done = createTask(db, { title: "done today", scheduledFor: "2026-12-07" });
    setTaskStatus(db, done.id, "done", 1);
    expect(countOpenToday(db, "2026-12-07")).toBe(4);
  });
  it("skips a multi-day task on a weekend it does not include", () => {
    const db = createDb(":memory:");
    const t = createTask(db, { title: "A", scheduledFor: "2026-12-10" });
    setDuration(db, t.id, 5, false, "2026-12-10");
    const open = () => ["2026-12-09", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-21"].map((d) => countOpenToday(db, d));
    expect(open()).toEqual([0, 1, 0, 0, 1, 1]);
    updateTask(db, t.id, { includeWeekends: true });
    expect(open()).toEqual([0, 1, 1, 1, 1, 1]);
    updateTask(db, t.id, { includeWeekends: false, dueDate: "2026-12-13" }); // due that Sunday
    expect(open()).toEqual([0, 1, 0, 1, 1, 1]);
  });
});

describe("countOverdue", () => {
  it("counts unfinished tasks whose due date has passed", () => {
    const db = createDb(":memory:");
    createTask(db, { title: "due yesterday", dueDate: "2026-12-06" });
    createTask(db, { title: "due last week, scheduled later", scheduledFor: "2026-12-09", dueDate: "2026-11-30" });
    createTask(db, { title: "due today", dueDate: "2026-12-07" });
    createTask(db, { title: "no due date", scheduledFor: "2026-12-01" });
    const done = createTask(db, { title: "done late", dueDate: "2026-12-05" });
    setTaskStatus(db, done.id, "done", 1);
    expect(countOverdue(db, "2026-12-07")).toBe(2);
  });
});

describe("createEmailTasks", () => {
  let db: Db;
  beforeEach(() => {
    db = createDb(":memory:");
  });
  it("creates email tasks scheduled for today", () => {
    const made = createEmailTasks(db, [{ title: "Send SLA report", dueDate: "2026-12-10", priority: 1, notes: "From: Aisha" }], "2026-12-04");
    expect(made[0]).toMatchObject({ title: "Send SLA report", dueDate: "2026-12-10", priority: 1, notes: "From: Aisha", source: "email", scheduledFor: "2026-12-04", status: "todo" });
    expect(db.select().from(tasks).all()).toHaveLength(1);
  });
});
describe("emailTasksInput", () => {
  const ok = { title: "A", dueDate: null, priority: 2, notes: null };
  it("accepts 20", () => expect(emailTasksInput.safeParse(Array(20).fill(ok)).success).toBe(true));
  it("rejects 21", () => expect(emailTasksInput.safeParse(Array(21).fill(ok)).success).toBe(false));
  it("rejects a 301-char title", () => expect(emailTasksInput.safeParse([{ ...ok, title: "x".repeat(301) }]).success).toBe(false));
  it("rejects an empty list", () => expect(emailTasksInput.safeParse([]).success).toBe(false));
  it("rejects a bad date", () => expect(emailTasksInput.safeParse([{ ...ok, dueDate: "Friday" }]).success).toBe(false));
});

describe("multi-day tasks", () => {
  let db: Db;
  beforeEach(() => {
    db = createDb(":memory:");
  });

  it("moving keeps the length and counts later moves of unfinished tasks", () => {
    const t = createTask(db, { title: "A", scheduledFor: "2026-12-07" });
    setDuration(db, t.id, 5, false, "2026-12-07");
    expect(updateTask(db, t.id, { scheduledFor: "2026-12-11" })).toMatchObject({ endDate: "2026-12-17", movedCount: 1 });
    expect(updateTask(db, t.id, { scheduledFor: "2026-12-10" }).movedCount).toBe(1); // earlier
    expect(updateTask(db, t.id, { scheduledFor: null })).toMatchObject({ scheduledFor: null, endDate: null });
  });
  it("does not count moves of a finished task, or giving a task its first day", () => {
    const t = createTask(db, { title: "A" });
    expect(updateTask(db, t.id, { scheduledFor: "2026-12-07" }).movedCount).toBe(0);
    setTaskStatus(db, t.id, "done", 1);
    expect(updateTask(db, t.id, { scheduledFor: "2026-12-08" }).movedCount).toBe(0);
  });
  it("saving the same start day again changes no day", () => {
    const t = createTask(db, { title: "A", scheduledFor: "2026-12-07" });
    updateTask(db, t.id, { endDate: "2026-12-12" }); // ends on a skipped Saturday
    expect(updateTask(db, t.id, { title: "B", scheduledFor: "2026-12-07" })).toMatchObject({ title: "B", endDate: "2026-12-12", movedCount: 0 });
  });
  it("uses a new start and end day as given", () => {
    const t = createTask(db, { title: "A", scheduledFor: "2026-12-07" });
    setDuration(db, t.id, 5, false, "2026-12-07");
    const days = { scheduledFor: "2026-12-09", endDate: "2026-12-10" };
    expect(updateTask(db, t.id, days)).toMatchObject({ ...days, movedCount: 1 });
    expect(() => updateTask(db, t.id, { scheduledFor: "2026-12-14", endDate: "2026-12-11" })).toThrow();
    expect(() => updateTask(db, t.id, { scheduledFor: null, endDate: "2026-12-11" })).toThrow();
  });
  it("changing only the weekend option keeps both days", () => {
    const t = createTask(db, { title: "A", scheduledFor: "2026-12-09" });
    setDuration(db, t.id, 5, false, "2026-12-09");
    expect(updateTask(db, t.id, { includeWeekends: true })).toMatchObject({ scheduledFor: "2026-12-09", endDate: "2026-12-15", includeWeekends: true });
  });
  it("a new start day together with the weekend option keeps the length, unless an end day is given", () => {
    const days = { scheduledFor: "2026-12-09", includeWeekends: true };
    const t = createTask(db, { title: "A", scheduledFor: "2026-12-07" });
    setDuration(db, t.id, 5, false, "2026-12-07");
    expect(updateTask(db, t.id, days)).toMatchObject({ ...days, endDate: "2026-12-15" });
    setDuration(db, t.id, 5, false, "2026-12-07");
    expect(updateTask(db, t.id, { ...days, scheduledFor: "2026-12-10", endDate: "2026-12-11" })).toMatchObject({ scheduledFor: "2026-12-10", endDate: "2026-12-11", includeWeekends: true });
  });
  it("a weekend-only range switches the weekend option on", () => {
    const t = createTask(db, { title: "A", scheduledFor: "2026-12-12" });
    expect(updateTask(db, t.id, { endDate: "2026-12-13" })).toMatchObject({ endDate: "2026-12-13", includeWeekends: true });
  });
  it("stores an end day equal to the start as a one-day task", () => {
    const t = createTask(db, { title: "A", scheduledFor: "2026-12-12" });
    expect(updateTask(db, t.id, { endDate: "2026-12-12" })).toMatchObject({ endDate: null, includeWeekends: false });
  });
  it("refuses an end day before the start, or without one", () => {
    const t = createTask(db, { title: "A", scheduledFor: "2026-12-09" });
    expect(() => updateTask(db, t.id, { endDate: "2026-12-08" })).toThrow();
    expect(() => updateTask(db, createTask(db, { title: "B" }).id, { endDate: "2026-12-08" })).toThrow();
  });
  it("refuses an end day more than 731 days after the start", () => {
    const t = createTask(db, { title: "A", scheduledFor: "2026-12-07" });
    const saved = updateTask(db, t.id, { endDate: "2028-12-07" }); // 731 days after
    expect(saved.endDate).toBe("2028-12-07");
    expect(() => updateTask(db, t.id, { title: "B", endDate: "2028-12-08" })).toThrow("The end day is too far away");
    expect(db.select().from(tasks).get()).toEqual(saved);
  });
  it("sets a duration from today when there is no start day", () => {
    const t = createTask(db, { title: "A" });
    expect(setDuration(db, t.id, 3, false, "2026-12-11")).toMatchObject({ scheduledFor: "2026-12-11", endDate: "2026-12-15", movedCount: 0 });
    expect(setDuration(db, t.id, 7, true, "2026-12-14")).toMatchObject({ scheduledFor: "2026-12-11", endDate: "2026-12-17", includeWeekends: true });
    expect(setDuration(db, t.id, 1, false, "2026-12-14")).toMatchObject({ scheduledFor: "2026-12-11", endDate: null, includeWeekends: false });
  });
  it("extends only the end day, and starts an unscheduled task today", () => {
    const t = createTask(db, { title: "A", scheduledFor: "2026-12-07" });
    setDuration(db, t.id, 5, false, "2026-12-07");
    expect(extendTask(db, t.id, 1, "2026-12-09")).toMatchObject({ scheduledFor: "2026-12-07", endDate: "2026-12-14", movedCount: 0 });
    expect(extendTask(db, t.id, 1, "2026-12-16")).toMatchObject({ scheduledFor: "2026-12-07", endDate: "2026-12-17", movedCount: 0 });
    const b = createTask(db, { title: "B" });
    expect(extendTask(db, b.id, 1, "2026-12-11")).toMatchObject({ scheduledFor: "2026-12-11", endDate: "2026-12-14" });
  });
  it("a stored day outside the allowed years can be read and corrected, but not made longer", () => {
    const t = createTask(db, { title: "A", scheduledFor: "9999-12-31" });
    expect(updateTask(db, t.id, { title: "B" })).toMatchObject({ title: "B", scheduledFor: "9999-12-31" });
    expect(() => setDuration(db, t.id, 5, false, "2026-12-07")).toThrow();
    expect(() => extendTask(db, t.id, 1, "2026-12-07")).toThrow();
    expect(() => updateTask(db, t.id, { endDate: "9999-12-31" })).toThrow();
    expect(updateTask(db, t.id, { scheduledFor: "2026-12-07" })).toMatchObject({ scheduledFor: "2026-12-07", endDate: null });
    expect(() => updateTask(db, t.id, { scheduledFor: "9999-12-31" })).toThrow();
  });
  it.each(["1999-12-31", "2200-01-01", "9999-12-31"])("dateInput refuses %s", (d) => expect(dateInput.safeParse(d).success).toBe(false));
  it.each(["2000-01-01", "2199-12-31"])("dateInput accepts %s", (d) => expect(dateInput.safeParse(d).success).toBe(true));
  it("rejects impossible dates", () => {
    expect(taskPatchInput.safeParse({ scheduledFor: "2026-02-31" }).success).toBe(false);
    expect(taskPatchInput.safeParse({ endDate: "2026-02-31" }).success).toBe(false);
    expect(taskPatchInput.safeParse({ scheduledFor: null, endDate: null, includeWeekends: true }).success).toBe(true);
    expect(taskPatchInput.safeParse({ estimateMin: 6000 }).success).toBe(true);
    expect(taskPatchInput.safeParse({ estimateMin: 6001 }).success).toBe(false);
  });
});
