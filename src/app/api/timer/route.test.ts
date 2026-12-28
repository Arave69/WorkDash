import { beforeEach, expect, it, vi } from "vitest";
import { signSession } from "@/server/auth/session";
import { createDb } from "@/server/db/client";
import { tasks } from "@/server/db/schema";
import { addLog } from "@/server/tasks/log";
import { createTask, startTimer } from "@/server/tasks/service";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined) }),
}));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("REDIRECT"); } }));
const db = createDb(":memory:");
vi.mock("@/server/db/client", async (orig) => ({ ...(await orig<object>()), getDb: () => db }));

const { GET } = await import("./route");

beforeEach(() => {
  jar.clear();
  db.delete(tasks).run();
  process.env.SESSION_SECRET = "s".repeat(32);
});
const login = async () => jar.set("cc_session", await signSession("s".repeat(32), Date.now()));

it("answers 401 when signed out", async () => {
  startTimer(db, createTask(db, { title: "Private" }).id, 1000);
  const res = await GET();
  expect(res.status).toBe(401);
  expect(await res.text()).not.toContain("Private");
});

it("says when no timer runs", async () => {
  await login();
  createTask(db, { title: "A" });
  const res = await GET();
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(await res.json()).toEqual({ running: null });
});

it("gives the running task, with earlier and logged time, and nothing else", async () => {
  await login();
  const t = createTask(db, { title: "A", estimateMin: 90, notes: "secret" });
  db.update(tasks).set({ actualMin: 40 }).run();
  addLog(db, t.id, { day: "2026-12-07", minutes: 15 });
  addLog(db, createTask(db, { title: "B" }).id, { day: "2026-12-07", minutes: 7 });
  startTimer(db, t.id, 1000);
  expect(await (await GET()).json()).toEqual({ running: { id: t.id, title: "A", startedAt: 1000, estimateMin: 90, totalMin: 55 } });
});
