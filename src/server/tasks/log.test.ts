import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "@/server/db/client";
import { tasks, workLog } from "@/server/db/schema";
import type { StopChoice } from "@/lib/timer";
import { createProject } from "@/server/projects/service";
import { TimerQuestion, addLog, deleteLog, listLog, loggedByTask, splitByDay, stopAndLog, updateLog } from "./log";
import { createTask, deleteTask, listTasks, setTaskStatus, startTimer, stopTimer, updateTask } from "./service";

const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+08:00`);
const D = "2026-12-07";

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
});
const task = (id: string) => listTasks(db).find((t) => t.id === id)!;
/** Answers to a question about a timer started at 09:00, sent after that timer was stopped. */
const LATE: StopChoice[] = [{ startedAt: at(D, "09:00"), at: null }, { startedAt: at(D, "09:00"), at: at(D, "10:00") }];
const everything = () => ({ tasks: listTasks(db), log: db.select().from(workLog).all() });

describe("timer and work log", () => {
  it("logs a stop on its day and leaves Earlier time alone", () => {
    const t = createTask(db, { title: "A" });
    startTimer(db, t.id, at(D, "09:00"));
    expect(stopTimer(db, t.id, at(D, "09:48"))).toMatchObject({ actualMin: 0, timerStartedAt: null });
    expect(listLog(db, t.id)).toMatchObject([{ day: D, minutes: 48, title: "A" }]);
  });
  it("logs once when two tabs stop the same timer", () => {
    const t = createTask(db, { title: "A" });
    startTimer(db, t.id, at(D, "09:00"));
    stopTimer(db, t.id, at(D, "09:30"));
    stopTimer(db, t.id, at(D, "09:40"));
    expect(listLog(db, t.id).map((l) => l.minutes)).toEqual([30]);
  });
  it("splits work across midnight", () => {
    const t = createTask(db, { title: "A" });
    startTimer(db, t.id, at(D, "23:30"));
    const end = at("2026-12-08", "00:45");
    stopTimer(db, t.id, end, { startedAt: at(D, "23:30"), at: end });
    expect(listLog(db, t.id).map((l) => [l.day, l.minutes])).toEqual([["2026-12-08", 45], [D, 30]]);
  });
  it("logs nothing under a minute", () => {
    const t = createTask(db, { title: "A" });
    startTimer(db, t.id, at(D, "09:00"));
    stopTimer(db, t.id, at(D, "09:00") + 20_000);
    expect(listLog(db, t.id)).toEqual([]);
    startTimer(db, t.id, at(D, "10:00"));
    expect(stopTimer(db, t.id, at(D, "10:00") + 59_999).timerStartedAt).toBeNull();
    expect(listLog(db, t.id)).toEqual([]);
  });
  it("starting a task stops the other one", () => {
    const a = createTask(db, { title: "A" });
    const b = createTask(db, { title: "B" });
    startTimer(db, a.id, at(D, "09:00"));
    startTimer(db, b.id, at(D, "09:20"));
    expect(listLog(db, a.id)).toMatchObject([{ minutes: 20 }]);
    expect(listTasks(db).filter((t) => t.timerStartedAt != null).map((t) => t.title)).toEqual(["B"]);
  });
  it("asks before saving a long or overnight timer, and changes nothing until answered", () => {
    const a = createTask(db, { title: "A" });
    const b = createTask(db, { title: "B" });
    startTimer(db, a.id, at(D, "09:00"));
    const late = at(D, "12:01");
    for (const go of [
      () => stopTimer(db, a.id, late),
      () => setTaskStatus(db, a.id, "done", late),
      () => startTimer(db, b.id, late),
      () => deleteTask(db, a.id, late),
    ]) expect(go).toThrow(TimerQuestion);
    expect(listLog(db, a.id)).toEqual([]);
    expect(listTasks(db).find((t) => t.id === a.id)).toMatchObject({ timerStartedAt: at(D, "09:00"), status: "in_progress" });
    startTimer(db, b.id, late, { startedAt: at(D, "09:00"), at: at(D, "10:00") });
    expect(listLog(db, a.id)).toMatchObject([{ minutes: 60 }]);
  });
  it("discards on request, and refuses a stop time before the start or in the future", () => {
    const t = createTask(db, { title: "A" });
    startTimer(db, t.id, at(D, "09:00"));
    expect(() => stopTimer(db, t.id, at(D, "14:00"), { startedAt: at(D, "09:00"), at: at(D, "08:59") })).toThrow(/before the start/);
    expect(() => stopTimer(db, t.id, at(D, "14:00"), { startedAt: at(D, "09:00"), at: at(D, "14:01") })).toThrow(/in the future/);
    expect(task(t.id).timerStartedAt).toBe(at(D, "09:00"));
    expect(stopTimer(db, t.id, at(D, "14:00"), { startedAt: at(D, "09:00"), at: null }).timerStartedAt).toBeNull();
    expect(listLog(db, t.id)).toEqual([]);
  });
  it("keeps logged time when the task is deleted, under its last title", () => {
    const t = createTask(db, { title: "Old" });
    startTimer(db, t.id, at(D, "09:00"));
    updateTask(db, t.id, { title: "New" });
    deleteTask(db, t.id, at(D, "09:10"));
    expect(db.select().from(workLog).all()).toMatchObject([{ taskId: null, title: "New", minutes: 10 }]);
  });
  it("cannot start a finished task", () => {
    const t = createTask(db, { title: "A" });
    setTaskStatus(db, t.id, "done", at(D, "09:00"));
    expect(() => startTimer(db, t.id, at(D, "10:00"))).toThrow("Task is finished");
  });

  it("the question carries the other task when a start is what raised it", () => {
    const a = createTask(db, { title: "A" });
    const b = createTask(db, { title: "B" });
    startTimer(db, a.id, at(D, "09:00"));
    let q: unknown;
    try {
      startTimer(db, b.id, at(D, "13:00"));
    } catch (e) {
      q = e;
    }
    expect(q).toMatchObject({ taskId: a.id, title: "A", startedAt: at(D, "09:00") });
  });
  it("starting the running task again changes nothing and asks nothing", () => {
    const t = createTask(db, { title: "A" });
    startTimer(db, t.id, at(D, "09:00"));
    const before = everything();
    startTimer(db, t.id, at(D, "20:00"));
    expect(everything()).toEqual(before);
  });
  it("a refused start writes nothing", () => {
    const a = createTask(db, { title: "A" });
    const b = createTask(db, { title: "B" });
    const done = createTask(db, { title: "Done" });
    setTaskStatus(db, done.id, "done", at(D, "08:00"));
    startTimer(db, a.id, at(D, "09:00"));
    const before = everything();
    expect(() => startTimer(db, done.id, at(D, "09:30"))).toThrow("Task is finished");
    expect(() => startTimer(db, b.id, at(D, "13:00"), { startedAt: at(D, "09:00"), at: at(D, "13:01") })).toThrow(/in the future/);
    expect(() => startTimer(db, "nope", at(D, "09:30"))).toThrow();
    expect(everything()).toEqual(before);
  });
  it.each(LATE)("an answer meant for a long timer never touches a newer short one: %j", (stop) => {
    const [a, b, c] = ["A", "B", "C"].map((title) => createTask(db, { title }));
    const now = at(D, "13:00");
    startTimer(db, a.id, at(D, "09:00"));
    expect(() => startTimer(db, c.id, now)).toThrow(TimerQuestion);
    // Meanwhile, in another tab:
    stopTimer(db, a.id, at(D, "12:50"), { startedAt: at(D, "09:00"), at: at(D, "11:00") });
    startTimer(db, b.id, at(D, "12:50"));
    expect(startTimer(db, c.id, now, stop).timerStartedAt).toBe(now);
    expect(listLog(db, b.id).map((l) => l.minutes)).toEqual([10]);
  });
  describe.each(LATE)("a late answer after the same task was stopped and restarted: %j", (stop) => {
    it.each([
      ["stopTimer", (id: string, now: number) => stopTimer(db, id, now, stop)],
      ["setTaskStatus", (id: string, now: number) => setTaskStatus(db, id, "done", now, stop)],
      ["deleteTask", (id: string, now: number) => deleteTask(db, id, now, stop)],
    ])("%s logs the new stretch up to now, or asks again when it is long", (_name, go) => {
      const t = createTask(db, { title: "A" });
      startTimer(db, t.id, at(D, "12:50"));
      const before = everything();
      expect(() => go(t.id, at(D, "16:00"))).toThrow(TimerQuestion);
      expect(everything()).toEqual(before);
      go(t.id, at(D, "13:00"));
      expect(db.select().from(workLog).all().map((l) => l.minutes)).toEqual([10]);
      expect(listTasks(db).filter((x) => x.timerStartedAt != null)).toEqual([]);
    });
  });
  it("does not log a short timer when its own answer says so", () => {
    const t = createTask(db, { title: "A" });
    startTimer(db, t.id, at(D, "09:00"));
    expect(stopTimer(db, t.id, at(D, "09:20"), { startedAt: at(D, "09:00"), at: null }).timerStartedAt).toBeNull();
    expect(listLog(db, t.id)).toEqual([]);
  });
  describe("with several timers left running from before the one-timer rule", () => {
    // updateTask cannot set the timer, so write the old state directly.
    const running = (title: string, hm: string) => {
      const t = createTask(db, { title });
      db.update(tasks).set({ timerStartedAt: at(D, hm) }).where(eq(tasks.id, t.id)).run();
      return t;
    };
    it("saves each short one, and gives the answer only to the long one", () => {
      const short = running("Short", "13:00");
      const long = running("Long", "09:00");
      const next = createTask(db, { title: "Next" });
      const before = everything();
      expect(() => startTimer(db, next.id, at(D, "13:20"))).toThrow(TimerQuestion);
      expect(everything()).toEqual(before);
      startTimer(db, next.id, at(D, "13:20"), { startedAt: at(D, "09:00"), at: at(D, "10:00") });
      expect(listLog(db, long.id)).toMatchObject([{ minutes: 60 }]);
      expect(listLog(db, short.id)).toMatchObject([{ minutes: 20 }]);
      expect(listTasks(db).filter((t) => t.timerStartedAt != null).map((t) => t.title)).toEqual(["Next"]);
    });
    it("refuses one answer for two long ones", () => {
      running("Long", "09:00");
      running("Longer", "08:00");
      const next = createTask(db, { title: "Next" });
      const before = everything();
      expect(() => startTimer(db, next.id, at(D, "13:20"), { startedAt: at(D, "09:00"), at: null })).toThrow(/several timers/i);
      expect(everything()).toEqual(before);
    });
  });
  it("accepts a stop time nobody asked for, and logs nothing when it equals the start", () => {
    const t = createTask(db, { title: "A" });
    startTimer(db, t.id, at(D, "09:00"));
    stopTimer(db, t.id, at(D, "10:00"), { startedAt: at(D, "09:00"), at: at(D, "09:15") });
    expect(listLog(db, t.id).map((l) => l.minutes)).toEqual([15]);
    startTimer(db, t.id, at(D, "11:00"));
    expect(stopTimer(db, t.id, at(D, "12:00"), { startedAt: at(D, "11:00"), at: at(D, "11:00") }).timerStartedAt).toBeNull();
    expect(listLog(db, t.id)).toHaveLength(1);
  });
  it("does not log a stretch twice from a task read before the stop", () => {
    const t = createTask(db, { title: "A" });
    const stale = startTimer(db, t.id, at(D, "09:00"));
    expect(stopAndLog(db, stale, at(D, "09:30"))).toBe(30);
    expect(stopAndLog(db, stale, at(D, "09:30"))).toBe(0);
    expect(listLog(db, t.id)).toHaveLength(1);
  });
  it("finishing a finished task again changes nothing", () => {
    const t = createTask(db, { title: "A" });
    setTaskStatus(db, t.id, "done", at(D, "09:00"));
    const before = everything();
    expect(setTaskStatus(db, t.id, "done", at(D, "18:00")).completedAt).toBe(at(D, "09:00"));
    expect(everything()).toEqual(before);
  });
  it("a new title or project reaches only that task's rows", () => {
    const p = createProject(db, { name: "P" });
    const a = createTask(db, { title: "A" });
    const b = createTask(db, { title: "B" });
    addLog(db, a.id, { day: D, minutes: 5 });
    addLog(db, b.id, { day: D, minutes: 6 });
    updateTask(db, a.id, { title: "A2", projectId: p.id });
    expect(listLog(db, a.id)).toMatchObject([{ title: "A2", projectId: p.id }]);
    expect(listLog(db, b.id)).toMatchObject([{ title: "B", projectId: null }]);
    updateTask(db, a.id, { projectId: null });
    expect(listLog(db, a.id)).toMatchObject([{ title: "A2", projectId: null }]);
  });
});

describe("log rows", () => {
  it("splitByDay cuts at Kuala Lumpur midnight and drops empty parts", () => {
    expect(splitByDay(at(D, "23:00"), at("2026-12-09", "01:00")).map((p) => [p.day, p.minutes])).toEqual([
      [D, 60],
      ["2026-12-08", 1440],
      ["2026-12-09", 60],
    ]);
    const midnight = at("2026-12-08", "00:00");
    expect(splitByDay(midnight - 20_000, midnight + 5 * 60_000)).toEqual([
      { day: "2026-12-08", minutes: 5, startedAt: midnight, endedAt: midnight + 5 * 60_000 },
    ]);
    expect(splitByDay(at(D, "23:00"), midnight).map((p) => p.day)).toEqual([D]);
    expect(splitByDay(midnight, midnight - 60_000)).toEqual([]);
  });
  it("adds, corrects and deletes a row", () => {
    const t = createTask(db, { title: "A" });
    startTimer(db, t.id, at(D, "09:00"));
    stopTimer(db, t.id, at(D, "09:30"));
    const [timed] = listLog(db, t.id);
    expect(updateLog(db, timed.id, { minutes: 25 })).toMatchObject({ day: D, minutes: 25, startedAt: null, endedAt: null });
    const added = addLog(db, t.id, { day: "2026-12-08", minutes: 10 });
    expect(added).toMatchObject({ title: "A", startedAt: null, endedAt: null });
    expect(listLog(db, t.id).map((l) => l.minutes)).toEqual([10, 25]);
    deleteLog(db, added.id);
    expect(listLog(db, t.id).map((l) => l.id)).toEqual([timed.id]);
    expect(() => addLog(db, "nope", { day: D, minutes: 1 })).toThrow(/not found/);
    expect(() => updateLog(db, added.id, { minutes: 1 })).toThrow(/not found/);
  });
  it("totals by task, with inclusive days and without deleted tasks", () => {
    const a = createTask(db, { title: "A" });
    const b = createTask(db, { title: "B" });
    const gone = createTask(db, { title: "Gone" });
    addLog(db, a.id, { day: "2026-12-06", minutes: 1 });
    addLog(db, a.id, { day: D, minutes: 2 });
    addLog(db, a.id, { day: "2026-12-08", minutes: 4 });
    addLog(db, b.id, { day: "2026-12-09", minutes: 8 });
    addLog(db, gone.id, { day: D, minutes: 16 });
    deleteTask(db, gone.id, at(D, "09:00"));
    expect(loggedByTask(db)).toEqual(new Map([[a.id, 7], [b.id, 8]]));
    expect(loggedByTask(db, { from: D, to: "2026-12-08" })).toEqual(new Map([[a.id, 6]]));
    expect(loggedByTask(db, { from: "2026-12-08" })).toEqual(new Map([[a.id, 4], [b.id, 8]]));
    expect(loggedByTask(db, { to: "2026-12-06" })).toEqual(new Map([[a.id, 1]]));
  });
});
