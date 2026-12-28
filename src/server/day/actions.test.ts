import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signSession } from "@/server/auth/session";
import { createDb } from "@/server/db/client";
import { dayLogs, dayNotes } from "@/server/db/schema";
import { addDays, todayKL } from "@/lib/dates";
import { getMarks } from "./marks";
import { listNotes } from "./notes";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined) }),
}));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("REDIRECT"); } }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
const db = createDb(":memory:");
vi.mock("@/server/db/client", async (orig) => ({ ...(await orig<object>()), getDb: () => db }));

const actions = await import("@/server/day/actions");
const { createNoteAction, deleteNoteAction, finishDayAction, startDayAction, updateNoteAction } = actions;

beforeEach(() => {
  jar.clear();
  db.delete(dayNotes).run();
  process.env.SESSION_SECRET = "s".repeat(32);
});
afterEach(() => vi.useRealTimers());
const login = async () => jar.set("cc_session", await signSession("s".repeat(32), Date.now()));

describe("signed out", () => {
  it.each(Object.entries(actions))("%s redirects to sign-in", async (_name, action) => {
    await expect((action as () => Promise<unknown>)()).rejects.toThrow("REDIRECT");
  });
});

describe("note actions", () => {
  beforeEach(login);
  const good = { day: todayKL(), kind: "learning" as const, text: " L ", url: "  ", projectId: null, taskId: null };

  it("add, change and delete", async () => {
    expect(await createNoteAction(good)).toBeNull();
    const [n] = listNotes(db);
    expect(n).toMatchObject({ day: todayKL(), text: "L", url: null });
    expect(await updateNoteAction(n.id, { url: " https://x.test/ " })).toBeNull();
    expect(listNotes(db)).toEqual([{ ...n, url: "https://x.test/" }]);
    expect(await deleteNoteAction(n.id)).toBeNull();
    expect(listNotes(db)).toEqual([]);
  });
  it.each([
    ["a script link", { url: "javascript:alert(1)" }],
    ["a link that is too long", { url: `https://x.test/${"x".repeat(2000)}` }],
    ["a day after today", { day: addDays(todayKL(), 1) }],
    ["empty text", { text: "   " }],
    ["text that is too long", { text: "x".repeat(2001) }],
    ["a project that is gone", { projectId: "gone" }],
  ])("return a message and write nothing for %s", async (_name, bad) => {
    expect(await createNoteAction({ ...good, ...bad })).toEqual(expect.any(String));
    expect(listNotes(db)).toEqual([]);
  });
  it("refuse a bad change, and return a message for a note that is gone", async () => {
    await createNoteAction(good);
    const before = listNotes(db);
    expect(await updateNoteAction(before[0].id, { url: "javascript:alert(1)" })).toEqual(expect.any(String));
    expect(await updateNoteAction(before[0].id, { text: "" })).toEqual(expect.any(String));
    expect(listNotes(db)).toEqual(before);
    expect(await updateNoteAction("gone", { text: "x" })).toBe("Note not found");
    expect(await deleteNoteAction("gone")).toBe("Note not found");
  });
});

describe("day marks", () => {
  const D = "2026-12-07";
  const NOW = Date.parse("2026-12-08T00:05:00+08:00");
  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    db.delete(dayLogs).run();
    await login();
  });

  it("mark the day on the page, also just after midnight", async () => {
    expect(await startDayAction(D)).toBeNull();
    expect(getMarks(db, D)).toEqual({ plannedAt: NOW, wrappedAt: null });
    expect(getMarks(db, "2026-12-08")).toEqual({ plannedAt: null, wrappedAt: null });
    expect(await finishDayAction(D)).toBeNull();
    expect(getMarks(db, D)).toEqual({ plannedAt: NOW, wrappedAt: NOW });
  });
  it("return a message and write nothing for a day after today", async () => {
    expect(await finishDayAction("2026-12-09")).toEqual(expect.any(String));
    expect(await startDayAction("2026-12-09")).toEqual(expect.any(String));
    expect(db.select().from(dayLogs).all()).toEqual([]);
  });
});
