import { beforeEach, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import { addLog } from "@/server/tasks/log";
import { createTask, setTaskStatus } from "@/server/tasks/service";
import { getMarks, lastOpenDay, markPlanned, markWrapped } from "./marks";

const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+08:00`);
const D = "2026-12-07"; // Monday

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
});

it("keeps the first mark, and both marks", () => {
  markPlanned(db, D, 1);
  markWrapped(db, D, 2);
  markPlanned(db, D, 3);
  expect(getMarks(db, D)).toEqual({ plannedAt: 1, wrappedAt: 2 });
  expect(getMarks(db, "2026-12-08")).toEqual({ plannedAt: null, wrappedAt: null });
});
it("finds the last day with activity that was not wrapped", () => {
  expect(lastOpenDay(db, "2026-12-14")).toBeNull();
  const t = createTask(db, { title: "A" });
  addLog(db, t.id, { day: D, minutes: 10 });
  setTaskStatus(db, t.id, "done", at("2026-12-11", "00:30")); // still 10 Dec in UTC
  expect(lastOpenDay(db, "2026-12-14")).toBe("2026-12-11");
  expect(lastOpenDay(db, "2026-12-11")).toBe(D);
  markWrapped(db, "2026-12-11", 1);
  expect(lastOpenDay(db, "2026-12-14")).toBeNull(); // older days are not brought up
});
