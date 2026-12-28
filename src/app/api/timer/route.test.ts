import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { signSession } from "@/server/auth/session";
import { markPlanned, markWrapped } from "@/server/day/marks";
import { createDb } from "@/server/db/client";
import { dayLogs, tasks, workLog } from "@/server/db/schema";
import { addLog } from "@/server/tasks/log";
import { createTask, setTaskStatus, startTimer } from "@/server/tasks/service";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined) }),
}));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("REDIRECT"); } }));
const db = createDb(":memory:");
vi.mock("@/server/db/client", async (orig) => ({ ...(await orig<object>()), getDb: () => db }));

const { GET } = await import("./route");

const D = "2026-12-07"; // Monday
const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+08:00`);
const day = { today: D, planned: false, wrapped: false, worked: false, lastOpen: null };

beforeEach(() => {
  jar.clear();
  for (const table of [tasks, workLog, dayLogs]) db.delete(table).run();
  vi.useFakeTimers({ now: at(D, "00:30"), toFake: ["Date"] }); // still 6 Dec in UTC
  process.env.SESSION_SECRET = "s".repeat(32);
});
afterEach(() => void vi.useRealTimers());
const login = async () => jar.set("cc_session", await signSession("s".repeat(32), Date.now()));

it("answers 401 when signed out", async () => {
  startTimer(db, createTask(db, { title: "Private" }).id, 1000);
  const res = await GET();
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ error: "Unauthorized" });
});

it("says when no timer runs", async () => {
  await login();
  createTask(db, { title: "A" });
  const res = await GET();
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(await res.json()).toEqual({ running: null, day });
});

it("gives the running task, with earlier and logged time, and nothing else", async () => {
  await login();
  const t = createTask(db, { title: "A", estimateMin: 90, notes: "secret" });
  db.update(tasks).set({ actualMin: 40 }).run();
  addLog(db, t.id, { day: "2026-12-07", minutes: 15 });
  addLog(db, createTask(db, { title: "B" }).id, { day: "2026-12-07", minutes: 7 });
  startTimer(db, t.id, 1000);
  expect(await (await GET()).json()).toEqual({ running: { id: t.id, title: "A", startedAt: 1000, estimateMin: 90, totalMin: 55 }, day: { ...day, worked: true } });
});

it("gives the state of the day, without a title", async () => {
  await login();
  const state = async () => {
    const text = await (await GET()).text();
    expect(text).not.toContain("Private");
    return JSON.parse(text).day;
  };
  const t = createTask(db, { title: "Private" });
  setTaskStatus(db, t.id, "done", at("2026-12-04", "12:00"));
  expect(await state()).toEqual({ ...day, lastOpen: "2026-12-04" });
  addLog(db, t.id, { day: D, minutes: 5 });
  expect(await state()).toEqual({ ...day, worked: true, lastOpen: "2026-12-04" });
  markPlanned(db, D, 1);
  markWrapped(db, D, 2);
  markWrapped(db, "2026-12-04", 3);
  expect(await state()).toEqual({ ...day, planned: true, wrapped: true, worked: true });
});
