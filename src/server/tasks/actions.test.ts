import { beforeEach, describe, expect, it, vi } from "vitest";
import { signSession } from "@/server/auth/session";
import { createDb } from "@/server/db/client";
import { taskSteps, tasks, workLog } from "@/server/db/schema";
import { addDays, todayKL } from "@/lib/dates";
import { createTask, listTasks, startTimer } from "./service";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined) }),
}));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("REDIRECT"); } }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
const db = createDb(":memory:");
vi.mock("@/server/db/client", async (orig) => ({ ...(await orig<object>()), getDb: () => db }));

const actions = await import("@/server/tasks/actions");
const { addLogAction, addStepAction, deleteLogAction, deleteStepAction, deleteTaskAction, moveStepAction, renameStepAction, setStepDoneAction, listLogAction, setTaskStatusAction, startTimerAction, stopAskedTimerAction, stopTimerAction, updateLogAction } = actions;

const HOUR = 60 * 60_000;
// Noon, so that a few minutes earlier is still the same Kuala Lumpur day.
const NOON = Date.parse("2026-12-07T12:00:00+08:00");

beforeEach(() => {
  jar.clear();
  db.delete(workLog).run();
  db.delete(tasks).run();
  process.env.SESSION_SECRET = "s".repeat(32);
  vi.useFakeTimers({ now: NOON, toFake: ["Date"] });
});
const login = async () => jar.set("cc_session", await signSession("s".repeat(32), Date.now()));

describe("signed out", () => {
  it.each(Object.entries(actions))("%s redirects to sign-in", async (_name, action) => {
    await expect((action as () => Promise<unknown>)()).rejects.toThrow("REDIRECT");
  });
});

describe("timer actions", () => {
  beforeEach(login);

  it("return the question for a long timer, and take the answer", async () => {
    const t = createTask(db, { title: "A" });
    const startedAt = NOON - 4 * HOUR;
    startTimer(db, t.id, startedAt);
    const question = { ok: false, question: { taskId: t.id, title: "A", startedAt } };
    expect(await stopTimerAction(t.id)).toEqual(question);
    expect(await setTaskStatusAction(t.id, "done")).toEqual(question);
    expect(await deleteTaskAction(t.id)).toEqual(question);
    expect(await startTimerAction(createTask(db, { title: "B" }).id)).toEqual(question);
    expect(await stopTimerAction(t.id, { startedAt, at: startedAt + HOUR })).toEqual({ ok: true, logged: 60 });
    startTimer(db, t.id, startedAt);
    expect(await stopTimerAction(t.id, { startedAt, at: null })).toEqual({ ok: true, logged: 0 });
  });
  it("report the minutes logged, also when the task is deleted", async () => {
    const [a, b] = ["A", "B"].map((title) => createTask(db, { title }));
    startTimer(db, a.id, NOON - 20 * 60_000);
    expect(await startTimerAction(b.id)).toEqual({ ok: true, logged: 20 });
    vi.setSystemTime(NOON + 5 * 60_000);
    expect(await deleteTaskAction(b.id)).toEqual({ ok: true, logged: 5 });
    expect(await stopTimerAction(a.id)).toEqual({ ok: true, logged: null });
  });
  it("tell a timer that was already stopped from one that ran under a minute", async () => {
    const t = createTask(db, { title: "A" });
    startTimer(db, t.id, NOON - 60 * 60_000);
    expect(await stopTimerAction(t.id)).toEqual({ ok: true, logged: 60 });
    expect(await stopTimerAction(t.id)).toEqual({ ok: true, logged: null });
    // A late answer to "When did you stop?" too.
    expect(await stopTimerAction(t.id, { startedAt: NOON - 60 * 60_000, at: null })).toEqual({ ok: true, logged: null });
    startTimer(db, t.id, NOON - 20_000);
    expect(await stopTimerAction(t.id)).toEqual({ ok: true, logged: 0 });
  });
  it("stop the timer a reminder asked about, and give its task back", async () => {
    const t = createTask(db, { title: "A" });
    const startedAt = NOON - 4 * HOUR;
    startTimer(db, t.id, startedAt);
    expect(await stopAskedTimerAction(t.id, { startedAt, at: startedAt + HOUR })).toMatchObject({
      ok: true,
      logged: 60,
      task: { id: t.id, timerStartedAt: null, totalMin: 60, steps: [] },
    });
  });
  it("never stop another timer than the one a reminder asked about", async () => {
    const [a, b] = ["A", "B"].map((title) => createTask(db, { title }));
    const asked = { startedAt: NOON - 60 * 60_000, at: NOON };
    const gone = { ok: false, error: expect.stringContaining("no longer running") };
    expect(await stopAskedTimerAction(a.id, asked)).toEqual(gone);
    // Restarted, then replaced by another task's timer.
    for (const t of [a, b]) {
      startTimer(db, t.id, NOON - 60_000);
      expect(await stopAskedTimerAction(a.id, asked)).toEqual(gone);
      expect(listTasks(db).find((x) => x.id === t.id)!.timerStartedAt).toBe(NOON - 60_000);
    }
    expect(db.select().from(workLog).all().filter((l) => l.taskId === b.id)).toEqual([]);
  });
  it("return an error message for a refused change", async () => {
    const t = createTask(db, { title: "A" });
    await setTaskStatusAction(t.id, "done");
    expect(await startTimerAction(t.id)).toEqual({ ok: false, error: "Task is finished" });
    expect(listTasks(db)[0].timerStartedAt).toBeNull();
  });
});

