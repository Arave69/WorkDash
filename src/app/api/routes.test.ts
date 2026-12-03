import { beforeEach, describe, expect, it, vi } from "vitest";
import { signSession } from "@/server/auth/session";
import { createDb } from "@/server/db/client";
import { chatMessages, chatThreads, suggestions } from "@/server/db/schema";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined) }),
}));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("REDIRECT"); } }));
const db = createDb(":memory:");
vi.mock("@/server/db/client", async (orig) => ({ ...(await orig<object>()), getDb: () => db }));

const { POST: accept } = await import("./suggestions/[id]/accept/route");
const { POST: chat } = await import("./claude/chat/route");

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (url: string, body: unknown) =>
  new Request(url, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

function seedSuggestion() {
  const t = db.insert(chatThreads).values({ title: "T" }).returning().get();
  const m = db.insert(chatMessages).values({ threadId: t.id, role: "assistant", mode: "advice", content: "x" }).returning().get();
  return db.insert(suggestions).values({ messageId: m.id, type: "task.create", payload: { type: "task.create", payload: { title: "From AI" } } }).returning().get();
}

describe("api routes", () => {
  beforeEach(async () => {
    jar.clear();
    process.env.SESSION_SECRET = "s".repeat(32);
  });
  const login = async () => jar.set("cc_session", await signSession("s".repeat(32), Date.now()));

  it("accept returns 401 without a session", async () => {
    const s = seedSuggestion();
    const res = await accept(new Request("http://x/"), ctx(s.id));
    expect(res.status).toBe(401);
  });

  it("accept applies with a session and 404s an unknown id", async () => {
    await login();
    const s = seedSuggestion();
    const res = await accept(new Request("http://x/"), ctx(s.id));
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("accepted");
    expect((await accept(new Request("http://x/"), ctx("nope"))).status).toBe(404);
  });

  it("chat rejects an empty message with 400", async () => {
    await login();
    const res = await chat(post("http://x/api/claude/chat", { mode: "advice", text: "   " }));
    expect(res.status).toBe(400);
  });

  it("chat rejects a message over 40000 chars but allows a resume-sized one", async () => {
    await login();
    const over = await chat(post("http://x/api/claude/chat", { mode: "advice", text: "a".repeat(40_001) }));
    expect(over.status).toBe(400);
    const ok = await chat(post("http://x/api/claude/chat", { mode: "advice", text: "a".repeat(30_000), threadId: "missing" }));
    expect(ok.status).toBe(404); // passed validation, stopped at the unknown thread (no claude call)
  });

  it("chat 404s an unknown thread", async () => {
    await login();
    const res = await chat(post("http://x/api/claude/chat", { mode: "advice", text: "hi", threadId: "nope" }));
    expect(res.status).toBe(404);
  });
});
