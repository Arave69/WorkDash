import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import { taskSteps } from "@/server/db/schema";
import { addLog } from "./log";
import { createTask, deleteTask, listTasks, updateTask } from "./service";
import { addStep, deleteStep, moveStep, renameStep, setStepDone } from "./steps";
import { withDetails } from "./view";

const D = "2026-12-07";

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
});
const steps = () => withDetails(db, listTasks(db), D)[0].steps;

describe("steps", () => {
  it("adding a step never lowers the finished count, and finishing all leaves the task open", () => {
    const t = createTask(db, { title: "A" });
    addStep(db, t.id, "one", 5);
    addStep(db, t.id, "two");
    expect(steps().map((s) => [s.text, s.doneAt])).toEqual([["one", 5], ["two", null]]);
    setStepDone(db, steps()[1].id, true, 9);
    expect(listTasks(db)[0].status).toBe("todo");
  });
  it("keeps the first finish time, and can reopen", () => {
    const s = addStep(db, createTask(db, { title: "A" }).id, "one");
    setStepDone(db, s.id, true, 5);
    setStepDone(db, s.id, true, 9);
    expect(steps()[0].doneAt).toBe(5);
    setStepDone(db, s.id, false, 9);
    expect(steps()[0].doneAt).toBeNull();
  });
  it("renames, moves and deletes, and does nothing at the ends", () => {
    const t = createTask(db, { title: "A" });
    const [a, b, c] = ["a", "b", "c"].map((text) => addStep(db, t.id, text));
    const order = () => steps().map((s) => s.text).join("");
    moveStep(db, b.id, "up");
    expect(order()).toBe("bac");
    moveStep(db, b.id, "down");
    expect(order()).toBe("abc");
    moveStep(db, a.id, "up");
    moveStep(db, c.id, "down");
    expect(order()).toBe("abc");
    renameStep(db, a.id, "z");
    deleteStep(db, b.id);
    addStep(db, t.id, "d");
    expect(order()).toBe("zcd");
  });
  it("throws on an unknown id or task, and past 100 steps", () => {
    expect(() => addStep(db, "x", "one")).toThrow("not found");
    for (const change of [() => renameStep(db, "x", "a"), () => setStepDone(db, "x", true, 1), () => moveStep(db, "x", "up"), () => deleteStep(db, "x")]) {
      expect(change).toThrow("not found");
    }
    const t = createTask(db, { title: "A" });
    for (let i = 0; i < 100; i++) addStep(db, t.id, "s");
    expect(() => addStep(db, t.id, "s")).toThrow("100 steps");
    expect(steps()).toHaveLength(100);
  });
  it("go when their task is deleted", () => {
    const t = createTask(db, { title: "A" });
    addStep(db, t.id, "one");
    deleteTask(db, t.id, 1);
    expect(db.select().from(taskSteps).all()).toEqual([]);
  });
});

describe("withDetails", () => {
  it("adds Earlier time to logged time", () => {
    const t = createTask(db, { title: "A" });
    updateTask(db, t.id, { actualMin: 40 });
    addLog(db, t.id, { day: D, minutes: 20 });
    addLog(db, t.id, { day: "2026-12-04", minutes: 5 });
    expect(withDetails(db, listTasks(db), D)[0]).toMatchObject({ totalMin: 65, todayMin: 20 });
  });
});