describe("log actions", () => {
  beforeEach(login);

  it("add, change, list and delete", async () => {
    const t = createTask(db, { title: "A" });
    expect(await addLogAction(t.id, { day: todayKL(), minutes: 1440 })).toBeNull();
    const [row] = (await listLogAction(t.id)).rows;
    expect(await updateLogAction(row.id, { minutes: 1 })).toBeNull();
    expect((await listLogAction(t.id)).rows).toMatchObject([{ day: todayKL(), minutes: 1 }]);
    await deleteLogAction(row.id);
    expect((await listLogAction(t.id)).rows).toEqual([]);
    db.update(tasks).set({ actualMin: 40 }).run();
    expect((await listLogAction(t.id)).earlier).toBe(40);
  });
  it("refuse a future or impossible day, and minutes outside 1 to 1440", async () => {
    const t = createTask(db, { title: "A" });
    const good = { day: todayKL(), minutes: 10 };
    await addLogAction(t.id, good);
    const [row] = (await listLogAction(t.id)).rows;
    for (const bad of [{ day: addDays(todayKL(), 1) }, { day: "2026-02-31" }, { minutes: 0 }, { minutes: 1441 }, { minutes: 1.5 }]) {
      expect(await addLogAction(t.id, { ...good, ...bad })).toEqual(expect.any(String));
      expect(await updateLogAction(row.id, bad)).toEqual(expect.any(String));
    }
    expect(await updateLogAction(row.id, {})).toEqual(expect.any(String));
    expect((await listLogAction(t.id)).rows).toEqual([row]);
  });
});

describe("step actions", () => {
  beforeEach(login);
  const all = () => db.select().from(taskSteps).all();

  it("add, rename, finish, move and delete", async () => {
    const t = createTask(db, { title: "A" });
    expect(await addStepAction(t.id, "  one  ", true)).toBeNull();
    expect(all()).toMatchObject([{ text: "one", doneAt: NOON }]);
    const [{ id }] = all();
    expect(await renameStepAction(id, " two ")).toBeNull();
    expect(await setStepDoneAction(id, false)).toBeNull();
    expect(await moveStepAction(id, "up")).toBeNull();
    expect(all()).toMatchObject([{ text: "two", doneAt: null }]);
    expect(await deleteStepAction(id)).toBeNull();
    expect(all()).toEqual([]);
  });
  it("return an error message for text outside 1 to 200 characters or a refused change", async () => {
    const t = createTask(db, { title: "A" });
    for (const bad of ["   ", "x".repeat(201)]) expect(await addStepAction(t.id, bad, false)).toEqual(expect.any(String));
    expect(await renameStepAction("x", "a")).toBe("Step x not found");
    expect(all()).toEqual([]);
  });
});
