import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import type { Task } from "@/server/db/schema";
import { dayHistory, dayPlan, dayStats, listDueSoon, openForWrap, shownToday, todayLists } from "./day";
import { addLog } from "./log";
import { createTask, deleteTask, setDuration, setTaskStatus, startTimer, updateTask } from "./service";
import { addStep } from "./steps";

const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+08:00`);
const D = "2026-12-07"; // Monday
const WED = "2026-12-09";

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
});
const stats = (day: string) => dayStats(db, day, at(day, "18:00"));

describe("with a week-long task", () => {
  let week: Task;
  beforeEach(() => {
    week = setDuration(db, createTask(db, { title: "week", scheduledFor: D }).id, 5, false, D);
  });

  it("keeps a multi-day task in the plan until it is finished", () => {
    const titles = (day: string) => dayPlan(db, day).map((t) => t.title);
    expect(titles("2026-12-09")).toEqual(["week"]);
    expect(titles("2026-12-12")).toEqual([]); // Saturday
    expect(titles("2026-12-15")).toEqual(["week"]); // over
    setTaskStatus(db, week.id, "done", at("2026-12-09", "15:00"));
    expect(titles("2026-12-09")).toEqual(["week"]);
    expect(titles("2026-12-10")).toEqual([]);
  });
  it("counts a task on the day it was finished", () => {
    const t = createTask(db, { title: "backlog" });
    setTaskStatus(db, t.id, "done", at("2026-12-09", "00:30")); // still 8 Dec in UTC
    expect(dayStats(db, "2026-12-09", at("2026-12-09", "12:00"))).toMatchObject({ done: 1, total: 1, completionPct: 0 });
    expect(shownToday(db, "2026-12-09").map((x) => x.title).sort()).toEqual(["backlog", "week"]);
    expect(dayHistory(db, "2026-12-09").at(-1)).toEqual({ date: "2026-12-09", done: 1, total: 1 });
  });
  it("counts progress on a multi-day task for the day bar, but not on its last day", () => {
    addLog(db, week.id, { day: "2026-12-09", minutes: 10 });
    addLog(db, week.id, { day: "2026-12-11", minutes: 10 });
    expect(dayStats(db, "2026-12-09", at("2026-12-09", "18:00")).completionPct).toBe(100);
    expect(dayStats(db, "2026-12-11", at("2026-12-11", "18:00")).completionPct).toBe(0);
  });
  it("takes the last working day as the last day when the end day is a skipped Saturday", () => {
    updateTask(db, week.id, { endDate: "2026-12-12" });
    addLog(db, week.id, { day: "2026-12-11", minutes: 10 });
    expect(stats("2026-12-11").completionPct).toBe(0);
  });
  it("counts a step finished that day for the day bar", () => {
    addStep(db, week.id, "open");
    addStep(db, week.id, "yesterday", at("2026-12-08", "23:59"));
    expect(stats(WED).completionPct).toBe(0);
    addStep(db, week.id, "today", at(WED, "00:00"));
    expect(stats(WED).completionPct).toBe(100);
  });
  it("shares the remaining estimate over the days left, and does not shrink during the day", () => {
    updateTask(db, week.id, { estimateMin: 600 });
    addLog(db, week.id, { day: D, minutes: 120 });
    const est = () => dayStats(db, "2026-12-09", at("2026-12-09", "18:00")).estimateMin;
    expect(est()).toBe(160);
    addLog(db, week.id, { day: "2026-12-09", minutes: 60 });
    expect(est()).toBe(160);
    setTaskStatus(db, week.id, "done", at("2026-12-09", "15:00"));
    expect(est()).toBe(160);
  });
  it("asks for all of the remaining estimate once the task is over, never less than zero", () => {
    updateTask(db, week.id, { estimateMin: 600, actualMin: 100 }); // Earlier time counts too
    addLog(db, week.id, { day: D, minutes: 120 });
    expect(stats("2026-12-15").estimateMin).toBe(380);
    addLog(db, week.id, { day: "2026-12-14", minutes: 500 });
    expect(stats("2026-12-15").estimateMin).toBe(0);
  });
  it("counts only today's part of a running timer", () => {
    startTimer(db, week.id, at("2026-12-08", "23:30"));
    expect(dayStats(db, "2026-12-09", at("2026-12-09", "00:20")).actualMin).toBe(20);
  });
  it("shows a multi-day task on a skipped weekend only when it is worked on", () => {
    const SAT = "2026-12-12";
    expect(shownToday(db, SAT)).toEqual([]);
    addLog(db, week.id, { day: SAT, minutes: 5 });
    expect(shownToday(db, SAT).map((t) => t.title)).toEqual(["week"]);
    expect(stats(SAT)).toEqual({ done: 0, total: 0, completionPct: 0, estimateMin: 0, actualMin: 5 });
  });
});

it("adds up the day", () => {
  const a = createTask(db, { title: "A", scheduledFor: D, estimateMin: 30 });
  createTask(db, { title: "B", scheduledFor: D, estimateMin: 60 });
  createTask(db, { title: "C", scheduledFor: D });
  createTask(db, { title: "other day", scheduledFor: "2026-12-06", estimateMin: 999 });
  startTimer(db, a.id, at(D, "09:00"));
  setTaskStatus(db, a.id, "done", at(D, "09:20"));
  expect(stats(D)).toEqual({ done: 1, total: 3, completionPct: 33, estimateMin: 90, actualMin: 20 });
});

it("adds time of any task that day, also of a deleted one", () => {
  const gone = createTask(db, { title: "gone" });
  addLog(db, gone.id, { day: D, minutes: 15 });
  addLog(db, gone.id, { day: "2026-12-06", minutes: 40 });
  deleteTask(db, gone.id, at(D, "10:00"));
  addLog(db, createTask(db, { title: "backlog" }).id, { day: D, minutes: 5 });
  expect(stats(D).actualMin).toBe(20);
});

it("does not call a planned task complete on a day before it was finished", () => {
  const t = createTask(db, { title: "late", scheduledFor: D });
  setTaskStatus(db, t.id, "done", at("2026-12-08", "00:00"));
  expect(stats(D)).toMatchObject({ done: 0, total: 1, completionPct: 0 });
  expect(stats("2026-12-08")).toMatchObject({ done: 1, total: 0 });
});

it("shows planned, finished, running and worked-on tasks in the usual order", () => {
  createTask(db, { title: "low", scheduledFor: D, priority: 3 });
  createTask(db, { title: "high", scheduledFor: D, priority: 1 });
  createTask(db, { title: "tomorrow", scheduledFor: "2026-12-08" });
  createTask(db, { title: "backlog" });
  addLog(db, createTask(db, { title: "worked on" }).id, { day: D, minutes: 5 });
  setTaskStatus(db, createTask(db, { title: "finished", priority: 1 }).id, "done", at(D, "09:00"));
  setTaskStatus(db, createTask(db, { title: "finished before", priority: 1 }).id, "done", at("2026-12-06", "09:00"));
  startTimer(db, createTask(db, { title: "running", priority: 3 }).id, at(D, "10:00"));
  expect(shownToday(db, D).map((t) => t.title)).toEqual(["running", "high", "worked on", "low", "finished"]);
});

it("returns a zero-filled 7-day history, oldest first", () => {
  const t = createTask(db, { title: "A", scheduledFor: "2026-12-01" });
  setTaskStatus(db, t.id, "done", at("2026-12-02", "09:00"));
  createTask(db, { title: "B", scheduledFor: "2026-11-30" });
  const h = dayHistory(db, "2026-12-02");
  expect(h).toHaveLength(7);
  expect(h[0]).toEqual({ date: "2026-11-26", done: 0, total: 0 });
  expect(h[4]).toEqual({ date: "2026-11-30", done: 0, total: 1 });
  expect(h[5]).toEqual({ date: "2026-12-01", done: 0, total: 1 });
  expect(h[6]).toEqual({ date: "2026-12-02", done: 1, total: 0 });
});

it("lists tasks without a day that are due within 3 days, earliest first", () => {
  createTask(db, { title: "in 3 days", dueDate: "2026-12-10" });
  createTask(db, { title: "overdue", dueDate: "2026-12-01", priority: 3 });
  createTask(db, { title: "in 4 days", dueDate: "2026-12-11" });
  createTask(db, { title: "planned", dueDate: D, scheduledFor: "2026-12-08" });
  createTask(db, { title: "no due date" });
  setTaskStatus(db, createTask(db, { title: "done", dueDate: D }).id, "done", at(D, "09:00"));
  expect(listDueSoon(db, D).map((t) => t.title)).toEqual(["overdue", "in 3 days"]);
});

it("asks at wrap-up about one-day tasks, and multi-day tasks on their last day or over", () => {
  setDuration(db, createTask(db, { title: "week", scheduledFor: D }).id, 5, false, D);
  createTask(db, { title: "today", scheduledFor: D });
  createTask(db, { title: "last week", scheduledFor: "2026-12-02" });
  createTask(db, { title: "tomorrow", scheduledFor: "2026-12-08" });
  setTaskStatus(db, createTask(db, { title: "done", scheduledFor: D }).id, "done", at(D, "09:00"));
  const titles = (day: string) => openForWrap(db, day).map((t) => t.title);
  expect(titles(D)).toEqual(["last week", "today"]);
  expect(titles("2026-12-10")).not.toContain("week");
  expect(titles("2026-12-11")).toContain("week"); // last day
  expect(titles("2026-12-14")).toContain("week"); // over
});

it("puts a task in one of Today's lists only", () => {
  const timed = createTask(db, { title: "old, running", scheduledFor: D });
  startTimer(db, timed.id, at(WED, "09:00"));
  const logged = createTask(db, { title: "due, logged today", dueDate: WED });
  addLog(db, logged.id, { day: WED, minutes: 10 });
  createTask(db, { title: "old", scheduledFor: D });
  createTask(db, { title: "due", dueDate: WED });

  const { shown, earlier, dueSoon } = todayLists(db, WED);
  expect(shown.map((t) => t.title).sort()).toEqual(["due, logged today", "old, running"]);
  expect(earlier.map((t) => t.title)).toEqual(["old"]);
  expect(dueSoon.map((t) => t.title)).toEqual(["due"]);
});
